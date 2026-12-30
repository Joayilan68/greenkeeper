// src/components/LigneBoutique.jsx
// Tondeuse de la boutique partenaire LawnMaster (src/lib/boutiques.js), sous celle d'Amazon dans la page Produits
import { tondeuseBoutique, clicBoutique, PRIX_LE } from "../lib/boutiques";
import { reperesTondeuse } from "../lib/selectionProduits";
import { t, jourMois, localeActive } from "../lib/langue";

export default function LigneBoutique({ gamme, profile }) {
  const produit = tondeuseBoutique(gamme, profile);
  if (!produit) return null;
  const prix = Math.round(produit.prix).toLocaleString(localeActive());
  return (
    <div style={{ marginTop:12, paddingTop:12, borderTop:"1px dashed rgba(255,255,255,0.12)" }}>
      <div style={{ display:"flex", alignItems:"center", gap:12 }}>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ fontSize:11, color:"#81c784" }}>{t(produit.label)}</div>
          <div style={{ fontSize:11, color:"#66BB6A", marginTop:3 }}>{reperesTondeuse(produit)} · {t("environ {prix} €", { prix })}</div>
        </div>
        <a href={produit.url} target="_blank" rel="sponsored noopener" onClick={(e) => clicBoutique(e, produit, "app")}
          aria-label={t("Voir {produit} chez LawnMaster", { produit: t(produit.label) })}
          style={{ background:"#a5d6a7", borderRadius:8, padding:"8px 12px", color:"#0d2b1a", fontSize:12, fontWeight:700, textDecoration:"none", whiteSpace:"nowrap", flexShrink:0 }}>
          🛒 LawnMaster
        </a>
      </div>
      <div style={{ fontSize:10, color:"#81c784", marginTop:6, lineHeight:1.5 }}>
        {t("Lien partenaire (réseau Awin) : Mongazon360® perçoit une commission sur les achats éligibles, sans surcoût. Prix relevé le {date}, fixé par la boutique.", { date: jourMois(PRIX_LE) })}
      </div>
    </div>
  );
}
