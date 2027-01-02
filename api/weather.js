// api/weather.js
// Proxy serveur Open-Meteo — licence commerciale (customer-api).
// La clé OPENMETEO_KEY reste côté serveur, jamais exposée au client.
//
// Itération 1 (agronomie) :
//   - Ajout des variables sol/ET₀ (soil_temperature_6cm, soil_moisture_1_3cm,
//     et0_fao_evapotranspiration), agrégées en daily. PREMIUM UNIQUEMENT.
//   - Cache serveur Supabase (table weather_cache), 3 fenêtres/jour, par zone
//     arrondie — protège le quota Open-Meteo.
//
// Principe de non-régression : la structure daily existante est INCHANGÉE.
// Les nouveaux champs (soil_temp, soil_moisture, et0) s'AJOUTENT à daily.
// Tout est défensif : si le cache échoue OU si l'agrégation échoue, on
// retombe sur un appel direct / la donnée de base. Jamais de blocage.
// Open-Meteo ne répond pas : dernière météo reçue pour ce lieu, de moins de 2 jours, ramenée à aujourd'hui ; la réponse porte
// alors « recue_le » (affiché par l'app : src/components/MeteoGardee.jsx) et l'erreur est signalée.
// Station météo connectée (api/equipements.cjs) : ses mesures corrigent le jour 0 pour l'utilisateur
// connecté qui en a une ; la réponse porte alors aussi « station » (dernière mesure). Capteur de sol (Gardena
// ou Ecowitt) : « sol » (humidité, température) et température du sol mesurée au jour 0.
// Du 1er février au 30 avril (fin mai en altitude), daily.premiere_tonte : date de la 1re tonte ajustée à la météo du jardin (api/premiereTonte.cjs) ;
// « jardin=lat,lon » : commune du profil, quand la météo demandée est celle de la position du téléphone ; « zone » : zone du
// jardin d'après son pays (zoneMeteo, src/lib/planEntretien.js ; « hors » : pays non couvert, pas de date), sinon celle de la
// règle de la France.
// « commune=… » : recherche de la commune d'un jardin (api/communes.cjs), sans météo.

const { verifiedUserId } = require("./auth.cjs");
const { mesuresStation, appliquerStation, mesureSol, appliquerSol } = require("./equipements.cjs");
const { premiereTonte } = require("./premiereTonte.cjs");
const { chercherCommunes } = require("./communes.cjs");

const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // sécurité : borne max même si fenêtre longue
const SECOURS_MS = 48 * 60 * 60 * 1000; // une prévision plus ancienne ne sert plus à décider
const DONNEES_SOL = ["soil_temp", "soil_moisture", "et0"]; // Premium

// Fenêtre courante (matin / midi / soir) selon l'heure locale serveur.
// Sert de composante de clé de cache : 3 rafraîchissements/jour max par zone.
function currentWindow(date = new Date()) {
  const h = date.getHours();
  if (h >= 6 && h < 12) return "matin";
  if (h >= 12 && h < 18) return "midi";
  return "soir";
}

// Fin de la fenêtre courante → sert à calculer expires_at.
function windowExpiry(date = new Date()) {
  const d = new Date(date);
  const h = d.getHours();
  if (h >= 6 && h < 12) { d.setHours(12, 0, 0, 0); return d; }
  if (h >= 12 && h < 18) { d.setHours(18, 0, 0, 0); return d; }
  // soir : jusqu'au lendemain 6h (ou aujourd'hui 6h si on est entre 0h et 6h)
  if (h >= 18) { d.setDate(d.getDate() + 1); d.setHours(6, 0, 0, 0); return d; }
  d.setHours(6, 0, 0, 0); return d;
}

// Clé de cache : zone arrondie à 2 décimales (~1 km) + fenêtre + mode premium.
// Le mode premium fait partie de la clé car la charge utile diffère
// (premium = avec sol/ET₀ ; free = daily de base seulement).
function buildCacheKey(lat, lon, isPremium, fenetre = currentWindow()) {
  const rlat = Number(lat).toFixed(2);
  const rlon = Number(lon).toFixed(2);
  return `${rlat}_${rlon}_${fenetre}_${isPremium ? "p" : "f"}`;
}

// Client Supabase (service_role, côté serveur). Renvoie null si indisponible
// → déclenche le fallback "sans cache" plutôt qu'une erreur.
function getSupabase() {
  try {
    const { createClient } = require("@supabase/supabase-js");
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_KEY;
    if (!url || !key) return null;
    return createClient(url, key);
  } catch {
    return null;
  }
}

