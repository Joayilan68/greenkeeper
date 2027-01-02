import { createContext, useContext, useState, useEffect } from "react";
import { computeAlerts } from "./lawn";
import { zoneMeteo } from "./planEntretien";
import { lieuDuJardin, PROFIL_CHANGE } from "./useProfile";

export const WeatherContext = createContext(null);

export function WeatherProvider({ children, isPaid }) {
  const [location, setLocation]     = useState(() => {
    try { return JSON.parse(localStorage.getItem("gk_location")) || null; } catch { return null; }
  });
  const [locationName, setLocName]  = useState(() => localStorage.getItem("gk_location_name") || "");
  // Commune du profil : météo quand le téléphone n'a pas donné sa position, et date de la 1re tonte dans tous les cas
  // (le même lieu que pour les notifications et Bob)
  const [jardin, setJardin]         = useState(lieuDuJardin);
  const lieu = location || jardin;
  const [weather, setWeather]       = useState(null);
  const [station, setStation]       = useState(null); // dernière mesure de la station connectée (Mes équipements)
  const [recueLe, setRecueLe]       = useState(null); // Open-Meteo en panne : date de la dernière météo reçue, servie à la place
  const [weekWeather, setWeek]      = useState([]);
  const [alerts, setAlerts]         = useState([]);
  const [loading, setLoading]       = useState(false);
  const [locLoading, setLocLoading] = useState(false);
  const [error, setError]           = useState(null); // « position » (refusée ou absente) ou « meteo » (service en panne)
  const [lue, setLue]               = useState(false); // une réponse (ou une panne) est arrivée pour le lieu connu

  // Auto-geolocate on mount — Premium uniquement
  // (demande permission GPS visible → réservé aux abonnés)
  useEffect(() => {
    if (!isPaid) return;
    if (location) return; // already have location
    fetchLocation();
  }, [isPaid]);

  useEffect(() => {
    const relire = () => setJardin((avant) => {
      const relu = lieuDuJardin();
      return JSON.stringify(relu) === JSON.stringify(avant) ? avant : relu;
    });
    window.addEventListener(PROFIL_CHANGE, relire);
    return () => window.removeEventListener(PROFIL_CHANGE, relire);
  }, []);

  // Fetch météo dès qu'un lieu est connu (position du téléphone, sinon commune du profil) — TOUS les utilisateurs
  // L'affichage reste Premium (Today.jsx, MyLawn.jsx) mais les données de blocage
  // (pluie, gel, vent) sont nécessaires pour buildActions() même en Free.
  // Dépend aussi de isPaid : quand le statut Premium se résout après le 1er render,
  // on refait le fetch pour récupérer l'ET₀/sol (sinon la 1re requête part en free).
  useEffect(() => {
    if (!lieu) return; // pas de lieu = pas de fetch (normal)
    let remplacee = false; // position du téléphone reçue après la commune, statut Premium connu : la dernière demande gagne
    fetchWeather(lieu, () => remplacee);
    return () => { remplacee = true; };
  }, [location, jardin, isPaid]); // eslint-disable-line

  const fetchLocation = () => {
    if (!navigator.geolocation) { setError("position"); return; }
    setLocLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude: lat, longitude: lon } = pos.coords;
        const loc = { lat, lon };
        setLocation(loc);
        localStorage.setItem("gk_location", JSON.stringify(loc));
        try {
          const r = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json`);
          const d = await r.json();
          const name = d.address?.city || d.address?.town || d.address?.village || d.address?.county || "";
          setLocName(name);
          localStorage.setItem("gk_location_name", name);
        } catch {}
        setLocLoading(false);
      },
      () => { setError("position"); setLocLoading(false); }
    );
  };

  const fetchWeather = async (loc, remplacee) => {
    setLoading(true); setError(null);
    const { lat, lon } = loc;
    try {
      // Jeton Clerk : le serveur applique les mesures de la station connectée de l'utilisateur au jour 0
      const token = await window.Clerk?.session?.getToken().catch(() => null);
      const r = await fetch(`/api/weather?lat=${lat}&lon=${lon}&premium=${isPaid ? "true" : "false"}${jardin ? `&jardin=${jardin.lat},${jardin.lon}&zone=${zoneMeteo(jardin)}&alt=${jardin.alt ?? ""}` : ""}`,
        token ? { headers: { Authorization: `Bearer ${token}` } } : undefined);
      const d = await r.json();
      if (remplacee()) return;
      setStation(d.station || null);
      setRecueLe(d.recue_le || null);
      const daily = d.daily;
      const days = daily.time.map((date, i) => ({
        date,
        temp_max:  daily.temperature_2m_max[i],
        temp_min:  daily.temperature_2m_min[i],
        precip:    daily.precipitation_sum[i],
        precip_veille: i ? daily.precipitation_sum[i - 1] : daily.precip_veille ?? undefined,
        code:      daily.weathercode[i],
        humidity:  daily.relative_humidity_2m_mean[i],
        wind:      daily.windspeed_10m_max[i],
        // Données agronomiques Premium (présentes seulement si premium=true côté API)
        et0:           daily.et0 ? daily.et0[i] : null,
        soil_temp:     daily.soil_temp ? daily.soil_temp[i] : null,
        soil_moisture: daily.soil_moisture ? daily.soil_moisture[i] : null,
        // Capteur de sol du jardin (api/weather.js) : mesure du jour, lue par le calcul d'arrosage (lawn.js)
        sol:           i === 0 ? d.sol || null : null,
        // 1re tonte ajustée à la météo du jardin, du 1er février au 30 avril (planEntretien.js, printemps.js)
        premiere_tonte: i === 0 ? daily.premiere_tonte || null : null,
      }));
      setWeek(days);
      setWeather(days[0]);
      setAlerts(computeAlerts(days));
    } catch {
      if (remplacee()) return;
      setError("meteo");
    }
    setLoading(false);
    setLue(true);
  };

  const refreshLocation = () => {
    localStorage.removeItem("gk_location");
    localStorage.removeItem("gk_location_name");
    setLocation(null);
    setLocName("");
    fetchLocation();
  };

  return (
    <WeatherContext.Provider value={{
      location, locationName: location ? locationName : jardin?.nom || "", weather, weekWeather, alerts, station, recueLe,
      loading, locLoading, error, fetchLocation, refreshLocation, isPaid,
      enAttente: Boolean(lieu) && !lue,
    }}>
      {children}
    </WeatherContext.Provider>
  );
}

export function useWeather() {
  return useContext(WeatherContext);
}
