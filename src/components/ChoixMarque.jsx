import { choixListe } from "../lib/stylesEquipements";
import { t } from "../lib/langue";

// Marque de l'équipement à connecter (liste déroulante) : seuls les éléments de la marque choisie s'affichent
export default function ChoixMarque({ question, marques, choix, onChoix, vide = t("Choisis la marque…") }) {
  return (
    <label style={{ display:"block", fontSize:12, fontWeight:700, color:"#e8f5e9", marginBottom:12 }}>{question}
      <select value={choix || ""} onChange={e => onChoix(e.target.value || null)} style={choixListe}>
        <option value="">{vide}</option>
        {marques.map(([id, nom]) => <option key={id} value={id}>{t(nom)}</option>)}
      </select>
    </label>
  );
}
