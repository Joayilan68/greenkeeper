// api/premiereTonte.cjs
// Date de la 1re tonte de l'année dans un jardin (base, « Règles complémentaires » n° 1 et 22 ; demande de Jordan du
// 23/12/2026) : la date de la zone (src/lib/zonesGazon.json) est celle d'une année normale, jamais une date obligatoire. Du
// 1er février au 30 avril, la chaleur reçue au jardin depuis le 1er février est comparée à celle d'une année normale dans sa
// zone (src/lib/chaleurNormale.json) : l'herbe est prête le jour où le jardin a reçu autant de chaleur que la zone à sa date,
// jamais avant le 1er mars. En altitude, le même jour arrive plus tard (base, « Pays et zones » n° 11) : la chaleur normale du jardin est
// celle de sa zone, retardée d'autant, et le calcul continue en mai. Au-delà des 7 jours de prévision, la suite de la saison est supposée normale.
// Servie avec la météo (api/weather.js, daily.premiere_tonte), calculée une fois par jour et par lieu (weather_cache) : la
// même date pour l'app, les notifications, Bob et l'accueil des visiteurs, qui gardent celle de la zone quand elle manque.

const { ZONES, zoneEnAltitude, zoneFromLatLon } = require("./parcoursEngine.cjs");
const NORMALE = require("../src/lib/chaleurNormale.json");

const JOUR = 86400000;
const rang = (an, [mois, jour]) => Math.round((Date.UTC(an, mois - 1, jour) - Date.UTC(an, 1, 1)) / JOUR); // 0 = 1er février

// Chaleur normale de la zone à un jour donné, et jour où une année normale atteint une chaleur donnée (droite entre deux points)
function chaleurNormale(zone, jour) {
  if (jour <= 0) return 0;
  const c = NORMALE.zones[zone], k = Math.min(c.length - 2, Math.floor(jour / NORMALE.pas));
  return c[k] + (c[k + 1] - c[k]) * (jour / NORMALE.pas - k);
}
function jourNormal(zone, chaleur) {
  const c = NORMALE.zones[zone], suivant = c.findIndex((x) => x >= chaleur);
  const k = suivant < 0 ? c.length - 2 : Math.max(0, suivant - 1);
  return Math.max(0, (k + (chaleur - c[k]) / (c[k + 1] - c[k])) * NORMALE.pas);
}

// Chaleur cumulée depuis le 1er février, un nombre par jour ; un jour sans mesure reprend la moyenne de la veille. avant : chaleur normale
// à un jour donné, pour les premiers jours de février qu'Open-Meteo ne donne plus en mai (92 jours passés au plus)
function cumuler(daily, an, avant) {
  const debut = daily?.time?.[0], manquants = debut ? Math.max(0, rang(an, debut.split("-").slice(1).map(Number))) : 0;
  if (!debut || (manquants && !avant)) throw new Error("températures incomplètes depuis le 1er février");
  let total = manquants ? avant(manquants) : 0, moyenne = 0;
  return Array.from({ length: manquants }, (_, i) => avant(i + 1)).concat(daily.time.flatMap((jour, i) => {
    if (jour < `${an}-02-01`) return [];
    const min = daily.temperature_2m_min?.[i], max = daily.temperature_2m_max?.[i];
    if (typeof min === "number" && typeof max === "number") moyenne = Math.min(NORMALE.chaleurMax, Math.max(0, (min + max) / 2));
    total += moyenne;
    return [total];
  }));
}

// cumul : du 1er février au dernier jour de prévision. ecart : jours par rapport à une année normale à cette altitude (négatif = en avance)
function dateAjustee(zone, an, cumul, alt) {
  const plaine = rang(an, ZONES[zone].premiereTonte), { retard } = zoneEnAltitude(zone, alt), repere = plaine + retard;
  const cible = chaleurNormale(zone, plaine), dernier = cumul.length - 1;
  let jour = cumul.findIndex((c) => c >= cible);
  if (jour < 0) jour = Math.max(dernier + 1, Math.round(retard + jourNormal(zone, chaleurNormale(zone, dernier - retard) + cible - cumul[dernier])));
  jour = Math.max(jour, rang(an, NORMALE.auPlusTot));
  return { date: new Date(Date.UTC(an, 1, 1 + jour)).toISOString().slice(0, 10), ecart: jour - repere, zone };
}

// Températures du lieu depuis le 1er février (Open-Meteo : mesures, puis 7 jours de prévision). null hors saison, dans un pays
// non couvert (zone « hors »). Températures manquantes (erreur signalée) : date calculée il y a moins de 7 jours pour ce lieu,
// sinon null ; la météo part quand même.
async function premiereTonte({ supabase, lat, lon, alt, zone, apiKey, maintenant = new Date() }) {
  const jourParis = maintenant.toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
  const [an, mois, jour] = jourParis.split("-").map(Number);
  if (zone === "hors" || mois < 2 || mois > 5 || !(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return null;
  if (!(zone in ZONES)) zone = zoneFromLatLon(lat, lon);
  const { retard } = zoneEnAltitude(zone, alt);
  if (mois === 5 && !retard) return null;
  const cle = `${lat.toFixed(2)}_${lon.toFixed(2)}_tonte_${zone}_${Math.round(alt) || 0}`;
  let gardee = null;
  try {
    gardee = supabase && (await supabase.from("weather_cache").select("data").eq("cache_key", cle).maybeSingle()).data?.data;
    if (gardee?.jour === jourParis) return gardee;
    const r = await fetch(`https://customer-api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}`
      + `&daily=temperature_2m_max,temperature_2m_min&timezone=auto&past_days=${Math.min(92, rang(an, [mois, jour]) + 1)}&forecast_days=7`
      + `&apikey=${encodeURIComponent(apiKey)}`, { signal: AbortSignal.timeout(3000) });
    if (!r.ok) throw new Error(`Open-Meteo : HTTP ${r.status}`);
    const tonte = { jour: jourParis, ...dateAjustee(zone, an, cumuler((await r.json()).daily, an, mois === 5 && ((j) => chaleurNormale(zone, j - retard))), alt) };
    await supabase?.from("weather_cache").upsert({ cache_key: cle, data: tonte, fetched_at: maintenant.toISOString(),
      expires_at: new Date(maintenant.getTime() + JOUR).toISOString() }, { onConflict: "cache_key" });
    return tonte;
  } catch (e) {
    await require("./alerting.cjs").reportServerError("Météo — date de la 1re tonte", e);
    return gardee?.jour > new Date(maintenant.getTime() - 7 * JOUR).toISOString().slice(0, 10) ? gardee : null;
  }
}

module.exports = { premiereTonte, dateAjustee, cumuler };
