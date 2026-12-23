import { useEffect } from "react";
import { card } from "../lib/styles";
import { marques as MARQUES } from "../lib/arrosages.json";
import { localeActive, t, tn } from "../lib/langue";

const nombre = (v) => v.toLocaleString(localeActive(), { maximumFractionDigits: 1 });
const heure = (date) => new Date(date).toLocaleTimeString(localeActive(), { hour:"2-digit", minute:"2-digit" });

// Arrosage connecté : zones, arrosage en route (arrêt possible) et, dans « Aujourd'hui », les propositions à valider.
// onCommande envoie la commande validée ; onFin relit l'état quand l'arrosage en route se termine
export default function CarteArrosage({ arrosage, proposition, onCommande, onFin, envoi }) {
  const enCours = arrosage.en_cours;
  useEffect(() => {
    if (!enCours || !onFin) return;
    const id = setTimeout(onFin, Math.max(0, Date.parse(enCours.fin) - Date.now()) + 2000);
    return () => clearTimeout(id);
  }, [enCours?.fin]); // eslint-disable-line

  const bouton = (b, fond = "linear-gradient(135deg,#1e88e5,#1565c0)") => (
    <button key={`${b.commande}-${b.zone || ""}`} onClick={() => onCommande(b)} disabled={envoi}
      style={{ width:"100%", marginTop:8, background:fond, color:"#fff", border:"none", borderRadius:10, padding:"10px 12px", fontSize:13, fontWeight:800, cursor:"pointer", opacity: envoi ? 0.6 : 1 }}>
      {envoi ? t("Envoi au programmateur…") : b.label}
    </button>
  );
  const nomZone = (id) => arrosage.zones.find(z => z.id === id)?.nom;

  return (
    <div style={{ ...card(), border:"1px solid rgba(100,181,246,0.3)" }}>
      <div style={{ fontSize:14, fontWeight:800, color:"#F1F8F2" }}>{arrosage.zones.length ? "💧" : "🌱"} {arrosage.nom}</div>
      <div style={{ fontSize:12, color:"#90caf9", margin:"4px 0 6px" }}>
        {MARQUES[arrosage.marque].nom}{arrosage.zones.length > 0 && <> · {tn("{n} zone", "{n} zones", arrosage.zones.length)}</>}
        {arrosage.suspendu === "veille" ? t(" · en veille") : arrosage.suspendu ? t(" · programmes suspendus") : ""}
        {arrosage.enLigne === false ? t(" · hors ligne") : ""}
      </div>
      {typeof arrosage.capteur?.humidite === "number" && (
        <div style={{ fontSize:11, color:"#90caf9", marginBottom:6 }}>
          {t("🌱 Capteur : sol à {humidite} % d'humidité", { humidite: nombre(arrosage.capteur.humidite) })}{typeof arrosage.capteur.temperature === "number" ? `, ${nombre(arrosage.capteur.temperature)} °C` : ""}
          {" "}{t("(relevé à {heure})", { heure: heure(arrosage.capteur.at) })}
        </div>
      )}
      {arrosage.vannes_ouvertes?.map(v => (
        <div key={v.zone} style={{ marginTop:8, background:"rgba(239,83,80,0.15)", border:"1px solid rgba(239,83,80,0.5)", borderRadius:10, padding:"10px 12px", fontSize:12, color:"#ffcdd2", lineHeight:1.5 }}>
          {t("⚠️ « {vanne} » n'a pas confirmé sa fermeture : vérifie qu'elle est fermée, sinon ferme le robinet. L'app continue de lui envoyer l'arrêt.", { vanne: v.nom })}
          {onCommande && bouton({ commande:"arreter", zone:v.zone, label:t("⏹️ Renvoyer l'arrêt") }, "#c62828")}
        </div>
      ))}
      {enCours && (
        <div style={{ marginTop:8, background:"rgba(30,136,229,0.18)", borderRadius:10, padding:"10px 12px", fontSize:12, color:"#e3f2fd", lineHeight:1.5 }}>
          {t("💦 {zone} : arrosage en route, arrêt prévu à {heure}.", { zone: nomZone(enCours.zone), heure: heure(enCours.fin) })}
          {onCommande && bouton({ commande:"arreter", zone:enCours.zone, label:t("⏹️ Arrêter l'arrosage") }, "#c62828")}
        </div>
      )}
      {proposition && onCommande && (
        <div style={{ marginTop:8, background:"rgba(255,255,255,0.05)", borderRadius:10, padding:"10px 12px" }}>
          <div style={{ fontSize:12, color:"#e8f5e9", lineHeight:1.5 }}>💡 {proposition.message}</div>
          {proposition.boutons.map(b => bouton(b))}
        </div>
      )}
    </div>
  );
}
