// api/equipements.cjs
// Équipements connectés (table equipements, accès serveur uniquement) : clés d'accès chiffrées,
// connecteurs Ecowitt, Netatmo et Davis (station météo), Husqvarna Automower et Gardena SILENO (robot tondeuse), Gardena
// (arrosage ; autres marques : api/arrosages.cjs), box domotiques (api/boxes.cjs), caméras (api/cameras.cjs), capteurs de sol,
// application des mesures du jardin à la météo du jour, arrêt automatique des vannes sans durée (table arrets_arrosage).
// Utilisé par api/objets.js (écran « Mes équipements »), api/weather.js (app), api/send.js
// (notifications) et api/bobContext.cjs (Bob). Aucune donnée n'est gardée au-delà de la dernière mesure.

const crypto = require("crypto");
const { marques: ARROSAGES } = require("../src/lib/arrosages.json");
const { MARQUES, ecowitt } = require("./arrosages.cjs");
const { BOXES } = require("./boxes.cjs");
const { CAMERAS } = require("./cameras.cjs");
const { fuseauJardin } = require("./parcoursEngine.cjs");
const { aTraduire } = require("./langue.cjs");
const CONNECTEURS_ARROSAGE = { ...MARQUES, ...Object.fromEntries(Object.entries(BOXES).map(([id, box]) => [id, box.arrosage])) };

const FRAICHEUR_MS = 10 * 60 * 1000;   // mesure relue au plus toutes les 10 minutes
const FRAICHEUR_DAVIS_MS = 15 * 60 * 1000; // Davis : le rythme de ses relevés, écrit dans notre demande d'accord
const VALIDITE_MS = 3 * 3600 * 1000;   // au-delà de 3 h, une mesure ne décrit plus la journée en cours

// ── Chiffrement des clés d'accès (AES-256-GCM, clé dérivée de EQUIPEMENTS_SECRET) ────────────
function cle() {
  const secret = process.env.EQUIPEMENTS_SECRET;
  if (!secret) throw new Error("EQUIPEMENTS_SECRET non configuré");
  return crypto.createHash("sha256").update(secret).digest();
}

function chiffrer(obj) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", cle(), iv);
  const data = Buffer.concat([c.update(JSON.stringify(obj), "utf8"), c.final()]);
  return [iv, c.getAuthTag(), data].map(b => b.toString("base64")).join(".");
}

function dechiffrer(texte) {
  const [iv, tag, data] = String(texte).split(".").map(s => Buffer.from(s, "base64"));
  const d = crypto.createDecipheriv("aes-256-gcm", cle(), iv);
  d.setAuthTag(tag);
  return JSON.parse(Buffer.concat([d.update(data), d.final()]).toString("utf8"));
}

// ── Ecowitt (API v3, doc.ecowitt.net) : clés créées par le propriétaire de la station ─────────
// Stations météo du compte Ecowitt (type 1 ; les caméras Ecowitt sont de type 2)
async function stationsEcowitt(cles) {
  return ((await ecowitt(cles, "list", { limit: 50 }))?.list || []).filter(s => s.type === 1 && s.mac).map(s => ({ mac: s.mac, nom: s.name || s.mac }));
}

async function mesuresEcowitt({ mac, ...cles }) {
  const d = await ecowitt(cles, "real_time", { mac, call_back: "all", temp_unitid: 1, rainfall_unitid: 12, wind_speed_unitid: 7 }); // °C, mm, km/h
  const val = (o) => { const v = parseFloat(o?.value); return Number.isFinite(v) ? v : null; };
  const pluie = d?.rainfall ? d.rainfall : d?.rainfall_piezo; // pluviomètre à auget, sinon piézo
  const m = {
    temp: val(d?.outdoor?.temperature),
    humidite: val(d?.outdoor?.humidity),
    pluie_jour: val(pluie?.daily),
    vent: val(d?.wind?.wind_speed),
    rafale: val(d?.wind?.wind_gust),
    sol_humidite: val(d?.soil_ch1?.soilmoisture),
  };
  if (m.temp === null && m.pluie_jour === null) throw new Error(aTraduire("La station n'envoie ni température ni pluie à Ecowitt"));
  return m;
}

// ── Netatmo (dev.netatmo.com) : connexion OAuth sur le site de Netatmo, accès en lecture (read_station) ──
// Jetons chiffrés dans equipements.secret ; le jeton d'accès vaut 3 h et le jeton de renouvellement change à chaque
// renouvellement (réenregistré). Mesures ramenées aux valeurs Ecowitt : module extérieur (température, humidité),
// pluviomètre (pluie depuis minuit), anémomètre ; une mesure de module de plus de 3 h est ignorée.
const NETATMO = "https://api.netatmo.com";

function urlConnexionNetatmo(userId, redirectUri) {
  return `${NETATMO}/oauth2/authorize?${new URLSearchParams({
    client_id: process.env.NETATMO_CLIENT_ID, redirect_uri: redirectUri, scope: "read_station", state: etatSigne(userId, "netatmo"),
  })}`;
}

