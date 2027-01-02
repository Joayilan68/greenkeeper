// src/pages/Parcours.jsx
// ─────────────────────────────────────────────────────────────────────────────
// ÉCRAN D'ENTRÉE DU PARCOURS (Création / Regarnissage) — états A + B
//   A : création (type + infos pré-remplies du profil + date souhaitée)
//   B : verdict de fenêtre (canSow) dans UN pop-up atomique
//       → feu_vert : Confirmer le démarrage
//       → avertissement : Lancer quand même (laissez-passer) / Annuler
//       → bloque : Me prévenir à la prochaine fenêtre (en_attente_fenetre) / Annuler
// Rien n'est écrit en base tant que l'utilisateur n'a pas confirmé dans le pop-up.
// Le suivi d'un parcours actif (états C+D) sera ajouté ensuite.
// ─────────────────────────────────────────────────────────────────────────────
import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useProfile } from "../lib/useProfile";
import { useParcours } from "../lib/useParcours";
import { calcSemences, GAZON_LABELS, solMesure, TYPES_GAZON } from "../lib/lawn";
import { zoneClimatique, zoneEcrite } from "../lib/planEntretien";
import { useWeather } from "../lib/WeatherContext";
import { useGreenPoints } from "../lib/useGreenPoints";
import { appShell, btn } from "../lib/styles";
import ProposerNotifications from "../components/ProposerNotifications";
import NoteJardin from "../components/NoteJardin";
import { aTraduire, jourMois, t, T } from "../lib/langue";

// Température du sol mesurée aujourd'hui par le capteur du jardin : elle passe avant l'estimation saisonnière (base)
const solDuJour = (weather) => {
  const mesure = solMesure(weather?.sol)?.temperature;
  return typeof mesure === "number" ? { soilTemp: mesure, soilTempSource: "reel" } : { soilTempSource: "estime" };
};

// Explication du verdict de la fenêtre de semis (canSow, api/parcoursEngine.cjs : motif, saison, date, sol)
const jourDeFenetre = ([mois, jour]) => jourMois(new Date(2000, mois - 1, jour));
function raisonDuVerdict({ motif, saison, date, sol, estime }, profile) {
  if (motif === "date_invalide") return t("Date de semis invalide.");
  const automne = saison === "automne", z = { zone: zoneEcrite(profile).nom };
  if (motif === "hors_saison") return t("Ce n'est pas encore la bonne période pour semer dans votre zone ({zone}). Semer maintenant exposerait le jeune gazon à des conditions défavorables.", z);
  const phrases = [];
  if (motif === "bientot") {
    const vars = { ...z, date: jourDeFenetre(date) };
    phrases.push(automne
      ? t("Le semis est possible, mais la fenêtre d'automne de votre zone ({zone}) devient vraiment optimale à partir du {date}. Patienter quelques jours donnerait de meilleurs résultats.", vars)
      : t("Le semis est possible, mais la fenêtre de printemps de votre zone ({zone}) devient vraiment optimale à partir du {date}. Patienter quelques jours donnerait de meilleurs résultats.", vars));
    if (sol) phrases.push(sol.sens === "froid" ? t("De plus, votre sol est encore trop froid ({temperature}°C).", sol) : t("De plus, votre sol est trop chaud ({temperature}°C).", sol));
  } else if (motif === "sol") phrases.push(sol.sens === "froid"
    ? t("La saison est favorable, mais votre sol est encore trop froid ({temperature}°C, idéal {min}-{max}°C). Attendez quelques jours qu'il se stabilise pour de meilleurs résultats.", sol)
    : t("La saison est favorable, mais votre sol est trop chaud ({temperature}°C, idéal {min}-{max}°C). Attendez quelques jours qu'il se stabilise pour de meilleurs résultats.", sol));
  else phrases.push(automne
    ? t("Nous sommes en pleine fenêtre d'automne pour votre zone ({zone}) : c'est le moment idéal pour semer.", z)
    : t("Nous sommes en pleine fenêtre de printemps pour votre zone ({zone}) : c'est le moment idéal pour semer.", z));
  if (estime) phrases.push(t("(analyse basée sur les moyennes saisonnières de votre zone ; avec Premium et un capteur de sol connecté, elle suit la température mesurée dans votre jardin)"));
  return phrases.join(" ");
}

const VERT = "#43a047";

