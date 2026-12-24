// src/components/HorsCalendrier.jsx
// Jardin dans un pays pas encore couvert (base de connaissances, onglet « Pays et zones ») : ni zone, ni calendrier, ni score,
// mais les guides, Bob et le diagnostic photo.
import { useNavigate } from "react-router-dom";
import { paysCouvert } from "../lib/planEntretien";
import { useProfile } from "../lib/useProfile";
import { btn, card } from "../lib/styles";
import { t } from "../lib/langue";
import { paysCouverts, titreNonCouvert } from "./NoteJardin";

export function PaysNonCouvert({ lieu }) {
  const navigate = useNavigate();
  return (
    <div data-tuile="pays-non-couvert" style={card()}>
      <div style={{ fontSize:16, fontWeight:800, marginBottom:8 }}>🌍 {titreNonCouvert(lieu)}</div>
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
