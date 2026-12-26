import { useWeather } from "../lib/useWeather";
import { jourMois, localeActive, t } from "../lib/langue";

// Open-Meteo ne répond pas : l'app se sert de la dernière météo reçue (api/weather.js) et dit de quand elle date
export default function MeteoGardee() {
  const { recueLe } = useWeather() || {};
  if (!recueLe) return null;
  const le = new Date(recueLe);
  return (
    <div role="status" style={{ fontSize:11, color:"#ffe082", lineHeight:1.5, margin:"-4px 4px 12px" }}>
      {t("⏳ Le service météo ne répond pas : l'app se sert des prévisions reçues le {date} à {heure}.",
        { date: jourMois(le), heure: le.toLocaleTimeString(localeActive(), { hour:"2-digit", minute:"2-digit" }) })}
    </div>
  );
}