async function jetonsNetatmo(params) {
  const r = await fetch(`${NETATMO}/oauth2/token`, {
    method: "POST", signal: AbortSignal.timeout(8000),
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8", Accept: "application/json" },
    body: new URLSearchParams({ client_id: process.env.NETATMO_CLIENT_ID, client_secret: process.env.NETATMO_CLIENT_SECRET, ...params }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.access_token) throw new Error(aTraduire("{marque} : connexion refusée ({raison})", { marque: "Netatmo", raison: d.error_description || d.error || r.status }));
  return { access: d.access_token, refresh: d.refresh_token, expire: Date.now() + (Number(d.expires_in) || 10800) * 1000 };
}

// Jeton d'accès valable (renouvelé et réenregistré s'il expire dans moins de 2 minutes)
async function accesNetatmo(supabase, eq) {
  const j = dechiffrer(eq.secret);
  if (j.expire - Date.now() > 120000) return j.access;
  if (!j.refresh) throw new Error(aTraduire("Connexion Netatmo expirée : reconnecte ta station"));
  const neuf = await jetonsNetatmo({ grant_type: "refresh_token", refresh_token: j.refresh });
  neuf.refresh = neuf.refresh || j.refresh;
  await supabase.from("equipements").update({ secret: chiffrer(neuf) }).eq("id", eq.id);
  return neuf.access;
}

function mesuresModulesNetatmo(station) {
  const recent = (m) => m?.dashboard_data && Date.now() - m.dashboard_data.time_utc * 1000 < VALIDITE_MS ? m.dashboard_data : null;
  const module = (type) => recent((station.modules || []).find(m => m.type === type));
  const num = (v) => typeof v === "number" ? v : null;
  const ext = module("NAModule1"), pluie = module("NAModule3"), vent = module("NAModule2"); // extérieur, pluviomètre, anémomètre
  return {
    temp: num(ext?.Temperature), humidite: num(ext?.Humidity), pluie_jour: num(pluie?.sum_rain_24),
    vent: num(vent?.WindStrength), rafale: num(vent?.GustStrength), sol_humidite: null,
  };
}

// Stations météo du compte Netatmo (ou celle demandée) avec leurs mesures
async function stationsNetatmo(acces, id) {
  const r = await fetch(`${NETATMO}/api/getstationsdata?${new URLSearchParams({ get_favorites: "false", ...(id ? { device_id: id } : {}) })}`, {
    headers: { Authorization: `Bearer ${acces}` }, signal: AbortSignal.timeout(8000),
  });
  if (r.status === 401 || r.status === 403) throw new Error(aTraduire("Netatmo refuse l'accès : reconnecte ta station"));
  if (r.status === 429) throw new Error(aTraduire("Trop de demandes envoyées à {nom}, réessaie plus tard", { nom: "Netatmo" }));
  const d = await r.json().catch(() => null);
  if (!r.ok || !d?.body) throw new Error(aTraduire("{marque} : erreur {code}", { marque: "Netatmo", code: r.status }));
  return (d.body.devices || []).map(st => ({ id: st._id, nom: st.station_name || st.module_name || "Station Netatmo", mesures: mesuresModulesNetatmo(st) }));
}

async function mesuresNetatmo(supabase, eq) {
  const st = (await stationsNetatmo(await accesNetatmo(supabase, eq), eq.appareil)).find(s => s.id === eq.appareil);
  if (!st) throw new Error(aTraduire("Station introuvable sur le compte Netatmo"));
  if (st.mesures.temp === null && st.mesures.pluie_jour === null) throw new Error(aTraduire("Pas de mesure récente du module extérieur ni du pluviomètre Netatmo"));
  return st.mesures;
}

// ── Davis (WeatherLink v2, weatherlink.github.io/v2-api) : « API Key v2 » et secret créés par le propriétaire sur
// weatherlink.com. Offre gratuite : relevé des capteurs extérieurs (ISS) toutes les 15 minutes, par un WeatherLink Live
// ou une console WeatherLink ; °F et mph convertis ; un relevé de plus de 3 h est ignoré.
const WEATHERLINK = "https://api.weatherlink.com/v2";

async function appelWeatherlink({ apiKey, apiSecret }, chemin) {
  const r = await fetch(`${WEATHERLINK}/${chemin}?${new URLSearchParams({ "api-key": apiKey })}`, {
    headers: { "X-Api-Secret": apiSecret }, signal: AbortSignal.timeout(8000),
  });
  if (r.status === 401 || r.status === 403) throw new Error(aTraduire("Clé ou secret WeatherLink refusés"));
  if (r.status === 429) throw new Error(aTraduire("Limite de requêtes WeatherLink atteinte, réessaie plus tard"));
  const d = await r.json().catch(() => null);
  if (!r.ok || !d) throw new Error(aTraduire("{marque} : erreur {code}", { marque: "WeatherLink", code: r.status }));
  return d;
}

async function stationsDavis(cles) {
  return ((await appelWeatherlink(cles, "stations")).stations || []).map(s => ({ id: String(s.station_id), nom: s.station_name || "Station Davis" }));
}

async function mesuresDavis({ apiKey, apiSecret, station }) {
  const d = await appelWeatherlink({ apiKey, apiSecret }, `current/${station}`);
  const iss = (d.sensors || []).filter(s => [10, 23].includes(s.data_structure_type)) // ISS : WeatherLink Live, console WeatherLink
    .map(s => s.data?.[0]).find(r => r && Date.now() - r.ts * 1000 < VALIDITE_MS);
  const num = (v) => typeof v === "number" ? v : null;
  const celsius = (f) => f === null ? null : Math.round((f - 32) * 50 / 9) / 10;
  const kmh = (mph) => mph === null ? null : Math.round(mph * 16.09344) / 10;
  const m = {
    temp: celsius(num(iss?.temp)), humidite: num(iss?.hum), pluie_jour: num(iss?.rainfall_daily_mm),
    vent: kmh(num(iss?.wind_speed_last)), rafale: kmh(num(iss?.wind_speed_hi_last_10_min)), sol_humidite: null,
  };
  if (m.temp === null && m.pluie_jour === null) throw new Error(aTraduire("Pas de relevé récent des capteurs extérieurs Davis"));
  return m;
}

// ── Station de l'utilisateur : dernière mesure (relue si elle a plus de 10 minutes, 15 pour Davis) ──
async function mesuresStation(supabase, userId) {
  const { data: eq } = await supabase.from("equipements").select("*")
    .eq("user_id", userId).eq("type", "station").maybeSingle();
  if (!eq) return null;
  const age = eq.mesures_at ? Date.now() - Date.parse(eq.mesures_at) : Infinity;
  if (eq.mesures && age < (eq.marque === "davis" ? FRAICHEUR_DAVIS_MS : FRAICHEUR_MS)) return { ...eq.mesures, at: eq.mesures_at, nom: eq.nom, marque: eq.marque };
  try {
    const mesures = eq.marque === "netatmo" ? await mesuresNetatmo(supabase, eq)
      : eq.marque === "davis" ? await mesuresDavis({ ...dechiffrer(eq.secret), station: eq.appareil })
      : await mesuresEcowitt({ ...dechiffrer(eq.secret), mac: eq.appareil });
    const at = new Date().toISOString();
    await supabase.from("equipements").update({ mesures, mesures_at: at, statut: "connecte", erreur: null }).eq("id", eq.id);
    return { ...mesures, at, nom: eq.nom, marque: eq.marque };
  } catch (e) {
    await supabase.from("equipements").update({ statut: "erreur", erreur: e.message.slice(0, 200) }).eq("id", eq.id);
    // Dernière mesure encore valable pour la journée : on la garde
    return eq.mesures && age < VALIDITE_MS ? { ...eq.mesures, at: eq.mesures_at, nom: eq.nom, marque: eq.marque } : null;
  }
}

// ── Mesures du jardin appliquées au jour 0 des séries Open-Meteo (daily) ─────────────────────
// La pluie tombée, la température et le vent mesurés bornent la journée ; les prévisions restent
// celles d'Open-Meteo. Renvoie une copie ; séries inchangées si la mesure a plus de 3 h.
function appliquerStation(daily, m) {
  if (!daily || !m?.at || Date.now() - Date.parse(m.at) > VALIDITE_MS) return daily;
  const d = { ...daily };
  const borne = (cle, valeur, f) => {
    if (typeof valeur !== "number" || !Array.isArray(d[cle])) return;
    d[cle] = [...d[cle]];
    d[cle][0] = typeof d[cle][0] === "number" ? f(d[cle][0], valeur) : valeur;
  };
  borne("precipitation_sum", m.pluie_jour, Math.max);
  borne("temperature_2m_min", m.temp, Math.min);
  borne("temperature_2m_max", m.temp, Math.max);
  borne("windspeed_10m_max", m.vent, Math.max);
  return d;
}

// ── Capteur d'humidité du sol (base, « Température Sol & ET0 », capteurs du jardin ; seuils src/lib/capteurSol.json) ──
// Capteur lu avec l'arrosage (Gardena smart Sensor : dernière lecture enregistrée, sans nouvel appel, quota Gardena ; box
// domotique : relu au bout de 10 minutes), sinon capteur Ecowitt de la station ; une mesure de plus de 3 h est ignorée.
const CAPTEUR_SOL = require("../src/lib/capteurSol.json");

function etatSol(humidite, typeSol) {
  if (typeof humidite !== "number") return null;
  const s = CAPTEUR_SOL.seuils[typeSol] || CAPTEUR_SOL.seuils[CAPTEUR_SOL.defaut];
  return humidite >= s.humide ? "humide" : humidite < s.sec ? "sec" : "normal";
}

async function mesureSol(supabase, userId, station) {
  const recente = (at) => at && Date.now() - Date.parse(at) < CAPTEUR_SOL.validiteHeures * 3600 * 1000;
  const { data } = await supabase.from("equipements").select("marque, mesures").eq("user_id", userId).eq("type", "arrosage").maybeSingle();
  const c = (BOXES[data?.marque] && data.mesures.capteurs ? await etatArrosage(supabase, userId) : data?.mesures)?.capteur;
  if (typeof c?.humidite === "number" && recente(c.at)) return { humidite: c.humidite, temperature: c.temperature ?? null, at: c.at, source: data.marque };
  if (typeof station?.sol_humidite === "number" && recente(station.at)) return { humidite: station.sol_humidite, temperature: null, at: station.at, source: "ecowitt" };
  return null;
}

// Température du sol mesurée : remplace l'estimation du jour 0 (base : la mesure du jardin passe avant Open-Meteo)
function appliquerSol(daily, sol) {
  if (!daily || typeof sol?.temperature !== "number") return daily;
  const serie = Array.isArray(daily.soil_temp) ? [...daily.soil_temp] : Array(daily.time?.length || 1).fill(null);
  serie[0] = sol.temperature;
  return { ...daily, soil_temp: serie };
}

// ── Husqvarna Automower Connect (developer.husqvarnagroup.cloud) ─────────────────────────────
// Connexion OAuth « Authorization Code » : l'utilisateur se connecte chez Husqvarna, qui renvoie vers
// /api/objets avec un code ; jetons (accès + renouvellement) chiffrés dans equipements.secret.
const HQ_AUTH = "https://api.authentication.husqvarnagroup.dev/v1/oauth2";
const HQ_API = "https://api.amc.husqvarna.dev/v1";
const ETAT_ROBOT_MS = 5 * 60 * 1000; // état du robot relu au plus toutes les 5 minutes

// Paramètre « state » signé : identifie l'utilisateur au retour d'une connexion (Husqvarna Group, Netatmo ; valable 15 minutes)
function etatSigne(userId, objet) {
  const corps = Buffer.from(JSON.stringify({ u: userId, o: objet, e: Date.now() + 15 * 60 * 1000 })).toString("base64url");
  return `${corps}.${crypto.createHmac("sha256", cle()).update(corps).digest("base64url")}`;
}
function verifierEtat(etat) {
  const [corps, sig] = String(etat || "").split(".");
  if (!corps || !sig) return null;
  const attendu = crypto.createHmac("sha256", cle()).update(corps).digest("base64url");
  if (sig.length !== attendu.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(attendu))) return null;
  const { u, o, e } = JSON.parse(Buffer.from(corps, "base64url").toString("utf8"));
  return e > Date.now() ? { userId: u, objet: o || "robot" } : null;
}

// Connexion au compte Husqvarna Group : robot Automower (objet « robot »), arrosage Gardena (objet « gardena »)
// ou robot Gardena SILENO (objet « gardena_robot »)
function urlConnexionHusqvarna(userId, redirectUri, objet = "robot") {
  return `${HQ_AUTH}/authorize?${new URLSearchParams({
    client_id: process.env.HUSQVARNA_CLIENT_ID, redirect_uri: redirectUri, response_type: "code", state: etatSigne(userId, objet),
  })}`;
}

async function jetonsHusqvarna(params) {
  const r = await fetch(`${HQ_AUTH}/token`, {
    method: "POST", signal: AbortSignal.timeout(8000),
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({ client_id: process.env.HUSQVARNA_CLIENT_ID, client_secret: process.env.HUSQVARNA_CLIENT_SECRET, ...params }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.access_token) throw new Error(aTraduire("{marque} : connexion refusée ({raison})", { marque: "Husqvarna", raison: d.error_description || d.error || r.status }));
  return { access: d.access_token, refresh: d.refresh_token, expire: Date.now() + (Number(d.expires_in) || 3600) * 1000 };
}

// Jeton d'accès valable (renouvelé et réenregistré s'il expire dans moins de 2 minutes)
async function accesHusqvarna(supabase, eq) { // jetons Husqvarna Group : robot Automower, arrosage et robot Gardena
  const j = dechiffrer(eq.secret);
  if (j.expire - Date.now() > 120000) return j.access;
  if (!j.refresh) throw new Error(aTraduire("Connexion Husqvarna expirée : reconnecte ton équipement"));
  const neuf = await jetonsHusqvarna({ grant_type: "refresh_token", refresh_token: j.refresh });
  neuf.refresh = neuf.refresh || j.refresh;
  // Une connexion Gardena peut servir à l'arrosage et au robot : jetons renouvelés partout où ils servent
  for (const e of await connexionsHusqvarna(supabase, eq.user_id)) {
    if (e.id === eq.id || dechiffrer(e.secret).refresh === j.refresh) {
      await supabase.from("equipements").update({ secret: chiffrer(neuf) }).eq("id", e.id);
    }
  }
  return neuf.access;
}

async function connexionsHusqvarna(supabase, userId) {
  const { data } = await supabase.from("equipements").select("id, secret").eq("user_id", userId).in("marque", ["husqvarna", "gardena"]);
  return data || [];
}

async function appelHusqvarna(acces, chemin, corps) {
  const r = await fetch(`${HQ_API}/${chemin}`, {
    method: corps ? "POST" : "GET", signal: AbortSignal.timeout(8000),
    headers: { Authorization: `Bearer ${acces}`, "Authorization-Provider": "husqvarna", "X-Api-Key": process.env.HUSQVARNA_CLIENT_ID,
      "Content-Type": "application/vnd.api+json" },
    ...(corps ? { body: JSON.stringify(corps) } : {}),
  });
  if (r.status === 401 || r.status === 403) throw new Error(aTraduire("Husqvarna refuse l'accès au robot : reconnecte-le"));
  if (r.status === 429) throw new Error(aTraduire("Trop de demandes envoyées à Husqvarna, réessaie dans quelques minutes"));
  if (!r.ok) throw Object.assign(new Error(aTraduire("{marque} : erreur {code}", { marque: "Husqvarna", code: r.status })), { status: r.status });
  return r.status === 202 || r.status === 204 ? null : r.json().catch(() => null);
}

// Robot ramené à l'essentiel (valeurs de l'API en minuscules)
function robotLisible(m) {
  const a = m?.attributes || {};
  const bas = (v) => typeof v === "string" ? v.toLowerCase() : null;
  return {
    id: m.id, marque: "husqvarna", nom: a.system?.name || a.system?.model || "Automower", modele: a.system?.model || null,
    activite: bas(a.mower?.activity), etat: bas(a.mower?.state), batterie: a.battery?.batteryPercent ?? null,
    erreur: a.mower?.errorCode || 0, force: bas(a.planner?.override?.action), restriction: bas(a.planner?.restrictedReason),
    prochaine_tonte: a.planner?.nextStartTimestamp || null, hauteur: a.settings?.cuttingHeight ?? null,
    connecte: a.metadata?.connected !== false,
  };
}

async function robotsHusqvarna(acces) {
  return ((await appelHusqvarna(acces, "mowers"))?.data || []).map(robotLisible);
}

// Lecture en échec, notée sur l'équipement ; une box domotique éteinte fait attendre chaque écran : pas relue avant 2 minutes
const noterEchec = (supabase, eq, e) => supabase.from("equipements").update({ statut: "erreur", erreur: e.message.slice(0, 200),
  ...(BOXES[eq.marque] ? { mesures_at: new Date().toISOString() } : {}) }).eq("id", eq.id);
const boxMuette = (eq) => Boolean(BOXES[eq.marque]) && eq.statut === "erreur" && Date.now() - Date.parse(eq.mesures_at) < 2 * 60 * 1000;

// Robot de l'utilisateur : état (relu s'il a plus de 5 minutes, 10 pour Gardena)
async function etatRobot(supabase, userId) {
  const { data: eq } = await supabase.from("equipements").select("*").eq("user_id", userId).eq("type", "robot").maybeSingle();
  if (!eq || boxMuette(eq)) return null;
  const age = eq.mesures_at ? Date.now() - Date.parse(eq.mesures_at) : Infinity;
  if (eq.mesures && eq.statut !== "erreur" && age < (eq.marque === "gardena" ? ETAT_ARROSAGE_MS : ETAT_ROBOT_MS)) return { ...eq.mesures, at: eq.mesures_at };
  try {
    if (eq.marque === "gardena") {
      const at = new Date().toISOString();
      return { ...(await actualiserGardena(supabase, eq, at)), at };
    }
    const robot = BOXES[eq.marque] ? { id: eq.appareil, marque: eq.marque, nom: eq.nom, ...(await BOXES[eq.marque].robot(dechiffrer(eq.secret), eq)) }
      : (await robotsHusqvarna(await accesHusqvarna(supabase, eq))).find(r => r.id === eq.appareil);
    if (!robot) throw new Error(aTraduire("Robot introuvable sur le compte Husqvarna"));
    const at = new Date().toISOString();
    await supabase.from("equipements").update({ mesures: robot, mesures_at: at, statut: "connecte", erreur: null }).eq("id", eq.id);
    return { ...robot, at };
  } catch (e) {
    await noterEchec(supabase, eq, e);
    return null;
  }
}

// Lancement refusé hors des heures de la base, à l'heure du jardin (page restée ouverte, téléphone en voyage)
const HEURES = require("../src/lib/heuresAppareils.json");
async function verifierHeure(supabase, userId, commande) {
  const { data: jardin } = await supabase.from("profiles").select("pays:data->>pays").eq("user_id", userId).maybeSingle();
  const h = parseInt(new Date().toLocaleTimeString("sv-SE", { timeZone: fuseauJardin(jardin) }), 10);
  const { debut, fin } = HEURES[commande] || {};
  if (debut === undefined || (h >= debut && h < fin)) return;
  throw new Error(commande === "tondre" ? aTraduire("L'app ne lance un robot qu'entre {debut} h et {fin} h, jamais la nuit", { debut, fin })
    : aTraduire("L'app ne lance un arrosage que le matin, entre {debut} h et {fin} h", { debut, fin }));
}

// Minutes jusqu'à demain 7 h (heure de Paris) : repos du robot pour le reste de la journée
function minutesJusquaDemain7h(now = new Date()) {
  const paris = new Date(now.toLocaleString("en-US", { timeZone: "Europe/Paris" }));
  const cible = new Date(paris); cible.setDate(cible.getDate() + 1); cible.setHours(7, 0, 0, 0);
  return Math.round((cible - paris) / 60000);
}

// Commandes validées par l'utilisateur (mode Proposition)
const COMMANDES = {
  repos_journee: () => ({ data: { type: "Park", attributes: { duration: minutesJusquaDemain7h() } } }),
  repos_long: () => ({ data: { type: "ParkUntilFurtherNotice" } }),
  reprendre: () => ({ data: { type: "ResumeSchedule" } }),
};

// Hauteur de coupe (niveau 1-9) d'un Automower à réglage électrique ; un modèle à réglage manuel refuse la commande
async function hauteurAutomower(supabase, eq, niveau) {
  if (eq.marque !== "husqvarna") throw new Error(aTraduire("Réglage de la hauteur à distance indisponible pour ce robot"));
  if (!Number.isInteger(niveau) || niveau < 1 || niveau > 9) throw new Error(aTraduire("Hauteur de coupe invalide"));
  try {
    await appelHusqvarna(await accesHusqvarna(supabase, eq), `mowers/${eq.appareil}/settings`, { data: { type: "settings", attributes: { cuttingHeight: niveau } } });
  } catch (e) {
    if (e.status === 400 || e.status === 422) throw new Error(aTraduire("Ton robot n'accepte pas le réglage de hauteur à distance : règle-le sur le robot ou dans l'app Automower Connect"));
    throw e;
  }
}

async function commandeRobot(supabase, userId, commande, niveau) {
  const { data: eq } = await supabase.from("equipements").select("*").eq("user_id", userId).eq("type", "robot").maybeSingle();
  if (!eq) throw new Error(aTraduire("Aucun robot connecté"));
  if (BOXES[eq.marque]) { // box domotique : rentrer à la base ou tondre ; le planning du robot reste dans l'app de sa marque
    if (!eq.mesures?.commandes?.includes(commande)) throw new Error(aTraduire("Commande indisponible pour ce robot"));
    await verifierHeure(supabase, userId, commande);
    await BOXES[eq.marque].commanderRobot(dechiffrer(eq.secret), eq, commande);
    await supabase.from("equipements").update({ mesures_at: null }).eq("id", eq.id); // état relu au prochain affichage
    return;
  }
  if (!COMMANDES[commande] && commande !== "hauteur") throw new Error(aTraduire("Commande inconnue"));
  if (commande === "hauteur") {
    await hauteurAutomower(supabase, eq, niveau);
    await supabase.from("equipements").update({ mesures_at: null }).eq("id", eq.id); // réglage relu au prochain affichage
    return;
  }
  if (eq.marque === "gardena") {
    await commandeMowerGardena(await accesHusqvarna(supabase, eq), eq.appareil, COMMANDES_GARDENA[commande]);
    // Gardena ne connaît pas de repos d'une durée donnée : le planning est relancé demain par la tâche du matin
    const reprise = commande === "repos_journee" ? jourParis(Date.now() + 86400000) : null;
    await supabase.from("equipements").update({ mesures: { ...eq.mesures, reprise, reprise_alerte: null }, mesures_at: null }).eq("id", eq.id);
    return;
  }
  await appelHusqvarna(await accesHusqvarna(supabase, eq), `mowers/${eq.appareil}/actions`, COMMANDES[commande]());
  await supabase.from("equipements").update({ mesures_at: null }).eq("id", eq.id); // état relu au prochain affichage
}

// Révocation à la déconnexion, sauf si la même connexion sert encore à l'autre équipement Gardena
async function revoquerHusqvarna(supabase, eq) {
  const refresh = dechiffrer(eq.secret).refresh;
  if ((await connexionsHusqvarna(supabase, eq.user_id)).some(e => e.id !== eq.id && dechiffrer(e.secret).refresh === refresh)) return;
  try {
    await fetch(`${HQ_AUTH}/revoke`, { method: "POST", signal: AbortSignal.timeout(5000),
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: refresh || "", client_id: process.env.HUSQVARNA_CLIENT_ID }) });
  } catch { /* la suppression des jetons chez nous suffit */ }
}

// ── Gardena smart system (compte Husqvarna Group) : arrosage et robots SILENO ───────────────────
// Lecture à l'affichage, au plus toutes les 10 min et en une requête pour l'arrosage et le robot du même jardin
// (Gardena limite à 700 requêtes par semaine pour toute l'application) ; commandes envoyées seulement après
// validation de l'utilisateur (mode Proposition).
const GARDENA = "https://api.smart.gardena.dev/v2";
const ETAT_ARROSAGE_MS = 10 * 60 * 1000; // aussi pour le robot Gardena

async function appelGardena(acces, chemin, corps) {
  const r = await fetch(`${GARDENA}/${chemin}`, {
    method: corps ? "PUT" : "GET", signal: AbortSignal.timeout(8000),
    headers: { Authorization: `Bearer ${acces}`, "Authorization-Provider": "husqvarna", "X-Api-Key": process.env.HUSQVARNA_CLIENT_ID,
      "Content-Type": "application/vnd.api+json" },
    ...(corps ? { body: JSON.stringify(corps) } : {}),
  });
  if (r.status === 401 || r.status === 403) throw new Error(aTraduire("Gardena refuse l'accès : reconnecte ton arrosage"));
  if (r.status === 429) throw new Error(aTraduire("Trop de demandes envoyées à {nom}, réessaie plus tard", { nom: "Gardena" }));
  if (!r.ok) throw new Error(aTraduire("{marque} : erreur {code}", { marque: "Gardena", code: r.status }));
  return r.status === 202 ? null : r.json().catch(() => null);
}

// Robot SILENO ramené aux valeurs du robot Automower (src/lib/robot.js) ; c = service COMMON du même appareil
const ACTIVITES_GARDENA = { OK_CUTTING: "mowing", OK_CUTTING_TIMER_OVERRIDDEN: "mowing", OK_SEARCHING: "going_home",
  OK_LEAVING: "leaving", OK_CHARGING: "charging", STOPPED_IN_GARDEN: "stopped_in_garden" };
function robotGardena(m, c, jardin) {
  const v = (a) => a?.value ?? null;
  const activite = String(v(m.attributes?.activity) || "");
  const etat = v(m.attributes?.state);
  return {
    id: m.id, marque: "gardena", jardin, nom: v(c.name) || "SILENO", modele: v(c.modelType),
    activite: ACTIVITES_GARDENA[activite] || (activite.startsWith("PARKED") ? "parked_in_cs" : null),
    etat: etat === "ERROR" ? "error" : activite === "PAUSED" ? "paused" : typeof etat === "string" ? etat.toLowerCase() : null,
    batterie: v(c.batteryLevel), erreur: etat === "ERROR" ? v(m.attributes?.lastErrorCode) || "inconnu" : 0,
    force: activite === "PARKED_PARK_SELECTED" ? "force_park" : null, restriction: null, prochaine_tonte: null, hauteur: null,
    connecte: v(c.rfLinkState) !== "OFFLINE" && etat !== "UNAVAILABLE",
  };
}

// Un jardin Gardena : vannes (Water Control, Smart Irrigation Control) et robots SILENO, en une requête
async function lieuGardena(acces, id, nom) {
  const d = await appelGardena(acces, `locations/${id}`);
  const services = d?.included || [];
  const val = (a) => typeof a?.value === "string" ? a.value.toLowerCase() : a?.value ?? null;
  const appareil = (s) => String(s.id).split(":")[0];
  const commun = (s) => services.find(x => x.type === "COMMON" && appareil(x) === appareil(s))?.attributes || {};
  const zones = services.filter(x => x.type === "VALVE").map(v => ({
    id: v.id, nom: v.attributes?.name?.value || "Vanne", activite: val(v.attributes?.activity), etat: val(v.attributes?.state),
  }));
  const robots = services.filter(x => x.type === "MOWER").map(m => robotGardena(m, commun(m), id));
  // Capteur smart Sensor : humidité (%) et température du sol, avec l'heure de sa dernière mesure
  const s = services.find(x => x.type === "SENSOR")?.attributes;
  const capteur = typeof s?.soilHumidity?.value === "number"
    ? { humidite: s.soilHumidity.value, temperature: s.soilTemperature?.value ?? null, at: s.soilHumidity.timestamp || new Date().toISOString() }
    : null;
  return { id, nom: nom || d?.data?.attributes?.name || "Mon jardin", zones, robots, capteur };
}

async function jardinsGardena(acces) {
  const jardins = [];
  for (const loc of (await appelGardena(acces, "locations"))?.data || []) jardins.push(await lieuGardena(acces, loc.id, loc.attributes?.name));
  return jardins;
}

// Relit le jardin de l'équipement et met à jour l'arrosage et le robot Gardena qui en dépendent ; renvoie les mesures de eq
async function actualiserGardena(supabase, eq, at) {
  const jardin = eq.type === "arrosage" ? eq.appareil : eq.mesures?.jardin;
  if (!jardin) throw new Error(aTraduire("Jardin Gardena inconnu : reconnecte ton équipement"));
  const { robots, ...arrosage } = await lieuGardena(await accesHusqvarna(supabase, eq), jardin);
  const { data: lies } = await supabase.from("equipements").select("id, type, appareil, mesures").eq("user_id", eq.user_id).eq("marque", "gardena");
  let lu = null;
  for (const e of lies || []) {
    let mesures = null;
    if (e.type === "arrosage" && e.appareil === jardin) mesures = { ...arrosage, nom: e.mesures?.nom || arrosage.nom, ...suiviArrosage(e.mesures) };
    const robot = e.type === "robot" && e.mesures?.jardin === jardin && robots.find(r => r.id === e.appareil);
    if (robot) mesures = { ...robot, reprise: e.mesures?.reprise || null, reprise_alerte: e.mesures?.reprise_alerte || null };
    if (!mesures) continue;
    await supabase.from("equipements").update({ mesures, mesures_at: at, statut: "connecte", erreur: null }).eq("id", e.id);
    if (e.id === eq.id) lu = mesures;
  }
  if (!lu) throw new Error(eq.type === "robot" ? aTraduire("Robot introuvable sur le compte Gardena") : aTraduire("Programmateur introuvable sur le compte"));
  return lu;
}

// Commandes du robot SILENO (service MOWER_CONTROL)
const COMMANDES_GARDENA = { repos_journee: "PARK_UNTIL_FURTHER_NOTICE", repos_long: "PARK_UNTIL_FURTHER_NOTICE", reprendre: "START_DONT_OVERRIDE" };
const commandeMowerGardena = (acces, id, command) =>
  appelGardena(acces, `command/${id}`, { data: { id: crypto.randomUUID(), type: "MOWER_CONTROL", attributes: { command } } });
const jourParis = (ms) => new Date(ms).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });

