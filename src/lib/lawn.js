import CAPTEUR_SOL from "./capteurSol.json";
import CALENDRIER from "./calendrierActions.json";
import TONTE from "./tonteGazon.json";
import { aTraduire, decimales, t } from "./langue";

// arrosage_base = besoin HEBDOMADAIRE total en mm (agronomique)
// arrosage_freq = nombre de sessions d'arrosage par semaine recommandées
export const MONTHLY_PLAN = {
  1:  { engrais:null,                                  arrosage_base:0,  arrosage_freq:0, label:aTraduire("Repos hivernal") },
  2:  { engrais:null,                                  arrosage_base:3,  arrosage_freq:1, label:aTraduire("Réveil de la pelouse") },
  3:  { engrais:aTraduire("NPK 12-5-5 organo-minéral · 30-40 g/m²"), arrosage_base:10, arrosage_freq:2, label:aTraduire("Reprise printanière") },
  4:  { engrais:"NPK 15-5-10 · 30-40 g/m²",           arrosage_base:13, arrosage_freq:2, label:aTraduire("Croissance active") },
  5:  { engrais:"NPK 15-5-10 · 30 g/m²",              arrosage_base:15, arrosage_freq:3, label:aTraduire("Pleine saison") },
  6:  { engrais:aTraduire("NPK 10-5-15 équilibré · 25-30 g/m²"), arrosage_base:17, arrosage_freq:3, label:aTraduire("Surveillance chaleur") },
  7:  { engrais:aTraduire("NPK 8-0-20 riche K · 20-25 g/m²"),  arrosage_base:22, arrosage_freq:3, label:aTraduire("Protection estivale") },
  8:  { engrais:"NPK 8-0-20 · 20 g/m²",             arrosage_base:20, arrosage_freq:3, label:aTraduire("Stress hydrique") },
  9:  { engrais:aTraduire("NPK 5-10-25 automne · 40 g/m²"),    arrosage_base:16, arrosage_freq:2, label:aTraduire("Rénovation automnale") },
  10: { engrais:null,                                  arrosage_base:10, arrosage_freq:1, label:aTraduire("Préparation hiver") },
  11: { engrais:aTraduire("Riche en potassium (résistance au gel), sans azote"), arrosage_base:0, arrosage_freq:0, label:aTraduire("Fin de saison") },
  12: { engrais:null,                                   arrosage_base:0,  arrosage_freq:0, label:aTraduire("Repos complet") },
};

// Libellés traduits par t() à l'affichage
export const MONTHS_FR = ["",aTraduire("Janvier"),aTraduire("Février"),aTraduire("Mars"),aTraduire("Avril"),aTraduire("Mai"),aTraduire("Juin"),aTraduire("Juillet"),aTraduire("Août"),aTraduire("Septembre"),aTraduire("Octobre"),aTraduire("Novembre"),aTraduire("Décembre")];

// Types de gazon du profil, puis ceux d'anciens profils
export const TYPES_GAZON = ["universel", "sport", "ombre", "sec", "ornemental", "chaud", "inconnu"];
export const GAZON_LABELS = {
  sport: aTraduire("Sport / résistant"), ombre: aTraduire("Ombre / mi-ombre"), sec: aTraduire("Sec / méditerranéen"),
  ornemental: aTraduire("Ornemental"), universel: aTraduire("Universel / mélange"), chaud: aTraduire("Gazon chaud"),
  synthetique: aTraduire("Gazon synthétique"), inconnu: aTraduire("Non défini"),
  "ray-grass": aTraduire("Ray-grass"), fetuque: aTraduire("Fétuque"), kikuyu: "Kikuyu",
  bermuda: "Bermuda", paturin: aTraduire("Pâturin"), zoysia: "Zoysia", mixte: aTraduire("Mélange"),
};

export const SOIL_COEFF = {
  argileux: 0.8,
  limoneux: 1.0,
  sableux:  1.3,
  calcaire: 1.1,
  humifere: 0.9,
  compacte: 0.85,
  inconnu:  1.0,
};

// Type de gazon du profil (plusieurs dans un ancien profil sans « pelouse »), avec les noms de la base (onglets « Gazons
// Spécifiques » et « Tonte Précise ») : « Sec » suit les règles du rustique, « Gazon chaud » celles du bermuda, « Je ne sais pas »
// celles de l'universel
export const typesGazon = (profile) => (profile?.pelouse ? [profile.pelouse] : Array.isArray(profile?.gazons) ? profile.gazons : [])
  .map(type => TONTE.alias[type] || type);

