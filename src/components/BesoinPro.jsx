// src/components/BesoinPro.jsx
// « Besoin d'un pro ? » sous le résultat du diagnostic. Service ouvert : bouton vers la page « Trouver un pro » du site, travaux
// cochés d'après les problèmes détectés. Fermé (production, enAttente.json) : liste d'attente (go de Jordan du 31/10/2026), email
// du compte prérempli, code postal, travaux → POST /api/send?type=pro-attente (api/trouverUnPro.cjs, compte rattaché par le jeton
// Clerk) ; ouverture annoncée dans src/lib/trouverUnPro.json.
import { useState } from "react";
import { useUser, useAuth } from "@clerk/clerk-react";
import SERVICES from "../lib/servicesPartenaires.json";
import TROUVER_UN_PRO from "../lib/trouverUnPro.json";
import { card, btn } from "../lib/styles";
import { ouvert } from "../lib/ouverture";
import { t, tMessage } from "../lib/langue";

const PROPOSES = ["regarnissage", "scarification", "traitements", "creation", "tonte"];
const champ = { width:"100%", boxSizing:"border-box", padding:"11px 12px", borderRadius:10, border:"1px solid rgba(165,214,167,0.3)",
  background:"rgba(255,255,255,0.06)", color:"#e8f5e9", fontSize:16, fontFamily:"inherit" };

const cadre = { ...card(), background:"rgba(249,168,37,0.08)", border:"1px solid rgba(249,168,37,0.35)" };
const Titre = () => <div style={{ fontSize:14, fontWeight:800, color:"#ffe082", marginBottom:4 }}>{t("🧑‍🌾 Besoin d'un pro pour ces travaux ?")}</div>;
const texte = { fontSize:12, color:"#a5d6a7", lineHeight:1.6, marginBottom:10 };

export default function BesoinPro({ travauxDetectes = [] }) {
  if (!ouvert("trouverUnPro", "demandes")) return <ListeAttente travauxDetectes={travauxDetectes} />;
  const offre = new Date().toISOString().slice(0, 10) <= TROUVER_UN_PRO.offre.fin;
  return (
    <div data-carte="besoin-pro" style={cadre}>
      <Titre />
      <div style={texte}>{t("Décris-les en deux minutes : {n} paysagistes au plus de ton secteur t'appellent. C'est gratuit et sans engagement.", { n: TROUVER_UN_PRO.maxPros })}{offre && <><br />{t("🎁 Un an de Premium t'est offert dès que l'un d'eux t'a appelé.")}</>}</div>
      <a href={`/trouver-un-pro?utm_source=app&utm_medium=diagnostic&utm_campaign=trouver-un-pro&page=diagnostic#travaux=${travauxDetectes.join(",")}`}
        style={{ ...btn.primary, fontSize:14, padding:"12px", textAlign:"center", textDecoration:"none", boxSizing:"border-box" }}>{t("Décrire mes travaux")}</a>
    </div>
  );
}

function ListeAttente({ travauxDetectes }) {
  const { user } = useUser();
  const { getToken } = useAuth();
  const [ouvertLe, setOuvertLe] = useState(null);
  const [email, setEmail] = useState("");
  const [cp, setCp] = useState("");
  const [travaux, setTravaux] = useState(travauxDetectes);
  const [etat, setEtat] = useState({ envoi:false, erreur:"", fait:false });

  const ouvrir = () => { setEmail(user?.primaryEmailAddress?.emailAddress || ""); setOuvertLe(Date.now()); };
  const basculer = (id) => setTravaux(l => l.includes(id) ? l.filter(x => x !== id) : [...l, id]);

  const envoyer = async (e) => {
    e.preventDefault();
    if (!travaux.length) return setEtat({ envoi:false, erreur:t("Coche au moins un type de travaux."), fait:false });
    setEtat({ envoi:true, erreur:"", fait:false });
    try {
      const token = await getToken();
      const r = await fetch("/api/send?type=pro-attente", { method:"POST",
        headers: { "Content-Type":"application/json", ...(token ? { Authorization:`Bearer ${token}` } : {}) },
        body: JSON.stringify({ email, code_postal: cp, travaux, source:"app", page:"diagnostic", duree: Date.now() - ouvertLe }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || "");
      setEtat({ envoi:false, erreur:"", fait:true });
    } catch (err) {
      setEtat({ envoi:false, erreur: tMessage(err.message) || t("L'inscription n'a pas abouti. Réessaie dans un instant."), fait:false });
    }
  };

  return (
    <div data-carte="besoin-pro" style={cadre}>
      <Titre />
      {etat.fait ? (
        <div style={{ fontSize:12.5, color:"#a5d6a7", lineHeight:1.6 }}>{t("✅ C'est noté : on te prévient dès l'ouverture de « Trouver un pro ».")}</div>
      ) : (<>
        <div style={texte}>{t("« Trouver un pro » ouvre {ouverture} : un paysagiste ou un jardinier de ton secteur. Laisse ton email, on te prévient à l'ouverture.", { ouverture: t(TROUVER_UN_PRO.ouverture) })}</div>
        {!ouvertLe ? (
          <button onClick={ouvrir} style={{ ...btn.ghost, fontSize:14, padding:"12px" }}>{t("Être prévenu")}</button>
        ) : (
          <form onSubmit={envoyer} style={{ display:"flex", flexDirection:"column", gap:8 }}>
            <input type="email" required value={email} onChange={e => setEmail(e.target.value)} placeholder={t("Ton email")} aria-label={t("Ton email")}
              autoComplete="email" maxLength={120} style={champ} />
            <input required value={cp} onChange={e => setCp(e.target.value.replace(/\D/g, "").slice(0, 5))} placeholder={t("Code postal")} aria-label={t("Code postal")}
              inputMode="numeric" pattern="[0-9]{5}" autoComplete="postal-code" style={champ} />
            <div style={{ display:"flex", flexWrap:"wrap", gap:"6px 14px", margin:"4px 0" }}>
              {PROPOSES.map(id => (
                <label key={id} style={{ display:"flex", alignItems:"center", gap:6, fontSize:12.5, color:"#e8f5e9" }}>
                  <input type="checkbox" checked={travaux.includes(id)} onChange={() => basculer(id)} />{t(SERVICES[id])}
                </label>
              ))}
            </div>
            <button type="submit" disabled={etat.envoi} style={{ ...btn.primary, fontSize:14, padding:"12px", opacity: etat.envoi ? 0.6 : 1 }}>
              {etat.envoi ? t("Envoi…") : t("Être prévenu")}
            </button>
            {etat.erreur && <div role="alert" style={{ fontSize:12, color:"#ef9a9a" }}>{etat.erreur}</div>}
            <div style={{ fontSize:10.5, color:"#81c784", lineHeight:1.5 }}>{t("Une confirmation maintenant, puis un email à l'ouverture, rien d'autre. Tes coordonnées ne sont jamais transmises à un pro sans ta demande.")}</div>
          </form>
        )}
      </>)}
    </div>
  );
}
