// src/components/FormulaireEmail.jsx
// Formulaire d'inscription d'un visiteur à un email (email du vendredi, alerte « première tonte »), le même que sur les pages du
// site (formulaireEmail et scriptInscription, scripts/conseils-template.mjs) → /api/send?type=<type>. Demande acceptée comptée à part
// (étape de funnel_events, avec la visite) : l'adresse email n'accompagne jamais la mesure.
// accord : texte de la case, non cochée ; sansAccord : message si elle manque (sans lui, la case est facultative) ;
// ajout(case cochée) : ce que la demande porte en plus. Email de confirmation qui part plus tard : message de la réponse à la place de
// merci (api/confirmations.cjs).
import { useState } from "react";
import { trackFunnel } from "../lib/funnel";
import { insecables } from "../lib/conseilsApp";
import { t } from "../lib/langue";

const C = { text: "#F1F8F2", muted: "#A5D6A7", soft: "#81C784", accent: "#66BB6A" };
const saisie = { width: "100%", boxSizing: "border-box", fontFamily: "inherit", fontSize: 16, padding: "10px 12px", borderRadius: 12,
  border: "1px solid rgba(165,214,167,0.35)", background: "rgba(0,0,0,0.25)", color: C.text };
const boutonVert = { width: "100%", marginTop: 10, background: "linear-gradient(135deg,#43A047,#2E7D32)", color: "#fff", border: "none", borderRadius: 12,
  padding: "10px 16px", fontSize: 14, fontWeight: 800, cursor: "pointer", fontFamily: "inherit" };

export default function FormulaireEmail({ type, etape, page, champ, accord, sansAccord, bouton, petit, merci, ajout }) {
  const [affiche] = useState(() => Date.now());
  const [email, setEmail] = useState("");
  const [coche, setCoche] = useState(false);
  const [etat, setEtat] = useState({ envoi: false, message: "", fait: false });

  async function envoyer(ev) {
    ev.preventDefault();
    const echec = (message) => setEtat({ envoi: false, message, fait: false });
    if (sansAccord && !coche) return echec(insecables(sansAccord));
    setEtat({ envoi: true, message: t("Envoi en cours…"), fait: false });
    let cap = null;
    try { cap = JSON.parse(sessionStorage.getItem("mg360_utm_capture")); } catch { /* origine inconnue */ }
    const source = String(cap?.source || "direct").slice(0, 40);
    try {
      const r = await fetch(`/api/send?type=${type}`, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), duree: Date.now() - affiche, page, source, campagne: cap?.campaign ? String(cap.campaign).slice(0, 80) : null, ...ajout(coche) }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) return echec(j.error || t("L'inscription n'a pas abouti. Réessaie dans un instant."));
      setEtat({ envoi: false, message: j.message || merci, fait: true });
      trackFunnel(etape, { page, source });
    } catch { echec(t("L'inscription n'a pas abouti. Réessaie dans un instant.")); }
  }

  if (etat.fait) return <p role="status" style={{ fontSize: 14, fontWeight: 800, lineHeight: 1.5, color: C.accent, margin: 0 }}>📬 {insecables(etat.message)}</p>;
  return (
    <form onSubmit={envoyer}>
      <input type="email" required maxLength={120} autoComplete="email" placeholder={champ} aria-label={champ} value={email} onChange={e => setEmail(e.target.value)} style={saisie} />
      {accord && (
        <label style={{ display: "flex", alignItems: "flex-start", gap: 9, marginTop: 10, fontSize: 13, color: C.text, lineHeight: 1.45, cursor: "pointer" }}>
          <input type="checkbox" checked={coche} onChange={e => setCoche(e.target.checked)} style={{ width: 18, height: 18, flex: "none", margin: "1px 0 0" }} />
          <span>{!sansAccord && <b>{insecables("Facultatif : ")}</b>}{insecables(accord)}</span>
        </label>
      )}
      <button type="submit" disabled={etat.envoi} style={{ ...boutonVert, opacity: etat.envoi ? 0.6 : 1 }}>{bouton}</button>
      {etat.message && <p role="status" style={{ fontSize: 13, color: etat.envoi ? C.muted : "#ef9a9a", margin: "8px 0 0" }}>{etat.message}</p>}
      <p style={{ fontSize: 11, color: C.soft, lineHeight: 1.5, margin: "10px 0 0" }}>{insecables(petit)}{" "}<a href="/confidentialite" style={{ color: C.soft }}>{t("Confidentialité")}</a></p>
    </form>
  );
}