// Besoin en eau par rapport à l'universel (base, « Gazons Spécifiques », en mm par semaine l'été : sport 25-30, ombre 8-10,
// ornement 10-15, bermuda 20-25) ; rustique : en canicule seulement (pluieSuffit)
const LAWN_COEFF = { universel: 1, sport: 1.3, ombre: 0.4, rustique: 0.7, ornement: 0.6, bermuda: 1 };

// Gazon rustique : la pluie suffit, sauf en canicule (même règle que l'arrosage du soir, api/notificationEngine.cjs)
export function pluieSuffit(profile, weather) {
  const types = typesGazon(profile);
  return types.length > 0 && types.every(type => CALENDRIER.arrosage.pluieSuffit.includes(type)) && !(weather?.temp_max >= CALENDRIER._canicule);
}

// ── Débit arroseur par défaut (mm/h) ─────────────────────────────────────────
// Correspond à un arroseur oscillant résidentiel standard sur une pelouse moyenne.
// Configurable en Premium via localStorage "mg360_debit_mmh".
export const DEBIT_DEFAULT_MMH = 8;

export function getDebitMmH() {
  try {
    const v = parseFloat(localStorage.getItem("mg360_debit_mmh"));
    return (!isNaN(v) && v >= 1 && v <= 20) ? v : DEBIT_DEFAULT_MMH;
  } catch { return DEBIT_DEFAULT_MMH; }
}

// Pluie qui compte pour l'arrosage du jour : celle du jour et celle de la veille (base, « Pluie et arrosage »)
export const pluieUtile = (w) => Math.round(((Number(w?.precip) || 0) + (Number(w?.precip_veille) || 0)) * 10) / 10;

// Capteur d'humidité du sol (base, « Température Sol & ET0 ») : mesure de moins de 3 h, ou null
export const solMesure = (sol) => sol?.at && Date.now() - Date.parse(sol.at) < CAPTEUR_SOL.validiteHeures * 3600000 ? sol : null;

// État du sol selon les seuils de son type : « humide », « sec », « normal », ou null sans mesure récente
export function etatSol(sol, typeSol) {
  const m = solMesure(sol);
  if (typeof m?.humidite !== "number") return null;
  const s = CAPTEUR_SOL.seuils[typeSol] || CAPTEUR_SOL.seuils[CAPTEUR_SOL.defaut];
  return m.humidite >= s.humide ? "humide" : m.humidite < s.sec ? "sec" : "normal";
}

// Sol mesuré sec et moins de 3 mm de pluie du jour : la mesure passe avant l'estimation (intervalle, pluie de la veille)
export const solSecSansPluie = (w, typeSol) => etatSol(w?.sol, typeSol) === "sec" && (Number(w?.precip) || 0) < CAPTEUR_SOL.pluieMaxSolSec;

// Gel possible dans la journée (base, règle du gel) : ni engrais, ni semis, ni arrosage. Un semis en cours, lui, s'arrose chaque jour
export const gelPossible = (w) => typeof w?.temp_min === "number" && w.temp_min < CALENDRIER._gelPossible;

