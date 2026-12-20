// src/components/AvisUtilisateursCard.jsx
// Pilotage → Activité : avis des utilisateurs (carte « Mongazon360 t'aide-t-il ? » de l'accueil, api/avis.cjs) : note moyenne,
// répartition, Premium et gratuit, « Plus tard » en attente, derniers commentaires ; jamais d'email ni de nom.
import { useState, useEffect } from "react";
import { card, cardTitle } from "../lib/styles";

const VISAGES = ["😞", "😕", "😐", "🙂", "😍"];
const LANGUES = { fr: "🇫🇷", en: "🇬🇧", de: "🇩🇪" };
const note = (n) => n == null ? "—" : String(n).replace(".", ",");

export default function AvisUtilisateursCard({ getToken }) {
  const [donnees, setDonnees] = useState(null);
  const [erreur, setErreur]   = useState("");

  useEffect(() => {
    (async () => {
      try {
        const token = await getToken();
        const res   = await fetch("/api/stats?type=avis", { headers: { Authorization: `Bearer ${token}` } });
        const data  = await res.json();
        if (!data.success) throw new Error(data.error || `HTTP ${res.status}`);
        setDonnees(data);
      } catch (e) { setErreur(e.message); }
    })();
  }, []); // eslint-disable-line

  const max = Math.max(1, ...(donnees?.repartition || []));
  return (
    <div style={card()}>
      <div style={cardTitle}><span>💬 Avis des utilisateurs</span>
        <span style={{ fontSize:11, color:"#81c784" }}>{donnees ? `${donnees.total} réponse${donnees.total > 1 ? "s" : ""}${donnees.tests ? ` + ${donnees.tests} de test` : ""}` : "…"}</span></div>
      {erreur && <div style={{ fontSize:12, color:"#ef9a9a" }}>❌ {erreur}</div>}
      {donnees && (
        <>
          {donnees.total > 0 ? (
            <>
              <div style={{ display:"flex", alignItems:"baseline", gap:8, marginBottom:8 }}>
                <span style={{ fontSize:26, fontWeight:900, color:"#a5d6a7" }}>{note(donnees.moyenne)}</span>
                <span style={{ fontSize:12, color:"#81c784" }}>/ 5 · Premium {note(donnees.premium.moyenne)} ({donnees.premium.nombre}) · gratuit {note(donnees.gratuit.moyenne)} ({donnees.gratuit.nombre})</span>
              </div>
              {[5, 4, 3, 2, 1].map(n => (
                <div key={n} style={{ display:"flex", alignItems:"center", gap:8, fontSize:12, marginBottom:3 }}>
                  <span style={{ width:20 }}>{VISAGES[n - 1]}</span>
                  <div style={{ flex:1, height:8, borderRadius:4, background:"rgba(255,255,255,0.06)" }}>
                    <div style={{ width:`${donnees.repartition[n - 1] / max * 100}%`, height:"100%", borderRadius:4, background:"#66BB6A" }} />
                  </div>
                  <span style={{ width:24, textAlign:"right", color:"#a5d6a7", fontWeight:700 }}>{donnees.repartition[n - 1]}</span>
                </div>
              ))}
            </>
          ) : <div style={{ fontSize:12, color:"#a5d6a7" }}>{donnees.tests
            ? `Pas encore de réponse d'utilisateur : ${donnees.tests} réponse${donnees.tests > 1 ? "s" : ""} de test seulement (comptes admins et de test, hors de la moyenne).`
            : "Aucune réponse pour l'instant (question posée sur l'accueil après 14 jours d'utilisation)."}</div>}
          {donnees.reportes != null && <div style={{ fontSize:11, color:"#81c784", marginTop:6 }}>« Plus tard » en attente : {donnees.reportes} compte{donnees.reportes > 1 ? "s" : ""}</div>}
          {donnees.commentaires.length > 0 && <div style={{ fontSize:11, fontWeight:700, color:"#e8f5e9", margin:"10px 0 2px" }}>Ce qui manque (derniers commentaires)</div>}
          {donnees.commentaires.map((c, i) => (
            <div key={i} style={{ padding:"6px 0", borderTop:"1px solid rgba(255,255,255,0.06)" }}>
              <div style={{ fontSize:10, color:"#81c784" }}>
                {VISAGES[c.note - 1]} {c.note}/5 · {c.premium ? "Premium" : "gratuit"} · compte de {c.anciennete_jours ?? "?"} j · {LANGUES[c.langue] || c.langue} · {new Date(c.created_at).toLocaleDateString("fr-FR")}
                {c.test && <span style={{ color:"#f9a825", fontWeight:700 }}> · test</span>}
              </div>
              <div style={{ fontSize:12, color:"#e8f5e9", overflowWrap:"anywhere" }}>{c.manque}</div>
            </div>
          ))}
          <div style={{ fontSize:10, color:"#4a7c5c", marginTop:8, lineHeight:1.5 }}>
            Comptes admins et de test hors de la moyenne ({donnees.tests} réponse{donnees.tests > 1 ? "s" : ""}) ; leurs commentaires portent « test ». Jamais d'email ni de nom.
          </div>
        </>
      )}
    </div>
  );
}
