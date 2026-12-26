// « Résilier mon contrat » et « Renoncer au contrat ici » (src/pages/Contrat.jsx), en bas de l'accueil, de la connexion et de la page
// d'abonnement. La loi les veut bien lisibles et accessibles à tout moment : jamais plus petits ni plus pâles que les textes voisins.
import Lien from "./Lien";
import { t } from "../lib/langue";

const lien = { color:"#a5d6a7", fontWeight:700 };

export default function LiensContrat() {
  return (
    <div style={{ display:"flex", justifyContent:"center", flexWrap:"wrap", gap:"8px 18px", fontSize:12.5, padding:"10px 0" }}>
      <Lien vers="/resilier" style={lien}>{t("Résilier mon contrat")}</Lien>
      <Lien vers="/renoncer" style={lien}>{t("Renoncer au contrat ici")}</Lien>
    </div>
  );
}