// Tâches du matin et du soir : planning relancé pour les robots Gardena mis au repos la veille (« jusqu'à demain matin »).
// Commande refusée : nouvel essai à la tâche suivante, utilisateur prévenu au premier échec, puis quand le robot est relancé
async function reprendreRobotsGardena(supabase, prevenir) {
  const { data } = await supabase.from("equipements").select("*").eq("type", "robot").eq("marque", "gardena").not("mesures->>reprise", "is", null);
  let n = 0;
  for (const eq of data || []) {
    const { reprise, reprise_alerte: alerte } = eq.mesures;
    if (reprise > jourParis(Date.now())) continue;
    let relance = false;
    try {
      await commandeMowerGardena(await accesHusqvarna(supabase, eq), eq.appareil, "START_DONT_OVERRIDE");
      relance = true;
      n++;
    } catch (e) {
      await require("./alerting.cjs").reportServerError("Robot Gardena — reprise du planning non envoyée", e, { "Utilisateur": eq.user_id });
    }
    const suite = relance ? { mesures: { ...eq.mesures, reprise: null, reprise_alerte: null }, mesures_at: null } : { mesures: { ...eq.mesures, reprise_alerte: true } };
    await supabase.from("equipements").update(suite).eq("id", eq.id);
    if (relance === Boolean(alerte)) await prevenir(eq, relance);
  }
  return n;
}

