import { useNavigate } from "react-router-dom";
import NoteJardin from "./NoteJardin";
import { card } from "../lib/styles";
import { compteARebours } from "../lib/printemps";
import { jourMois, t, tn } from "../lib/langue";
import { zoneEcrite } from "../lib/planEntretien";

const dateCourte = (d) => jourMois(d, "short");

// D'où vient la date : celle d'une année normale dans la zone, ajustée du 1er février au 30 avril à la météo du jardin
function origine({ tonte, ecart }, profile) {
  const v = { date: jourMois(tonte), ou: zoneEcrite(profile).ou, n: Math.abs(ecart) };
  if (ecart === null) return t("Vers le {date} une année normale {ou}. À partir du 1er février, cette date s'ajuste à la météo de ton jardin.", v);
  if (ecart <= -3) return t("Vers le {date}, {n} jours plus tôt qu'une année normale : il a fait plus doux que d'habitude chez toi.", v);
  if (ecart >= 3) return t("Vers le {date}, {n} jours plus tard qu'une année normale : il a fait plus froid que d'habitude chez toi.", v);
  return t("Vers le {date}, comme une année normale {ou}. Date ajustée chaque jour à la météo de ton jardin.", v);
}

// Tableau de bord, du 1er novembre à la 1re tonte : garder le lien avec son gazon pendant l'hiver.
// enAttente : météo pas encore arrivée ; de février à avril, sa date peut changer, la carte l'attend
export default function CompteARebours({ profile, weather, history, enAttente, isPaid }) {
  const navigate = useNavigate();
  const c = compteARebours(profile, weather, history);
  if (!c || (enAttente && [1, 2, 3].includes(new Date().getMonth()))) return null;
  const soilTemp = weather?.soil_temp;

  const titre = c.jours <= 0 ? t("C'est le moment de la 1re tonte !")
    : c.jours > 30 ? t("1re tonte dans ~{n} semaines", { n: Math.round(c.jours / 7) })
    : tn("1re tonte dans ~{n} jour", "1re tonte dans ~{n} jours", c.jours);
  const solChaud = typeof soilTemp === "number" && soilTemp >= c.solPousse;

  return (
    <div data-tuile="accueil-compte-a-rebours" style={{ ...card(), background:"linear-gradient(135deg,rgba(129,199,132,0.14),rgba(13,43,26,0.6))", border:"1px solid rgba(129,199,132,0.3)" }}>
      <div style={{ fontSize:11, fontWeight:800, color:"#81c784", letterSpacing:1, textTransform:"uppercase" }}>{t("🌱 Compte à rebours du printemps")}</div>
      <div style={{ fontSize:18, fontWeight:900, color:"#F1F8F2", margin:"6px 0 2px" }}>{titre}</div>
      <div style={{ fontSize:11, color:"#81c784", lineHeight:1.5 }}>{origine(c, profile)}</div>
      <NoteJardin lieu={profile} style={{ margin:"8px 0 0" }} />
      <div style={{ height:6, background:"rgba(255,255,255,0.08)", borderRadius:4, margin:"10px 0" }}>
        <div style={{ width:`${Math.round(c.progression * 100)}%`, height:"100%", borderRadius:4, background:"linear-gradient(90deg,#43a047,#a5d6a7)" }} />
      </div>

      {c.jalons.map(j => (
        <div key={j.label} style={{ display:"flex", gap:8, fontSize:12, padding:"4px 0", color:"#e8f5e9" }}>
          <span>{j.icone}</span><span style={{ flex:1 }}>{t(j.label)}</span>
          <span style={{ color:"#a5d6a7", fontWeight:700, whiteSpace:"nowrap" }}>{dateCourte(j.date)}</span>
        </div>
      ))}

      <div style={{ fontSize:11, color:"#a5d6a7", marginTop:8, lineHeight:1.5 }}>
        {typeof soilTemp === "number"
          ? t("🌡️ Sol aujourd'hui : environ {sol}°C — l'herbe repart vers {pousse}°C.", { sol: Math.round(soilTemp), pousse: c.solPousse })
            + (solChaud && c.jours > 0 && c.jours <= 30 ? " " + t("Ça se réchauffe : dès que l'herbe a nettement poussé, tonds un jour sec, même avant cette date.") : "")
          : isPaid ? t("🌡️ Température du sol indisponible pour le moment.")
          : t("🌡️ En Premium, suis chaque jour la température estimée de ton sol pour savoir quand l'herbe repart.")}
      </div>
      <button onClick={() => navigate("/printemps")} style={{ marginTop:10, width:"100%", background:"rgba(67,160,71,0.25)", border:"1px solid rgba(129,199,132,0.4)", borderRadius:10, padding:"9px 12px", color:"#e8f5e9", fontSize:12, fontWeight:700, cursor:"pointer" }}>{t("📋 Mon plan de printemps et ma liste d'achats →")}</button>
    </div>
  );
}
