// src/lib/stylesEquipements.js
// Styles communs de « Mes équipements » (page, carte de la box domotique)
export const champ = { width:"100%", boxSizing:"border-box", background:"rgba(255,255,255,0.06)", border:"1px solid rgba(255,255,255,0.12)", borderRadius:8, padding:"9px 10px", color:"#e8f5e9", fontSize:12, marginTop:4 };
export const choixListe = { ...champ, fontSize:13, marginTop:8, background:"#163524", colorScheme:"dark", cursor:"pointer" };
export const bouton = { background:"linear-gradient(135deg,#43a047,#2e7d32)", color:"#fff", border:"none", borderRadius:10, padding:"10px 16px", fontSize:13, fontWeight:800, cursor:"pointer" };
export const lien = { background:"none", border:"none", padding:0, color:"#81c784", fontSize:11, cursor:"pointer", textDecoration:"underline" };
export const explication = { fontSize:11, color:"#81c784", lineHeight:1.6, margin:"0 0 10px" };
export const note = { fontSize:10, color:"#81c784", lineHeight:1.5, marginTop:10 };
