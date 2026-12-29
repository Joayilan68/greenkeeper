// src/components/EtapesPrintemps.jsx
// Étapes du plan de printemps (planPrintemps, src/lib/printemps.js) avec leurs dates : page du compte (src/pages/Printemps.jsx) et page
// du visiteur (src/pages/PrintempsVisiteur.jsx).
import { jourMois, nomMois, t } from "../lib/langue";

const quand = (e) => e.date
  ? t("vers le {date}", { date: jourMois(e.date, "short") })
  : e.periode ? t("du {debut} au {fin}", { debut: jourMois(e.periode.debut, "short"), fin: jourMois(e.periode.fin, "short") })
  : e.mois.length > 1 ? `${nomMois(e.mois[0])}-${nomMois(e.mois[e.mois.length - 1])}` : t("en {mois}", { mois: nomMois(e.mois[0]) });

export default function EtapesPrintemps({ etapes }) {
  return etapes.map(e => (
    <div key={e.cle} style={{ display:"flex", gap:10, padding:"8px 0", borderBottom:"1px solid rgba(255,255,255,0.06)", opacity: e.passee ? 0.45 : 1 }}>
      <span style={{ fontSize:18 }}>{e.icone}</span>
      <div style={{ flex:1, minWidth:0 }}>
        <div style={{ display:"flex", justifyContent:"space-between", gap:8 }}>
          <span style={{ fontSize:13, fontWeight:700, color:"#e8f5e9" }}>{t(e.label)}</span>
          <span style={{ fontSize:11, fontWeight:700, color:"#a5d6a7", whiteSpace:"nowrap" }}>{quand(e)}</span>
        </div>
        <div style={{ fontSize:11, color:"#81c784", lineHeight:1.5, marginTop:2 }}>{t(e.detail, e.vars)}</div>
      </div>
    </div>
  ));
}