// ── Arrosage de l'utilisateur : Gardena, une marque de api/arrosages.cjs ou les vannes d'une box (api/boxes.cjs) ──
// Gardena : service VALVE_CONTROL, même forme que les autres marques
function connecteurGardena(acces, eq) {
  const vanne = (id, attributes) => appelGardena(acces, `command/${id}`, { data: { id: crypto.randomUUID(), type: "VALVE_CONTROL", attributes } });
  const toutes = async (command) => { for (const z of eq.mesures?.zones || []) await vanne(z.id, { command }); };
  return {
    arroser: (zone, minutes) => vanne(zone, { command: "START_SECONDS_TO_OVERRIDE", seconds: minutes * 60 }),
    arreter: (zone) => vanne(zone, { command: "STOP_UNTIL_NEXT_TASK" }),
    suspendre: () => toutes("PAUSE"), veille: () => toutes("PAUSE"), reprendre: () => toutes("UNPAUSE"),
  };
}

async function connecteurArrosage(supabase, eq) {
  if (eq.marque === "gardena") return connecteurGardena(await accesHusqvarna(supabase, eq), eq);
  const cles = dechiffrer(eq.secret);
  return Object.fromEntries(Object.entries(CONNECTEURS_ARROSAGE[eq.marque] || {}).map(([nom, f]) => [nom, (...a) => f(cles, eq, ...a)]));
}

