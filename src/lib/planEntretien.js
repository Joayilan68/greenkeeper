// src/lib/planEntretien.js
// ═══════════════════════════════════════════════════════════════════════════════
// SOURCE UNIQUE DE VÉRITÉ — Toutes les recommandations d'entretien Mongazon360
// Aligné sur la matrice Excel v4 "Zones x Mois"
// Utilisé par Aujourd'hui, le score, le plan annuel, le kit de saison et les équipements : mêmes règles partout
// ═══════════════════════════════════════════════════════════════════════════════

import { MONTHLY_PLAN, gelPossible, pluieUtile, solSecSansPluie, typesGazon } from "./lawn";
import CALENDRIER from "./calendrierActions.json";
import ZONES from "./zonesGazon.json";
import TONTE from "./tonteGazon.json";
import CLIMAT from "./zonesClimat.json";
import { zoneDe, zoneDuJardin, zoneEnAltitude } from "./zoneClimat.mjs";
import { aTraduire, decimales, jourMois, nombre, t } from "./langue";
import { ouvert } from "./ouverture";

// ── Équipement déclaré (profil) — adapte les recommandations ─────────────────
// Robot tondeuse → la tonte est gérée par le robot (on retire l'action tonte).
// Arrosage automatique / programmateur → l'arrosage devient "réglez le programmateur".
export const hasRobotTondeuse = (p) =>
  Array.isArray(p?.tondeuse) && p.tondeuse.includes("robot");
export const hasArrosageAuto = (p) =>
  p?.arrosage === "automatique" ||
  (Array.isArray(p?.materiel) && p.materiel.includes("arroseur"));

// ── Zone climatique du jardin : règles de src/lib/zonesClimat.json ────────────
export function zoneClimatique(profile) {
  // 1. Commune du profil, avec son pays (src/lib/communes.js)
  if (profile?.lat && profile?.lon) return zoneDuJardin(CLIMAT, profile);
  // 2. Région choisie par un visiteur, sans commune (src/pages/PrintempsVisiteur.jsx)
  if (profile?.regionChoisie) return profile.regionChoisie;
  // 3. Sinon, position du téléphone
  try {
    const loc = JSON.parse(localStorage.getItem("gk_location"));
    if (loc?.lat && loc?.lon) return zoneDe(CLIMAT, loc.lat, loc.lon);
  } catch {}
  return CLIMAT.defaut;
}

// Pays du jardin (base, onglet « Pays et zones ») : hors de la liste, ni dates ni calendrier ; inconnu, comme en France
export const paysCouvert = (lieu) => !lieu?.pays || (lieu.pays in CLIMAT.pays && ouvert("pays", lieu.pays));
export const zoneMeteo = (lieu) => (paysCouvert(lieu) ? zoneClimatique(lieu) : "hors"); // pour la date de 1re tonte (api/weather.js)
// Dates de sa zone, à l'altitude de sa commune (base, « Pays et zones » n° 11) : semis, 1re tonte et gestes qui en dépendent
export function datesJardin(profile) {
  const zone = zoneClimatique(profile), cle = ZONES[zone] ? zone : CLIMAT.defaut;
  return zoneEnAltitude(CLIMAT, ZONES[cle], cle, profile?.lat && profile?.lon ? profile.alt : 0);
}
// Jardin au-dessus de 1 500 m : les dates de l'app ne sont pas faites pour lui
export const enMontagne = (lieu) => paysCouvert(lieu) && lieu?.alt >= CLIMAT.altitude.max;
// Jardin en France, outre-mer compris (« Besoin d'un pro ? ») ; liens Amazon.fr : pas dans tous les pays couverts
export const enFrance = (lieu) => !lieu?.pays || lieu.pays === "FR" || CLIMAT.outreMer.includes(lieu.pays);
export const liensAmazon = (lieu) => enFrance(lieu) || Boolean(CLIMAT.pays[lieu.pays]?.amazon);

// ── Zone du jardin dans les textes (traduite) : hors de France, le nom du lieu, que « Ouest » ne dirait pas ─────────
// nom : « Nord-Est », « Irlande » ; ou : « en zone Nord-Est », « en Irlande » ; titre : « Zone Nord-Est », « Irlande »
export function zoneEcrite(lieu) {
  const cle = zoneClimatique(lieu), [nom, ou] = CLIMAT.pays[lieu?.pays]?.noms?.[cle] || [], zone = t(ZONES[cle].label);
  return nom ? { nom: t(nom), ou: t(ou), titre: t(nom) }
    : { nom: zone, ou: t("en zone {zone}", { zone }), titre: t("Zone {zone}", { zone }) };
}

