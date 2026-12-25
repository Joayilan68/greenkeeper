// src/components/NoteJardin.jsx
// À dire à côté d'une commune ou d'une date, pour un jardin que nos dates ne couvrent pas (base de connaissances, onglet « Pays
// et zones ») : pays pas encore couvert, ou plus de 800 m d'altitude, où le printemps arrive plus tard. Rien pour les autres.
import CLIMAT from "../lib/zonesClimat.json";
import { enMontagne, paysCouvert } from "../lib/planEntretien";
import { localeActive, t } from "../lib/langue";
import { ouvert } from "../lib/ouverture";

const nomPays = (code) => code === "FR" ? t("France métropolitaine") : new Intl.DisplayNames([localeActive()], { type: "region" }).of(code);
export const paysCouverts = () => new Intl.ListFormat([localeActive()]).format(Object.keys(CLIMAT.pays).filter((c) => c !== "MC" && ouvert("pays", c)).map(nomPays));
export const titreNonCouvert = (lieu) => CLIMAT.outreMer.includes(lieu.pays)
  ? t("Mongazon360 ne couvre pas encore l'outre-mer") : t("Mongazon360 ne couvre pas encore ton pays");

// Texte seul, aussi pour le plan annuel imprimé
export function noteJardin(lieu) {
  if (!paysCouvert(lieu)) return `🌍 ${titreNonCouvert(lieu)}. ${t("Ses dates sont faites pour ces pays : {pays}. Bob, le diagnostic photo et les guides restent à ta disposition.", { pays: paysCouverts() })}`;
  if (enMontagne(lieu)) return t("⛰️ Ton jardin est à {alt} m d'altitude : nos dates ne sont pas faites pour la montagne, où le printemps arrive plus tard. Attends un sol à 8 °C pour la première tonte, à 10 °C pour semer.", { alt: Math.round(lieu.alt) });
  return null;
}

export default function NoteJardin({ lieu, style }) {
  const note = noteJardin(lieu);
  return note && <div data-tuile="note-jardin" style={{ background:"rgba(144,202,249,0.1)", border:"1px solid rgba(144,202,249,0.3)", borderRadius:12,
    padding:"10px 14px", marginBottom:12, fontSize:12, lineHeight:1.55, color:"#cfe8fc", ...style }}>{note}</div>;
}
