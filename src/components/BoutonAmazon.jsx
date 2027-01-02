// src/components/BoutonAmazon.jsx
// Bouton vers un produit du catalogue Amazon (src/lib/amazonProducts.js) ; clic compté dans funnel_events (étape amazon_clic,
// origine « app », avec la catégorie du produit). Absent pour un jardin dont le pays n'a pas de liens Amazon (zonesClimat.json).
import { liensAmazon } from "../lib/planEntretien";
import { trackFunnel } from "../lib/funnel";
import { MESURE } from "../lib/mesureAudience";
import { t } from "../lib/langue";

export default function BoutonAmazon({ cle, produit, profile }) {
  if (!liensAmazon(profile)) return null;
  const ouvrir = () => {
    trackFunnel("amazon_clic", { origine: "app", produit: cle, pays: MESURE.lieu().pays });
    window.open(produit.url, "_blank", "noopener,noreferrer");
  };
  return (
    <button onClick={ouvrir} aria-label={t("Voir {produit} sur Amazon", { produit: t(produit.label) })}
      style={{ background:"#FF9900", border:"none", borderRadius:8, padding:"8px 12px", color:"#111", fontSize:12, fontWeight:700, cursor:"pointer", whiteSpace:"nowrap", flexShrink:0 }}>
      {t("🛒 Amazon")}
    </button>
  );
}