// ── Helpers météo ─────────────────────────────────────────────────────────────
const tropFroid   = (w, s = 10) => w?.temp_max !== undefined && w.temp_max < s;
const pluiePrevue = (w, s = 5)  => w?.precip   !== undefined && w.precip > s;
const solDetrempé = (w) => w?.precip !== undefined && w.precip > 15;
const ventFort    = (w) => w?.wind   !== undefined && w.wind >= 40;
// Tonte sur herbe ou sol mouillés (base, « Pluie et tonte ») : jour de pluie, ≥ 2 mm dans la journée, > 10 mm la veille.
// Raisons au format « court — explication » comme les autres blocages (le court sert d'étiquette dans « Aujourd'hui »).
function tonteMouillee(w) {
  const P = TONTE.pluie;
  if (typeof w?.code === "number" && w.code >= P.codeMeteoMin) return t("Il pleut aujourd'hui — herbe mouillée, coupe irrégulière et risque de maladie");
  if (typeof w?.precip === "number" && w.precip >= P.mmJour)
    return t("Pluie prévue ({mm} mm) — herbe mouillée, coupe irrégulière et risque de maladie", { mm: nombre(w.precip) });
  if (typeof w?.precip_veille === "number" && w.precip_veille > P.mmVeille) return t("Sol détrempé — il a beaucoup plu hier, attends demain pour tondre");
  return null;
}

// ── Helpers objectif profil ───────────────────────────────────────────────────
const isObjectifNaturel = (p) => p?.objectif === "naturel";

// ── Helpers historique ────────────────────────────────────────────────────────
export function daysSince(history, keywords) {
  if (!history?.length) return 999;
  if (!Array.isArray(keywords) || !keywords.length) return 999;
  const matches = history.filter(h =>
    keywords.some(kw => h.action?.toLowerCase().includes(kw.toLowerCase()))
  );
  if (!matches.length) return 999;
  const ref = new Date(); ref.setHours(0, 0, 0, 0);
  const days = matches.map(h => {
    const parts = h.date?.split("/");
    if (!parts || parts.length !== 3) return 999;
    const d = new Date(+parts[2], +parts[1] - 1, +parts[0]);
    return Math.floor((ref - d) / 86400000);
  });
  return Math.min(...days);
}

// ══════════════════════════════════════════════════════════════════════════════
// DÉFINITION DES 13 ACTIONS
// Alignées sur la matrice Excel v4 "Zones x Mois"
// ══════════════════════════════════════════════════════════════════════════════

// Première tonte notée cette année dans l'app, de février à mai : l'herbe a repris dans ce jardin
function tonteNotee(history, an) {
  const dates = (history || []).filter(h => h.action?.toLowerCase().includes("tonte") && h.date?.endsWith(`/${an}`))
    .map(h => { const [j, m] = h.date.split("/").map(Number); return new Date(an, m - 1, j); })
    .filter(d => d.getMonth() >= 1 && d.getMonth() <= 4);
  return dates.length ? new Date(Math.min(...dates)) : null;
}

// Reprise du printemps (base, « Règles complémentaires » n° 1, 3 et 22) : la 1re tonte et les gestes qui en dépendent.
// 1re tonte : celle que l'utilisateur a notée ; sinon la date ajustée à la météo du jardin, servie avec la météo du 1er février
// au 30 avril (api/premiereTonte.cjs) ; sinon la date d'une année normale à l'altitude du jardin.
// ecart : jours par rapport à une année normale dans ce jardin (négatif = en avance), null si la date n'est pas ajustée.
// decalage : avance (négatif) ou retard de l'herbe au jardin sur une année normale en plaine, altitude comprise, en jours ; une tonte
// notée ne compte que comme avance. scarif : null quand l'herbe reprend trop tard pour scarifier avant la fin d'avril (en altitude).
export function repriseDuPrintemps(profile, w, an, history) {
  const zone = zoneClimatique(profile), z = datesJardin(profile);
  const le = ([m, j]) => new Date(an, m - 1, j);
  const notee = tonteNotee(history, an);
  const a = w?.premiere_tonte, meteo = a?.zone === zone && a.date.startsWith(`${an}-`) ? a : null;
  const normale = le(z.premiereTonte), ajustee = !notee && meteo;
  const tonte = notee || (ajustee ? new Date(`${a.date}T00:00:00`) : normale);
  const decalage = z.retard + Math.min(meteo?.ecart || 0, notee ? Math.round((notee - normale) / 86400000) : Infinity);
  const apres = (d, jours) => new Date(an, d.getMonth(), d.getDate() + jours);
  // Scarification 2 semaines après la 1re tonte, en mars ou en avril (calendrier des actions)
  const quinzaine = new Date(Math.min(Math.max(apres(tonte, 14), le([3, 1])), le([4, 30])));
  const scarif = quinzaine >= apres(tonte, 7) ? quinzaine : null;
  // Regarnissage juste après, jamais avant l'ouverture de la fenêtre de semis
  const regarnissage = new Date(Math.max(le(z.printemps.debutOptimal), apres(scarif || tonte, 2)));
  return { faite: Boolean(notee), ecart: ajustee ? a.ecart : null, decalage, revision: apres(tonte, -21), tonte, scarif, regarnissage };
}