// Appareils d'un compte (programmateurs et leurs zones, caméras) ; clés gardées telles que la marque les attend
async function appareilsDuCompte(type, marque, saisie) {
  if (type === "camera") return { cles: saisie, appareils: await CAMERAS[marque].cameras(saisie) };
  const m = CONNECTEURS_ARROSAGE[marque];
  const cles = m.preparer ? m.preparer(saisie) : saisie;
  return { cles, appareils: await m.programmateurs(cles) };
}

// Suivi de l'app, gardé à chaque relecture : programmes suspendus (pause_fin quand la marque les reprend seule), zone en
// route (fin prévue) et nombre de passages lancés aujourd'hui par zone
function suiviArrosage(m, maintenant = Date.now()) {
  const passe = (date) => Boolean(date) && Date.parse(date) <= maintenant;
  const enPause = m?.suspendu && !passe(m.pause_fin);
  return {
    suspendu: enPause ? m.suspendu : null, pause_fin: enPause ? m.pause_fin || null : null,
    en_cours: m?.en_cours && !passe(m.en_cours.fin) ? m.en_cours : null,
    lances: m?.lances?.jour === jourParis(maintenant) ? m.lances : null,
  };
}

// État de l'arrosage (zones relues si elles ont plus de 10 minutes) ; vannes_ouvertes : vannes sans durée qui n'ont pas
// confirmé leur fermeture
async function etatArrosage(supabase, userId) {
  const { data: eq } = await supabase.from("equipements").select("*").eq("user_id", userId).eq("type", "arrosage").maybeSingle();
  if (!eq) return null;
  const vannes_ouvertes = ARROSAGES[eq.marque]?.arretAuto ? await couperArrosages(supabase, { equipement: eq }) : [];
  const etat = (mesures, at) => ({ ...mesures, ...suiviArrosage(mesures), marque: eq.marque, at, vannes_ouvertes });
  // Arrosage en route ou vanne à vérifier : toujours affichés, même sans réponse de la marque, pour pouvoir envoyer l'arrêt
  const sansReponse = () => { const e = etat(eq.mesures, eq.mesures_at); return e.en_cours || vannes_ouvertes.length ? e : null; };
  if (boxMuette(eq)) return sansReponse();
  const age = eq.mesures_at ? Date.now() - Date.parse(eq.mesures_at) : Infinity;
  if (eq.mesures && eq.statut !== "erreur" && age < ETAT_ARROSAGE_MS) return etat(eq.mesures, eq.mesures_at);
  try {
    const at = new Date().toISOString();
    if (eq.marque === "gardena") return etat(await actualiserGardena(supabase, eq, at), at);
    const lu = (await (await connecteurArrosage(supabase, eq)).programmateurs()).find(d => d.id === eq.appareil);
    if (!lu) throw new Error(aTraduire("Programmateur introuvable sur le compte"));
    const mesures = { ...lu, ...suiviArrosage(eq.mesures) };
    await supabase.from("equipements").update({ mesures, mesures_at: at, statut: "connecte", erreur: null }).eq("id", eq.id);
    return etat(mesures, at);
  } catch (e) {
    await noterEchec(supabase, eq, e);
    return sansReponse();
  }
}

