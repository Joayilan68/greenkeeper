// src/components/AvisApp.jsx
// Avis sur l'app (go de Jordan du 20/12/2026) : « Mongazon360 t'aide-t-il ? » sur l'accueil, après 14 jours d'utilisation et
// une question à la fois (après celle de l'expérience au jardin) : note de 1 à 5 et ce qui manque (facultatif) → api/avis.cjs.
// « Plus tard » (✕) : reposée 30 jours après, 3 fois au plus. Réponse et reports gardés dans le profil (champ avis).
import { useState } from "react";
import { useAuth } from "@clerk/clerk-react";
import { btn } from "../lib/styles";
import { t, aTraduire, langueActive } from "../lib/langue";

const JOUR = 86400000;
const APRES_JOURS = 14, REPORT_JOURS = 30, REPORTS_MAX = 3, MAX_TEXTE = 500;
const NOTES = [
  { note: 1, icone: "😞", label: aTraduire("Pas du tout") },
  { note: 2, icone: "😕", label: aTraduire("Un peu") },
  { note: 3, icone: "😐", label: aTraduire("Moyennement") },
  { note: 4, icone: "🙂", label: aTraduire("Beaucoup") },
  { note: 5, icone: "😍", label: aTraduire("Énormément") },
];
const jourParis = (ms) => new Date(ms).toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });

// Compte de plus de 14 jours qui a répondu à la question de l'expérience, sans avis donné ni reporté à plus tard
export function avisAPoser(profile, creeLe) {
  const avis = profile?.avis || {};
  const cree = new Date(creeLe).getTime();
  return !!profile?.experience && !avis.le && cree > 0 && Date.now() - cree >= APRES_JOURS * JOUR
    && (avis.reports || 0) < REPORTS_MAX && !(avis.reporte_au > jourParis(Date.now()));
}

// Date (ms) de la dernière réponse ou du dernier « Plus tard » ; 0 si la question n'a jamais été posée
export function derniereQuestion(profile) {
  const { le, reporte_au } = profile?.avis || {};
  return le ? Date.parse(le) : reporte_au ? Date.parse(reporte_au) - REPORT_JOURS * JOUR : 0;
}

const carte = { background:"linear-gradient(135deg,rgba(27,94,32,0.5),rgba(13,43,26,0.8))", border:"1px solid rgba(102,187,106,0.35)",
  borderRadius:14, padding:"14px 16px", marginBottom:4 };

export default function QuestionAvis({ profile, saveProfile, creeLe }) {
  const { getToken } = useAuth();
  const [note, setNote]     = useState(null);
  const [manque, setManque] = useState("");
  const [etat, setEtat]     = useState(""); // "envoi" | "erreur" | "merci"

  if (etat === "merci") return (
    <div data-tuile="accueil-avis" style={{ ...carte, fontSize:13, fontWeight:700, color:"#F1F8F2" }}>🙏 {t("Merci ! Ton avis est bien arrivé.")}</div>
  );
  if (!avisAPoser(profile, creeLe)) return null;

  const plusTard = () => saveProfile({ ...profile,
    avis: { reporte_au: jourParis(Date.now() + REPORT_JOURS * JOUR), reports: (profile.avis?.reports || 0) + 1 } });

  const envoyer = async () => {
    setEtat("envoi");
    try {
      const token = await getToken();
      const r = await fetch("/api/send?type=avis", { method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ note, manque, langue: langueActive() }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) throw new Error(d.error || `HTTP ${r.status}`);
      setEtat("merci");
      saveProfile({ ...profile, avis: { le: jourParis(Date.now()) } });
    } catch { setEtat("erreur"); }
  };

  return (
    <div data-tuile="accueil-avis" style={carte}>
      <div style={{ display:"flex", alignItems:"flex-start", gap:10, marginBottom:10 }}>
        <span style={{ fontSize:22 }}>💬</span>
        <div style={{ flex:1 }}>
          <div style={{ fontSize:13, fontWeight:800, color:"#F1F8F2" }}>{t("Mongazon360 t'aide-t-il ?")}</div>
          <div style={{ fontSize:12, color:"#81c784", lineHeight:1.5 }}>{t("Ton avis nous aide à améliorer l'app : 2 questions, 20 secondes.")}</div>
        </div>
        <button onClick={plusTard} aria-label={t("Plus tard")} style={{ background:"none", border:"none", color:"#81c784",
          fontSize:16, cursor:"pointer", padding:0 }}>✕</button>
      </div>

      <div role="radiogroup" aria-label={t("Mongazon360 t'aide-t-il ?")} style={{ display:"flex", gap:6 }}>
        {NOTES.map(n => {
          const choisi = note === n.note;
          return (
            <button key={n.note} role="radio" aria-checked={choisi} aria-label={`${n.note}/5 · ${t(n.label)}`} onClick={() => setNote(n.note)}
              style={{ flex:1, padding:"8px 0", borderRadius:10, cursor:"pointer", fontSize:22, lineHeight:1,
                background: choisi ? "rgba(102,187,106,0.25)" : "rgba(255,255,255,0.04)",
                border:`1px solid ${choisi ? "rgba(102,187,106,0.7)" : "rgba(255,255,255,0.1)"}` }}>{n.icone}</button>
          );
        })}
      </div>
      <div style={{ display:"flex", justifyContent: note ? "center" : "space-between", fontSize:11, color:"#81c784", marginTop:5 }}>
        {note ? <span style={{ fontWeight:700, color:"#a5d6a7" }}>{t(NOTES[note - 1].label)}</span>
          : <><span>{t("Pas du tout")}</span><span>{t("Énormément")}</span></>}
      </div>

      {note && (
        <>
          <label style={{ display:"block", fontSize:12, fontWeight:700, color:"#e8f5e9", margin:"12px 0 4px" }}>
            {t("Qu'est-ce qui te manque dans l'app ? (facultatif)")}
            <textarea value={manque} onChange={e => setManque(e.target.value)} maxLength={MAX_TEXTE} rows={3}
              placeholder={t("Une fonction, un conseil, ce qui t'a gêné…")}
              style={{ display:"block", width:"100%", boxSizing:"border-box", marginTop:6, padding:"9px 11px", borderRadius:10,
                background:"rgba(255,255,255,0.06)", border:"1px solid rgba(255,255,255,0.15)", color:"#F1F8F2", fontSize:16, // 16 px : pas de zoom de l'iPhone
                fontFamily:"inherit", fontWeight:400, resize:"vertical" }} />
          </label>
          <div style={{ fontSize:10, color:"#81c784", lineHeight:1.5, marginBottom:10 }}>
            {t("Lu seulement par l'équipe Mongazon360. N'y écris pas d'informations personnelles.")}
          </div>
          {etat === "erreur" && <div style={{ fontSize:12, color:"#ef9a9a", marginBottom:8 }}>{t("L'envoi n'a pas marché. Réessaie dans un moment.")}</div>}
          <div style={{ display:"flex", gap:8 }}>
            <button onClick={envoyer} disabled={etat === "envoi"} style={{ ...btn.primary, flex:1, padding:"10px 14px", fontSize:13,
              opacity: etat === "envoi" ? 0.6 : 1 }}>{etat === "envoi" ? t("Envoi…") : t("Envoyer mon avis")}</button>
            <button onClick={plusTard} style={{ background:"none", border:"1px solid rgba(255,255,255,0.15)", borderRadius:14,
              color:"#a5d6a7", fontSize:13, fontWeight:700, padding:"10px 14px", cursor:"pointer" }}>{t("Plus tard")}</button>
          </div>
        </>
      )}
    </div>
  );
}
