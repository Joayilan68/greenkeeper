import { useNavigate } from "react-router-dom";
import { card } from "../lib/styles";
import { compteARebours } from "../lib/printemps";
import { jourMois } from "../lib/planEntretien";

const dateCourte = (d) => jourMois(d, "short");

// D'où vient la date : celle d'une année normale dans la zone, ajustée du 1er février au 30 avril à la météo du jardin
function origine({ tonte, ecart, zone }) {
  const date = jourMois(tonte);
  if (ecart === null) return `Vers le ${date} une année normale en zone ${zone}. À partir du 1er février, cette date s'ajuste à la météo de ton jardin.`;
  if (ecart <= -3) return `Vers le ${date}, ${-ecart} jours plus tôt qu'une année normale : il a fait plus doux que d'habitude chez toi.`;
  if (ecart >= 3) return `Vers le ${date}, ${ecart} jours plus tard qu'une année normale : il a fait plus froid que d'habitude chez toi.`;
  return `Vers le ${date}, comme une année normale en zone ${zone}. Date ajustée chaque jour à la météo de ton jardin.`;
}

// Tableau de bord, du 1er novembre à la 1re tonte : garder le lien avec son gazon pendant l'hiver.
// enAttente : météo pas encore arrivée ; de février à avril, sa date peut changer, la carte l'attend
export default function CompteARebours({ profile, weather, history, enAttente, isPaid }) {
  const navigate = useNavigate();
  const c = compteARebours(profile, weather, history);
  if (!c || (enAttente && [1, 2, 3].includes(new Date().getMonth()))) return null;
  const soilTemp = weather?.soil_temp;

  const titre = c.jours <= 0 ? "C'est le moment de la 1re tonte !"
    : c.jours > 30 ? `1re tonte dans ~${Math.round(c.jours / 7)} semaines`
    : `1re tonte dans ~${c.jours} jour${c.jours > 1 ? "s" : ""}`;
  const solChaud = typeof soilTemp === "number" && soilTemp >= c.solPousse;

  return (
    <div data-tuile="accueil-compte-a-rebours" style={{ ...card(), background:"linear-gradient(135deg,rgba(129,199,132,0.14),rgba(13,43,26,0.6))", border:"1px solid rgba(129,199,132,0.3)" }}>
      <div style={{ fontSize:11, fontWeight:800, color:"#81c784", letterSpacing:1, textTransform:"uppercase" }}>🌱 Compte à rebours du printemps</div>
      <div style={{ fontSize:18, fontWeight:900, color:"#F1F8F2", margin:"6px 0 2px" }}>{titre}</div>
      <div style={{ fontSize:11, color:"#81c784", lineHeight:1.5 }}>{origine(c)}</div>
      <div style={{ height:6, background:"rgba(255,255,255,0.08)", borderRadius:4, margin:"10px 0" }}>
        <div style={{ width:`${Math.round(c.progression * 100)}%`, height:"100%", borderRadius:4, background:"linear-gradient(90deg,#43a047,#a5d6a7)" }} />
      </div>

      {c.jalons.map(j => (
        <div key={j.label} style={{ display:"flex", gap:8, fontSize:12, padding:"4px 0", color:"#e8f5e9" }}>
          <span>{j.icone}</span><span style={{ flex:1 }}>{j.label}</span>
          <span style={{ color:"#a5d6a7", fontWeight:700, whiteSpace:"nowrap" }}>{dateCourte(j.date)}</span>
        </div>
      ))}

      <div style={{ fontSize:11, color:"#a5d6a7", marginTop:8, lineHeight:1.5 }}>
        {typeof soilTemp === "number"
          ? `🌡️ Sol aujourd'hui : ${Math.round(soilTemp)}°C — l'herbe repart vers ${c.solPousse}°C.${solChaud && c.jours > 0 && c.jours <= 30 ? " Ça se réchauffe : dès que l'herbe a nettement poussé, tonds un jour sec, même avant cette date." : ""}`
          : isPaid ? "🌡️ Température du sol indisponible pour le moment."
          : "🌡️ En Premium, suis la température réelle de ton sol pour savoir quand l'herbe repart."}
      </div>
      <button onClick={() => navigate("/printemps")} style={{ marginTop:10, width:"100%", background:"rgba(67,160,71,0.25)", border:"1px solid rgba(129,199,132,0.4)", borderRadius:10, padding:"9px 12px", color:"#e8f5e9", fontSize:12, fontWeight:700, cursor:"pointer" }}>
        📋 Mon plan de printemps et ma liste d'achats →
      </button>
    </div>
  );
}