// Au printemps, pas encore de tonte : plus de 3 jours avant la 1re tonte (même marge que la notification), ou herbe encore
// au repos (sol mesuré sous 5 °C, Premium) ; sinon null
export function avantPremiereTonte(w, profile, history, today = new Date()) {
  if (today.getMonth() >= 5) return null;
  const r = repriseDuPrintemps(profile, w, today.getFullYear(), history);
  if (!r.faite && today < new Date(today.getFullYear(), r.tonte.getMonth(), r.tonte.getDate() - 3)) return r;
  return typeof w?.soil_temp === "number" && w.soil_temp < TONTE.solRepos ? { ...r, sol: w.soil_temp } : null;
}

// Au printemps, scarification et verticut attendent 2 semaines après la 1re tonte : leur date, sinon null
export function avantScarification(w, profile, history, today = new Date()) {
  if (today.getMonth() >= 5) return null;
  const { scarif, tonte } = repriseDuPrintemps(profile, w, today.getFullYear(), history);
  const date = scarif || new Date(today.getFullYear(), tonte.getMonth(), tonte.getDate() + 14);
  return today < date ? date : null;
}
function attendreScarification(w, profile, history) {
  const date = avantScarification(w, profile, history);
  return date && { blocked: true, raison: t("Pas encore — Environ 2 semaines après la 1re tonte : vers le {date} dans ton jardin", { date: jourMois(date) }) };
}

// Semis et regarnissage (base, « Fenêtres Semis par Zone ») : dans une fenêtre de la zone, sur un sol assez chaud s'il est mesuré ;
// même règle que les parcours guidés (canSow, api/parcoursEngine.cjs)
function attendreSemis(w, profile, today = new Date()) {
  const z = datesJardin(profile), an = today.getFullYear();
  const le = ([m, j], a = an) => new Date(a, m - 1, j);
  const jour = new Date(an, today.getMonth(), today.getDate());
  const fenetres = [z.printemps, z.automne];
  if (!fenetres.some(f => jour >= le(f.debutPossible) && jour <= le(f.finOptimal))) {
    const prochaine = [...fenetres.map(f => le(f.debutPossible)), le(z.printemps.debutPossible, an + 1)].find(d => d > jour);
    return { blocked: true, raison: t("Pas encore — Fenêtre de semis de ta zone : à partir du {date}", { date: jourMois(prochaine) }) };
  }
  return typeof w?.soil_temp === "number" && w.soil_temp < z.soilMin
    && { blocked: true, raison: t("Pas encore — Sol à {sol} °C : il faut au moins {min} °C pour que les graines lèvent", { sol: Math.floor(w.soil_temp), min: z.soilMin }) };
}

// La date n'est jamais une obligation : une herbe qui a nettement poussé se tond, un jour sec
function attendrePremiereTonte({ tonte, ecart, sol }) {
  if (sol !== undefined) return t("Pas encore — Sol à {sol} °C : sous {repos} °C, l'herbe ne pousse pas", { sol: Math.floor(sol), repos: TONTE.solRepos });
  const v = { date: jourMois(tonte), n: Math.abs(ecart) };
  return ecart <= -3 ? t("Pas encore — 1re tonte vers le {date}, {n} jours plus tôt qu'une année normale. Si l'herbe a déjà nettement poussé, tonds un jour sec", v)
    : ecart >= 3 ? t("Pas encore — 1re tonte vers le {date}, {n} jours plus tard qu'une année normale. Si l'herbe a déjà nettement poussé, tonds un jour sec", v)
    : t("Pas encore — 1re tonte vers le {date} dans ton jardin. Si l'herbe a déjà nettement poussé, tonds un jour sec", v);
}

// Tonte selon le type de gazon et la saison (base, onglet « Tonte Précise ») : hauteur (« 5-6 »), jours entre deux tontes,
// températures de l'air où ce gazon ne se tond pas (tmaxMin, tmaxMax)
const regleTonte = (profile) => TONTE.types[TONTE.alias[profile?.pelouse] || "universel"];
const saisonTonte = (month) => month >= 6 && month <= 8 ? "ete" : month >= 9 ? "automne" : "printemps";
export const hauteurSaison = (profile, month) => decimales(regleTonte(profile)[saisonTonte(month)]);
export const joursEntreTontes = (profile, month) => regleTonte(profile).jours[saisonTonte(month)];

function conseilTonte(profile, month) {
  const hauteur = hauteurSaison(profile, month);
  return isObjectifNaturel(profile) ? t("Hauteur {hauteur} cm (+1 cm en objectif naturel) · jamais plus d'un tiers de la hauteur", { hauteur })
    : t("Hauteur {hauteur} cm · jamais plus d'un tiers de la hauteur", { hauteur });
}