// Commandes validées par l'utilisateur : arroser une zone (minutes), arreter, suspendre (pluie), veille (hors saison), reprendre
async function commandeArrosage(supabase, userId, { commande, zone, minutes }) {
  const { data: eq } = await supabase.from("equipements").select("*").eq("user_id", userId).eq("type", "arrosage").maybeSingle();
  if (!eq) throw new Error(aTraduire("Aucun arrosage connecté"));
  const marque = ARROSAGES[eq.marque];
  if (!marque?.commandes.includes(commande)) throw new Error(aTraduire("Commande indisponible pour cet arrosage"));
  if (["arroser", "arreter"].includes(commande) && !(eq.mesures?.zones || []).some(z => z.id === zone)) throw new Error(aTraduire("Zone inconnue"));
  const maintenant = Date.now(), suivi = suiviArrosage(eq.mesures, maintenant);
  const compter = (n) => {
    const zones = suivi.lances?.zones || {};
    suivi.lances = { jour: jourParis(maintenant), zones: { ...zones, [zone]: Math.max(0, (zones[zone] || 0) + n) } };
  };
  if (commande === "arroser") {
    if (!(minutes > 0)) throw new Error(aTraduire("Durée invalide"));
    if (suivi.en_cours) throw new Error(aTraduire("Une zone est déjà en route : attends sa fin ou arrête-la")); // une à la fois : pression entière
    await verifierHeure(supabase, userId, commande);
    const duree = Math.min(60, Math.max(1, Math.round(minutes)));
    const fin = new Date(maintenant + duree * 60000).toISOString();
    const c = await connecteurArrosage(supabase, eq);
    if (marque.arretAuto) await programmerArret(supabase, eq, zone, fin); // toujours avant d'ouvrir l'eau
    try {
      await c.arroser(zone, duree);
    } catch (e) {
      // Commande refusée : rien n'est ouvert ; sans réponse, elle est peut-être passée : vanne fermée dès le prochain passage
      if (marque.arretAuto) await (e.incertain ? arretImmediat(supabase, eq, zone)
        : supabase.from("arrets_arrosage").delete().eq("equipement_id", eq.id).eq("zone", zone));
      throw e;
    }
    suivi.en_cours = { zone, fin };
    compter(1);
  } else if (commande === "arreter") {
    const c = await connecteurArrosage(supabase, eq);
    try {
      await c.arreter(zone);
      if (marque.arretAuto) await arretImmediat(supabase, eq, zone, new Date(maintenant).toISOString()); // fermeture vérifiée ensuite
    } catch (e) {
      if (!marque.arretAuto) throw e;
      await arretImmediat(supabase, eq, zone);
      throw new Error(aTraduire("Ta vanne ne répond pas : l'app lui renvoie l'arrêt chaque minute. Si l'eau coule encore, ferme le robinet."));
    }
    if (suivi.en_cours?.zone === zone) { suivi.en_cours = null; compter(-1); }
  } else {
    await (await connecteurArrosage(supabase, eq))[commande]();
    suivi.suspendu = commande === "reprendre" ? null : commande;
    const dureePause = { "24 h": 86400000, jour: (minutesJusquaDemain7h() - 7 * 60) * 60000 }[marque.pause];
    suivi.pause_fin = commande === "suspendre" && dureePause ? new Date(maintenant + dureePause).toISOString() : null;
  }
  await supabase.from("equipements").update({
    mesures: { ...eq.mesures, ...suivi },
    ...(eq.marque === "gardena" ? { mesures_at: null } : {}), // état des vannes relu au prochain affichage
  }).eq("id", eq.id);
}