// Capteur de sol : sol humide → pas d'arrosage ; sol sec sans pluie → dose entière sans attendre l'intervalle habituel ;
// entre les deux, calcul habituel. Le parcours de semis garde son propre calcul (calcArrosageSemis).
export function calcArrosage(month, profile, weather, history = [], debitMmH = DEBIT_DEFAULT_MMH) {
  const plan = MONTHLY_PLAN[month];
  const baseHebdo = plan?.arrosage_base ?? 0;
  const lawn      = LAWN_COEFF[TONTE.alias[profile?.pelouse]] ?? 1;
  // Petit besoin (ombre, ornement : 15 mm par semaine au plus) : un seul arrosage, en profondeur
  const freq      = Math.min(plan?.arrosage_freq ?? 0, lawn < 0.7 ? 1 : 7);
  if (baseHebdo === 0 || freq === 0) return { skip: true, reason: "off_season" };
  if (pluieSuffit(profile, weather)) return { skip: true, reason: "pluie_suffit" };
  if (gelPossible(weather)) return { skip: true, reason: "gel" };

  const sol = etatSol(weather?.sol, profile?.sol);
  const capteur = sol ? { humidite: weather.sol.humidite, etat: sol } : null;
  if (sol === "humide") return { skip: true, reason: "sol_humide", capteur };
  const solSec = solSecSansPluie(weather, profile?.sol);

  // ── Vérification historique — intervalle adaptatif selon fréquence ────────
  // Ex : 3x/sem → intervalle min = floor(7/3) = 2 jours = 48h
  const intervalHeures = Math.floor(7 / freq) * 24;
  const maintenant = Date.now();
  const dernierArrosage = history
    ?.filter(h => h.action?.toLowerCase().includes("arrosage"))
    .map(h => {
      try {
        const [d, m, y] = (h.date || "").split("/");
        return new Date(y, m - 1, d).getTime();
      } catch { return 0; }
    })
    .filter(Boolean)
    .sort((a, b) => b - a)[0];

  if (dernierArrosage && !solSec) {
    const heuresDepuis = (maintenant - dernierArrosage) / (1000 * 60 * 60);
    if (heuresDepuis < intervalHeures) {
    const joursRestants = Math.ceil((intervalHeures - (maintenant - dernierArrosage) / (1000 * 60 * 60)) / 24);
    return { skip: true, reason: "recency", joursRestants };
  }
  }

  // ── Dose par session = besoin hebdomadaire ÷ fréquence ────────────────────
  const soil = SOIL_COEFF[profile?.sol] ?? 1;
  let mm = (baseHebdo / freq) * soil * lawn;

  if (weather) {
    // Chaleur → augmente les besoins
    if (weather.temp_max > 30)      mm *= 1.3;
    else if (weather.temp_max > 25) mm *= 1.15;

    // Pluie du jour et de la veille → réduit ou annule (base, « Pluie et arrosage ») ; sol mesuré sec : dose entière
    const pluie = solSec ? 0 : pluieUtile(weather);
    if (pluie >= 10) return { skip: true, reason: "precip", precip: pluie };
    if (pluie > 5)   mm = Math.max(0, mm - pluie * 0.8);
    else if (pluie > 2) mm = Math.max(0, mm - pluie * 0.5);

    // Humidité élevée → réduit
    if (weather.humidity > 80) mm *= 0.85;

    // Vent fort → évaporation accrue
    if (weather.wind > 30) mm *= 1.1;
  }

  mm = Math.round(mm * 10) / 10;

  // Seuil minimum
  if (mm < 2) return { skip: true, reason: "precip_partial" };

  // Durée = dose ÷ débit × 60 min
  const minutes = Math.round((mm / debitMmH) * 60);

  return { mm, minutes, freq, debitMmH, intervalHeures, capteur };
}

