// src/components/AccesRapport.jsx
// Accès au rapport du mois de Bob (page /rapport) : carte de l'accueil des comptes Premium, les 10 premiers jours du mois et tant qu'il n'est
// pas lu ; ligne permanente de Mon gazon, qui dit à un compte gratuit que le rapport fait partie de Premium (jamais dans l'app Android).
import { useNavigate } from "react-router-dom";
import { useUser } from "@clerk/clerk-react";
import { useSubscription } from "../lib/useSubscription";
import { moisDuRapport, nombreDeRapports, rapportLu } from "../lib/rapportMois";
import { isAndroidTWA } from "../lib/platform";
import { ouvert } from "../lib/ouverture";
import { card } from "../lib/styles";
import { nomMois, t } from "../lib/langue";

export default function AccesRapport({ accueil }) {
  const navigate = useNavigate();
  const { user } = useUser();
  const { isPaid = false, isLoading } = useSubscription() || {};
  if (!ouvert("rapportMois") || !user || isLoading) return null;
  const pret = nombreDeRapports(user.createdAt) > 0, mois = nomMois(moisDuRapport().getMonth() + 1);

  if (accueil) {
    if (!isPaid || !pret || new Date().getDate() > 10 || rapportLu()) return null;
    return (
      <div data-tuile="accueil-rapport" role="button" onClick={() => navigate("/rapport")} style={{ ...card(), padding:"12px 14px", display:"flex", alignItems:"center", gap:10, cursor:"pointer",
        background:"linear-gradient(135deg,rgba(102,187,106,0.25),rgba(13,43,26,0.85))", border:"1px solid rgba(102,187,106,0.5)" }}>
        <img src="/mg360-mascot-transparent.png" alt="" style={{ width:38, height:38, objectFit:"contain", flexShrink:0 }} />
        <span style={{ flex:1 }}>
          <span style={{ display:"block", fontSize:14, fontWeight:800, color:"#F1F8F2" }}>{t("Ce qui a changé en {mois}", { mois })}</span>
          <span style={{ display:"block", fontSize:12, color:"#a5d6a7", lineHeight:1.45 }}>{t("Le rapport de Bob est prêt : ton score, tes gestes, tes priorités")}</span>
        </span>
        <span style={{ color:"#a5d6a7" }}>›</span>
      </div>
    );
  }
  if (!isPaid && isAndroidTWA()) return null;
  return (
    <div data-tuile="mongazon-rapport" role="button" onClick={() => navigate("/rapport")} style={{ marginTop:8, display:"flex", alignItems:"center", justifyContent:"space-between", gap:8,
      cursor:"pointer", borderRadius:10, padding:"7px 10px", background:"rgba(255,255,255,0.04)", border:"1px solid rgba(255,255,255,0.08)" }}>
      <span style={{ fontSize:11, fontWeight:700, color:"#a5d6a7" }}>📋 {!isPaid ? t("Le rapport de Bob chaque mois · inclus dans Premium")
        : pret ? t("Le rapport de Bob : ce qui a changé en {mois}", { mois }) : t("Le rapport de Bob, chaque mois")}</span>
      <span style={{ color:"#81c784" }}>›</span>
    </div>
  );
}