export default function Parcours() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { profile } = useProfile();
  const { weather } = useWeather();
  const { parcours, aUnParcoursActif, analyserFenetre, analyserPhase, creerParcours, demarrerParcours, validerJalon, loading, reload } = useParcours();

  // Type initial depuis l'URL (?type=creation|regarnissage) posé par les boutons de Mon Gazon
  const typeInitial = params.get("type") === "regarnissage" ? "regarnissage" : "creation";

  const [type, setType]           = useState(typeInitial);
  const [surface, setSurface]     = useState(profile?.surface || "");
  const [typeGazon, setTypeGazon] = useState(profile?.pelouse || profile?.gazons?.[0] || "");
  const [quand, setQuand]         = useState("asap");      // "asap" | "date"
  const [dateChoisie, setDate]    = useState("");
  const [busy, setBusy]           = useState(false);
  const [popup, setPopup]         = useState(null);        // { verdict, remplacement? } | null
  const [erreur, setErreur]       = useState(null);

  useEffect(() => {
    if (profile?.surface && !surface) setSurface(profile.surface);
    if (!typeGazon && (profile?.pelouse || profile?.gazons?.[0])) {
      setTypeGazon(profile.pelouse || profile.gazons[0]);
    }
  }, [profile]); // eslint-disable-line

  const dateSemis = quand === "date" && dateChoisie ? dateChoisie : new Date().toISOString().slice(0, 10);

  // ── Étape 1 : analyser la fenêtre puis ouvrir le pop-up ────────────────────
  const lancerAnalyse = async () => {
    setErreur(null);
    setBusy(true);
    try {
      const verdict = await analyserFenetre({
        zoneKey: zoneClimatique(profile), alt: profile?.alt,
        ...(quand === "asap" ? solDuJour(weather) : { soilTempSource: "estime" }), // sinon estimation saisonnière
        dateSemis,
      });
      setPopup({ verdict, remplacement: aUnParcoursActif });
    } catch (e) {
      setErreur(e.message || t("Analyse impossible. Réessayez."));
    } finally {
      setBusy(false);
    }
  };

  // ── Étape 2 : confirmer (dans le pop-up) → écrit en base ───────────────────
  const confirmer = async (statut) => {
    setBusy(true);
    setErreur(null);
    try {
      await creerParcours({
        type,
        surface_m2: surface ? Number(surface) : null,
        type_gazon: typeGazon || null,
        date_prevue: quand === "date" && dateChoisie ? dateChoisie : null,
        date_semis: statut === "actif" ? dateSemis : null,
        statut,
      });
      setPopup(null);
      navigate("/my-lawn"); // retour à Mon Gazon ; le suivi (C+D) s'affichera ensuite
    } catch (e) {
      setErreur(e.message || t("Impossible de créer le parcours."));
    } finally {
      setBusy(false);
    }
  };

  // ── AIGUILLAGE selon l'état du parcours ────────────────────────────────────
  // Parcours actif → écran de suivi C+D (phase, action, timeline, jalons).
  if (parcours && parcours.statut === "actif") {
    return (
      <SuiviParcours
        parcours={parcours}
        analyserPhase={analyserPhase}
        validerJalon={validerJalon}
        onRetour={() => navigate("/my-lawn")}
      />
    );
  }

  // Parcours en attente → écran dédié (bouton Démarrer si fenêtre ouverte, sinon surveillance)
  if (parcours && parcours.statut === "en_attente_fenetre") {
    return (
      <EnAttenteParcours
        parcours={parcours}
        profile={profile}
        analyserFenetre={analyserFenetre}
        demarrerParcours={demarrerParcours}
        onRetour={() => navigate("/my-lawn")}
        onReload={reload}
      />
    );
  }

  // Aucun parcours actif → écran de création (états A + B ci-dessous)
  return (
    <div style={{ ...appShell, fontFamily: "'Nunito','Segoe UI',sans-serif", paddingBottom: 100 }}>
      <div style={{ padding: "48px 20px 16px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 28 }}>{type === "creation" ? "🌱" : "🌾"}</span>
          <div>
            <div style={{ fontSize: 20, fontWeight: 800, color: "#F1F8F2" }}>
              {type === "creation" ? t("Lancer un semis") : t("Lancer un regarnissage")}
            </div>
            <div style={{ fontSize: 12, color: "#66BB6A", marginTop: 2 }}>
              {type === "creation" ? t("Créer une nouvelle pelouse (~60 jours)") : t("Densifier une pelouse existante (~60 jours)")}
            </div>
          </div>
        </div>
      </div>

      <div style={{ padding: "0 16px" }}>
        {/* Choix du type */}
        <div style={{ display: "flex", gap: 10, marginBottom: 16 }}>
          {[["creation", t("🌱 Création")], ["regarnissage", t("🌾 Regarnissage")]].map(([v, lab]) => (
            <button key={v} onClick={() => setType(v)}
              style={{
                flex: 1, padding: "14px 8px", borderRadius: 14, cursor: "pointer", fontWeight: 700, fontSize: 14,
                fontFamily: "inherit",
                background: type === v ? "rgba(76,175,80,0.25)" : "rgba(255,255,255,0.05)",
                border: `1px solid ${type === v ? VERT : "rgba(255,255,255,0.1)"}`,
                color: "#e8f5e9",
              }}>
              {lab}
            </button>
          ))}
        </div>

        {/* Infos pré-remplies du profil */}
        <div style={{ background: "rgba(255,255,255,0.06)", borderRadius: 20, border: "1px solid rgba(165,214,167,0.15)", padding: 18, marginBottom: 16 }}>
          <div style={{ fontSize: 13, color: "#81c784", marginBottom: 14, fontWeight: 700 }}>
            {t("Vos informations (modifiables)")}
          </div>

          <label style={{ display: "block", fontSize: 12, color: "#a5d6a7", marginBottom: 6 }}>{t("Surface (m²)")}</label>
          <input type="number" min={1} value={surface} onChange={e => setSurface(e.target.value)}
            placeholder={t("Ex : 120")}
            style={{ width: "100%", boxSizing: "border-box", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(165,214,167,0.3)", borderRadius: 12, padding: "12px 14px", color: "#e8f5e9", fontSize: 15, fontWeight: 600, outline: "none", fontFamily: "inherit", marginBottom: 14 }} />

          <label style={{ display: "block", fontSize: 12, color: "#a5d6a7", marginBottom: 6 }}>{t("Type de gazon souhaité")}</label>
          <select value={typeGazon} onChange={e => setTypeGazon(e.target.value)}
            style={{ width: "100%", boxSizing: "border-box", background: "#1d4a2c", colorScheme: "dark", border: "1px solid rgba(165,214,167,0.3)", borderRadius: 12, padding: "12px 14px", color: "#e8f5e9", fontSize: 15, fontWeight: 600, outline: "none", fontFamily: "inherit", marginBottom: 14, cursor: "pointer" }}>
            {[...new Set([typeGazon || "inconnu", ...TYPES_GAZON])].map(v => <option key={v} value={v}>{t(GAZON_LABELS[v] || v)}</option>)}
          </select>

          <label style={{ display: "block", fontSize: 12, color: "#a5d6a7", marginBottom: 6 }}>{t("Quand souhaitez-vous semer ?")}</label>
          <div style={{ display: "flex", gap: 8, marginBottom: quand === "date" ? 12 : 0 }}>
            {[["asap", t("Dès que possible")], ["date", t("À une date précise")]].map(([v, lab]) => (
              <button key={v} onClick={() => setQuand(v)}
                style={{
                  flex: 1, padding: "10px 8px", borderRadius: 10, cursor: "pointer", fontWeight: 600, fontSize: 12,
                  fontFamily: "inherit",
                  background: quand === v ? "rgba(76,175,80,0.2)" : "rgba(255,255,255,0.05)",
                  border: `1px solid ${quand === v ? VERT : "rgba(255,255,255,0.1)"}`,
                  color: "#e8f5e9",
                }}>
                {lab}
              </button>
            ))}
          </div>
          {quand === "date" && (
            <input type="date" value={dateChoisie} onChange={e => setDate(e.target.value)}
              min={new Date().toISOString().slice(0, 10)}
              style={{ width: "100%", boxSizing: "border-box", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(165,214,167,0.3)", borderRadius: 12, padding: "12px 14px", color: "#e8f5e9", fontSize: 15, fontWeight: 600, outline: "none", fontFamily: "inherit" }} />
          )}
        </div>

        {/* Commune du jardin : sa zone décide de la fenêtre de semis */}
        {(!profile?.lat || !profile?.lon) && (
          <button onClick={() => navigate("/parametres#commune")} style={{ display: "block", width: "100%", textAlign: "left", fontFamily: "inherit", cursor: "pointer", background: "rgba(255,193,7,0.12)", border: "1px solid rgba(255,193,7,0.35)", borderRadius: 12, padding: "12px 14px", marginBottom: 16, fontSize: 12, lineHeight: 1.5, color: "#ffe082" }}>
            {t("📍 Choisis la commune de ton jardin : la fenêtre de semis dépend de sa zone climatique. →")}
          </button>
        )}
        <NoteJardin lieu={profile} />

        {erreur && (
          <div style={{ background: "rgba(198,40,40,0.15)", border: "1px solid rgba(198,40,40,0.4)", borderRadius: 12, padding: "12px 14px", marginBottom: 16, fontSize: 13, color: "#ef9a9a" }}>
            {erreur}
          </div>
        )}

        {/* Bouton principal */}
        <button onClick={lancerAnalyse} disabled={busy || loading}
          style={{ ...btn.primary, width: "100%", opacity: (busy || loading) ? 0.6 : 1 }}>
          {busy ? t("Analyse en cours…") : t("Vérifier ma fenêtre de semis")}
        </button>

        <button onClick={() => navigate("/my-lawn")}
          style={{ marginTop: 12, width: "100%", background: "none", border: "none", color: "#4a7c5c", fontSize: 12, cursor: "pointer", fontFamily: "inherit" }}>
          {t("Annuler")}
        </button>
      </div>

      {/* ── POP-UP ATOMIQUE (verdict + confirmation) ─────────────────────────── */}
      {popup && (
        <PopupVerdict
          popup={popup}
          profile={profile}
          type={type}
          busy={busy}
          onClose={() => setPopup(null)}
          onConfirmer={confirmer}
        />
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Pop-up unique : affiche le verdict et les boutons adaptés.
// ─────────────────────────────────────────────────────────────────────────────
function PopupVerdict({ popup, profile, type, busy, onClose, onConfirmer }) {
  const { verdict, remplacement } = popup;
  const v = verdict.verdict; // "feu_vert" | "avertissement" | "bloque"

  const couleur = v === "feu_vert" ? VERT : v === "avertissement" ? "#f9a825" : "#c62828";
  const titre = v === "feu_vert" ? t("✅ C'est le moment")
    : v === "avertissement" ? t("⚠️ Fenêtre non optimale")
    : t("🔴 Semis déconseillé maintenant");

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", display: "flex", alignItems: "flex-end", justifyContent: "center", zIndex: 1000 }}
         onClick={onClose}>
      <div onClick={e => e.stopPropagation()}
        style={{ width: "100%", maxWidth: 480, background: "#14241a", borderRadius: "24px 24px 0 0", border: "1px solid rgba(165,214,167,0.2)", padding: 22, boxSizing: "border-box" }}>

        <div style={{ width: 40, height: 4, background: "rgba(255,255,255,0.2)", borderRadius: 2, margin: "0 auto 18px" }} />

        <div style={{ fontSize: 18, fontWeight: 800, color: couleur, marginBottom: 8 }}>{titre}</div>

        {/* Avertissement de remplacement (si un parcours est déjà actif) */}
        {remplacement && (
          <div style={{ background: "rgba(255,193,7,0.12)", border: "1px solid rgba(255,193,7,0.35)", borderRadius: 12, padding: "12px 14px", marginBottom: 14, fontSize: 12.5, color: "#ffe082" }}>
            {t("⚠️ Un programme est déjà en cours. Le démarrer maintenant l'archivera : vous perdrez la progression du programme actuel.")}
          </div>
        )}

        <div style={{ fontSize: 14, color: "#d7ebd9", lineHeight: 1.5, marginBottom: verdict.motif === "hors_saison" ? 10 : 18 }}>
          {raisonDuVerdict(verdict, profile)}
        </div>

        {verdict.motif === "hors_saison" && (
          <div style={{ fontSize: 13, color: "#a5d6a7", marginBottom: 18 }}>
            {verdict.saison === "automne"
              ? t("🗓️ Prochaine fenêtre favorable : la fenêtre d'automne (à partir du {date}).", { date: jourDeFenetre(verdict.date) })
              : t("🗓️ Prochaine fenêtre favorable : la fenêtre de printemps (à partir du {date}).", { date: jourDeFenetre(verdict.date) })}
          </div>
        )}

        {/* Boutons adaptés au verdict */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {v === "feu_vert" && (
            <button onClick={() => onConfirmer("actif")} disabled={busy}
              style={{ ...btn.primary, width: "100%", opacity: busy ? 0.6 : 1 }}>
              {busy ? t("Création…") : type === "creation" ? t("Démarrer ma création") : t("Démarrer mon regarnissage")}
            </button>
          )}

          {v === "avertissement" && (
            <button onClick={() => onConfirmer("actif")} disabled={busy}
              style={{ width: "100%", padding: "14px", borderRadius: 14, border: "none", cursor: "pointer", fontWeight: 700, fontSize: 15, fontFamily: "inherit", background: "#f9a825", color: "#1a1a1a", opacity: busy ? 0.6 : 1 }}>
              {busy ? t("Création…") : t("Lancer quand même")}
            </button>
          )}

          {v === "bloque" && (
            <button onClick={() => onConfirmer("en_attente_fenetre")} disabled={busy}
              style={{ width: "100%", padding: "14px", borderRadius: 14, border: `1px solid ${VERT}`, cursor: "pointer", fontWeight: 700, fontSize: 14, fontFamily: "inherit", background: "rgba(76,175,80,0.15)", color: "#a5d6a7", opacity: busy ? 0.6 : 1 }}>
              {busy ? t("Enregistrement…") : t("Me prévenir dès que c'est le moment")}
            </button>
          )}

          <button onClick={onClose} disabled={busy}
            style={{ ...btn.ghost, width: "100%", fontSize: 13 }}>
            {t("Annuler")}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// EN ATTENTE — parcours en_attente_fenetre : bouton Démarrer si fenêtre ouverte,
// sinon message de surveillance.
// ─────────────────────────────────────────────────────────────────────────────
function EnAttenteParcours({ parcours, profile, analyserFenetre, demarrerParcours, onRetour, onReload }) {
  const { weather } = useWeather();
  const [verdict, setVerdict] = useState(null);
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState(null);

  useEffect(() => {
    let annule = false;
    (async () => {
      try {
        const v = await analyserFenetre({
          zoneKey: zoneClimatique(profile), alt: profile?.alt,
          ...solDuJour(weather),
          dateSemis: new Date().toISOString().slice(0, 10),
        });
        if (!annule) setVerdict(v);
      } catch (e) { if (!annule) setErreur(e.message); }
    })();
    return () => { annule = true; };
  }, []); // eslint-disable-line

  const fenetreOuverte = verdict && (verdict.verdict === "feu_vert" || verdict.verdict === "avertissement");
  const regarnissage = parcours.type === "regarnissage";

  const demarrer = async () => {
    setBusy(true); setErreur(null);
    try { await demarrerParcours(); }
    catch (e) { setErreur(e.message || t("Impossible de démarrer.")); }
    finally { setBusy(false); }
  };

  return (
    <div style={{ ...appShell, fontFamily: "'Nunito','Segoe UI',sans-serif", paddingBottom: 100 }}>
      <div style={{ padding: "48px 20px 16px" }}>
        <div style={{ fontSize: 20, fontWeight: 800, color: "#F1F8F2" }}>{regarnissage ? t("Mon projet de regarnissage") : t("Mon projet de semis")}</div>
      </div>
      <div style={{ padding: "0 16px" }}>
        {!verdict && !erreur && (
          <div style={{ textAlign: "center", color: "#81c784", padding: 24 }}>{t("Analyse de votre fenêtre…")}</div>
        )}

        {fenetreOuverte && (
          <div style={{ background: "linear-gradient(135deg,rgba(76,175,80,0.25),rgba(15,47,31,0.6))", border: "1px solid rgba(102,187,106,0.4)", borderRadius: 20, padding: 20, marginBottom: 16 }}>
            <div style={{ fontSize: 18, fontWeight: 800, color: "#a5d6a7", marginBottom: 8 }}>{t("🌱 C'est le moment !")}</div>
            <div style={{ fontSize: 14, color: "#d7ebd9", lineHeight: 1.5, marginBottom: 16 }}>
              {regarnissage
                ? t("La fenêtre de regarnissage est ouverte dans votre zone. Quand vous avez semé, démarrez votre parcours pour suivre les 6 phases jour par jour.")
                : t("La fenêtre de semis est ouverte dans votre zone. Quand vous avez semé, démarrez votre parcours pour suivre les 6 phases jour par jour.")}
            </div>
            <button onClick={demarrer} disabled={busy}
              style={{ ...btn.primary, width: "100%", opacity: busy ? 0.6 : 1 }}>
              {busy ? t("Démarrage…") : t("Démarrer mon parcours")}
            </button>
          </div>
        )}

        {verdict && !fenetreOuverte && (
          <ProposerNotifications titre={t("Sois prévenu dès que la fenêtre s'ouvre")}
            texte={t("Active les notifications : Bob te prévient le jour où les conditions de semis sont réunies dans ta zone.")} />
        )}

        {verdict && !fenetreOuverte && (
          <div style={{ background: "rgba(255,193,7,0.12)", border: "1px solid rgba(255,193,7,0.35)", borderRadius: 20, padding: 20, marginBottom: 16 }}>
            <div style={{ fontSize: 16, fontWeight: 800, color: "#ffe082", marginBottom: 8 }}>{t("⏳ On surveille votre fenêtre")}</div>
            <div style={{ fontSize: 14, color: "#d7ebd9", lineHeight: 1.5 }}>
              {raisonDuVerdict(verdict, profile)}
            </div>
            {verdict.motif === "hors_saison" && (
              <div style={{ fontSize: 13, color: "#a5d6a7", marginTop: 10 }}>
                {verdict.saison === "automne"
                  ? t("🗓️ la fenêtre d'automne (à partir du {date}). Vous serez prévenu dès l'ouverture.", { date: jourDeFenetre(verdict.date) })
                  : t("🗓️ la fenêtre de printemps (à partir du {date}). Vous serez prévenu dès l'ouverture.", { date: jourDeFenetre(verdict.date) })}
              </div>
            )}
          </div>
        )}

        {erreur && (
          <div style={{ background: "rgba(198,40,40,0.15)", border: "1px solid rgba(198,40,40,0.4)", borderRadius: 12, padding: "12px 14px", marginBottom: 16, fontSize: 13, color: "#ef9a9a" }}>{erreur}</div>
        )}

        <button onClick={onRetour}
          style={{ marginTop: 8, width: "100%", background: "none", border: "none", color: "#4a7c5c", fontSize: 12, cursor: "pointer", fontFamily: "inherit" }}>
          {t("Retour")}
        </button>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// SUIVI (C+D) — parcours actif : phase du jour, action, arrosage, timeline 6
// phases, blocages, et validation des jalons ponctuels.
// ─────────────────────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────
// GUIDE DE PRÉPARATION DU SOL (13 étapes) — source : plan agronomique Mongazon360
// Affiché en modal depuis l'écran de suivi du parcours (bouton permanent).
// ─────────────────────────────────────────────────────────────────────────────
const GUIDE_PREPA = {
  creation: [
  { n: 1, action: aTraduire("Nettoyer la parcelle"), methode: aTraduire("Retirer ancien gazon si nécessaire, pierres, racines, débris et adventices."), vigilance: aTraduire("Éliminer correctement les adventices avant le travail du sol.") },
  { n: 2, action: aTraduire("Décompacter le sol"), methode: aTraduire("Travailler environ 15 à 20 cm de profondeur pour favoriser enracinement et infiltration."), vigilance: aTraduire("Aller plus profond uniquement si le sol est très compacté.") },
  { n: 3, action: aTraduire("Corriger / amender si nécessaire"), methode: aTraduire("Adapter la structure et la fertilité selon le type de sol."), vigilance: aTraduire("Faire les grosses corrections avant le nivellement.") },
  { n: 4, action: aTraduire("Nivellement grossier"), methode: aTraduire("Supprimer bosses et creux et prévoir une pente évitant les stagnations d'eau."), vigilance: aTraduire("Ne pas laisser de cuvettes.") },
  { n: 5, action: aTraduire("Laisser stabiliser / faux-semis"), methode: aTraduire("Laisser le sol se stabiliser après un travail important. Un faux-semis permet de faire lever puis éliminer des adventices."), vigilance: aTraduire("Utile sur terrain fortement remanié.") },
  { n: 6, action: aTraduire("Préparer le lit de semences"), methode: aTraduire("Affiner superficiellement les 2 à 4 premiers cm au râteau."), vigilance: aTraduire("Obtenir une terre fine sans grosses mottes.") },
  { n: 7, action: aTraduire("Nivellement fin"), methode: aTraduire("Finaliser la planéité au râteau."), vigilance: aTraduire("Conserver les pentes d'évacuation prévues.") },
  { n: 8, action: aTraduire("Raffermir le sol"), methode: aTraduire("Passer légèrement le rouleau."), vigilance: aTraduire("Le sol doit être ferme sans être compacté.") },
  { n: 9, action: aTraduire("Griffer la surface"), methode: aTraduire("Griffer très légèrement si la surface est devenue trop lisse."), vigilance: aTraduire("Ne pas retravailler profondément.") },
  { n: 10, action: aTraduire("Semer"), methode: aTraduire("Semer à la dose recommandée, idéalement en deux passages croisés."), vigilance: aTraduire("Répartir les graines de manière homogène.") },
  { n: 11, action: aTraduire("Recouvrir légèrement"), methode: aTraduire("Incorporer très légèrement les graines, environ 0,5 cm, éventuellement jusqu'à 1 cm."), vigilance: aTraduire("Ne pas enfouir profondément les graines.") },
  { n: 12, action: aTraduire("Rouler après semis"), methode: aTraduire("Passage léger du rouleau pour améliorer le contact graine/sol."), vigilance: aTraduire("Éviter un compactage excessif.") },
  { n: 13, action: aTraduire("Arrosage de germination"), methode: aTraduire("Arroser immédiatement en pluie fine puis maintenir la surface humide pendant la germination."), vigilance: aTraduire("Éviter dessèchement, ruissellement et excès d'eau.") },
  ],
  regarnissage: [
  { n: 1, action: aTraduire("Tondre court"), methode: aTraduire("Tondre généralement autour de 2,5 à 4 cm sans scalper."), vigilance: aTraduire("Adapter à la hauteur du gazon existant.") },
  { n: 2, action: aTraduire("Ramasser les déchets"), methode: aTraduire("Retirer soigneusement les résidus de tonte."), vigilance: aTraduire("Libérer l'accès à la surface du sol.") },
  { n: 3, action: aTraduire("Scarifier / verticuter"), methode: aTraduire("Ouvrir le couvert, retirer une partie du feutre et créer des passages vers le sol."), vigilance: aTraduire("Des passages croisés sont utiles pour un regarnissage important.") },
  { n: 4, action: aTraduire("Ramasser le feutre"), methode: aTraduire("Évacuer intégralement les débris issus de la scarification."), vigilance: aTraduire("La graine doit pouvoir atteindre le sol.") },
  { n: 5, action: aTraduire("Aérer si nécessaire"), methode: aTraduire("Décompacter un sol tassé ; l'aération à carottes est particulièrement efficace."), vigilance: aTraduire("Non systématique si le sol n'est pas compacté.") },
  { n: 6, action: aTraduire("Corriger la surface"), methode: aTraduire("Combler les petits creux et irrégularités avec un apport adapté."), vigilance: aTraduire("Ne pas recouvrir excessivement le gazon existant.") },
  { n: 7, action: aTraduire("Terreautage léger éventuel"), methode: aTraduire("Appliquer un top-dressing fin si nécessaire."), vigilance: aTraduire("Ne jamais ensevelir le gazon existant.") },
  { n: 8, action: aTraduire("Semer"), methode: aTraduire("Semer les graines de regarnissage, idéalement en deux passages croisés."), vigilance: aTraduire("Respecter la dose adaptée au mélange utilisé.") },
  { n: 9, action: aTraduire("Mettre les graines au contact du sol"), methode: aTraduire("Léger râteau, balai à gazon ou matériel adapté pour faire descendre les graines entre les brins."), vigilance: aTraduire("Éviter que les graines restent suspendues dans le feuillage.") },
  { n: 10, action: aTraduire("Rouler légèrement"), methode: aTraduire("Améliorer le contact graine/sol."), vigilance: aTraduire("Passage léger uniquement.") },
  { n: 11, action: aTraduire("Arroser"), methode: aTraduire("Arroser en pluie fine et maintenir la surface régulièrement humide pendant la germination."), vigilance: aTraduire("Éviter dessèchement, ruissellement et excès d'eau.") },
  { n: 12, action: aTraduire("Limiter le piétinement"), methode: aTraduire("Protéger les jeunes graminées pendant leur implantation."), vigilance: aTraduire("Attendre un enracinement suffisant avant usage normal.") },
  { n: 13, action: aTraduire("Première tonte"), methode: aTraduire("Tondre avec une lame affûtée lorsque les nouvelles pousses sont suffisamment développées."), vigilance: aTraduire("Ne pas retirer plus d'environ 1/3 de la hauteur.") },
  ],
};

const PHASES_LABELS = [
  { n: 0, nom: aTraduire("Fenêtre") },
  { n: 1, nom: aTraduire("Préparation") },
  { n: 2, nom: aTraduire("Semis") },
  { n: 3, nom: aTraduire("Germination") },
  { n: 4, nom: aTraduire("Levée") },
  { n: 5, nom: aTraduire("Consolidation") },
];

// Jalons ponctuels (miroir de parcoursEngine.JALONS, côté front pour l'affichage)
const JALONS_FRONT = [
  { cle: "sol_prepare",    phaseMin: 1, label: aTraduire("Sol préparé"),                  icon: "🪓" },
  { cle: "seme",           phaseMin: 2, label: aTraduire("Semé"),                         icon: "🌱" },
  { cle: "premiere_tonte", phaseMin: 4, label: aTraduire("Première tonte effectuée"),      icon: "✂️" },
  { cle: "engrais_demarr", phaseMin: 5, label: aTraduire("Engrais de démarrage appliqué"), icon: "🧪" },
];

function SuiviParcours({ parcours, analyserPhase, validerJalon, onRetour }) {
  const { gagnerPoints } = useGreenPoints();
  const { profile } = useProfile();
  // Surface indiquée au lancement du parcours (une partie de la pelouse, souvent), sinon celle du profil
  const semences = calcSemences(parcours.surface_m2 || profile?.surface, parcours.type); // { ok, minTxt, maxTxt, doseGm } ou { ok:false }
  const [etat, setEtat] = useState(null);   // { phase, nom, jour, action, arrosage, blocages, termine }
  const [busy, setBusy] = useState(false);
  const [erreur, setErreur] = useState(null);
  const [showGuide, setShowGuide] = useState(false); // modal guide de préparation
  const [showCalcul, setShowCalcul] = useState(false); // explication du calcul de semences
  const [jalons, setJalons] = useState(() => {
    const ev = parcours.etapes_validees;
    return (ev && typeof ev === "object" && !Array.isArray(ev) && ev.jalons) ? ev.jalons : {};
  });

  // Clé GreenPoints pour un jalon donné (valeurs différenciées création/regarnissage).
  // Le plafond/cooldown du système GreenPoints gère l'anti-farming (pas de double compte).
  const cleGreenPoints = (cleJalon) => {
    const estRegarn = parcours.type === "regarnissage";
    switch (cleJalon) {
      case "sol_prepare":    return estRegarn ? "sol_prepare_regarn" : "sol_prepare_creation";
      case "seme":           return estRegarn ? "seme_regarn"        : "seme_creation";
      case "premiere_tonte": return "tonte";    // barème existant
      case "engrais_demarr": return "engrais";  // barème existant
      default:               return null;
    }
  };

  useEffect(() => {
    let annule = false;
    (async () => {
      try {
        const s = await analyserPhase({ type: parcours.type, dateSemis: parcours.date_semis });
        if (!annule) setEtat(s);
      } catch (e) { if (!annule) setErreur(e.message); }
    })();
    return () => { annule = true; };
  }, []); // eslint-disable-line

  const toggleJalon = async (cle) => {
    setBusy(true); setErreur(null);
    const etaitCoche = !!jalons[cle]; // état AVANT le toggle
    try {
      const updated = await validerJalon(cle);
      const ev = updated?.etapes_validees;
      setJalons((ev && ev.jalons) ? ev.jalons : {});
      // Attribution de points UNIQUEMENT à la coche (pas à la décoche).
      // Le plafond/cooldown GreenPoints empêche le farming (coche/décoche répétés).
      if (!etaitCoche) {
        const gpKey = cleGreenPoints(cle);
        if (gpKey) gagnerPoints(gpKey);
      }
    } catch (e) { setErreur(e.message); }
    finally { setBusy(false); }
  };

  const phaseCourante = etat?.phase ?? parcours.phase_courante ?? 0;

  return (
    <div style={{ ...appShell, fontFamily: "'Nunito','Segoe UI',sans-serif", paddingBottom: 100 }}>
      <div style={{ padding: "48px 20px 16px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 28 }}>{parcours.type === "creation" ? "🌱" : "🌾"}</span>
          <div>
            <div style={{ fontSize: 20, fontWeight: 800, color: "#F1F8F2" }}>{parcours.type === "regarnissage" ? t("Mon regarnissage") : t("Mon semis")}</div>
            {etat && !etat.termine && (
              <div style={{ fontSize: 12, color: "#66BB6A", marginTop: 2 }}>
                {t("{nom} · Jour {jour}", { nom: t(etat.nom), jour: etat.jour })}
              </div>
            )}
          </div>
        </div>
      </div>

      <div style={{ padding: "0 16px" }}>
        {!etat && !erreur && (
          <div style={{ textAlign: "center", color: "#81c784", padding: 24 }}>{t("Chargement de votre parcours…")}</div>
        )}

        {/* ── Parcours terminé ── */}
        {etat?.termine && (
          <div style={{ background: "linear-gradient(135deg,rgba(76,175,80,0.25),rgba(15,47,31,0.6))", border: "1px solid rgba(102,187,106,0.4)", borderRadius: 20, padding: 24, textAlign: "center", marginBottom: 16 }}>
            <div style={{ fontSize: 36, marginBottom: 8 }}>🎉</div>
            <div style={{ fontSize: 18, fontWeight: 800, color: "#a5d6a7", marginBottom: 6 }}>{t("Parcours terminé !")}</div>
            <div style={{ fontSize: 14, color: "#d7ebd9", lineHeight: 1.5 }}>{t(etat.action)}</div>
          </div>
        )}

        {etat && !etat.termine && (
          <ProposerNotifications titre={t("Ne rate aucun arrosage de ton semis")}
            texte={t("Active les notifications : chaque jour, Bob te dit s'il faut arroser selon la météo, jusqu'à la levée.")} />
        )}

        {/* ── Timeline des 6 phases ── */}
        {etat && !etat.termine && (
          <div style={{ background: "rgba(255,255,255,0.05)", borderRadius: 20, border: "1px solid rgba(165,214,167,0.15)", padding: 18, marginBottom: 16 }}>
            <div style={{ fontSize: 12, color: "#81c784", fontWeight: 700, marginBottom: 14 }}>{t("Progression")}</div>
            <div style={{ display: "flex", justifyContent: "space-between", position: "relative" }}>
              {PHASES_LABELS.map((p) => {
                const passee = p.n < phaseCourante;
                const courante = p.n === phaseCourante;
                return (
                  <div key={p.n} style={{ display: "flex", flexDirection: "column", alignItems: "center", flex: 1, zIndex: 1 }}>
                    <div style={{
                      width: 26, height: 26, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: 12, fontWeight: 800, marginBottom: 6,
                      background: courante ? "#43a047" : passee ? "rgba(76,175,80,0.4)" : "rgba(255,255,255,0.08)",
                      border: courante ? "2px solid #a5d6a7" : "1px solid rgba(255,255,255,0.15)",
                      color: courante || passee ? "#fff" : "#4a7c5c",
                    }}>
                      {passee ? "✓" : p.n}
                    </div>
                    <div style={{ fontSize: 8.5, color: courante ? "#a5d6a7" : "#4a7c5c", textAlign: "center", lineHeight: 1.2 }}>{t(p.nom)}</div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── Action + arrosage du jour ── */}
        {etat && !etat.termine && (
          <div style={{ background: "linear-gradient(135deg,rgba(27,94,32,0.4),rgba(13,43,26,0.6))", border: "1px solid rgba(102,187,106,0.3)", borderRadius: 20, padding: 20, marginBottom: 16 }}>
            <div style={{ fontSize: 11, color: "#66BB6A", fontWeight: 700, letterSpacing: 1, marginBottom: 8 }}>{t("À FAIRE AUJOURD'HUI")}</div>
            <div style={{ fontSize: 15, fontWeight: 700, color: "#F1F8F2", lineHeight: 1.5, marginBottom: 12 }}>{t(etat.action)}</div>
            {etat.arrosage && (
              <div style={{ display: "flex", alignItems: "center", gap: 8, background: "rgba(100,181,246,0.1)", border: "1px solid rgba(100,181,246,0.25)", borderRadius: 12, padding: "10px 12px" }}>
                <span style={{ fontSize: 18 }}>💧</span>
                <span style={{ fontSize: 13, color: "#a5d6a7" }}>{t(etat.arrosage)}</span>
              </div>
            )}

            {/* Volume de semences (phase semis) */}
            {etat.phase === 2 && (
              <div style={{ marginTop: 12, background: "rgba(139,195,74,0.12)", border: "1px solid rgba(139,195,74,0.3)", borderRadius: 12, padding: "12px 14px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                  <span style={{ fontSize: 18 }}>🌾</span>
                  <span style={{ fontSize: 12, color: "#aed581", fontWeight: 700, letterSpacing: 0.5 }}>{t("QUANTITÉ DE SEMENCES")}</span>
                  {semences.ok && (
                    <button onClick={() => setShowCalcul((v) => !v)}
                      style={{ marginLeft: "auto", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(165,214,167,0.2)", borderRadius: "50%", width: 22, height: 22, color: "#a5d6a7", fontSize: 11, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0, flexShrink: 0 }}
                      title={t("Comment est calculée cette quantité ?")}>ℹ️</button>
                  )}
                </div>
                {semences.ok ? (
                  <>
                    <div style={{ fontSize: 15, fontWeight: 800, color: "#e8f5e9" }}>
                      {t("{min} à {max}", { min: semences.minTxt, max: semences.maxTxt })}
                    </div>
                    <div style={{ fontSize: 11, color: "#9ccc65", marginTop: 3 }}>
                      {t("Pour {surface} m² · {doseGm} g/m² (+10% marge bordures/reprises)", { surface: semences.surface, doseGm: semences.doseGm })}
                    </div>
                    {showCalcul && (
                      <div style={{ marginTop: 10, background: "rgba(0,0,0,0.2)", borderRadius: 8, padding: "10px 12px", fontSize: 11.5, color: "#c5e1a5", lineHeight: 1.55 }}>
                        <T texte={parcours.type === "regarnissage"
                          ? aTraduire("<0>Comment on calcule :</0> {surface} m² × {doseGm} g/m² (dose standard pour un regarnissage) = {minTxt}, puis +10 % pour les bordures, reprises et pertes → jusqu'à {maxTxt}. Chiffre indicatif : ajustez selon les recommandations de votre mélange de semences.")
                          : aTraduire("<0>Comment on calcule :</0> {surface} m² × {doseGm} g/m² (dose standard pour un semis de création) = {minTxt}, puis +10 % pour les bordures, reprises et pertes → jusqu'à {maxTxt}. Chiffre indicatif : ajustez selon les recommandations de votre mélange de semences.")}
                          vars={semences} balises={[<b style={{ color: "#e8f5e9" }} />]} />
                      </div>
                    )}
                  </>
                ) : (
                  <div style={{ fontSize: 12, color: "#c5e1a5" }}>
                    {t("Renseignez la surface de votre terrain dans votre profil pour obtenir la quantité indicative.")}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ── Blocages actifs ── */}
        {etat && !etat.termine && etat.blocages && etat.blocages.length > 0 && (
          <div style={{ background: "rgba(255,255,255,0.03)", borderRadius: 16, border: "1px solid rgba(255,255,255,0.08)", padding: 16, marginBottom: 16 }}>
            <div style={{ fontSize: 12, color: "#4a7c5c", fontWeight: 700, letterSpacing: 1, marginBottom: 10 }}>{t("PAS ENCORE LE MOMENT")}</div>
            {etat.blocages.map((b) => (
              <div key={b.nom} style={{ display: "flex", alignItems: "flex-start", gap: 10, marginBottom: 8, opacity: 0.85 }}>
                <span style={{ fontSize: 16, flexShrink: 0 }}>🔒</span>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: "#81c784" }}>{t(b.nom)}</div>
                  <div style={{ fontSize: 11.5, color: "#6b9b7a", lineHeight: 1.4 }}>{t(b.message)}</div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* ── Jalons ponctuels (validation) ── */}
        {etat && !etat.termine && (
          <div style={{ background: "rgba(255,255,255,0.05)", borderRadius: 20, border: "1px solid rgba(165,214,167,0.15)", padding: 18, marginBottom: 16 }}>
            <div style={{ fontSize: 12, color: "#81c784", fontWeight: 700, marginBottom: 4 }}>{t("Mes étapes")}</div>
            <div style={{ fontSize: 11, color: "#4a7c5c", marginBottom: 14 }}>{t("Cochez ce que vous avez fait — pour votre suivi.")}</div>
            {JALONS_FRONT.map((j) => {
              const fait = !!jalons[j.cle];
              const dispo = phaseCourante >= j.phaseMin;
              return (
                <button key={j.cle} disabled={!dispo || busy} onClick={() => toggleJalon(j.cle)}
                  style={{
                    width: "100%", display: "flex", alignItems: "center", gap: 12, marginBottom: 8,
                    padding: "12px 14px", borderRadius: 12, cursor: dispo ? "pointer" : "not-allowed",
                    fontFamily: "inherit", textAlign: "left",
                    background: fait ? "rgba(76,175,80,0.18)" : "rgba(255,255,255,0.04)",
                    border: `1px solid ${fait ? "rgba(102,187,106,0.4)" : "rgba(255,255,255,0.1)"}`,
                    opacity: dispo ? 1 : 0.4,
                  }}>
                  <span style={{
                    width: 24, height: 24, borderRadius: 7, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center",
                    background: fait ? "#43a047" : "rgba(255,255,255,0.06)",
                    border: `1px solid ${fait ? "#43a047" : "rgba(255,255,255,0.2)"}`,
                    color: "#fff", fontSize: 13, fontWeight: 800,
                  }}>{fait ? "✓" : ""}</span>
                  <span style={{ fontSize: 14 }}>{j.icon}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: fait ? "#a5d6a7" : "#e8f5e9" }}>{t(j.label)}</div>
                    {fait && <div style={{ fontSize: 10, color: "#66BB6A" }}>{t("Fait le {date}", { date: jourMois(new Date(`${jalons[j.cle]}T12:00:00`)) })}</div>}
                    {!dispo && <div style={{ fontSize: 10, color: "#4a7c5c" }}>{t("Disponible plus tard dans le parcours")}</div>}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {erreur && (
          <div style={{ background: "rgba(198,40,40,0.15)", border: "1px solid rgba(198,40,40,0.4)", borderRadius: 12, padding: "12px 14px", marginBottom: 16, fontSize: 13, color: "#ef9a9a" }}>{erreur}</div>
        )}

        {/* ── Bouton Guide de préparation (permanent) ── */}
        <button onClick={() => setShowGuide(true)}
          style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
            padding: "13px 16px", borderRadius: 14, marginBottom: 12, cursor: "pointer", fontFamily: "inherit",
            background: "rgba(76,175,80,0.12)", border: "1px solid rgba(102,187,106,0.3)", color: "#a5d6a7", fontWeight: 700, fontSize: 13 }}>
          {t("📋 Guide de préparation détaillé")}
        </button>

        <button onClick={onRetour}
          style={{ marginTop: 8, width: "100%", background: "none", border: "none", color: "#4a7c5c", fontSize: 12, cursor: "pointer", fontFamily: "inherit" }}>
          {t("Retour à Mon Gazon")}
        </button>
      </div>

      {showGuide && (
        <GuidePreparation type={parcours.type} semences={semences} onClose={() => setShowGuide(false)} />
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// MODAL — Guide de préparation du sol détaillé (13 étapes selon le type)
// ─────────────────────────────────────────────────────────────────────────────
function GuidePreparation({ type, semences, onClose }) {
  const estRegarn = type === "regarnissage";
  const etapes = estRegarn ? GUIDE_PREPA.regarnissage : GUIDE_PREPA.creation;
  const titre = estRegarn ? t("Préparation — Regarnissage") : t("Préparation — Création par semis");

  return (
    <div
      onClick={onClose}
      style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(0,0,0,0.7)",
        display: "flex", alignItems: "flex-end", justifyContent: "center", padding: 0 }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ width: "100%", maxWidth: 480, maxHeight: "88vh", overflowY: "auto",
          background: "linear-gradient(180deg,#12351f,#0c2417)", borderRadius: "24px 24px 0 0",
          border: "1px solid rgba(102,187,106,0.25)", padding: "20px 18px 40px" }}
      >
        {/* Poignée + en-tête */}
        <div style={{ width: 40, height: 4, background: "rgba(255,255,255,0.2)", borderRadius: 4, margin: "0 auto 16px" }} />
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
          <div style={{ fontSize: 18, fontWeight: 800, color: "#F1F8F2" }}>{titre}</div>
          <button onClick={onClose}
            style={{ background: "rgba(255,255,255,0.08)", border: "none", borderRadius: 10, width: 32, height: 32,
              color: "#a5d6a7", fontSize: 18, cursor: "pointer", flexShrink: 0 }}>×</button>
        </div>
        <div style={{ fontSize: 12, color: "#81c784", marginBottom: 18 }}>
          {t("{n} étapes, de la préparation au premier arrosage.", { n: etapes.length })}
        </div>

        {/* Liste des étapes */}
        {etapes.map((e) => (
          <div key={e.n} style={{ display: "flex", gap: 12, marginBottom: 14 }}>
            <div style={{ flexShrink: 0, width: 28, height: 28, borderRadius: "50%",
              background: "rgba(76,175,80,0.25)", border: "1px solid rgba(102,187,106,0.4)",
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 13, fontWeight: 800, color: "#a5d6a7" }}>{e.n}</div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: "#e8f5e9", marginBottom: 3 }}>{t(e.action)}</div>
              {e.methode && (
                <div style={{ fontSize: 12.5, color: "#c8e6c9", lineHeight: 1.5, marginBottom: 4 }}>{t(e.methode)}</div>
              )}
              {e.vigilance && (
                <div style={{ display: "flex", alignItems: "flex-start", gap: 6,
                  background: "rgba(255,193,7,0.08)", border: "1px solid rgba(255,193,7,0.2)",
                  borderRadius: 8, padding: "6px 9px" }}>
                  <span style={{ fontSize: 12, flexShrink: 0 }}>⚠️</span>
                  <span style={{ fontSize: 11.5, color: "#ffe082", lineHeight: 1.4 }}>{t(e.vigilance)}</span>
                </div>
              )}
              {/* Volume de semences indicatif sous l'étape "Semer" */}
              {e.action === "Semer" && semences && semences.ok && (
                <div style={{ display: "flex", alignItems: "flex-start", gap: 6, marginTop: 5,
                  background: "rgba(139,195,74,0.12)", border: "1px solid rgba(139,195,74,0.3)",
                  borderRadius: 8, padding: "7px 10px" }}>
                  <span style={{ fontSize: 13, flexShrink: 0 }}>🌾</span>
                  <span style={{ fontSize: 11.5, color: "#c5e1a5", lineHeight: 1.4 }}>
                    <T texte={"Pour vos {surface} m² : <0>{minTxt} à {maxTxt}</0> ({doseGm} g/m² +10%)."} vars={{ surface: semences.surface, minTxt: semences.minTxt, maxTxt: semences.maxTxt, doseGm: semences.doseGm }} balises={[<b style={{ color: "#e8f5e9" }} />]} />
                  </span>
                </div>
              )}
            </div>
          </div>
        ))}

        <button onClick={onClose}
          style={{ width: "100%", marginTop: 10, padding: "13px", borderRadius: 14, cursor: "pointer",
            fontFamily: "inherit", background: "rgba(76,175,80,0.2)", border: "1px solid rgba(102,187,106,0.4)",
            color: "#a5d6a7", fontWeight: 700, fontSize: 14 }}>
          {t("Fermer")}
        </button>
      </div>
    </div>
  );
}