// Agrège les séries horaires Open-Meteo en valeurs quotidiennes alignées
// sur daily.time. Défensif : toute donnée manquante → null pour ce jour,
// jamais d'exception qui casserait la réponse.
function aggregateHourlyToDaily(data) {
  try {
    const daily = data?.daily;
    const hourly = data?.hourly;
    if (!daily?.time || !hourly?.time) return data;

    const soilSrc = hourly.soil_temperature_6cm;
    const moistSrc = hourly.soil_moisture_1_3cm;
    const et0Src = hourly.et0_fao_evapotranspiration;

    // Rien à agréger (cas free ou variables absentes) → renvoyer tel quel.
    if (!soilSrc && !moistSrc && !et0Src) return data;

    // Regroupe les index horaires par jour (préfixe date ISO "YYYY-MM-DD").
    const idxByDay = {};
    hourly.time.forEach((t, i) => {
      const day = String(t).slice(0, 10);
      (idxByDay[day] = idxByDay[day] || []).push(i);
    });

    const soilTemp = [];
    const soilMoist = [];
    const et0 = [];

    daily.time.forEach((day) => {
      const idxs = idxByDay[day] || [];

      // Moyenne du sol (ignore les null/NaN).
      if (soilSrc) {
        const vals = idxs.map(i => soilSrc[i]).filter(v => typeof v === "number" && !isNaN(v));
        soilTemp.push(vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null);
      }
      // Moyenne de l'humidité sol.
      if (moistSrc) {
        const vals = idxs.map(i => moistSrc[i]).filter(v => typeof v === "number" && !isNaN(v));
        soilMoist.push(vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 1000) / 1000 : null);
      }
      // Somme de l'ET₀ (cumul journalier).
      if (et0Src) {
        const vals = idxs.map(i => et0Src[i]).filter(v => typeof v === "number" && !isNaN(v));
        et0.push(vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) * 100) / 100 : null);
      }
    });

    if (soilSrc) daily.soil_temp = soilTemp;
    if (moistSrc) daily.soil_moisture = soilMoist;
    if (et0Src) daily.et0 = et0;

    // On retire le bloc hourly de la réponse renvoyée au client : lourd et inutile
    // côté front (l'app lit daily). Réduit la taille de la réponse et du cache.
    delete data.hourly;
    delete data.hourly_units;

    return data;
  } catch (e) {
    console.error("weather.js aggregate:", e.message);
    return data; // en cas de souci, on renvoie la donnée brute (daily intact)
  }
}

// Station météo et capteur de sol de l'utilisateur (jeton Clerk présent) : mesures du jardin appliquées au jour 0.
// Jamais mis en cache (le cache est partagé par coordonnées) ; sans station ou en cas d'erreur, météo inchangée.
// Séries quotidiennes ramenées à aujourd'hui (index 0, date du lieu) ; la pluie de la veille reste dans daily.precip_veille.
// null si elles ne vont pas jusqu'à aujourd'hui.
function auJour(data) {
  const daily = data?.daily;
  const i = (daily?.time || []).indexOf(new Date(Date.now() + (data?.utc_offset_seconds || 0) * 1000).toISOString().slice(0, 10));
  if (i < 1) return i === 0 ? data : null;
  const jours = {};
  for (const [k, v] of Object.entries(daily)) jours[k] = Array.isArray(v) ? v.slice(i) : v;
  return { ...data, daily: { ...jours, precip_veille: daily.precipitation_sum?.[i - 1] ?? null } };
}

// Dernière météo reçue (lignes de la plus récente à la plus ancienne), pour une panne d'Open-Meteo : avec les données du sol
// si possible pour un compte Premium, jamais pour les autres
function derniereRecue(lignes, isPremium) {
  const ligne = (isPremium && lignes.find((l) => l.cache_key.endsWith("_p"))) || lignes[0];
  const data = auJour(ligne?.data);
  if (!data) return null;
  const daily = Object.fromEntries(Object.entries(data.daily).filter(([k]) => isPremium || !DONNEES_SOL.includes(k)));
  return { data: { ...data, daily }, recue_le: ligne.fetched_at };
}