// Mois où une action est proposée : src/lib/calendrierActions.json (base de connaissances, onglet « Zones x Mois »),
// partagé avec les notifications (même fonction, api/notificationEngine.cjs) ; exception du sol, sinon de la zone, puis limites du
// type de gazon (mois permis, repos complet du bermuda) ; rien dans un pays où le produit n'est pas autorisé aux particuliers
export const permisDansLePays = (id, profile) => !CALENDRIER[id].pays || !profile?.pays || CALENDRIER[id].pays.includes(profile.pays);
export function moisCalendrier(id, zone, profile) {
  const c = CALENDRIER[id];
  if (!c || !permisDansLePays(id, profile)) return [];
  const types = typesGazon(profile);
  const permis = (m, g) => !CALENDRIER._repos[g]?.includes(m) && (!c.gazons?.[g] || c.gazons[g].includes(m));
  return (c.sols?.[profile?.sol] || c.zones?.[zone] || c.mois).filter(m => types.every(g => permis(m, g)));
}

// Engrais de démarrage (base, « Règles complémentaires » n° 23) : ses mois au calendrier sont ceux d'une année normale. La période
// suit l'avance ou le retard de l'herbe au jardin (« suitLaSaison » : jours au plus) : elle s'ouvre plus tôt, jamais avant février ni
// pendant le repos du bermuda, ou s'ouvre et se ferme plus tard. Même règle pour les notifications et Bob (api/notificationEngine.cjs).
export function periodeStarter(zone, profile, w, an, history) {
  const mois = moisCalendrier("engrais_starter", zone, profile), max = CALENDRIER.engrais_starter.suitLaSaison;
  if (!mois.length) return null;
  const decalage = Math.max(-max, Math.min(max, repriseDuPrintemps(profile, w, an, history).decalage));
  const tot = typesGazon(profile).some(g => CALENDRIER._repos[g]?.includes(2)) ? 2 : 1;
  return { decalage, fin: new Date(an, mois[mois.length - 1], Math.max(0, decalage)),
    debut: new Date(Math.max(new Date(an, mois[0] - 1, 1 + decalage), new Date(an, tot, 1))) };
}

// Action de saison ce jour-là : ses mois au calendrier, ou la période de l'engrais de démarrage cette année
export function enSaison(id, zone, profile, w, history, jour = new Date()) {
  if (!CALENDRIER[id].suitLaSaison) return moisCalendrier(id, zone, profile).includes(jour.getMonth() + 1);
  const p = periodeStarter(zone, profile, w, jour.getFullYear(), history), j = new Date(jour.getFullYear(), jour.getMonth(), jour.getDate());
  return !!p && j >= p.debut && j <= p.fin;
}

// Engrais organique seulement (objectif naturel ; gazon rustique : un au printemps, un à l'automne) : mêmes mois et même météo que
// l'engrais minéral, autre produit (base, « Règles Objectifs » et « Gazons Spécifiques »)
export const engraisOrganique = (profile) => isObjectifNaturel(profile) || typesGazon(profile).includes("rustique");
const ORGANIQUES = {
  engrais_starter: { label: aTraduire("Engrais organique de printemps 🌱"), detail: () => t("Farine de corne ou guano, à la dose de l'emballage") },
  engrais_ete:     { label: aTraduire("Engrais organique d'été ☀️"),        detail: () => t("Algues marines, acides humiques, à la dose de l'emballage") },
  engrais_automne: { label: aTraduire("Engrais organique d'automne 🍂"),    detail: () => t("Engrais organique riche en potassium, à la dose de l'emballage") },
  engrais_hiver:   { label: aTraduire("Engrais organique d'hiver ❄️"),      detail: () => t("Engrais organique riche en potassium (résistance au gel)") },
};
const actionPour = (action, profile) => engraisOrganique(profile) && ORGANIQUES[action.id] ? { ...action, ...ORGANIQUES[action.id] } : action;

// Biostimulant (base, « Gazons Spécifiques » et « Zones x Mois ») : score en dessous duquel il est conseillé et chaleur de l'été qui
// suffit ; ombre et ornement : toute la saison
const BIOSTIMULANT = { universel: { score: 80, chaleur: 25 }, sport: { score: 85 }, rustique: { score: 70 }, bermuda: { chaleur: 22 },
  ombre: { score: Infinity }, ornement: { score: Infinity } };

// Anti-mousse : score en dessous duquel il est conseillé, plus haut dans les zones humides (base, « Zones x Mois »)
const seuilMousse = (zone) => ZONES[zone]?.humide ? 75 : 65;

// Graines qui conviennent au gazon en place (base, « Gazons Spécifiques », semences compatibles)
const SEMENCES = { ombre: aTraduire("mélange ombre/mi-ombre"), sport: aTraduire("ray-grass résistant"), rustique: aTraduire("fétuque sécheresse"),
  ornement: aTraduire("ray-grass fin et pâturin"), bermuda: aTraduire("bermuda (gazon chaud)"), universel: aTraduire("mélange universel") };