// ─────────────────────────────────────────────────────────────────────────────
// ARROSAGE SEMIS (germination) — calcul dynamique basé sur l'ET₀
// ─────────────────────────────────────────────────────────────────────────────
// Pendant la germination, la surface doit rester constamment humide : petites
// doses fréquentes (micro-arrosages), pas un arrosage profond espacé.
//
// Logique agronomique (déficit hydrique de surface) :
//   déficit = (ET₀ − pluie du jour − ½ pluie de la veille) × coef_type
//     (la surface d'un semis sèche vite : la moitié de la pluie de la veille compte encore)
//     coef : création ×1.2 (sol nu s'assèche plus vite), regarnissage ×1.0
//   nombre de micro-arrosages selon le déficit (mm) :
//     ≤ 0 → 0  |  0-2 → 1  |  2-4 → 2  |  4-6 → 3  |  > 6 → 4   (plafond 4)
//   dose/arrosage = déficit ÷ nombre, bornée entre 2 et 4 mm (petites doses)
//   durée/arrosage = dose ÷ débit × 60 (minutes)
//
// Premium uniquement (nécessite l'ET₀ Open-Meteo). Si ET₀ absente → skip
// (le front affichera la consigne texte simple pour les gratuits).
export function calcArrosageSemis({ et0, precip = 0, precipVeille = 0, type = "creation", debitMmH = DEBIT_DEFAULT_MMH }) {
  // ET₀ indispensable (donnée Premium). Absente → pas de calcul dynamique.
  if (et0 === null || et0 === undefined || isNaN(et0)) {
    return { skip: true, raison: "et0_absent" };
  }

  const coef = type === "regarnissage" ? 1.0 : 1.2;
  const mm = (v) => (typeof v === "number" && !isNaN(v)) ? v : 0;
  const pluie = Math.round((mm(precip) + mm(precipVeille) * 0.5) * 10) / 10;
  const deficit = Math.max(0, (et0 - pluie)) * coef;

  // Nombre de micro-arrosages selon le déficit (plafond strict à 4)
  let nombre;
  if (deficit <= 0)      nombre = 0;
  else if (deficit <= 2) nombre = 1;
  else if (deficit <= 4) nombre = 2;
  else if (deficit <= 6) nombre = 3;
  else                   nombre = 4;

  // Déficit couvert par la pluie → aucun arrosage nécessaire aujourd'hui
  if (nombre === 0) {
    return { nombre: 0, doseMm: 0, minutes: 0,
      deficit: Math.round(deficit * 10) / 10, et0, precip: pluie };
  }

  // Dose par micro-arrosage = déficit ÷ nombre, bornée entre 2 et 4 mm
  let dose = deficit / nombre;
  dose = Math.max(2, Math.min(4, dose));
  dose = Math.round(dose * 10) / 10;

  // Durée par micro-arrosage
  const minutes = Math.max(1, Math.round((dose / debitMmH) * 60));

  return {
    nombre,
    doseMm: dose,
    minutes,
    deficit: Math.round(deficit * 10) / 10,
    et0,
    precip: pluie,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// VOLUME DE SEMENCES — calcul indicatif selon la surface du profil
// ─────────────────────────────────────────────────────────────────────────────
// Doses standard : Création 35 g/m² · Regarnissage 25 g/m².
// Marge de sécurité +10% (bordures, reprises, pertes).
// Format lisible : grammes sous 1 kg, kilos au-dessus (1 décimale, virgule FR).
// Retourne { ok, minTxt, maxTxt, doseGm, surface } ou { ok:false } si surface absente.
export const DOSE_SEMIS = { creation: 35, regarnissage: 25 }; // g/m²

function formatMasseSemis(grammes) {
  if (grammes < 1000) return `${Math.round(grammes)} g`;
  const kg = grammes / 1000;
  return decimales(`${(Math.round(kg * 10) / 10).toString().replace(".", ",")} kg`);
}

export function calcSemences(surface, type = "creation") {
  const s = Number(surface);
  if (!s || isNaN(s) || s <= 0) return { ok: false };
  const dose = type === "regarnissage" ? DOSE_SEMIS.regarnissage : DOSE_SEMIS.creation;
  const base = s * dose;          // grammes
  const avecMarge = base * 1.1;   // +10%
  return {
    ok: true,
    surface: s,
    doseGm: dose,
    minTxt: formatMasseSemis(base),
    maxTxt: formatMasseSemis(avecMarge),
  };
}

export function getWMO(code) {
  if (code === 0) return { label:aTraduire("Ciel dégagé"), icon:"☀️" };
  if (code <= 3)  return { label:aTraduire("Partiellement nuageux"), icon:"⛅" };
  if (code <= 49) return { label:aTraduire("Brouillard"), icon:"🌫️" };
  if (code <= 59) return { label:aTraduire("Bruine"), icon:"🌦️" };
  if (code <= 69) return { label:aTraduire("Pluie"), icon:"🌧️" };
  if (code <= 79) return { label:aTraduire("Neige"), icon:"❄️" };
  if (code <= 84) return { label:aTraduire("Averses"), icon:"🌦️" };
  if (code <= 99) return { label:aTraduire("Orages"), icon:"⛈️" };
  return { label:aTraduire("Variable"), icon:"🌡️" };
}

export function computeAlerts(days) {
  const alerts = [];
  if (!days?.length) return alerts;
  const d = days[0];
  if (d.temp_min <= 2)  alerts.push({ type:"danger",  msg:t("⚠️ Risque de gel cette nuit — ne pas marcher sur le gazon !") });
  if (d.temp_max >= CALENDRIER._canicule) alerts.push({ type:"warning", msg:t("🔥 Canicule — arrosage renforcé, éviter la tonte") });
  if (d.precip >= 8)    alerts.push({ type:"info",    msg:t("🌧️ Forte pluie prévue — arrosage inutile aujourd'hui") });
  if (d.wind >= 40)     alerts.push({ type:"warning", msg:t("💨 Vents forts — reporter la tonte") });
  const gelProchain = days.slice(1,3).some(x => x.temp_min <= 0);
  if (gelProchain && d.temp_min > 2) // pas déjà annoncé par le risque de gel de cette nuit
    alerts.push({ type:"info", msg:t("❄️ Gel prévu dans les 3 prochains jours") });
  return alerts;
}
