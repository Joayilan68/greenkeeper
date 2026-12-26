// src/components/CarteTrouverUnPro.jsx
// Accueil : « Un jardinier près de chez toi, un an de Premium offert » (plan de mars 2027), tant que le service est ouvert et
// l'année offerte (src/lib/lienPro.js), jusqu'à ce que la personne ferme la carte (sur cet appareil). Mêmes mots que
// l'annonce du service (src/lib/annonces.json).
import { useState } from "react";
import TROUVER_UN_PRO from "../lib/trouverUnPro.json";
import { btn, card } from "../lib/styles";
import { anneeOfferte, lienPro, proOuvert } from "../lib/lienPro";
import { t } from "../lib/langue";

const CLE = "mg360_carte_pro_vue";

export default function CarteTrouverUnPro({ profile }) {
  const [vue, setVue] = useState(() => { try { return !!localStorage.getItem(CLE); } catch { return false; } });
  if (vue || !proOuvert(profile) || !anneeOfferte()) return null;
  const fermer = () => { setVue(true); try { localStorage.setItem(CLE, "1"); } catch { /* navigation privée */ } };
  return (
    <div data-tuile="accueil-trouver-un-pro" style={{ ...card(), background:"linear-gradient(135deg,rgba(249,168,37,0.16),rgba(13,43,26,0.85))", border:"1px solid rgba(249,168,37,0.4)" }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", gap:8, marginBottom:6 }}>
        <div style={{ fontSize:15, fontWeight:900, color:"#ffe082", lineHeight:1.35 }}>{t("🧑‍🌾 Un jardinier près de chez toi, un an de Premium offert")}</div>
        <button onClick={fermer} aria-label={t("Fermer")} style={{ background:"none", border:"none", color:"#ffe082", fontSize:16, cursor:"pointer", padding:0 }}>✕</button>
      </div>
      <div style={{ fontSize:12.5, color:"#e8f5e9", lineHeight:1.55, marginBottom:10 }}>{t("Tonte, haies, regarnissage, nouvelle pelouse : décris tes travaux, {n} paysagistes au plus t'appellent. C'est gratuit, et ton année de Premium s'ouvre dès que l'un d'eux t'a appelé.", { n: TROUVER_UN_PRO.maxPros })}</div>
      <a href={lienPro("accueil")} style={{ ...btn.primary, fontSize:14, padding:"12px", textAlign:"center", textDecoration:"none", boxSizing:"border-box" }}>{t("Décrire mes travaux")}</a>
    </div>
  );
}
