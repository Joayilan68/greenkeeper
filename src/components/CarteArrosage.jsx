import { card } from "../lib/styles";
import { localeActive, t, tn } from "../lib/langue";

// Arrosage connecté : zones et, dans « Aujourd'hui », les propositions à valider
export default function CarteArrosage({ arrosage, proposition, onCommande, envoi }) {
  return (
    <div style={{ ...card(), border:"1px solid rgba(100,181,246,0.3)" }}>
      <div style={{ fontSize:14, fontWeight:800, color:"#F1F8F2" }}>💧 {arrosage.nom}</div>
      <div style={{ fontSize:12, color:"#90caf9", margin:"4px 0 6px" }}>
        {arrosage.marque === "gardena" ? "Gardena" : "Rachio"} · {tn("{n} zone", "{n} zones", arrosage.zones.length)}
        {arrosage.suspendu === "veille" ? t(" · en veille") : arrosage.suspendu ? t(" · programmes suspendus") : ""}
        {arrosage.enLigne === false ? t(" · hors ligne") : ""}
      </div>
      {typeof arrosage.capteur?.humidite === "number" && (
        <div style={{ fontSize:11, color:"#90caf9", marginBottom:6 }}>
          {t("🌱 Capteur : sol à {humidite} % d'humidité", { humidite: arrosage.capteur.humidite })}{typeof arrosage.capteur.temperature === "number" ? `, ${String(arrosage.capteur.temperature).replace(".", ",")} °C` : ""}
          {" "}{t("(relevé à {heure})", { heure: new Date(arrosage.capteur.at).toLocaleTimeString(localeActive(), { hour:"2-digit", minute:"2-digit" }) })}
        </div>
      )}
      {proposition && onCommande && (
        <div style={{ marginTop:8, background:"rgba(255,255,255,0.05)", borderRadius:10, padding:"10px 12px" }}>
          <div style={{ fontSize:12, color:"#e8f5e9", marginBottom: proposition.boutons.length ? 8 : 0, lineHeight:1.5 }}>💡 {proposition.message}</div>
          {proposition.boutons.map(b => (
            <button key={`${b.commande}-${b.zone || ""}`} onClick={() => onCommande(b)} disabled={envoi}
              style={{ width:"100%", marginBottom:6, background:"linear-gradient(135deg,#1e88e5,#1565c0)", color:"#fff", border:"none", borderRadius:10, padding:"10px 12px", fontSize:13, fontWeight:800, cursor:"pointer", opacity: envoi ? 0.6 : 1 }}>
              {envoi ? t("Envoi au programmateur…") : b.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