async function avecStation(req, supabase, data) {
  if (!req.headers.authorization || !supabase || !data?.daily) return data;
  try {
    const userId = await verifiedUserId(req);
    const m = userId && await mesuresStation(supabase, userId);
    const sol = userId && await mesureSol(supabase, userId, m);
    if (!m && !sol) return data;
    return { ...data, daily: appliquerSol(m ? appliquerStation(data.daily, m) : data.daily, sol), ...(m ? { station: m } : {}), ...(sol ? { sol } : {}) };
  } catch (e) {
    console.warn("weather.js station :", e.message);
    return data;
  }
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");

  const lat = req.query.lat;
  const lon = req.query.lon;
  // Premium piloté par le client (Option B). Par défaut : free.
  const isPremium = req.query.premium === "true" || req.query.premium === "1";

  const commune = String(req.query.commune || "").trim().slice(0, 80);

  if (!commune && (!lat || !lon)) {
    return res.status(400).json({ error: "Paramètres lat et lon requis" });
  }

  const apiKey = process.env.OPENMETEO_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "Clé Open-Meteo non configurée" });
  }

  if (commune) {
    try {
      const communes = commune.length > 1 ? await chercherCommunes(commune, req.query.langue, apiKey) : [];
      res.setHeader("Cache-Control", "public, s-maxage=604800"); // la même recherche est gardée une semaine par Vercel
      return res.status(200).json(communes);
    } catch (e) {
      await require("./alerting.cjs").reportServerError("Recherche de commune", e);
      return res.status(502).json({ error: "Recherche de commune indisponible" });
    }
  }

  const cacheKey = buildCacheKey(lat, lon, isPremium);
  const supabase = getSupabase();
  const [jardinLat, jardinLon] = String(req.query.jardin || `${lat},${lon}`).split(",").map(Number);
  const tonte = premiereTonte({ supabase, lat: jardinLat, lon: jardinLon, alt: Number(req.query.alt), zone: req.query.zone, apiKey });
  const repondre = async (data, cached, recue_le) => {
    const premiere_tonte = await tonte;
    const complet = premiere_tonte && data?.daily ? { ...data, daily: { ...data.daily, premiere_tonte } } : data;
    return res.status(200).json({ ...(await avecStation(req, supabase, complet)), cached, ...(recue_le ? { recue_le } : {}) });
  };

  // ── 1. Météo déjà reçue pour ce lieu (best-effort, jamais bloquant) : celle de la fenêtre en cours, sinon gardée en secours ──
  let recues = [];
  if (supabase) {
    try {
      const cles = ["matin", "midi", "soir"].flatMap((f) => [buildCacheKey(lat, lon, true, f), buildCacheKey(lat, lon, false, f)]);
      const { data: lignes, error } = await supabase
        .from("weather_cache")
        .select("cache_key, data, fetched_at, expires_at")
        .in("cache_key", cles)
        .gt("fetched_at", new Date(Date.now() - SECOURS_MS).toISOString())
        .order("fetched_at", { ascending: false });
      if (error) throw error;
      recues = lignes || [];

      const enCours = recues.find((l) => l.cache_key === cacheKey && new Date(l.expires_at) > new Date());
      const data = enCours && auJour(enCours.data);
      if (data) return await repondre(data, true);
    } catch (e) {
      console.error("weather.js cache read:", e.message);
      // on continue : appel direct
    }
  }

  // ── 2. Appel Open-Meteo réel ───────────────────────────────────────────────
  try {
    let url =
      `https://customer-api.open-meteo.com/v1/forecast` +
      `?latitude=${encodeURIComponent(lat)}` +
      `&longitude=${encodeURIComponent(lon)}` +
      `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,weathercode,relative_humidity_2m_mean,windspeed_10m_max` +
      `&timezone=auto` +
      `&past_days=1&forecast_days=7`; // la veille sert seulement à precip_veille (sol détrempé), retirée ensuite

    // PREMIUM UNIQUEMENT : on ajoute les variables agronomiques horaires.
    // Free → aucune donnée sol/ET₀ tirée (économie de quota et de charge).
    if (isPremium) {
      url += `&hourly=soil_temperature_6cm,soil_moisture_1_3cm,et0_fao_evapotranspiration`;
    }

    url += `&apikey=${encodeURIComponent(apiKey)}`;

    // Avec une météo de secours, l'attente reste courte (Bob n'attend la météo que 4 s)
    const r = await fetch(url, { signal: AbortSignal.timeout(recues.length ? 3000 : 8000) });
    if (!r.ok) throw new Error(`Open-Meteo : HTTP ${r.status} ${(await r.text()).slice(0, 300)}`);

    let data = await r.json();

    // Agrégation sol/ET₀ → daily (no-op si free ou variables absentes).
    if (isPremium) {
      data = aggregateHourlyToDaily(data);
    }
    data = auJour(data) || data;

    // ── 3. Écriture du cache (best-effort, jamais bloquant) ──────────────────
    if (supabase) {
      try {
        const now = new Date();
        let expires = windowExpiry(now);
        // borne de sécurité : jamais plus de CACHE_TTL_MS
        const maxExpiry = new Date(now.getTime() + CACHE_TTL_MS);
        if (expires > maxExpiry) expires = maxExpiry;

        await supabase.from("weather_cache").upsert({
          cache_key: cacheKey,
          data,
          fetched_at: now.toISOString(),
          expires_at: expires.toISOString(),
        }, { onConflict: "cache_key" });
      } catch (e) {
        console.error("weather.js cache write:", e.message);
        // pas grave : la réponse part quand même
      }
    }

    return await repondre(data, false);
  } catch (e) {
    const secours = derniereRecue(recues, isPremium);
    await require("./alerting.cjs").reportServerError("Météo — Open-Meteo ne répond pas", e, { "Météo servie": secours ? `celle reçue le ${secours.recue_le}` : "aucune" });
    if (secours) return await repondre(secours.data, true, secours.recue_le);
    return res.status(502).json({ error: "Météo indisponible" });
  }
};
