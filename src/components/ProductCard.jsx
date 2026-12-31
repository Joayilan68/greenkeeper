// src/components/ProductCard.jsx
// Produit du catalogue Amazon proposé sous une action d'« Aujourd'hui » : même choix et même quantité que les kits de saison
import AMAZON_PRODUCTS from "../lib/amazonProducts";
import { selectProduit, quantiteEcrite } from "../lib/selectionProduits";
import { liensAmazon } from "../lib/planEntretien";
import BoutonAmazon from "./BoutonAmazon";
import { t } from "../lib/langue";

export const produitPropose = (cle, tier, profile) => (cle && profile && liensAmazon(profile) ? selectProduit(cle, tier, profile) : null);

export default function ProductCard({ cle, tier, profile }) {
  const produit = produitPropose(cle, tier, profile);
  if (!produit) return null;
  const { fois, pour } = quantiteEcrite(cle, AMAZON_PRODUCTS[cle], profile.surface || 100);
  return (
    <div style={{ display:"flex", alignItems:"center", gap:10, padding:"10px 14px", background:"rgba(102,187,106,0.08)", borderRadius:10, border:"1px solid rgba(102,187,106,0.22)" }}>
      <div style={{ flex:1, minWidth:0 }}>
        <div style={{ fontSize:13, color:"#c8e6c9", fontWeight:600, lineHeight:1.3 }}>{t(produit.label)}{fois}</div>
        {pour && <div style={{ fontSize:11, color:"#81c784", marginTop:3 }}>{pour}</div>}
      </div>
      <BoutonAmazon cle={cle} produit={produit} profile={profile} />
    </div>
  );
}