export const ACTIONS_PLAN = [

  // ── 1. TONTE ✂️ ──────────────────────────────────────────────────────────
  {
    id:    "tonte",
    label: aTraduire("Tonte ✂️"),
    gp:    "tonte",
    // Mars → novembre, jamais en février (base) ; pas avant la 1re tonte de l'année
    getInterval: (month, profile) => joursEntreTontes(profile, month),
    getBlocked: (w, profile, zone, score, history) => {
      const premiere = avantPremiereTonte(w, profile, history);
      if (premiere) return { blocked: true, tropTot: true, raison: attendrePremiereTonte(premiere) };
      const mouillee = tonteMouillee(w);
      if (mouillee) return { blocked: true, raison: mouillee };
      if (ventFort(w))       return { blocked: true, raison: t("Vents forts (≥40km/h) — reporter") };
      if (w?.temp_min !== undefined && w.temp_min <= 0) return { blocked: true, raison: t("Gel — ne pas tondre le gazon gelé") };
      const { tmaxMin, tmaxMax } = regleTonte(profile);
      if (w?.temp_max < tmaxMin) return { blocked: true, raison: t("Trop froid (<{temperature} °C) — ton gazon ne pousse pas", { temperature: tmaxMin }) };
      if (w?.temp_max > tmaxMax) return { blocked: true, raison: t("Trop chaud (>{temperature} °C) — tonds un jour plus frais", { temperature: tmaxMax }) };
      return { blocked: false };
    },
    keywords:     ["tonte"],
    // Robot déclaré → on transforme en SUPERVISION (filet de sécurité : si le robot
    // ne tond pas — panne, débranché, non connecté — l'utilisateur est quand même invité à vérifier).
    detail:       (plan, arros, profile, month) => hasRobotTondeuse(profile)
      ? t("🤖 Robot : vérifiez que la tonte a bien eu lieu (lame, hauteur)")
      : conseilTonte(profile, month),
    exclusive:    [],
  },

  // ── 2. ARROSAGE 💧 ────────────────────────────────────────────────────────
  {
    id:    "arrosage",
    label: aTraduire("Arrosage 💧"),
    gp:    "arrosage",
    // Zone Sud/SO/Corse : dès février (~65x/an). Autres : mars-octobre (~50x/an)
    // Intervalle = floor(7 / fréquence_mensuelle) jours
    getInterval: (month) => {
      const freq = MONTHLY_PLAN[month]?.arrosage_freq || 2;
      return Math.max(1, Math.floor(7 / freq));
    },
    getBlocked: (w, profile) => {
      if (solSecSansPluie(w, profile?.sol)) return { blocked: false }; // capteur : sol sec malgré la pluie de la veille
      const pluie = pluieUtile(w); // pluie du jour et de la veille
      if (pluie >= 10) return { blocked: true, raison: t("Forte pluie — arrosage inutile aujourd'hui") };
      if (pluie >= 8)  return { blocked: true, raison: t("Pluie {pluie}mm (hier et aujourd'hui) — arrosage inutile aujourd'hui", { pluie: nombre(pluie) }) };
      return { blocked: false };
    },
    keywords:      ["arrosage"],
    detail:        (plan, arros, profile, month, zone) => {
      // Arrosage automatique déclaré → on ne dit pas "arrosez" mais "réglez le programmateur"
      const prefix = hasArrosageAuto(profile) ? t("Réglez votre programmateur — ") : "";
      if (!arros) return prefix + t("{n}x/semaine recommandé", { n: MONTHLY_PLAN[month]?.arrosage_freq || 2 });
      const { capteur } = arros, humidite = capteur && nombre(capteur.humidite);
      return prefix + [t("{n}x/sem", { n: arros.freq }), t("{mm}mm/session", { mm: nombre(arros.mm) }), `${arros.minutes}min`,
        ...(capteur?.etat === "sec" ? [t("Sol sec mesuré ({humidite} %)", { humidite })]
          : [t("Précipitations déduites"), capteur && t("sol mesuré {humidite} %", { humidite })])].filter(Boolean).join(" · ");
    },
    weatherDriven: true, // délégué à calcArrosage — s'affiche seulement si arros !== null
    exclusive:     [],
  },

  // ── 3. ENGRAIS STARTER 🌱 ─────────────────────────────────────────────────
  // En mars (dès février au Sud et dans le Sud-Ouest) une année normale ; la période suit l'avance ou le retard du printemps
  {
    id:    "engrais_starter",
    label: aTraduire("Engrais Starter 🌱"),
    gp:    "engrais",
    getInterval: () => 90,
    getBlocked: (w, profile, zone) => {
      if (gelPossible(w))   return { blocked: true, raison: t("Gel possible — engrais brûlerait le gazon") };
      const seuil = ZONES[zone]?.froid ? 10 : 8;
      if (tropFroid(w, seuil)) return { blocked: true, raison: t("Trop froid (<{seuil}°C) — engrais inefficace", { seuil }) };
      return { blocked: false };
    },
    keywords:     ["engrais starter", "engrais 🌱", "engrais"],
    detail:       () => t(MONTHLY_PLAN[3].engrais),
    exclusive:    [],
  },

  // ── 4. ENGRAIS ÉTÉ ☀️ ────────────────────────────────────────────────────
  // Mai-juin avant la chaleur estivale
  {
    id:    "engrais_ete",
    label: aTraduire("Engrais Été ☀️"),
    gp:    "engrais",
    getInterval: () => 90,
    getBlocked: (w, profile) => {
      if (typesGazon(profile).includes("ombre") && profile?.exposition === "ombrage")
        return { blocked: true, raison: t("Trop d'ombre — pas d'engrais d'été sur une pelouse très ombragée") };
      if (solDetrempé(w)) return { blocked: true, raison: t("Sol détrempé (>15mm) — lessivage immédiat") };
      return { blocked: false };
    },
    keywords:     ["engrais été", "engrais ☀️", "engrais"],
    detail:       (plan) => t(plan.engrais),
    exclusive:    [],
  },

  // ── 5. ENGRAIS AUTOMNE 🍂 ─────────────────────────────────────────────────
  // Septembre-octobre. Riche en potassium pour préparer l'hiver
  {
    id:    "engrais_automne",
    label: aTraduire("Engrais Automne 🍂"),
    gp:    "engrais",
    getInterval: () => 90,
    getBlocked: (w, profile) => {
      if (gelPossible(w)) return { blocked: true, raison: t("Gel possible — engrais non absorbé") };
      if (solDetrempé(w)) return { blocked: true, raison: t("Sol détrempé — lessivage") };
      return { blocked: false };
    },
    keywords:     ["engrais automne", "engrais 🍂", "engrais"],
    detail:       () => t(MONTHLY_PLAN[9].engrais), // le même en septembre et en octobre
    exclusive:    [],
  },

  // ── 6. ENGRAIS HIVER ❄️ ──────────────────────────────────────────────────
  // Novembre uniquement — potassium résistance gel
  {
    id:    "engrais_hiver",
    label: aTraduire("Engrais Hiver ❄️"),
    gp:    "engrais",
    getInterval: () => 45, // exception de la base : 45 j après l'engrais d'automne
    getBlocked: () => ({ blocked: false }),
    keywords:     ["engrais hiver", "engrais ❄️", "engrais"],
    detail:       () => t(MONTHLY_PLAN[11].engrais),
    exclusive:    [],
  },

  // ── 7. VERTICUT 🔧 ────────────────────────────────────────────────────────
  // Avr-Mai-Juin
  // ⚠️ MUTUELLEMENT EXCLUSIF avec Aération (l'un OU l'autre)
  {
    id:    "verticut",
    label: aTraduire("Verticut 🔧"),
    gp:    "verticut",
    getInterval: () => 180,
    getBlocked: (w, profile, zone, score, history) => {
      const attendre = attendreScarification(w, profile, history);
      if (attendre) return attendre;
      if (pluiePrevue(w, 3)) return { blocked: true, raison: t("Pluie prévue — reporter") };
      if (tropFroid(w, 10))  return { blocked: true, raison: t("Trop froid — gazon en dormance") };
      return { blocked: false };
    },
    keywords:       ["verticut", "scarif"],
    detail:         () => t("Scarification / passage verticut"),
    exclusive:      ["aeration"],   // ⚠️ ne pas faire le même jour que l'aération
    exclusiveDelai: 30,
  },

  // ── 8. AÉRATION 🌀 ───────────────────────────────────────────────────────
  // Base : mars + septembre
  // Sol argileux/compacté : + avril et octobre (extension agronomique)
  // ⚠️ MUTUELLEMENT EXCLUSIVE avec Scarification et Verticut
  {
    id:    "aeration",
    label: aTraduire("Aération 🌀"),
    gp:    "aeration",
    getInterval: () => 90,
    getBlocked: (w, profile) => {
      if (solDetrempé(w)) return { blocked: true, raison: t("Sol détrempé — attendre que ça sèche") };
      return { blocked: false };
    },
    keywords:       ["aeration", "aération", "carottage"],
    detail:         (plan, arros, profile) => {
      const sol = profile?.sol;
      return (sol === "argileux" || sol === "compacte")
        ? t("Aération recommandée — sol compacté (étendue avr+oct)")
        : t("Aération ou carottage — améliore pénétration eau+engrais");
    },
    exclusive:      ["verticut", "scarification"],
    exclusiveDelai: 30,
  },

  // ── 9. SCARIFICATION 🔩 ──────────────────────────────────────────────────
  // Mars, avril, septembre
  // ⚠️ MUTUELLEMENT EXCLUSIVE avec Aération
  {
    id:    "scarification",
    label: aTraduire("Scarification 🔩"),
    gp:    "scarification",
    getInterval: () => 180,
    getBlocked: (w, profile, zone, score, history) => {
      const attendre = attendreScarification(w, profile, history);
      if (attendre) return attendre;
      if (pluiePrevue(w, 3)) return { blocked: true, raison: t("Pluie prévue — reporter") };
      if (tropFroid(w, 10))  return { blocked: true, raison: t("Trop froid (<10°C)") };
      return { blocked: false };
    },
    detail:         () => t("Élimine le feutre — améliore densité et absorption"),
    keywords:       ["scarif", "scarification"],
    exclusive:      ["aeration"],
    exclusiveDelai: 30,
  },

  // ── 10. DÉSHERBAGE 🪴 ─────────────────────────────────────────────────────
  // Avr→Oct : 1x/semaine (7j). Sept-Oct : 2x/mois (14j)
  // Bloqué si pluie (lessivage) ou trop froid (inefficace)
  // Objectif Naturel : désherbage MANUEL autorisé (pas de chimique)
  {
    id:    "desherbage",
    label: aTraduire("Désherbage 🪴"),
    gp:    "desherbage",
    getInterval: () => 14,
    // Désherbage MANUEL pour tous (désherbants chimiques interdits aux particuliers depuis 2019) ;
    // un semis récent est protégé par le parcours (Today.jsx)
    getBlocked: () => ({ blocked: false, isManuel: true }),
    keywords:     ["desherb", "désherb"],
    detail:       () => t("Désherbage manuel · arracher pissenlits et plantains avec leur racine, sol souple après une pluie, puis regarnir les trous"),
    exclusive:    [],
  },

  // ── 11. ANTI-MOUSSE 💊 ───────────────────────────────────────────────────
  // Mars, avril, septembre
  // Zone Ouest/Nord : seuil score abaissé à 75 (humidité chronique)
  // Condition d'activation : sol argileux, ombrage, humidité, score bas
  {
    id:    "antimousse",
    label: aTraduire("Anti-mousse 💊"),
    gp:    "anti_mousse",
    getInterval: () => 30,
    getBlocked: (w, profile) => {
      return { blocked: false };
    },
    conditionActive: (profile, score, weather, zone, mousse) => {
      const seuil   = seuilMousse(zone);
      const humid   = weather?.humidity > 70 && weather?.temp_max < 18;
      return mousse                              ||
             profile?.sol === "argileux"        ||
             profile?.sol === "compacte"         ||
             profile?.exposition === "ombrage"   ||
             profile?.exposition === "mi-ombre"  ||
             typesGazon(profile).includes("ombre") ||
             humid || score < seuil;
    },
    keywords:     ["anti_mousse", "anti-mousse", "mousse", "fongicide"],
    detail:       (plan, arros, profile, month, zone, mousse) => {
      if (mousse) return t("Traitement anti-mousse · mousse vue sur ta dernière photo");
      return t("Traitement anti-mousse · seuil score <{seuil} {ou}", { seuil: seuilMousse(zone), ou: zoneEcrite(profile).ou });
    },
    exclusive:    [],
  },

  // ── 12. BIOSTIMULANT 🌿 ──────────────────────────────────────────────────
  // Mars à octobre · toutes les 4 semaines (30j min) · selon le score ou la chaleur de l'été, seuils par type de gazon
  {
    id:    "biostimulant",
    label: aTraduire("Biostimulant 🌿"),
    gp:    "biostimulant",
    getInterval: () => 30,
    getBlocked: (w, profile) => {
      if (gelPossible(w)) return { blocked: true, raison: t("Gel possible — biostimulant non absorbé") };
      return { blocked: false };
    },
    conditionActive: (profile, score, weather, zone) => {
      const seuils = { ...BIOSTIMULANT.universel, ...BIOSTIMULANT[TONTE.alias[profile?.pelouse]] };
      const ete = [6, 7, 8].includes(new Date().getMonth() + 1) && (weather?.temp_max || 0) >= seuils.chaleur;
      return ete || score < seuils.score;
    },
    keywords:     ["biostimulant", "biostimul"],
    detail:       (plan, arros, profile, month, zone) => {
      const estEte = [6,7,8].includes(month);
      return estEte
        ? t("Biostimulant · toutes les 4 sem · renforce résistance estivale")
        : t("Biostimulant · toutes les 4 sem · stimule reprise et vigueur");
    },
    exclusive:    [],
  },

  // ── 13. REGARNISSAGE 🌾 ──────────────────────────────────────────────────
  // Printemps (mars-mai) + fin été (août-sept)
  // Bloqué si trop chaud (>28°C) ou gel possible
  {
    id:    "regarnissage",
    label: aTraduire("Regarnissage 🌾"),
    gp:    "semences",
    getInterval: () => 60,
    getBlocked: (w, profile, zone) => {
      const attendre = attendreSemis(w, profile);
      if (attendre) return attendre;
      if ((w?.temp_max || 0) > 28) return { blocked: true, raison: t("Trop chaud (>28°C) — germination compromise") };
      if (gelPossible(w))          return { blocked: true, raison: t("Gel possible — semences ne germent pas") };
      return { blocked: false };
    },
    keywords:     ["semences", "semis", "regarnissage"],
    detail:       (plan, arros, profile) => {
      const semences = t(SEMENCES[TONTE.alias[profile?.pelouse]] || SEMENCES.universel);
      return t("{semences} · 25 g/m² sur les zones clairsemées", { semences });
    },
    exclusive:    [],
  },
];

