// src/components/CarteNouveautes.jsx
// Accueil : carte « Nouveautés » de la mise en prod de décembre 2026 (parrainage, conseil de la semaine, diagnostic,
// équipements), avec la dernière mise à jour des CGV et de la politique de confidentialité ; ouverte aussi par l'annonce de la
// nouvelle version (src/lib/annonces.json ; demande de Jordan du 10/12/2026). Montrée aux comptes créés avant cette mise en
// prod, jusqu'à ce qu'ils la ferment (sur cet appareil) et au plus 30 jours. MISE_EN_PROD : jour de la mise en prod, comme
// « comptesAvant » de l'annonce.
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useUser } from "@clerk/clerk-react";
import { card } from "../lib/styles";
import { aTraduire, jourMois, T, t } from "../lib/langue";
import TEXTES from "../lib/textesLegaux.json";

const MISE_EN_PROD = "2026-12-14";
const CLE = "mg360_nouveautes_decembre_vues";
const LIGNES = [
  aTraduire("🎁 Parraine tes amis : 1 mois de Premium offert à ton ami, puis à toi dès qu'il utilise l'app (Mon gazon → Parraine tes amis)"),
  aTraduire("📖 « Le conseil de la semaine » : un article de saison à lire dans l'app, ici sur l'accueil et en notification chaque semaine"),
  aTraduire("📸 Diagnostic photo : Bob indique s'il est sûr de lui, te demande une autre photo si besoin et compare avant / après tes travaux"),
  aTraduire("🤖 Premium : tes robots connectés à l'app font le job pour toi. Plus de contraintes !"),
];

const lien = { background:"none", border:"none", padding:0, color:"#90caf9", textDecoration:"underline", font:"inherit", cursor:"pointer" };

export default function CarteNouveautes() {
  const navigate = useNavigate();
  const { user } = useUser();
  const [vue, setVue] = useState(() => { try { return !!localStorage.getItem(CLE); } catch { return false; } });
  const prod = Date.parse(MISE_EN_PROD);
  const ancienCompte = user?.createdAt && new Date(user.createdAt).getTime() < prod;
  if (vue || !ancienCompte || Date.now() > prod + 30 * 86400000) return null;

  const fermer = () => { setVue(true); try { localStorage.setItem(CLE, "1"); } catch { /* navigation privée */ } };

  return (
    <div data-tuile="accueil-nouveautes" style={{ ...card(), background:"linear-gradient(135deg,rgba(66,165,245,0.18),rgba(13,43,26,0.85))", border:"1px solid rgba(144,202,249,0.45)" }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", gap:8, marginBottom:8 }}>
        <div style={{ fontSize:15, fontWeight:900, color:"#e3f2fd" }}>{t("🆕 Nouveautés")}</div>
        <button onClick={fermer} aria-label={t("Fermer")} style={{ background:"none", border:"none", color:"#90caf9", fontSize:16, cursor:"pointer", padding:0 }}>✕</button>
      </div>
      {LIGNES.map(l => <div key={l} style={{ fontSize:12.5, color:"#e8f5e9", lineHeight:1.5, padding:"3px 0" }}>{t(l)}</div>)}
      <div style={{ fontSize:12.5, color:"#e8f5e9", lineHeight:1.5, padding:"3px 0" }}>
        <T texte={"📜 Nos <0>CGV</0> et notre <1>politique de confidentialité</1> ont été mises à jour le {date} : 14 jours pour changer d'avis et résiliation en ligne, même sans connexion"}
          vars={{ date: jourMois(new Date(`${TEXTES.cgv}T12:00:00`)) }}
          balises={[<button onClick={() => navigate("/cgv")} style={lien} />, <button onClick={() => navigate("/confidentialite")} style={lien} />]} />
      </div>
      <button onClick={fermer} style={{ width:"100%", marginTop:10, background:"rgba(255,255,255,0.08)", color:"#e8f5e9", fontWeight:800, border:"1px solid rgba(144,202,249,0.35)", borderRadius:10, cursor:"pointer", padding:"10px", fontSize:12.5 }}>{t("J'ai compris")}</button>
    </div>
  );
}
