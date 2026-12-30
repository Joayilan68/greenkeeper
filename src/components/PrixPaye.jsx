// src/components/PrixPaye.jsx
// « Prix payé » d'un achat, saisi par l'utilisateur (page Produits, kit de saison, plan de printemps) : l'app n'affiche aucun prix à
// côté d'un produit Amazon (src/lib/amazonProducts.js). facultatif : l'achat se note aussi sans prix.
import { useState } from "react";
import { t } from "../lib/langue";

export default function PrixPaye({ facultatif = false, onNoter, onAnnuler }) {
  const [saisie, setSaisie] = useState("");
  const prix = Number(saisie.replace(",", "."));
  const pret = prix > 0 || (facultatif && !saisie.trim());
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (pret) onNoter(prix); }} style={{ display:"flex", alignItems:"center", flexWrap:"wrap", gap:6, marginTop:8 }}>
      <label style={{ display:"flex", alignItems:"center", gap:6, fontSize:11, color:"#81c784" }}>
        {facultatif ? t("Prix payé (facultatif)") : t("Prix payé")}
        <input value={saisie} onChange={(e) => setSaisie(e.target.value)} inputMode="decimal" autoFocus
          style={{ width:70, background:"rgba(255,255,255,0.06)", border:"1px solid rgba(255,255,255,0.12)", borderRadius:8, padding:"6px 8px", color:"#e8f5e9", fontSize:16 }} /> €
      </label>
      <button type="submit" disabled={!pret} style={{ background: pret ? "#43a047" : "rgba(255,255,255,0.08)", border:"none", borderRadius:8, padding:"8px 12px", color:"#fff", fontSize:11, fontWeight:700, cursor: pret ? "pointer" : "default", width:"auto" }}>{t("Noter")}</button>
      <button type="button" onClick={onAnnuler} style={{ background:"none", border:"none", color:"#81c784", fontSize:11, cursor:"pointer", width:"auto" }}>{t("Annuler")}</button>
    </form>
  );
}