// ══════════════════════════════════════════════════════════════════════════════
// FONCTION PRINCIPALE — calcul du statut de chaque action
// Statuts : "recommended" | "done_today" | "too_soon" | "off_season"
//           | "blocked" | "exclusive"
// ══════════════════════════════════════════════════════════════════════════════
// mousse : vue sur la dernière photo et pas encore traitée (mousseVue, diagnosticPhoto.js)
export function buildActions(profile, weather, history, score, month, arros, mousse) {
  const zone    = zoneClimatique(profile);
  const plan    = MONTHLY_PLAN[month];
  const sc      = score ?? 70;

  const statuts = ACTIONS_PLAN.map(a => {
    const action   = actionPour(a, profile);
    const since    = daysSince(history, action.keywords);
    // Robot déclaré → cadence de supervision de la tonte espacée (14j) au lieu du rythme de tonte manuelle.
    const interval = (action.id === "tonte" && hasRobotTondeuse(profile))
      ? 14
      : action.getInterval(month, profile);

    // Données enrichies communes
    const base = { action, since, zone, plan, mousse };

    // ── 1. Hors saison ────────────────────────────────────────────────────
    if (!enSaison(action.id, zone, profile, weather, history)) {
      return { ...base, status: "off_season", daysLeft: null };
    }

    // Novembre : une seule tonte, la dernière de l'année (base, « Règles complémentaires » n° 26)
    if (action.id === "tonte" && month === 11 && since > 0 && since < new Date().getDate()) {
      return { ...base, status: "off_season", daysLeft: null };
    }

    // ── 2. Arrosage piloté par météo ──────────────────────────────────────
    if (action.weatherDriven && (!arros || arros?.skip)) {
      const reason = arros?.reason;

      // Arrosage trop récent — on sait exactement combien de jours
      if (reason === "recency") {
        return {
          ...base,
          status: "too_soon",
          daysLeft: arros.joursRestants ?? 1,
          blockedReason: t("Prochain arrosage dans {n}j", { n: arros.joursRestants ?? 1 }),
        };
      }
      // Capteur de sol : sol encore humide
      if (reason === "sol_humide") {
        return { ...base, status: "blocked", daysLeft: null,
          blockedReason: t("Sol encore humide ({humidite} % mesurés) — arrosage inutile aujourd'hui", { humidite: nombre(arros.capteur.humidite) }) };
      }
      if (reason === "gel") {
        return { ...base, status: "blocked", daysLeft: null, blockedReason: t("Gel possible — pas d'arrosage aujourd'hui") };
      }
      // Gazon rustique : la pluie suffit, sauf en canicule
      if (reason === "pluie_suffit") {
        return { ...base, status: "blocked", daysLeft: null,
          blockedReason: t("La pluie suffit — ton gazon supporte le sec : arrose-le seulement en canicule (dès {temperature} °C)", { temperature: CALENDRIER._canicule }) };
      }
      // Pluie forte (≥10mm) ou précipitations suffisantes après déduction
      if (reason === "precip" || reason === "precip_partial") {
        const detail = reason === "precip" && arros?.precip
          ? t("{mm}mm de pluie — arrosage inutile aujourd'hui", { mm: nombre(arros.precip) })
          : t("Précipitations suffisantes — arrosage inutile aujourd'hui");
        return { ...base, status: "blocked", daysLeft: null, blockedReason: detail };
      }
      // off_season ou inconnu
      return { ...base, status: "off_season", daysLeft: null };
    }

    // ── 3. Condition d'activation optionnelle (anti-mousse, biostimulant) ─
    if (action.conditionActive) {
      const active = action.conditionActive(profile, sc, weather, zone, mousse);
      if (!active) {
        return { ...base, status: "off_season", daysLeft: null };
      }
    }

    // ── 4. Fait aujourd'hui ───────────────────────────────────────────────
    if (since === 0) {
      return { ...base, status: "done_today", daysLeft: 0 };
    }

    // ── 5. Trop récent (intervalle non écoulé) ────────────────────────────
    if (since < interval) {
      return { ...base, status: "too_soon", daysLeft: interval - since };
    }

    // ── 6. Exclusivité mutuelle ───────────────────────────────────────────
    if (action.exclusive?.length > 0) {
      for (const exId of action.exclusive) {
        const exAction = ACTIONS_PLAN.find(a => a.id === exId);
        if (!exAction) continue;
        const exSince = daysSince(history, exAction.keywords);
        const delai   = action.exclusiveDelai || 30;
        if (exSince <= delai) {
          return {
            ...base, status: "exclusive",
            daysLeft: delai - exSince,
          };
        }
      }
    }

    // ── 7. Blocage météo / profil ─────────────────────────────────────────
    const blockResult = action.getBlocked(weather || {}, profile, zone, sc, history);
    if (blockResult.blocked) {
      return {
        ...base,
        status: "blocked",
        daysLeft: null,
        blockedReason: blockResult.raison,
        tropTot: blockResult.tropTot,
      };
    }

    // ── 8. ✅ Recommandé ───────────────────────────────────────────────────
    return {
      ...base,
      status: "recommended",
      daysLeft: null,
      isManuel: blockResult.isManuel || false,
    };
  });

  return statuts;
}
