// src/components/AvecPremium.jsx
// Carte « Avec Premium » des comptes gratuits (accueil, diagnostic) : ce que Premium ajoute en 3 piliers (src/lib/niveaux.json), l'offre
// de saison pendant sa période, et le lien vers « Choisir son niveau ».
import { useNavigate } from "react-router-dom";
import NIVEAUX from "../lib/niveaux.json";
import { OFFRE, offreEnCours, enEuros } from "../lib/offreSaison";
import { card } from "../lib/styles";
import { t } from "../lib/langue";

export default function AvecPremium({ tuile, bouton = t("Découvrir Premium") }) {
  const navigate = useNavigate();
  const offre = offreEnCours();
  const prix = offre && { offre: enEuros(OFFRE.prixOffre), annuel: enEuros(OFFRE.prixAnnuel), fin: offre.finLabel };
  return (
    <div data-tuile={tuile} style={{ ...card(), textAlign:"left", background:"linear-gradient(135deg,rgba(245,158,11,0.18),rgba(13,43,26,0.85))", border:"1px solid rgba(245,158,11,0.45)" }}>
      <div style={{ fontSize:14, fontWeight:900, color:"#ffe082" }}>{t("⭐ Avec Premium")}</div>
      <div style={{ fontSize:12, color:"#ffe082", marginBottom:6 }}>{t(NIVEAUX.premium.accroche)}</div>
      {NIVEAUX.premium.piliers.map(p => (
        <div key={p.titre} style={{ padding:"4px 0" }}>
          <div style={{ fontSize:12, fontWeight:800, color:"#ffe082" }}>{p.icone} {t(p.titre)}</div>
          {p.avantages.map(f => <div key={f} style={{ fontSize:12, color:"#e8f5e9", lineHeight:1.45 }}>✔ {t(f)}</div>)}
        </div>
      ))}
      <button onClick={() => navigate("/subscribe")} style={{ width:"100%", marginTop:10, background:"linear-gradient(135deg,#F59E0B,#D97706)", color:"#1a1a1a", fontWeight:900, border:"none", borderRadius:10, cursor:"pointer", padding:"11px", fontSize:13 }}>
        {bouton}
      </button>
      <div style={{ fontSize:11, color:"#ffe082", textAlign:"center", marginTop:8, lineHeight:1.5 }}>
        {offre
          ? (offre.nom === "hiver" ? t("Offre d'hiver : 1 an à {offre} au lieu de {annuel}, jusqu'au {fin}", prix) : t("Offre d'été : 1 an à {offre} au lieu de {annuel}, jusqu'au {fin}", prix))
          : t("{mensuel} par mois ou {annuel} par an, sans engagement", { mensuel: enEuros(OFFRE.prixMensuel), annuel: enEuros(OFFRE.prixAnnuel) })}
      </div>
    </div>
  );
}
