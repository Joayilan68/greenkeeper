// src/components/HorsCalendrier.jsx
// Jardin que nos dates ne couvrent pas (base de connaissances, onglet « Pays et zones ») : pays pas encore couvert, donc ni zone
// ni calendrier, mais les guides, Bob et le diagnostic photo ; ou plus de 800 m d'altitude, où le printemps arrive plus tard.
import { useNavigate } from "react-router-dom";
import CLIMAT from "../lib/zonesClimat.json";
import { enMontagne, paysCouvert } from "../lib/planEntretien";
import { useProfile } from "../lib/useProfile";
import { btn, card } from "../lib/styles";
import { localeActive, t } from "../lib/langue";

const nomPays = (code) => code === "FR" ? t("France métropolitaine") : new Intl.DisplayNames([localeActive()], { type: "region" }).of(code);
const paysCouverts = () => new Intl.ListFormat([localeActive()]).format(Object.keys(CLIMAT.pays).filter((c) => c !== "MC").map(nomPays));

const titre = (lieu) => CLIMAT.outreMer.includes(lieu.pays) ? t("Mongazon360 ne couvre pas encore l'outre-mer") : t("Mongazon360 ne couvre pas encore ton pays");
const encart = { background:"rgba(144,202,249,0.1)", border:"1px solid rgba(144,202,249,0.3)", borderRadius:12, padding:"10px 14px", marginBottom:12,
  fontSize:12, lineHeight:1.55, color:"#cfe8fc" };

// À dire à côté d'une commune ou d'une date (null pour un jardin que nos dates couvrent)
export function noteJardin(lieu) {
  if (!paysCouvert(lieu)) return `🌍 ${titre(lieu)}. ${t("Ses dates sont faites pour ces pays : {pays}. Bob, le diagnostic photo et les guides restent à ta disposition.", { pays: paysCouverts() })}`;
  if (enMontagne(lieu)) return t("⛰️ Ton jardin est à {alt} m d'altitude : nos dates ne sont pas faites pour la montagne, où le printemps arrive plus tard. Attends un sol à 8 °C pour la première tonte, à 10 °C pour semer.", { alt: Math.round(lieu.alt) });
  return null;
}
export function NoteJardin({ lieu, style }) {
  const note = noteJardin(lieu);
  return note && <div data-tuile="note-jardin" style={{ ...encart, ...style }}>{note}</div>;
}

export function PaysNonCouvert({ lieu }) {
  const navigate = useNavigate();
  return (
    <div data-tuile="pays-non-couvert" style={card()}>
      <div style={{ fontSize:16, fontWeight:800, marginBottom:8 }}>🌍 {titre(lieu)}</div>
      <div style={{ fontSize:13, color:"#a5d6a7", lineHeight:1.6, marginBottom:14 }}>
        {t("Nos dates suivent le climat de ces pays : {pays}. Ailleurs, elles seraient fausses : l'app ne t'en donne donc pas. Bob, le diagnostic photo et les guides restent à ta disposition.", { pays: paysCouverts() })}
      </div>
      <button onClick={() => navigate("/lire")} style={{ ...btn.primary, marginBottom:8 }}>{t("📖 Lire les guides")}</button>
      <button onClick={() => navigate("/diagnostic")} style={{ ...btn.ghost, marginBottom:8 }}>{t("📸 Diagnostic photo")}</button>
      <button onClick={() => navigate("/parametres#commune")} style={btn.ghost}>{t("📍 Changer de commune")}</button>
    </div>
  );
}

// Pages faites de dates et de conseils de saison
export function JardinCouvert({ children }) {
  const { profile } = useProfile();
  return paysCouvert(profile) ? children : <div style={{ padding:"52px 16px 100px" }}><PaysNonCouvert lieu={profile} /></div>;
}
