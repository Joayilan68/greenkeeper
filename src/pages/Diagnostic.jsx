// src/pages/Diagnostic.jsx
import { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useUser, useAuth } from "@clerk/clerk-react";
import { useProfile } from "../lib/useProfile";
import { useWeather } from "../lib/useWeather";
import { useSubscription } from "../lib/useSubscription";
import { useDiagnostic } from "../lib/useDiagnostic";
import { calcLawnScore } from "../lib/lawnScore";
import { useHistory } from "../lib/useHistory";
import { card, cardTitle, btn, scroll, header } from "../lib/styles";
import AvecPremium from "../components/AvecPremium";
import ConfianceDiagnostic, { PhotoAReprendre } from "../components/ConfianceDiagnostic";
import { PropositionSuivi, ComparaisonSuivi, TravauxSuivi } from "../components/SuiviDiagnostic";
import ProposerNotifications from "../components/ProposerNotifications";
import BesoinPro from "../components/BesoinPro";
import { suiviAProposer, comparaisonSuivi, travauxDuDernier } from "../lib/suiviDiagnostic";
import { useParcours } from "../lib/useParcours";
import { useCamera } from "../lib/useCamera";
import { enFrance, moisCalendrier, paysCouvert, zoneClimatique } from "../lib/planEntretien";
import { localeActive, T, t, tMessage, tn } from "../lib/langue";

const SEV_COLORS = {
  faible:   { bg:"rgba(76,175,80,0.15)",   border:"rgba(76,175,80,0.4)",   text:"#a5d6a7", badge:"#2e7d32" },
  moyenne:  { bg:"rgba(255,152,0,0.15)",    border:"rgba(255,152,0,0.4)",   text:"#ffcc80", badge:"#e65100" },
  elevee:   { bg:"rgba(244,67,54,0.15)",    border:"rgba(244,67,54,0.4)",   text:"#ef9a9a", badge:"#c62828" },
  critique: { bg:"rgba(183,28,28,0.25)",    border:"rgba(229,57,53,0.6)",   text:"#ef9a9a", badge:"#b71c1c" },
};

// Problèmes détectés → travaux (parcours Regarnissage, travaux cochés dans « Besoin d'un pro ? »)
const MOTIFS_TRAVAUX = [
  ["regarnissage", /sol.?nu|clairsem|d[ée]garn|trou|pelad|mort|densit/i],
  ["scarification", /mousse|feutr/i],
  ["traitements", /maladi|champignon|fusari|rouille|fil.?rouge|o[ïi]dium|vers|larve|ravageur|insecte|tipule|hanneton/i],
];
const travauxDetectes = (problemes = []) =>
  MOTIFS_TRAVAUX.filter(([, motif]) => problemes.some(p => motif.test(`${p.id} ${p.nom}`))).map(([travaux]) => travaux);

const ETAT_COLORS = {
  excellent: "#43a047", bon: "#66bb6a", moyen: "#ffa726",
  mauvais:   "#ef5350", critique: "#c62828",
};

// ── Compression image avant envoi ──────────────────────────────────────────
// Redimensionne la photo à max 1280px côté long et la compresse en JPEG 0.82.
// Indispensable car Vercel limite le body des serverless functions à 4.5 MB
// (une photo smartphone brute en base64 fait facilement 5-10 MB → bloquée).
// Retourne { base64, mimeType, sizeKB } prêts à envoyer.
const compressImage = (file, maxSize = 1280, quality = 0.82) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(t("Impossible de lire le fichier")));
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => reject(new Error(t("Impossible de charger l'image")));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxSize || height > maxSize) {
          if (width >= height) { height = Math.round(height * (maxSize / width)); width = maxSize; }
          else                 { width  = Math.round(width  * (maxSize / height)); height = maxSize; }
        }
        const canvas  = document.createElement("canvas");
        canvas.width  = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#fff"; // évite fond noir si transparence
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        const base64  = dataUrl.split(",")[1];
        const sizeKB  = Math.round((base64.length * 3) / 4 / 1024);
        resolve({ base64, dataUrl, mimeType: "image/jpeg", sizeKB });
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });

export default function Diagnostic() {
  const navigate   = useNavigate();
  const { user }   = useUser();
  const { getToken } = useAuth();
  const { profile }  = useProfile();
  const { aUnParcoursActif } = useParcours();
  const { weather }  = useWeather() || {};
  const { isPaid, isAdmin, isTrial, isLoading: subLoading } = useSubscription() || {};
  const { history = [] } = useHistory();
  const { diagnostics, save } = useDiagnostic();

  const [view, setView]         = useState("home");
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState("");
  const [preview, setPreview]   = useState(null);
  const [imageB64, setImageB64] = useState(null);
  const [mimeType, setMimeType] = useState("image/jpeg");
  const [camera, setCamera]     = useState(null);   // photo venue de la caméra connectée : { prise }
  const [demande, setDemande]   = useState(false);  // photo demandée à la caméra, réponse attendue
  const [result, setResult]     = useState(null);
  const [selected, setSelected] = useState(null);
  const [histoSupabase, setHistoSupabase] = useState([]);
  const [histoLoading, setHistoLoading]   = useState(false);

  // Charger l'historique Supabase au montage, puis après chaque diagnostic (identifiant en base du nouveau diagnostic,
  // pour y indiquer les travaux faits)
  const chargerHisto = useCallback(() => {
    if (!user?.id) return;
    setHistoLoading(true);
    getToken()
      .then(token => fetch("/api/diagnostics", { headers: { Authorization: `Bearer ${token}` } }))
      .then(r => r.json())
      .then(d => { if (Array.isArray(d)) setHistoSupabase(d); })
      .catch(() => {})
      .finally(() => setHistoLoading(false));
  }, [user?.id]);
  useEffect(chargerHisto, [chargerHisto]);

  const fileRef    = useRef(); // caméra (capture="environment")
  const galleryRef = useRef(); // galerie (sans capture)

  // Score de l'app, comparé à celui de la photo : null dans un pays que nos calendriers ne couvrent pas
  const couvert = paysCouvert(profile);
  const score = couvert ? calcLawnScore({ weather, profile, history, month: new Date().getMonth()+1 }).score : null;
  const canUse = isPaid || isAdmin;
  const demanderPhoto = useCamera(canUse);

  // Diagnostics enregistrés (Supabase) + ceux de cet appareil pas encore remontés (même photo = même diagnostic)
  const allDiags = useMemo(() => {
    const urls = new Set(histoSupabase.map(d => d.image_url));
    return [
      ...histoSupabase.map(d => ({
        id: d.id,
        enBase: true,
        date: d.created_at,
        imageUrl: d.image_url,
        travaux: d.travaux,
        analysis: {
          etat_general: d.etat_general,
          score_visuel: d.score_visuel,
          resume: d.resume,
          emoji: d.score_visuel >= 80 ? "😊" : d.score_visuel >= 60 ? "😐" : d.score_visuel >= 40 ? "😟" : "😰",
          problemes: d.problemes || [],
          points_positifs: d.points_positifs || [],
          actions_urgentes: d.actions_urgentes || [],
          confiance: d.confiance,
          observations: d.observations || [],
        }
      })),
      ...diagnostics.filter(d => !urls.has(d.imageUrl)),
    ].sort((a, b) => new Date(b.date) - new Date(a.date));
  }, [histoSupabase, diagnostics]);
  // Diagnostic de suivi, sur cette page uniquement : travaux indiqués après un diagnostic, puis photo proposée au bout du
  // délai de la base et comparée à ce diagnostic. Rien pendant l'essai de 7 jours : le suivi tomberait après.
  const diagsSuivi = allDiags.map(d => ({ id: d.id, enBase: d.enBase, date: d.date, score: d.analysis.score_visuel,
    imageUrl: d.imageUrl, problemes: d.analysis.problemes, travaux: d.travaux }));
  const suivi = !isTrial && suiviAProposer({ diagnostics: diagsSuivi });
  const dernierTravaux = !isTrial && !suivi ? travauxDuDernier({ diagnostics: diagsSuivi }) : null;
  const travauxDernier = dernierTravaux?.diagnostic.enBase ? dernierTravaux : null;

  const enregistrerTravaux = async (actions, date) => {
    const token = await getToken();
    const r = await fetch("/api/diagnostics", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ id: travauxDernier.diagnostic.id, actions, date }),
    });
    const row = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(row.error ? tMessage(row.error) : t("Enregistrement impossible, réessaie dans un instant."));
    setHistoSupabase(h => h.map(d => d.id === row.id ? row : d));
  };

  const handleFile = async (file) => {
    if (!file) return;
    setError("");
    try {
      // Compression systématique : redimensionne + JPEG qualité 0.82
      // Une photo smartphone (3-6 MB) devient ~200-500 KB → passe la limite Vercel.
      const { base64, dataUrl, mimeType: mt, sizeKB } = await compressImage(file);
      if (sizeKB > 3500) {
        // Garde-fou : si malgré la compression on dépasse 3.5 MB (image extrême),
        // on recompresse plus agressivement.
        const { base64: b2, dataUrl: d2, mimeType: m2 } =
          await compressImage(file, 1024, 0.7);
        setMimeType(m2);
        setImageB64(b2);
        setPreview(d2);
      } else {
        setMimeType(mt);
        setImageB64(base64);
        setPreview(dataUrl);
      }
      setView("camera");
    } catch (e) {
      setError(e.message || t("Erreur lors du traitement de la photo"));
    }
  };

  const handleInputChange = (e) => { setCamera(null); handleFile(e.target.files[0]); e.target.value = ""; };

  const photoDeCamera = async () => {
    setError(""); setDemande(true);
    try {
      const { photo, prise } = await demanderPhoto();
      setCamera({ prise });
      await handleFile(photo);
    } catch (e) { setError(e.message); }
    finally { setDemande(false); }
  };

  const analyze = async () => {
    if (!imageB64) return;
    setLoading(true);
    setError("");
    try {
      const token = await getToken();
      const res = await fetch("/api/analyze-lawn", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "Authorization": `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ imageBase64: imageB64, mimeType, profile: profile || {}, weather: weather || {}, score, camera: Boolean(camera) })
      });

      // Parsing défensif : Vercel peut renvoyer du texte brut (413 Request Entity
      // Too Large, 504 Gateway Timeout, page HTML d'erreur...) qui plante res.json().
      const raw = await res.text();
      let data;
      try {
        data = JSON.parse(raw);
      } catch {
        if (res.status === 413) {
          throw new Error(t("Photo trop volumineuse même après compression. Réessaie avec une image plus simple."));
        }
        if (res.status === 504 || res.status === 408) {
          throw new Error(t("Le serveur a mis trop de temps à répondre. Réessaie dans quelques secondes."));
        }
        console.error("Réponse non-JSON de /api/analyze-lawn:", res.status, raw.slice(0, 200));
        throw new Error(t("Erreur serveur ({statut}). Réessaie ou contacte le support si le problème persiste.", { statut: res.status }));
      }

      if (!res.ok || data.error) throw new Error(data.error ? tMessage(data.error) : t("Erreur serveur"));
      // Photo inexploitable : pas de score ni d'historique, Bob explique comment la reprendre
      if (data.analysis?.photo_exploitable === false) {
        setResult({ analysis: data.analysis });
        setView("reprendre");
        return;
      }
      const diag = { id: Date.now().toString(), date: data.date, imageUrl: data.imageUrl, analysis: data.analysis, scoreAvant: score,
        suivi: comparaisonSuivi({ diagnostics: diagsSuivi, apres: { score: data.analysis.score_visuel, problemes: data.analysis.problemes } }) };
      save(diag);
      chargerHisto();
      setResult(diag);
      setView("result");
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const reset = () => { setView("home"); setPreview(null); setImageB64(null); setResult(null); setError(""); };

  // Inputs cachés partagés entre toutes les vues
  const hiddenInputs = (
    <>
      <input ref={fileRef}    type="file" accept="image/*" capture="environment" onChange={handleInputChange} style={{ display:"none" }} />
      <input ref={galleryRef} type="file" accept="image/*"                       onChange={handleInputChange} style={{ display:"none" }} />
    </>
  );

  // Boutons photo réutilisables
  const photoButtons = (label1=t("📷 Prendre une photo"), label2=t("🖼️ Choisir depuis la galerie")) => (
    <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
      <button onClick={() => fileRef.current.click()}    style={{ ...btn.primary, fontSize:14, padding:"14px" }}>{label1}</button>
      <button onClick={() => galleryRef.current.click()} style={{ ...btn.ghost,   fontSize:14, padding:"14px" }}>{label2}</button>
      {demanderPhoto && (
        <>
          <button onClick={photoDeCamera} disabled={demande} style={{ ...btn.ghost, fontSize:14, padding:"14px" }}>
            {demande ? t("Ta caméra prend la photo…") : t("📹 Photo de ma caméra")}
          </button>
          <div style={{ fontSize:11, color:"#81c784", lineHeight:1.5 }}>
            {t("Vue d'ensemble de ta pelouse, en plein jour. Pour une tache ou une maladie, une photo de près avec ton téléphone reste meilleure.")}
            {suivi && ` ${t("Pour la photo de suivi, garde le même point de vue que la photo d'avant.")}`}
          </div>
        </>
      )}
      {error && <div style={{ fontSize:12, color:"#ef9a9a", lineHeight:1.5 }}>⚠️ {error}</div>}
    </div>
  );

  const conseilsPhoto = (
    <div style={card()}>
      <div style={cardTitle}><span>{t("💡 Pour un meilleur diagnostic")}</span></div>
      {[
        ["☀️",t("Lumière naturelle"),t("Photographiez en plein jour, sans ombre portée")],
        ["📐",t("Distance"),t("À environ 50cm-1m du sol, gazon visible en entier")],
        ["🎯",t("Cadrage"),t("Incluez la zone problématique bien centrée")],
        ["🔍",t("Netteté"),t("Photo nette et bien exposée — pas de flou")],
      ].map(([icon, label, tip]) => (
        <div key={icon} style={{ display:"flex", gap:10, padding:"6px 0", borderBottom:"1px solid rgba(255,255,255,0.05)", fontSize:12 }}>
          <span style={{ fontSize:16, minWidth:24 }}>{icon}</span>
          <div><span style={{ fontWeight:700 }}>{label} — </span><span style={{ color:"#81c784" }}>{tip}</span></div>
        </div>
      ))}
    </div>
  );

  // ── VUE ACCUEIL ──────────────────────────────────────────────────────────
  // Anti-flicker : tant que l'abonnement n'est pas résolu, on n'affiche NI le
  // comparatif (état "free" par défaut) NI la page photo. Sinon la page montre
  // d'abord le comparatif puis "saute" vers la page photo une fois le tier
  // résolu (admin / essai / premium) — c'est le bug remonté.
  if (view === "home" && subLoading) return (
    <div>
      <div style={{ padding:"48px 20px 16px" }}>
        <div style={{ display:"flex", alignItems:"center", gap:10 }}>
          <img src="/mg360-mascot-transparent.png" alt="MG360" style={{ width:40, height:40, objectFit:"contain" }} />
          <div>
            <div style={{ fontSize:20, fontWeight:800, color:"#F1F8F2" }}>{t("Diagnostic Photo")}</div>
            <div style={{ fontSize:12, color:"#66BB6A", marginTop:2 }}>{t("Bob diagnostique votre gazon")}</div>
          </div>
        </div>
      </div>
      <div style={scroll}>
        <div style={{ textAlign:"center", padding:"48px 20px", color:"#81c784" }}>
          <div style={{ fontSize:28, marginBottom:10 }}>🌿</div>
          <div style={{ fontSize:13 }}>{t("Chargement…")}</div>
        </div>
      </div>
    </div>
  );

  if (view === "home") return (
    <div>
      <div style={{ padding:"48px 20px 16px" }}>
        <div style={{ display:"flex", alignItems:"center", gap:10 }}>
          <img src="/mg360-mascot-transparent.png" alt="MG360" style={{ width:40, height:40, objectFit:"contain" }} />
          <div>
            <div style={{ fontSize:20, fontWeight:800, color:"#F1F8F2" }}>{t("Diagnostic Photo")}</div>
            <div style={{ fontSize:12, color:"#66BB6A", marginTop:2 }}>{t("Bob diagnostique votre gazon")}</div>
          </div>
        </div>
      </div>
      <div style={scroll}>
        {hiddenInputs}

        {!canUse ? (
          <div style={{ ...card(), textAlign:"center", padding:24, background:"rgba(15,47,31,0.6)", border:"1px solid rgba(102,187,106,0.2)" }}>
            <div style={{ fontSize:48, marginBottom:12 }}>🔒</div>
            <div style={{ fontSize:16, fontWeight:800, color:"#66BB6A", marginBottom:8 }}>{t("Diagnostic Photo — Premium")}</div>
            <div style={{ fontSize:13, color:"#81c784", lineHeight:1.6, marginBottom:16 }}>{t("Prenez une photo de votre gazon et laissez Bob détecter les maladies, carences et problèmes en quelques secondes.")}</div>

            {/* Avant / Après floutés */}
            <div style={{ display:"flex", gap:8, marginBottom:16, borderRadius:14, overflow:"hidden" }}>
              <div style={{ flex:1, position:"relative" }}>
                <img src="/gazon-avant.jpg" alt={t("Avant")} style={{ width:"100%", height:110, objectFit:"cover", filter:"blur(3px) brightness(0.7)", borderRadius:10 }} />
                <div style={{ position:"absolute", inset:0, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center" }}>
                  <div style={{ fontSize:11, fontWeight:800, color:"#ef9a9a", background:"rgba(0,0,0,0.5)", borderRadius:20, padding:"2px 10px" }}>{t("AVANT")}</div>
                </div>
              </div>
              <div style={{ flex:1, position:"relative" }}>
                <img src="/gazon-apres.jpg" alt={t("Après")} style={{ width:"100%", height:110, objectFit:"cover", filter:"blur(3px) brightness(0.7)", borderRadius:10 }} />
                <div style={{ position:"absolute", inset:0, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center" }}>
                  <div style={{ fontSize:11, fontWeight:800, color:"#66BB6A", background:"rgba(0,0,0,0.5)", borderRadius:20, padding:"2px 10px" }}>{t("APRÈS")}</div>
                </div>
              </div>
            </div>
            <div style={{ fontSize:11, color:"#4a7c5c", marginBottom:12, fontStyle:"italic" }}>{t("🔒 Résultats réels d'un utilisateur Premium — débloquez le diagnostic pour voir votre gazon évoluer")}</div>

            {/* Arguments Premium */}
            <div style={{ background:"rgba(102,187,106,0.08)", border:"1px solid rgba(102,187,106,0.2)", borderRadius:12, padding:"12px 14px", marginBottom:16, textAlign:"left" }}>
              <div style={{ fontSize:12, fontWeight:700, color:"#66BB6A", marginBottom:8 }}>{t("🤖 Ce que Bob fait pour vous :")}</div>
              {[
                t("💡 Recommandations personnalisées selon votre gazon et météo"),
                t("🛒 Conseils d'achat optimisés — plus de produits inutiles"),
                t("📅 Plan d'entretien sur mesure semaine par semaine"),
                t("💬 Assistant gazon disponible 24h/24"),
              ].map(f => (
                <div key={f} style={{ fontSize:12, color:"#A5D6A7", padding:"3px 0" }}>→ {f}</div>
              ))}
            </div>

            <div style={{ display:"flex", flexDirection:"column", gap:8, marginBottom:16 }}>
              {[
                t("🦠 Détection maladies, carences et zones mortes"),
                t("⚡ Résultat en quelques secondes"),
                t("💰 Économisez sur les produits inutiles"),
              ].map(f => (
                <div key={f} style={{ fontSize:12, color:"#81c784", textAlign:"left" }}>✓ {f}</div>
              ))}
            </div>
            <AvecPremium tuile="diagnostic-avec-premium" bouton={t("⭐ Passer Premium")} />
          </div>
        ) : (
          <>
            {suivi && <PropositionSuivi suivi={suivi} />}
            <div style={{ ...card(), background:"linear-gradient(135deg,rgba(15,47,31,0.7),rgba(27,94,32,0.4))", border:"1px solid rgba(102,187,106,0.25)", textAlign:"center", padding:24 }}>
              <div style={{ fontSize:52, marginBottom:12 }}>📸</div>
              <div style={{ fontSize:16, fontWeight:800, color:"#F1F8F2", marginBottom:8 }}>{t("Photographiez votre gazon")}</div>
              <div style={{ fontSize:12, color:"#81c784", lineHeight:1.6, marginBottom:20 }}>
                {t("Prenez une photo en pleine lumière à environ 1m du sol pour un diagnostic précis.")}
                {[11, 12, 1, 2].includes(new Date().getMonth() + 1) && (
                  <><br />{t("❄️ En hiver, Bob repère aussi la mousse, la moisissure des neiges, les taupinières et l'eau qui stagne : photographiez les zones qui vous inquiètent.")}</>
                )}
              </div>
              {photoButtons()}
            </div>

            {travauxDernier && <TravauxSuivi key={travauxDernier.diagnostic.id} diagnostic={travauxDernier.diagnostic}
              travaux={travauxDernier.travaux} onEnregistrer={enregistrerTravaux} />}

            {conseilsPhoto}

            {diagnostics.length > 0 && (
              <div style={card()}>
                <div style={cardTitle}>
                  <span>{t("🕐 Derniers diagnostics")}</span>
                  <button onClick={() => setView("history")} style={{ background:"rgba(76,175,80,0.2)", border:"none", borderRadius:8, padding:"4px 10px", color:"#a5d6a7", fontSize:11, cursor:"pointer" }}>{t("Voir tout ({length})", { length: diagnostics.length })}</button>
                </div>
                {diagnostics.slice(0, 3).map(d => (
                  <div key={d.id} onClick={() => { setSelected(d); setView("history"); }}
                    style={{ display:"flex", alignItems:"center", gap:12, padding:"8px 0", borderBottom:"1px solid rgba(255,255,255,0.05)", cursor:"pointer" }}>
                    <img src={d.imageUrl} alt={t("gazon")} style={{ width:44, height:44, borderRadius:8, objectFit:"cover" }} />
                    <div style={{ flex:1 }}>
                      <div style={{ fontSize:12, fontWeight:700 }}>{d.analysis.emoji} {d.analysis.etat_general}</div>
                      <div style={{ fontSize:11, color:"#81c784" }}>{new Date(d.date).toLocaleDateString(localeActive())}</div>
                    </div>
                    <div style={{ fontSize:18, fontWeight:800, color: ETAT_COLORS[d.analysis.etat_general] || "#a5d6a7" }}>
                      {d.analysis.score_visuel}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );

  // ── VUE PREVIEW ──────────────────────────────────────────────────────────
  if (view === "camera") return (
    <div>
      <div style={header}>
        <div style={{ fontSize:20, fontWeight:800, color:"#a5d6a7" }}>{t("📸 Vérification photo")}</div>
      </div>
      <div style={scroll}>
        {hiddenInputs}
        {error && (
          <div style={{ background:"rgba(198,40,40,0.2)", border:"1px solid #c62828", borderRadius:12, padding:"12px 16px", marginBottom:12, fontSize:13, color:"#ef9a9a" }}>
            ⚠️ {error}
          </div>
        )}
        {preview && (
          <div style={{ borderRadius:16, overflow:"hidden", marginBottom:16 }}>
            <img src={preview} alt={t("preview")} style={{ width:"100%", maxHeight:320, objectFit:"cover", display:"block" }} />
          </div>
        )}
        <div style={{ ...card(), textAlign:"center", padding:16 }}>
          <div style={{ fontSize:13, color:"#81c784", marginBottom:16, lineHeight:1.6 }}>
            {camera?.prise && <div>{t("Photo de ta caméra, prise le {quand}.", { quand: new Date(camera.prise).toLocaleString(localeActive(), { day:"numeric", month:"long", hour:"2-digit", minute:"2-digit" }) })}</div>}
            {camera ? t("On voit bien ta pelouse, en plein jour, et personne n'apparaît sur la photo ?") : t("La photo est-elle nette et bien exposée ?")}
          </div>
          <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
            <button onClick={analyze} disabled={loading} style={{ ...btn.primary, fontSize:14, padding:"14px", opacity: loading ? 0.7 : 1 }}>
              {loading ? t("🔍 Analyse en cours...") : t("🔬 Lancer le diagnostic de Bob")}
            </button>
            <button onClick={() => fileRef.current.click()}    style={{ ...btn.ghost, fontSize:13 }}>{t("📷 Reprendre une photo")}</button>
            <button onClick={() => galleryRef.current.click()} style={{ ...btn.ghost, fontSize:13 }}>{t("🖼️ Choisir depuis la galerie")}</button>
            <button onClick={reset} style={{ background:"none", border:"none", color:"#81c784", fontSize:12, cursor:"pointer", padding:"4px" }}>{t("← Retour")}</button>
          </div>
        </div>
        {loading && (
          <div style={{ ...card(), textAlign:"center", padding:20 }}>
            <div style={{ fontSize:32, marginBottom:12 }}>🌿</div>
            <div style={{ fontSize:14, fontWeight:700, color:"#a5d6a7", marginBottom:8 }}>{t("Analyse en cours...")}</div>
            <div style={{ fontSize:12, color:"#81c784", lineHeight:1.8 }}><T texte={"1. Upload de la photo sur le serveur<0/>2. Analyse de la photo par Bob<1/>3. Génération du rapport"} balises={[<br/>, <br/>]} /></div>
          </div>
        )}
      </div>
    </div>
  );

  // ── VUE PHOTO À REPRENDRE ─────────────────────────────────────────────────
  if (view === "reprendre" && result) return (
    <div>
      <div style={header}>
        <div style={{ fontSize:20, fontWeight:800, color:"#a5d6a7" }}>{t("📷 Photo à reprendre")}</div>
      </div>
      <div style={scroll}>
        {hiddenInputs}
        <PhotoAReprendre analysis={result.analysis}>
          <div style={{ marginTop:16 }}>{photoButtons(t("📷 Reprendre une photo"))}</div>
        </PhotoAReprendre>
        {conseilsPhoto}
        <button onClick={reset} style={{ background:"none", border:"none", color:"#81c784", fontSize:12, cursor:"pointer", paddingBottom:24 }}>{t("← Retour à l'accueil diagnostic")}</button>
      </div>
    </div>
  );

  // ── VUE RÉSULTAT ──────────────────────────────────────────────────────────
  if (view === "result" && result) {
    const { analysis, imageUrl, scoreAvant } = result;
    const scoreDiff = scoreAvant === null ? 0 : analysis.score_visuel - scoreAvant;
    const etatColor = ETAT_COLORS[analysis.etat_general] || "#a5d6a7";
    return (
      <div>
        <div style={header}>
          <div style={{ fontSize:20, fontWeight:800, color:"#a5d6a7" }}>{t("🔬 Résultat du diagnostic")}</div>
          <div style={{ fontSize:11, color:"#81c784", marginTop:4 }}>
            {new Date(result.date).toLocaleDateString(localeActive(), { day:"numeric", month:"long", hour:"2-digit", minute:"2-digit" })}
          </div>
        </div>
        <div style={scroll}>
          {hiddenInputs}

          <div style={{ ...card(), background:"linear-gradient(135deg,rgba(27,94,32,0.4),rgba(13,43,26,0.6))", border:`1px solid ${etatColor}44`, textAlign:"center" }}>
            <div style={{ fontSize:52, marginBottom:8 }}>{analysis.emoji}</div>
            <div style={{ fontSize:32, fontWeight:800, color:etatColor }}>{analysis.score_visuel}<span style={{ fontSize:18 }}>/100</span></div>
            <div style={{ fontSize:14, fontWeight:700, color:etatColor, marginBottom:8, textTransform:"capitalize" }}>{analysis.etat_general}</div>
            {scoreDiff !== 0 && (
              <div style={{ fontSize:12, color: scoreDiff > 0 ? "#a5d6a7" : "#ef9a9a", marginBottom:8 }}>
                {t("{scoreDiff}{scoreDiff2} pts vs score calculé ({scoreAvant}/100)", { scoreDiff: scoreDiff > 0 ? "+" : "", scoreDiff2: scoreDiff, scoreAvant })}</div>
            )}
            <div style={{ fontSize:13, color:"#81c784", lineHeight:1.6, fontStyle:"italic" }}>"{analysis.resume}"</div>
          </div>

          {result.suivi && <ComparaisonSuivi comparaison={result.suivi} imageApres={imageUrl} scoreApres={analysis.score_visuel} />}

          <ConfianceDiagnostic analysis={analysis} onReprendre={() => { setPreview(null); setImageB64(null); fileRef.current.click(); }} />

          <div style={{ borderRadius:16, overflow:"hidden" }}>
            <img src={imageUrl} alt={t("gazon analysé")} style={{ width:"100%", maxHeight:200, objectFit:"cover", display:"block" }} />
          </div>

          {analysis.points_positifs?.length > 0 && (
            <div style={{ ...card(), background:"rgba(76,175,80,0.08)", border:"1px solid rgba(76,175,80,0.25)" }}>
              <div style={cardTitle}><span>{t("✅ Points positifs")}</span></div>
              {analysis.points_positifs.map((p, i) => (
                <div key={i} style={{ fontSize:12, color:"#a5d6a7", padding:"4px 0", borderBottom:"1px solid rgba(255,255,255,0.05)" }}>✓ {p}</div>
              ))}
            </div>
          )}

          {analysis.problemes?.length > 0 && (
            <div style={card()}>
              <div style={cardTitle}><span>{t("⚠️ Problèmes détectés ({length})", { length: analysis.problemes.length })}</span></div>
              {analysis.problemes.map((prob) => {
                const c = SEV_COLORS[prob.severite] || SEV_COLORS.moyenne;
                return (
                  <div key={prob.id} style={{ background:c.bg, border:`1px solid ${c.border}`, borderRadius:12, padding:"12px 14px", marginBottom:8 }}>
                    <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:6 }}>
                      <div style={{ fontWeight:700, fontSize:13, color:c.text }}>{prob.nom}</div>
                      <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                        <span style={{ background:c.badge, color:"#fff", borderRadius:20, padding:"2px 8px", fontSize:10, fontWeight:700 }}>{prob.severite}</span>
                        <span style={{ fontSize:11, color:"#ef9a9a", fontWeight:700 }}>{t("{impact_score} pts", { impact_score: prob.impact_score })}</span>
                      </div>
                    </div>
                    <div style={{ fontSize:12, color:"#81c784", marginBottom:6 }}>{prob.description}</div>
                    <div style={{ fontSize:11, color:"#a5d6a7", fontStyle:"italic" }}>💊 {prob.solution}</div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Gazon clairsemé ou sol nu détecté → parcours Regarnissage (la page Parcours vérifie la fenêtre de semis) */}
          {couvert && !aUnParcoursActif && travauxDetectes(analysis.problemes).includes("regarnissage") && (() => {
            const enSaison = moisCalendrier("regarnissage", zoneClimatique(profile), profile, profile?.sol).includes(new Date().getMonth() + 1);
            return (
              <div style={{ ...card(), background:"rgba(67,160,71,0.12)", border:"1px solid rgba(102,187,106,0.4)" }}>
                <div style={{ fontSize:14, fontWeight:800, color:"#F1F8F2", marginBottom:4 }}>{t("🌾 Des zones à regarnir")}</div>
                <div style={{ fontSize:12, color:"#a5d6a7", lineHeight:1.6, marginBottom:10 }}>
                  {enSaison
                    ? t("C'est la bonne période pour semer : je te guide jour par jour, de la préparation du sol à la première tonte.")
                    : t("Ce n'est pas encore la période de semis dans ta zone : prépare ton regarnissage, je te préviens dès que la fenêtre s'ouvre.")}
                </div>
                <button onClick={() => navigate("/parcours?type=regarnissage")} style={{ ...btn.primary, fontSize:14 }}>
                  {enSaison ? t("Lancer mon regarnissage") : t("Préparer mon regarnissage")}
                </button>
              </div>
            );
          })()}

          {analysis.actions_urgentes?.length > 0 && (
            <div style={{ ...card(), background:"rgba(198,40,40,0.08)", border:"1px solid rgba(198,40,40,0.25)" }}>
              <div style={cardTitle}><span>{t("🚨 Actions urgentes")}</span></div>
              {analysis.actions_urgentes.map((a, i) => (
                <div key={i} style={{ display:"flex", gap:10, fontSize:12, color:"#ef9a9a", padding:"6px 0", borderBottom:"1px solid rgba(255,255,255,0.05)" }}>
                  <span>⚡</span><span>{a}</span>
                </div>
              ))}
            </div>
          )}

          {analysis.actions_prochaines?.length > 0 && (
            <div style={card()}>
              <div style={cardTitle}><span>{t("📅 Prochainement")}</span></div>
              {analysis.actions_prochaines.map((a, i) => (
                <div key={i} style={{ display:"flex", gap:10, fontSize:12, color:"#81c784", padding:"6px 0", borderBottom:"1px solid rgba(255,255,255,0.05)" }}>
                  <span>→</span><span>{a}</span>
                </div>
              ))}
            </div>
          )}

          {analysis.problemes?.length > 0 && enFrance(profile) && <BesoinPro key={result.id} travauxDetectes={travauxDetectes(analysis.problemes)} />}

          <ProposerNotifications titre={t("Bob te prévient au bon moment")}
            texte={t("Active les notifications pour recevoir ses conseils même app fermée : tonte, arrosage, gel.")} />

          <div style={{ display:"flex", flexDirection:"column", gap:10, paddingBottom:24 }}>
            <button onClick={() => { setPreview(null); setImageB64(null); fileRef.current.click(); }}
              style={{ ...btn.primary, fontSize:14, padding:"14px" }}>{t("📷 Nouveau diagnostic — photo")}</button>
            <button onClick={() => { setPreview(null); setImageB64(null); galleryRef.current.click(); }}
              style={{ ...btn.ghost, fontSize:14, padding:"14px" }}>{t("🖼️ Nouveau diagnostic — galerie")}</button>
            <button onClick={() => setView("history")} style={{ ...btn.ghost, fontSize:13 }}>{t("🕐 Voir l'historique")}</button>
            <button onClick={reset} style={{ background:"none", border:"none", color:"#81c784", fontSize:12, cursor:"pointer" }}>{t("← Retour à l'accueil diagnostic")}</button>
          </div>
        </div>
      </div>
    );
  }

  // ── VUE HISTORIQUE ────────────────────────────────────────────────────────
  if (view === "history") {
    if (selected) {
      const { analysis, imageUrl } = selected;
      const etatColor = ETAT_COLORS[analysis.etat_general] || "#a5d6a7";
      return (
        <div>
          <div style={{ padding:"48px 20px 16px" }}>
            <div style={{ display:"flex", alignItems:"center", gap:10 }}>
              <img src="/mg360-mascot-transparent.png" alt="MG360" style={{ width:40, height:40, objectFit:"contain" }} />
              <div>
                <div style={{ fontSize:18, fontWeight:800, color:"#F1F8F2" }}>{t("Diagnostic Photo")}</div>
                <div style={{ fontSize:12, color:"#66BB6A", marginTop:2 }}>{new Date(selected.date).toLocaleDateString(localeActive())}</div>
              </div>
            </div>
          </div>
          <div style={scroll}>
            <div style={{ borderRadius:16, overflow:"hidden", marginBottom:12 }}>
              <img src={imageUrl} alt={t("gazon")} style={{ width:"100%", maxHeight:220, objectFit:"cover", display:"block" }} />
            </div>
            <div style={{ ...card(), textAlign:"center" }}>
              <div style={{ fontSize:40 }}>{analysis.emoji}</div>
              <div style={{ fontSize:28, fontWeight:800, color:etatColor }}>{analysis.score_visuel}/100</div>
              <div style={{ fontSize:13, color:etatColor, textTransform:"capitalize", marginBottom:6 }}>{analysis.etat_general}</div>
              <div style={{ fontSize:12, color:"#81c784", fontStyle:"italic" }}>"{analysis.resume}"</div>
            </div>
            <ConfianceDiagnostic analysis={analysis} />
            {analysis.problemes?.length > 0 && (
              <div style={card()}>
                <div style={cardTitle}><span>{t("Problèmes détectés")}</span></div>
                {analysis.problemes.map(prob => {
                  const c = SEV_COLORS[prob.severite] || SEV_COLORS.moyenne;
                  return (
                    <div key={prob.id} style={{ background:c.bg, border:`1px solid ${c.border}`, borderRadius:10, padding:"10px 12px", marginBottom:6 }}>
                      <div style={{ fontWeight:700, fontSize:12, color:c.text, marginBottom:4 }}>{prob.nom} <span style={{ color:"#ef9a9a" }}>{t("({impact_score} pts)", { impact_score: prob.impact_score })}</span></div>
                      <div style={{ fontSize:11, color:"#81c784" }}>{prob.description}</div>
                    </div>
                  );
                })}
              </div>
            )}
            <button onClick={() => setSelected(null)} style={{ ...btn.ghost, marginBottom:24 }}>{t("← Retour historique")}</button>
          </div>
        </div>
      );
    }

    return (
      <div>
        <div style={{ padding:"48px 20px 16px" }}>
          <div style={{ display:"flex", alignItems:"center", gap:10 }}>
            <img src="/mg360-mascot-transparent.png" alt="MG360" style={{ width:40, height:40, objectFit:"contain" }} />
            <div>
              <div style={{ fontSize:20, fontWeight:800, color:"#F1F8F2" }}>{t("Historique")}</div>
              <div style={{ fontSize:12, color:"#66BB6A", marginTop:2 }}>{tn("{n} diagnostic enregistré", "{n} diagnostics enregistrés", diagnostics.length)}</div>
            </div>
          </div>
        </div>
        <div style={scroll}>
          {histoLoading ? (
            <div style={{ textAlign:"center", padding:40, color:"#81c784" }}>{t("Chargement...")}</div>
          ) : allDiags.length === 0 ? (
              <div style={{ ...card(), textAlign:"center", padding:24 }}>
                <div style={{ fontSize:40, marginBottom:12 }}>📷</div>
                <div style={{ fontSize:14, color:"#81c784" }}>{t("Aucun diagnostic encore")}</div>
              </div>
            ) : allDiags.map(d => {
              const etatColor = ETAT_COLORS[d.analysis.etat_general] || "#a5d6a7";
              return (
                <div key={d.id} onClick={() => setSelected(d)} style={{ ...card(), cursor:"pointer", display:"flex", alignItems:"center", gap:14, padding:14 }}>
                  <img src={d.imageUrl} alt={t("gazon")} style={{ width:64, height:64, borderRadius:12, objectFit:"cover", flexShrink:0 }} />
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:13, fontWeight:700, marginBottom:2 }}>
                      {d.analysis.emoji} <span style={{ textTransform:"capitalize" }}>{d.analysis.etat_general}</span>
                    </div>
                    <div style={{ fontSize:11, color:"#81c784", marginBottom:4 }}>
                      {new Date(d.date).toLocaleDateString(localeActive(), { day:"numeric", month:"long", year:"numeric" })}
                    </div>
                    {d.analysis.problemes?.length > 0 && (
                      <div style={{ fontSize:10, color:"#ef9a9a" }}>{tn("⚠️ {n} problème", "⚠️ {n} problèmes", d.analysis.problemes.length)}
                      </div>
                    )}
                  </div>
                  <div style={{ textAlign:"center", flexShrink:0 }}>
                    <div style={{ fontSize:22, fontWeight:800, color:etatColor }}>{d.analysis.score_visuel}</div>
                    <div style={{ fontSize:10, color:"#81c784" }}>/100</div>
                  </div>
                </div>
              );
            })}
          <button onClick={reset} style={{ ...btn.ghost, marginBottom:24 }}>{t("← Retour accueil")}</button>
        </div>
      </div>
    );
  }

  return null;
}