// ── Arrêt automatique des vannes ouvertes sans durée (Ecowitt, box domotiques) ─────────────────────
// L'arrêt est enregistré avant l'ouverture de la vanne (fonction programmer_arret_arrosage de la base), qui lance une tâche
// pg_cron chaque minute, retirée d'elle-même quand plus rien n'est en attente (POST /api/send?type=arrosages). À chaque
// passage : arrêt envoyé, puis fermeture vérifiée sur les mesures de la vanne. Fermeture pas confirmée au bout de
// 5 minutes : utilisateur prévenu, arrêt renvoyé chaque minute, puis tous les quarts d'heure, jusqu'à 24 h.
const ALERTE_MS = 5 * 60 * 1000;
const OUVERTURE_MS = 3 * 60 * 1000; // passé ce délai, une vanne ouverte se dit ouverte : si elle se dit fermée, elle l'est (fermée à la main)

async function programmerArret(supabase, eq, zone, fin) {
  const { error } = await supabase.rpc("programmer_arret_arrosage", { p_equipement: eq.id, p_zone: zone, p_fin: fin });
  if (error) throw Object.assign(new Error(aTraduire("Arrêt automatique impossible à programmer : rien n'est lancé, réessaie plus tard")), { aSignaler: error.message });
}

// Arrêt en attente ramené à maintenant : demandé par l'utilisateur (arret_envoye : ordre accepté), ou ouverture sans réponse
async function arretImmediat(supabase, eq, zone, arret_envoye = null) {
  const iso = new Date().toISOString();
  await supabase.from("arrets_arrosage").update({ fin: iso, prochain: iso, arret_envoye }).eq("equipement_id", eq.id).eq("zone", zone);
}

