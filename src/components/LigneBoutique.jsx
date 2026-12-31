// src/components/LigneBoutique.jsx
// Tondeuse de la boutique partenaire LawnMaster (src/lib/boutiques.js), sous celle d'Amazon dans la page Produits : photo de la marque,
// prix avec notre code de réduction quand le jardin est en France, sinon prix de la boutique
import { tondeuseBoutique, clicBoutique, CODE, PRIX_LE } from "../lib/boutiques";
import { reperesTondeuse } from "../lib/selectionProduits";
import { t, jourMois, localeActive } from "../lib/langue";

export default function LigneBoutique({ gamme, profile }) {
  const produit = tondeuseBoutique(gamme, profile);
  if (!produit) return null;
  const euros = (n) => Math.round(n).toLocaleString(localeActive());
  return (
    <div style={{ marginTop:12, paddingTop:12, borderTop:"1px dashed rgba(255,255,255,0.12)" }}>
      <div style={{ display:"flex", alignItems:"center", gap:10 }}>
        <img src={produit.photo} alt="" width="54" height="54" loading="lazy" style={{ flexShrink:0, background:"#fff", borderRadius:10, objectFit:"contain" }} />
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ fontSize:11, color:"#81c784" }}>{t(produit.label)}</div>
          <div style={{ fontSize:11, color:"#66BB6A", marginTop:3 }}>{reperesTondeuse(produit)}</div>
          <div style={{ fontSize:12, color:"#a5d6a7", fontWeight:700, marginTop:3 }}>
            {produit.prixCode ? t("environ {prix} € avec le code", { prix: euros(produit.prixCode) }) : t("environ {prix} €", { prix: euros(produit.prix) })}
          </div>
        </div>
        <a href={produit.url} target="_blank" rel="sponsored noopener" onClick={(e) => clicBoutique(e, produit, "app")}
          aria-label={t("Voir {produit} chez LawnMaster", { produit: t(produit.label) })}
          style={{ background:"#a5d6a7", borderRadius:8, padding:"8px 12px", color:"#0d2b1a", fontSize:12, fontWeight:700, textDecoration:"none", whiteSpace:"nowrap", flexShrink:0 }}>
          🛒 LawnMaster
        </a>
      </div>
      {produit.prixCode && (
        <div style={{ fontSize:11, color:"#ffe082", marginTop:8, lineHeight:1.5 }}>
          {t("🏷️ Code {code} : −{remise} % chez LawnMaster, même sur leurs prix déjà réduits. Le bouton l'applique tout seul, pour une livraison en France (environ {prix} € sans le code).",
            { code: CODE.nom, remise: CODE.remise, prix: euros(produit.prix) })}
        </div>
      )}
      <div style={{ fontSize:10, color:"#81c784", marginTop:6, lineHeight:1.5 }}>
        {t("Lien partenaire (réseau Awin) : Mongazon360® perçoit une commission sur les achats éligibles, sans surcoût. Prix relevé le {date}, fixé par la boutique.", { date: jourMois(PRIX_LE) })}
      </div>
    </div>
  );
}
