import { useUser } from "@clerk/clerk-react";
import Lien from "./Lien";
import { btn, card, cardTitle } from "../lib/styles";
import { dateEcrite, T, t } from "../lib/langue";
import { encorePossible } from "../lib/retractation.mjs";

// « 14 jours pour changer d'avis » (CGV, article 8 ; réponses de Jordan du 25/12/2026) : dans Paramètres, le dernier jour pour renoncer à
// Premium et le lien vers la page qui reçoit la déclaration (src/pages/Contrat.jsx). Contrat gardé dans le compte par le webhook
// Stripe (publicMetadata.contrat).
export default function RenoncerContrat() {
  const { user } = useUser();
  const renoncer = user?.publicMetadata?.contrat?.renoncer;
  if (!encorePossible(renoncer)) return null;
  return (
    <div style={{ ...card(), background:"rgba(33,150,243,0.04)", border:"1px solid rgba(33,150,243,0.2)", fontSize:12, color:"#e8f5e9", lineHeight:1.6 }}>
      <div style={cardTitle}><span>{t("↩️ 14 jours pour changer d'avis")}</span></div>
      <div style={{ marginBottom:12 }}>
        <T texte={"Premium ne te convient pas ? Jusqu'au <0>{date}</0>, tu peux renoncer à ton abonnement sans donner de raison : il s'arrête tout de suite et on te rembourse en entier."}
          vars={{ date: dateEcrite(new Date(`${renoncer}T12:00:00`), { day:"numeric", month:"long", year:"numeric" }) }} balises={[<strong style={{ color:"#90caf9" }} />]} />
      </div>
      <Lien vers="/renoncer" style={{ ...btn.ghost, boxSizing:"border-box", fontSize:13, padding:12, textAlign:"center", textDecoration:"none" }}>{t("Renoncer au contrat ici")}</Lien>
    </div>
  );
}