// Un arrêt ; renvoie la vanne si elle n'a pas confirmé sa fermeture à temps, sinon null
async function couper(supabase, eq, arret, prevenir) {
  const maintenant = Date.now(), iso = new Date(maintenant).toISOString();
  const vanne = { zone: arret.zone, nom: eq.mesures?.zones?.find(z => z.id === arret.zone)?.nom || "Vanne" };
  const aVerifier = (depuis) => Boolean(arret.alerte_le) || maintenant - Date.parse(depuis) > ALERTE_MS;
  if (Date.parse(arret.prochain) > maintenant + 30000) return aVerifier(arret.arret_envoye || arret.fin) ? vanne : null; // prochain essai plus tard
  const cetArret = (requete) => requete.eq("id", arret.id).eq("fin", arret.fin); // zone relancée entre-temps : nouvel arrêt gardé
  const { reportServerError } = require("./alerting.cjs");
  let arret_envoye = arret.arret_envoye, erreur = null;
  try {
    const c = await connecteurArrosage(supabase, eq);
    if (arret_envoye && await c.ferme(arret.zone, Math.min(Date.parse(arret_envoye), Date.parse(arret.debut) + OUVERTURE_MS)).catch(() => null)) {
      await cetArret(supabase.from("arrets_arrosage").delete());
      if (arret.alerte_le && prevenir) await prevenir(eq, vanne, true);
      return null;
    }
    await c.arreter(arret.zone);
    arret_envoye = arret_envoye || iso;
  } catch (e) { erreur = e; }
  const retard = maintenant - Date.parse(arret.fin);
  if (retard > 86400000) {
    await cetArret(supabase.from("arrets_arrosage").delete());
    await reportServerError("Arrosage — arrêt abandonné après 24 h", erreur || new Error("fermeture jamais confirmée"), { "Marque": eq.marque });
    return vanne;
  }
  const ouverte = aVerifier(arret_envoye || arret.fin);
  const alerter = ouverte && !arret.alerte_le && prevenir;
  await cetArret(supabase.from("arrets_arrosage").update({
    arret_envoye, ...(alerter ? { alerte_le: iso } : {}),
    ...(retard > 30 * 60000 ? { prochain: new Date(maintenant + 15 * 60000).toISOString() } : {}),
  }));
  if (alerter) {
    await reportServerError("Arrosage — fermeture de la vanne pas confirmée", erreur || new Error("aucune mesure de la vanne ne confirme l'arrêt"), { "Marque": eq.marque });
    await prevenir(eq, vanne, false);
  }
  return ouverte ? vanne : null;
}

// Arrêts dus de tous les comptes (tâche chaque minute, prevenir : alerte à l'utilisateur) ou d'un équipement (ouverture de
// l'app) ; renvoie les vannes qui n'ont pas confirmé leur fermeture
async function couperArrosages(supabase, { equipement = null, prevenir = null } = {}) {
  const limite = new Date(Date.now() + 30000).toISOString();
  const { data: arrets, error } = await (equipement
    ? supabase.from("arrets_arrosage").select("*").eq("equipement_id", equipement.id).lte("fin", limite)
    : supabase.from("arrets_arrosage").select("*").lte("prochain", limite));
  if (error) throw new Error(error.message);
  if (!arrets.length) return [];
  const { data: eqs } = equipement ? { data: [equipement] }
    : await supabase.from("equipements").select("*").in("id", [...new Set(arrets.map(a => a.equipement_id))]);
  // Équipements en parallèle, vannes d'un même équipement l'une après l'autre (une requête par seconde chez Ecowitt)
  const parEquipement = await Promise.all((eqs || []).map(async (eq) => {
    const ouvertes = [];
    for (const arret of arrets.filter(a => a.equipement_id === eq.id)) ouvertes.push(await couper(supabase, eq, arret, prevenir));
    return ouvertes;
  }));
  return parEquipement.flat().filter(Boolean);
}

// Avant de déconnecter ou de remplacer l'arrosage, ou de supprimer le compte : vanne encore ouverte par l'app fermée
async function fermerAvantRetrait(supabase, userId) {
  const { data: eq } = await supabase.from("equipements").select("*").eq("user_id", userId).eq("type", "arrosage").maybeSingle();
  if (!eq || !ARROSAGES[eq.marque]?.arretAuto) return;
  const { data: arrets, error } = await supabase.from("arrets_arrosage").select("id, zone").eq("equipement_id", eq.id);
  if (error) throw new Error(error.message);
  for (const { id, zone } of arrets) {
    try { await (await connecteurArrosage(supabase, eq)).arreter(zone); }
    catch { throw new Error(aTraduire("Ta vanne ne répond pas : ferme le robinet à la main, puis réessaie dans quelques minutes")); }
    await supabase.from("arrets_arrosage").delete().eq("id", id);
  }
}

// ── Caméra de l'utilisateur : photo prise à sa demande (Diagnostic), transmise à son téléphone sans être gardée ici ──
async function photoCamera(supabase, userId) {
  const { data: eq } = await supabase.from("equipements").select("*").eq("user_id", userId).eq("type", "camera").maybeSingle();
  if (!eq) throw new Error(aTraduire("Aucune caméra connectée"));
  try {
    const photo = await (CAMERAS[eq.marque] || BOXES[eq.marque]).photo(dechiffrer(eq.secret), eq.appareil);
    await supabase.from("equipements").update({ statut: "connecte", erreur: null }).eq("id", eq.id);
    return photo;
  } catch (e) {
    await noterEchec(supabase, eq, e);
    throw e;
  }
}

module.exports = {
  photoCamera,
  chiffrer, dechiffrer, stationsEcowitt, mesuresEcowitt, mesuresStation, appliquerStation, etatSol, mesureSol, appliquerSol,
  urlConnexionNetatmo, jetonsNetatmo, stationsNetatmo, stationsDavis, mesuresDavis,
  urlConnexionHusqvarna, verifierEtat, jetonsHusqvarna, robotsHusqvarna, etatRobot, commandeRobot, revoquerHusqvarna,
  jardinsGardena, reprendreRobotsGardena, appareilsDuCompte, etatArrosage, commandeArrosage, couperArrosages, fermerAvantRetrait,
  minutesJusquaDemain7h,
};
