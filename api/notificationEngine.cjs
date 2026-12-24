// api/notificationEngine.cjs
// ─────────────────────────────────────────────────────────────────────────────
// MOTEUR DE DÉCISION DES NOTIFICATIONS (serveur) — source unique des notifications
//
// Règles issues de la KB "Règles Notifications". CommonJS pur : AUCUN appel réseau,
// AUCUN effet de bord → testable unitairement. send.js gère les I/O (météo, envoi, DB).
//
// Décisions actées : 2 notifs/jour max (matin priorité haute + soir arrosage N10),
// hiérarchie 6 priorités, N08 (regroupement), N10 (arrosage quantitatif ET₀).
// Itération 2b : type de gazon (synthétique, bermuda en dormance, rustique), risques
// de maladie, astuces de saison, anti-fatigue selon les jours sans visite.
// Travaux d'hiver : feuilles, dernière tonte, purge de l'arrosage, pH (automne, onglet pH de la base), révision et 1re tonte
// à la date ajustée à la météo du jardin (api/premiereTonte.cjs), sinon à celle de la zone, comme le compte à rebours de l'app.
// Ligue d'hiver (api/ligueHiver.cjs) : quiz de la semaine avant toute autre notification du matin, alerte urgente comprise,
// défi de la semaine avant les conseils de saison (décision de Jordan du 7/11/2026), tous deux aussi aux comptes inactifs
// (pas d'anti-fatigue : décision de Jordan du 13/12/2026 pour le défi), astuces « Le savais-tu ? » tirées des quiz passés
// au niveau 6 — même rythme (une notification le matin au plus).
// Annonces aux utilisateurs (src/lib/annonces.json) : une seule fois par compte, au niveau 4.
// Repos d'hiver (aucune action au calendrier de la zone ce mois-là) sans parcours de semis : alerte gel au plus une fois
// tous les 7 jours, et le conseil de la semaine (un article lu dans l'app) une fois par semaine, au niveau 4 : le contenu
// change d'un matin à l'autre (décision de Jordan du 10/12/2026, base « Règles Notifications »).
// Personnalisation (décision de Jordan du 10/12/2026) : textes qui parlent de sa pelouse ; préférences du compte (thèmes
// coupés et rythme : src/lib/preferencesNotifs.json, Paramètres → Mes notifications) ; expérience au jardin
// (src/lib/experienceJardinier.json) : le pourquoi pour un débutant, les mesures du jour pour un passionné.
// ─────────────────────────────────────────────────────────────────────────────

const { zoneDuJardin, paysCouvert, ZONES, canSow } = require("./parcoursEngine.cjs");
const CALENDRIER = require("../src/lib/calendrierActions.json");
const TONTE_GAZON = require("../src/lib/tonteGazon.json");
const PLUIE_TONTE = TONTE_GAZON.pluie;
const CAPTEUR_SOL = require("../src/lib/capteurSol.json");
const ANNONCES = require("../src/lib/annonces.json").annonces;
const PREFS = require("../src/lib/preferencesNotifs.json");
const ARTICLES_ACTIONS = require("../src/lib/articlesActions.json").actions;

// ── Type de gazon (profil) ── Noms de la base (onglets « Gazons Spécifiques » et « Tonte Précise ») : « Sec » suit les règles du
// rustique, « Gazon chaud » celles du bermuda (comme typesGazon de src/lib/lawn.js)
const typesGazon = (p) => (p?.pelouse ? [p.pelouse] : Array.isArray(p?.gazons) ? p.gazons : []).map(g => TONTE_GAZON.alias[g] || g);
const aType = (p, t) => typesGazon(p).includes(t);
const isGazonSynth = (p) => p?.isSynthetique === true || aType(p, "synthetique");
// Repos complet (bermuda, de novembre à février : brun normal, aucune intervention)
const gazonAuRepos = (p, month) => typesGazon(p).some(g => CALENDRIER._repos[g]?.includes(month));
// Gazon rustique : la pluie suffit, sauf en canicule (comme pluieSuffit de src/lib/lawn.js)
function pluieSuffit(p, weather) {
  const types = typesGazon(p);
  return types.length > 0 && types.every(g => CALENDRIER.arrosage.pluieSuffit.includes(g)) && !(weather?.temp_max >= CALENDRIER._canicule);
}

// Mois où une action est proposée : même calendrier et mêmes exceptions que le plan d'entretien de l'app
// (moisCalendrier de src/lib/planEntretien.js) — une notification ne propose jamais une action hors saison, ni un produit
// que les particuliers ne peuvent pas utiliser dans leur pays
const permisDansLePays = (id, profile) => !CALENDRIER[id].pays || !profile?.pays || CALENDRIER[id].pays.includes(profile.pays);
function moisCalendrier(id, zone, profile) {
  const c = CALENDRIER[id];
  if (!c || !permisDansLePays(id, profile)) return [];
  const types = typesGazon(profile);
  const permis = (m, g) => !CALENDRIER._repos[g]?.includes(m) && (!c.gazons?.[g] || c.gazons[g].includes(m));
  return (c.sols?.[profile?.sol] || c.zones?.[zone] || c.mois).filter(m => types.every(g => permis(m, g)));
}
const deSaison = (ids, profile, month) =>
  ids.some(id => moisCalendrier(id, zoneDuJardin(profile), profile).includes(month));

// Repos d'hiver : aucune action au calendrier de la zone ce mois-là (décembre, janvier, et février au Nord et au Nord-Est ; de
// novembre à février pour un gazon chaud),
// même règle que le score santé (finDeSaison, src/lib/lawnScore.js)
const ACTIONS = Object.keys(CALENDRIER).filter(id => !id.startsWith("_"));
const reposHiver = (profile, month) => !deSaison(ACTIONS, profile, month);

// Heure de Paris (0-23) et instant UTC du jour « AAAA-MM-JJ » à « heure » h, heure de Paris (heure choisie des
// notifications du matin, bilan du mois)
const heureParis = (d = new Date()) => Number(new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "numeric",
  hourCycle: "h23" }).formatToParts(d).find(p => p.type === "hour").value);
function instantParis(jour, heure) {
  const approx = Date.parse(`${jour}T${String(heure).padStart(2, "0")}:00:00Z`);
  return new Date(approx - ((heureParis(new Date(approx)) - heure + 24) % 24) * 3600000).toISOString();
}

// Notification de ce type envoyée dans les `jours` derniers jours (aujourd'hui compris)
function envoyeeDepuis(notifLog, type, today, jours) {
  const depuis = new Date(Date.parse(today) - (jours - 1) * 86400000).toISOString().slice(0, 10);
  return (notifLog?.history || []).some(x => x.type === type && x.date >= depuis);
}

// ── Préférences du compte (Paramètres → Mes notifications, src/lib/preferencesNotifs.json) ──────────────────────────
// Thème coupé : jamais ; rythme « trois » : 3 notifications par semaine au plus (7 jours glissants), une par jour ;
// « alertes » : alertes urgentes seulement. Le suivi du semis part toujours ; les alertes urgentes échappent au rythme.
const correspond = (type, motifs) => motifs.some(m => m.endsWith("_") ? type.startsWith(m) : type === m);
function permisParPreferences(type, profile, notifLog, today) {
  if (!type || correspond(type, PREFS.toujours)) return true;
  const n = profile?.notifs || {};
  const theme = PREFS.themes.find(t => correspond(type, t.types));
  if (theme && Array.isArray(n.sans) && n.sans.includes(theme.id)) return false;
  if (correspond(type, PREFS.exemptsRythme)) return true;
  const rythme = PREFS.rythmes.find(r => r.id === n.rythme);
  if (rythme?.id === "alertes") return false;
  if (rythme?.max && today) {
    const depuis = new Date(Date.parse(today) - (rythme.jours - 1) * 86400000).toISOString().slice(0, 10);
    const envoyees = (notifLog?.history || []).filter(x => x.date >= depuis && x.type && !correspond(x.type, PREFS.exemptsRythme));
    if (envoyees.length >= rythme.max || envoyees.some(x => x.date === today)) return false;
  }
  return true;
}

// 1re tonte de l'année (« AAAA-MM-JJ ») : date ajustée à la météo du jardin, servie avec la météo, sinon date de la zone
function datePremiereTonte(profile, weather, today) {
  const [m, j] = ZONES[zoneDuJardin(profile)].premiereTonte;
  return weather?.premiere_tonte?.date || `${today.slice(0, 4)}-${String(m).padStart(2, "0")}-${String(j).padStart(2, "0")}`;
}
const joursEntre = (de, a) => Math.round((Date.parse(a) - Date.parse(de)) / 86400000);

// 1re tonte de l'année déjà notée dans l'app (de février à mai) : l'herbe a repris dans ce jardin
const tonteNotee = (history, an) => (history || []).some(h => /tonte/i.test(h.action || "") && new RegExp(`/0[2-5]/${an}$`).test(h.date || ""));

// Au printemps, pas encore de tonte : plus de 3 jours avant la 1re tonte (sauf si une tonte est déjà notée), ou herbe encore
// au repos (sol mesuré sous 5 °C) ; même règle que l'app (avantPremiereTonte, src/lib/planEntretien.js)
function avantPremiereTonte(profile, weather, history, today) {
  return Number(today.slice(5, 7)) < 6 && (solAuRepos(weather)
    || (joursEntre(datePremiereTonte(profile, weather, today), today) < -3 && !tonteNotee(history, today.slice(0, 4))));
}
const solAuRepos = (weather) => typeof weather?.soil_temp === "number" && weather.soil_temp < TONTE_GAZON.solRepos;

// Herbe ou sol mouillés : pas de tonte (même règle que l'app, base « Pluie et tonte »)
const tonteMouillee = (w) => (typeof w?.code === "number" && w.code >= PLUIE_TONTE.codeMeteoMin)
  || (typeof w?.precip === "number" && w.precip >= PLUIE_TONTE.mmJour)
  || (typeof w?.precip_veille === "number" && w.precip_veille > PLUIE_TONTE.mmVeille);

// Rappel d'entretien → actions du calendrier ; prévention maladies : mois des risques suivis par checkMaladie
const SAISON_RAPPEL = {
  tonte: ["tonte"], engrais: ["engrais_starter", "engrais_ete", "engrais_automne", "engrais_hiver"],
  aeration: ["aeration"], desherbage: ["desherbage"],
};
const MOIS_MALADIES = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

// Intervalles d'entretien (jours) — alignés sur send.js / useReminders KB v4
const INTERVALLES = { tonte: 5, arrosage: 3, engrais: 90, fongicide: 14, aeration: 90, desherbage: 21 };

const LABELS = {
  tonte:      { icon: "✂️", label: "Tonte" },
  arrosage:   { icon: "💧", label: "Arrosage" },
  engrais:    { icon: "🌱", label: "Engrais" },
  fongicide:  { icon: "🦠", label: "Prévention maladies" },
  aeration:   { icon: "🌀", label: "Aération" },
  desherbage: { icon: "🪴", label: "Désherbage" },
};

// Corps spécifiques (sinon le rappel parle de sa dernière action : RAPPEL ci-dessous)
const CORPS = {
  fongicide: "Surveille les taches (fil rouge, rouille, plaques rondes) et évite d'arroser le soir. Un doute ? Fais un diagnostic photo.",
  desherbage: "Arrache pissenlits et plantains avec leur racine, sur sol souple, puis regarnis les trous.",
};
// Rappel qui parle de son entretien : sa dernière action notée dans l'app (mot cherché dans l'historique, comme le score
// santé) et le geste à faire ; pas de rappel tant que l'intervalle n'est pas écoulé depuis cette action
const RAPPEL = {
  tonte: { mot: "tonte", derniere: "Ta dernière tonte", geste: "tondre" },
  engrais: { mot: "engrais", derniere: "Ton dernier engrais", geste: "nourrir ton gazon" },
  aeration: { mot: "aération", derniere: "Ta dernière aération", geste: "aérer ton gazon" },
  desherbage: { mot: "désherbage", derniere: "Ton dernier désherbage", geste: "désherber" },
};

// ── Personnalisation (décision de Jordan du 10/12/2026) : chaque message parle de sa pelouse (sa commune, la mesure du jour,
// son matériel, sa dernière action), toujours en « tu » ; les conseils restent ceux de la base de connaissances
const NBSP = "\u00a0";
// Nom seul de sa commune (« Reims, Marne » dans le profil) : « à Reims », « au Mans », « aux Herbiers »
function ici(p) {
  const nom = String(p?.ville || "").split(",")[0].trim();
  if (!nom || nom.length > 30) return "";
  return /^Le /.test(nom) ? ` au ${nom.slice(3)}` : /^Les /.test(nom) ? ` aux ${nom.slice(4)}` : ` à ${nom}`;
}
const nombre = (x) => String(Math.round(x));
const dec = (x) => x.toFixed(1).replace(".", ","); // 4,8 mm
// Arrosage : durée avec le débit de son arroseur (mm/h, mesuré dans l'app) et volume pour sa surface (1 mm sur 1 m² = 1 L)
function quantiteArrosage(mm, p) {
  const debit = Number(p?.debit_arrosage_mmh), surface = Number(p?.surface);
  const duree = debit > 0 ? `${Math.max(5, Math.round(mm / debit * 60 / 5) * 5)}${NBSP}min avec ton arroseur` : null;
  const volume = surface > 0 ? `${Math.round(mm * surface / 10) * 10}${NBSP}L pour tes ${surface}${NBSP}m²` : null;
  return duree || volume ? ` (${[duree, volume].filter(Boolean).join(", ")})` : "";
}

// ── Expérience au jardin (src/lib/experienceJardinier.json) : la forme change, jamais le conseil ──────────────────────
// Débutant : le pourquoi tiré de la base (règle du tiers, onglet « Tonte Précise » ; germination dès 10 °C, onglet
// « Température Sol & ET0 » ; arrosage du matin, onglet « Arrosage Précis ») ; un rappel d'engrais, d'aération ou de
// désherbage ouvre l'article qui explique le geste (src/lib/articlesActions.json). Passionné : la hauteur de tonte de la
// saison (onglet « Tonte Précise ») et les mesures du jour.
const POURQUOI = {
  tonte: " Ne coupe jamais plus d'un tiers de la hauteur.",
  semis: ` Les graines de gazon germent dès que le sol atteint 10${NBSP}°C.`,
  arrosage: " Le matin, tôt : moins d'évaporation et de maladies.",
};
const ACTIONS_RAPPEL = { engrais: ["engrais_starter", "engrais_ete", "engrais_automne", "engrais_hiver"], aeration: ["aeration"],
  desherbage: ["desherbage"] };
function articleDuRappel(id, profile, month) {
  const action = (ACTIONS_RAPPEL[id] || []).find(a => deSaison([a], profile, month));
  const r = action && ARTICLES_ACTIONS[action];
  return r ? r.mois?.[month] || r.article : null;
}
// Tonte de son gazon selon la saison (base, « Tonte Précise ») : hauteur, jours entre deux tontes, air trop froid ou trop chaud pour
// lui (mêmes règles que src/lib/planEntretien.js)
const regleTonte = (profile) => TONTE_GAZON.types[TONTE_GAZON.alias[profile?.pelouse] || "universel"];
const saisonTonte = (month) => month >= 6 && month <= 8 ? "ete" : month >= 9 ? "automne" : "printemps";
const tonteContraire = (w, profile) => w?.temp_max < regleTonte(profile).tmaxMin || w?.temp_max > regleTonte(profile).tmaxMax;
function hauteurTonte(profile, month) {
  return `${regleTonte(profile)[saisonTonte(month)]}${NBSP}cm${profile?.objectif === "naturel" ? ` (+1${NBSP}cm en objectif naturel)` : ""}`;
}
function mesuresDuJour(w) {
  const m = [
    typeof w?.soil_temp === "number" && `sol ${nombre(w.soil_temp)}${NBSP}°C`,
    typeof w?.et0 === "number" && `ET0 ${dec(w.et0)}${NBSP}mm`,
    typeof w?.precip === "number" && `pluie ${dec(w.precip)}${NBSP}mm`,
    typeof w?.humidity === "number" && `humidité ${nombre(w.humidity)}${NBSP}%`,
  ].filter(Boolean);
  return m.length ? ` 📊 ${m.join(" · ")}.` : "";
}
function adapterExperience(notif, { profile, weather, month }) {
  if (profile?.experience === "debutant") {
    if (notif.type === "entretien_tonte" && !hasRobotTondeuse(profile)) return { ...notif, body: notif.body + POURQUOI.tonte };
    if (notif.type === "conseil_sol_semis") return { ...notif, body: notif.body + POURQUOI.semis };
    if (notif.type === "arrosage_soir" && notif.title.startsWith("💧") && !notif.body.includes("évaporation")) {
      return { ...notif, body: notif.body + POURQUOI.arrosage };
    }
    const article = notif.rappels?.length === 1 && articleDuRappel(notif.rappels[0], profile, month);
    if (article) return { ...notif, body: `${notif.body} L'article de Bob t'explique comment faire.`, url: `/lire/${article}` };
  }
  if (profile?.experience === "passionne") {
    const hauteur = notif.type === "entretien_tonte" ? ` Hauteur de la saison : ${hauteurTonte(profile, month)}.` : "";
    const mesures = correspond(notif.type, ["entretien_", "conseil_", "maladie_", "hiver_", "printemps_", "urgence_"])
      ? mesuresDuJour(weather) : "";
    return { ...notif, body: notif.body + hauteur + mesures };
  }
  return notif;
}

// ── Équipement déclaré (profil) — adapte les rappels ──────────────────────────
// Robot tondeuse → pas de rappel tonte. Arrosage auto/programmateur → on parle
// de "régler le programmateur" plutôt que "d'arroser".
function hasRobotTondeuse(p) {
  return Array.isArray(p?.tondeuse) && p.tondeuse.includes("robot");
}
function hasArrosageAuto(p) {
  return p?.arrosage === "automatique" ||
    (Array.isArray(p?.materiel) && p.materiel.includes("arroseur"));
}

// ── Helpers date (parse "DD/MM/YYYY" de l'historique) ────────────────────────
function daysSinceFr(dateStr) {
  if (!dateStr || typeof dateStr !== "string") return 999;
  const parts = dateStr.split("/");
  if (parts.length !== 3) return 999;
  const [d, m, y] = parts;
  const t = new Date(Number(y), Number(m) - 1, Number(d)).getTime();
  if (isNaN(t)) return 999;
  return Math.floor((Date.now() - t) / 86400000);
}

function lastActionDays(history, keyword) {
  if (!Array.isArray(history)) return 999;
  const found = history.filter(h => (h.action || "").toLowerCase().includes(keyword.toLowerCase()));
  if (!found.length) return 999;
  return Math.min(...found.map(h => daysSinceFr(h.date)));
}

// ── notif_log : combien de notifs déjà envoyées aujourd'hui, et quelles priorités
function sentTodayInfo(notifLog, today) {
  const history = (notifLog && Array.isArray(notifLog.history)) ? notifLog.history : [];
  const todays = history.filter(h => h.date === today);
  return {
    count: todays.length,
    priorities: todays.map(h => h.priority),
    slots: todays.map(h => h.slot),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// NIVEAU 1 — Urgence météo (gel / canicule / pluie forte). Matin ET soir.
// Seuils alignés sur computeAlerts (lawn.js).
// ─────────────────────────────────────────────────────────────────────────────
function checkUrgenceMeteo(weather, profile, parcours) {
  if (!weather) return null;
  const { temp_min, temp_max, precip, wind } = weather;
  if (typeof temp_min === "number" && temp_min <= 2) {
    return { priority: 1, type: "urgence_gel",
      title: `❄️ ${nombre(temp_min)}${NBSP}°C cette nuit${ici(profile)}`,
      body: parcours ? "Protège tes jeunes semis : ni tonte ni pas sur l'herbe gelée, attends le dégel."
        : hasRobotTondeuse(profile) ? "Laisse ton robot au repos et ne marche pas sur l'herbe gelée : les brins cassent. Attends le dégel."
        : "Ni tonte ni pas sur l'herbe gelée : les brins cassent. Attends le dégel." };
  }
  if (typeof temp_max === "number" && temp_max >= CALENDRIER._canicule) {
    return { priority: 1, type: "urgence_canicule",
      title: `🔥 ${nombre(temp_max)}${NBSP}°C aujourd'hui${ici(profile)}`,
      body: "Canicule : arrose davantage, tôt le matin, et évite la tonte aujourd'hui." };
  }
  if (typeof precip === "number" && precip >= 20) {
    return { priority: 1, type: "urgence_pluie",
      title: `🌧️ ${nombre(precip)}${NBSP}mm de pluie prévus${ici(profile)}`,
      body: "Reporte la tonte et les traitements, et surveille l'écoulement de l'eau." };
  }
  if (typeof wind === "number" && wind >= 40) {
    return { priority: 1, type: "urgence_vent",
      title: `💨 Vent à ${nombre(wind)}${NBSP}km/h${ici(profile)}`,
      body: "Reporte la tonte et les traitements : le vent disperserait le produit." };
  }
  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// NIVEAU 2 — Action parcours actif (semis en cours).
// Branché sur l'état RÉEL du parcours (table `parcours` via parcoursEngine.currentPhase,
// calculé par send.js et transmis dans ctx.parcours) — MÊME source de vérité que
// phaseParcours()/Today.jsx côté front. Ne dépend plus de profile.objectif (ancien
// système, dormant) : ce champ n'est pas mis à jour par la création d'un parcours.
// ─────────────────────────────────────────────────────────────────────────────
function checkParcoursActif(parcoursState, weather, slot) {
  if (!parcoursState) return null;

  // Au créneau soir, l'arrosage prime. Phase < 5 : le parcours pilote l'arrosage —
  // même texte que la carte "Arrosage recommandé" de Today.jsx (phaseP.arrosage).
  if (slot === "soir") {
    if (parcoursState.phase < 5 && parcoursState.arrosage) {
      return { priority: 2, type: "parcours_arrosage",
        title: "💧 Arrosage — " + parcoursState.nom,
        body: parcoursState.arrosage };
    }
    return null; // phase 5 (consolidation) : cycle normal, pas de spécificité parcours
  }
  // Le matin : rappel de la phase + action du jour — même texte que currentPhase()/le suivi parcours.
  return { priority: 2, type: "parcours_actif",
    title: `🌱 Parcours en cours — ${parcoursState.nom}`,
    body: parcoursState.action || "Suis ton programme du jour dans l'app pour réussir ton gazon." };
}

// ─────────────────────────────────────────────────────────────────────────────
// N10 — Décision arrosage quantitative (bilan hydrique ET₀ vs pluie). Créneau soir.
// besoin = et0 du jour ; pluie = precip 24h. ratio = pluie/besoin.
//   >=0.80 → annulé (message positif)   ; 0.20-0.80 → complément ; <0.20 → arrosage
// Si pas d'ET₀ (free ou météo indispo) → fallback simple sur precip.
// Capteur d'humidité du sol (weather.sol, base « Température Sol & ET0 ») d'abord : sol humide → pas d'arrosage ;
// sol sec et moins de 3 mm de pluie → arrosage demain matin.
// ─────────────────────────────────────────────────────────────────────────────
function decideArrosageSoir(weather, profile) {
  if (!weather) return null;
  const et0 = weather.et0;      // mm/j (premium)
  const pluie = weather.precip; // mm 24h
  // Arrosage automatique/programmateur déclaré → on parle de RÉGLER, pas d'arroser.
  const auto = hasArrosageAuto(profile);

  const sol = weather.sol;
  if (sol?.etat === "humide") {
    return { title: "✓ Pas d'arrosage demain matin",
      body: `Sol encore humide (${sol.humidite}${NBSP}% mesurés par ton capteur) : inutile d'arroser, économise l'eau.` };
  }
  if (sol?.etat === "sec" && !((Number(pluie) || 0) >= CAPTEUR_SOL.pluieMaxSolSec)) {
    return auto
      ? { title: "💧 Règle ton programmateur",
          body: `Sol sec (${sol.humidite}${NBSP}% mesurés par ton capteur) : programme un arrosage demain matin, tôt.` }
      : { title: "💧 Arrosage demain matin",
          body: `Sol sec (${sol.humidite}${NBSP}% mesurés par ton capteur) : arrose demain matin, tôt : moins d'évaporation et de maladies.` };
  }

  // Cas premium : bilan hydrique quantitatif
  if (typeof et0 === "number" && et0 > 0) {
    const p = typeof pluie === "number" ? pluie : 0;
    const ratio = p / et0;
    if (ratio >= 0.80) {
      return { title: `✓ Pas d'arrosage demain matin${ici(profile)}`,
        body: `Il a plu ~${dec(p)}${NBSP}mm, assez pour le besoin du jour (${dec(et0)}${NBSP}mm). Économise l'eau.` };
    }
    if (ratio >= 0.20) {
      const manque = Math.max(0, et0 - p);
      return auto
        ? { title: "💧 Règle ton programmateur",
            body: `Pluie partielle (${dec(p)}${NBSP}mm) : règle ton programmateur pour compléter ~${dec(manque)}${NBSP}mm demain matin, tôt${quantiteArrosage(manque, profile)}.` }
        : { title: "💧 Complète l'arrosage",
            body: `Pluie partielle (${dec(p)}${NBSP}mm) : complète d'environ ${dec(manque)}${NBSP}mm demain matin, tôt${quantiteArrosage(manque, profile)}.` };
    }
    return auto
      ? { title: "💧 Règle ton programmateur",
          body: `Besoin du jour ~${dec(et0)}${NBSP}mm, peu de pluie : programme l'arrosage pour demain matin, tôt${quantiteArrosage(et0, profile)}.` }
      : { title: `💧 Arrosage demain matin${ici(profile)}`,
          body: `Besoin du jour ~${dec(et0)}${NBSP}mm, peu de pluie : arrose demain matin, tôt${quantiteArrosage(et0, profile)}. Moins d'évaporation et de maladies.` };
  }

  // Fallback sans ET₀ : logique simple sur la pluie
  if (typeof pluie === "number" && pluie >= 8) return null; // assez plu → pas de notif
  return auto
    ? { title: "💧 Vérifie ton programmateur",
        body: `Peu de pluie prévue${ici(profile)} : vérifie que ton programmateur arrose demain matin, tôt.` }
    : { title: "💧 Pense à arroser",
        body: `Peu de pluie prévue${ici(profile)} : un arrosage demain matin, tôt, aidera ton gazon.` };
}

// ─────────────────────────────────────────────────────────────────────────────
// NIVEAU 3 — Rappels entretien dus (intervalles KB). N08 : regroupement. Matin.
// ─────────────────────────────────────────────────────────────────────────────
function checkEntretienDu(profile, reminderPrefs, history, month, weather, today) {
  const prefs = reminderPrefs || {};
  const dus = [];

  for (const [id, r] of Object.entries(prefs)) {
    if (!r || typeof r !== "object" || !r.enabled) continue;
    // Ne pas rappeler l'arrosage ici (géré au créneau soir avec N10)
    if (id === "arrosage") continue;
    // Hors saison dans sa zone et pour son gazon (calendrier de l'app), ou tonte avant la 1re tonte de l'année : pas de rappel
    if (id === "fongicide" ? !MOIS_MALADIES.includes(month) || gazonAuRepos(profile, month) : !SAISON_RAPPEL[id] || !deSaison(SAISON_RAPPEL[id], profile, month)) continue;
    if (id === "tonte" && (avantPremiereTonte(profile, weather, history, today) || tonteMouillee(weather)
      || tonteContraire(weather, profile))) continue;
    // Robot déclaré → on ne rappelle pas "tondez" mais une SUPERVISION espacée (14j) :
    // filet de sécurité si le robot ne tond pas (panne / débranché / non connecté).
    const robotTonte = id === "tonte" && hasRobotTondeuse(profile);
    const lastSent = r.lastSent ? new Date(r.lastSent) : null;
    const daysSince = lastSent ? Math.floor((Date.now() - lastSent.getTime()) / 86400000) : 999;
    const interval = robotTonte ? 14 : id === "tonte" ? Math.max(INTERVALLES.tonte, regleTonte(profile).jours[saisonTonte(month)])
      : INTERVALLES[id] || 7;
    if (daysSince >= interval && (!RAPPEL[id] || lastActionDays(history, RAPPEL[id].mot) >= interval)) {
      const info = robotTonte
        ? { id, icon: "🤖", label: "Vérifier le robot", supervision: true }
        : { id, ...(LABELS[id] || { icon: "🌿", label: id }) };
      dus.push(info);
    }
  }

  if (!dus.length) return null;

  // N08 — regroupement : 1 notif listant jusqu'à 3 actions, sinon "et autres"
  if (dus.length === 1) {
    const a = dus[0];
    const r = RAPPEL[a.id];
    const jours = r ? lastActionDays(history, r.mot) : 999;
    const body = a.supervision
      ? "Ton robot a-t-il bien tondu ? Vérifie la lame et la hauteur de coupe."
      : CORPS[a.id] || (!r ? `C'est le moment : ${a.label.toLowerCase()}.`
        : jours > 0 && jours < 999 ? `${r.derniere} remonte à ${jours}${NBSP}jours : c'est le moment de ${r.geste}.`
        : `C'est le moment de ${r.geste}.`);
    return { priority: 3, type: `entretien_${a.id}`,
      title: `${a.icon} ${a.label}`, body, rappels: [a.id] };
  }
  const noms = dus.slice(0, 3).map(a => a.label.toLowerCase());
  const reste = dus.length > 3 ? ` et ${dus.length - 3} autre(s)` : "";
  return { priority: 3, type: "entretien_groupe",
    title: "🌿 Plusieurs entretiens à prévoir",
    body: `Aujourd'hui : ${noms.join(", ")}${reste}. Le détail est dans l'app.`, rappels: dus.map(a => a.id) };
}

// ─────────────────────────────────────────────────────────────────────────────
// NIVEAU 4 — Conseil météo du jour. Matin. (pertinent seulement si météo dispo)
// ─────────────────────────────────────────────────────────────────────────────
function checkConseilMeteo(weather, profile, month, today) {
  if (!weather) return null;
  const { temp_max, soil_temp } = weather;
  if (typeof temp_max === "number" && temp_max >= 26 && !pluieSuffit(profile, weather)) {
    return { priority: 4, type: "conseil_chaleur",
      title: `☀️ ${nombre(temp_max)}${NBSP}°C aujourd'hui${ici(profile)}`,
      body: "Arrose tôt le matin, jamais en plein soleil : moins d'évaporation, et le soir favorise les maladies." };
  }
  if (typeof soil_temp === "number" && soil_temp >= 10 && soil_temp <= 14 && deSaison(["regarnissage"], profile, month)
    && canSow({ zoneKey: zoneDuJardin(profile), dateSemis: today }).verdict === "feu_vert") {
    return { priority: 4, type: "conseil_sol_semis",
      title: `🌱 Sol favorable au semis${ici(profile)}`,
      body: `Sol à ~${soil_temp.toFixed(0)}${NBSP}°C : conditions idéales pour semer ou regarnir.` };
  }
  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// NIVEAU 5 — Série de jours d'utilisation (filet rétention jours creux). Matin. serie = jours d'affilée comptés jusqu'à
// hier, aujourd'hui pas encore (table streaks, lue par send.js). Jamais deux jours de suite : elle alterne avec l'astuce
// du jour (niveau 6), pour que le contenu change d'un matin à l'autre (décision de Jordan du 10/12/2026).
// ─────────────────────────────────────────────────────────────────────────────
function checkSerie(serie, notifLog, today) {
  if (!(serie >= 2) || (today && envoyeeDepuis(notifLog, "gami_streak", today, 2))) return null;
  return { priority: 5, type: "gami_streak",
    title: `🔥 Série de ${serie} jours !`,
    body: "Ouvre l'app aujourd'hui pour garder ta série." };
}

// ─────────────────────────────────────────────────────────────────────────────
// Ligue d'hiver : quiz de la semaine tant qu'il n'est pas fait (dimanche, sinon les jours suivants), défi de la semaine à
// partir du mercredi s'il n'est pas fait ; chacun une fois par semaine au plus, le matin. Décision de Jordan du 7/11/2026
// (en niveau 5, ils ne partaient jamais : un conseil de saison ou une alerte gel prenait le créneau chaque matin) : le
// quiz passe avant toute autre notification du matin, alerte urgente comprise (elle part alors au créneau du soir), sans
// anti-fatigue ; le défi passe avant les conseils de saison (niveau 3), après les alertes urgentes et le parcours, lui aussi
// sans anti-fatigue (décision de Jordan du 13/12/2026 : il ne partait presque jamais, la plupart des comptes n'ayant pas
// ouvert l'app depuis 7 jours).
// ─────────────────────────────────────────────────────────────────────────────
const ligueEnvoyee = (ligue, notifLog, type) =>
  (Array.isArray(notifLog?.history) ? notifLog.history : []).some(x => x.type === type && x.date >= ligue.debutSemaine);

function checkLigueQuiz(ligue, notifLog) {
  if (!ligue?.semaine || ligue.quiz || ligueEnvoyee(ligue, notifLog, "ligue_quiz")) return null;
  const { programme: p, points } = ligue;
  return { priority: 2, type: "ligue_quiz", url: "/classement",
    title: `🧠 Quiz du dimanche : ${p.theme.toLowerCase()}`,
    body: `${p.quiz[0].q} 3 questions, 1 minute : réponds dans l'onglet Quiz (${points.quiz} GreenPoints).` };
}

function checkLigueDefi(ligue, today, notifLog) {
  if (!ligue?.semaine || ligue.defi || ligueEnvoyee(ligue, notifLog, "ligue_defi")) return null;
  const jour = new Date(Date.parse(today || new Date().toISOString().slice(0, 10))).getUTCDay();
  if (jour < 3) return null;
  const { programme: p, points } = ligue;
  return { priority: 3, type: "ligue_defi", url: "/classement",
    title: `🎯 Défi de la semaine : ${p.defi.titre.charAt(0).toLowerCase()}${p.defi.titre.slice(1)}`,
    body: `${p.defi.texte} ${points.defi} GreenPoints.` };
}

// ─────────────────────────────────────────────────────────────────────────────
// NIVEAU 3 bis — Risque de maladie selon la météo (au plus 1 fois par semaine et par maladie).
// Mesures préventives uniquement : les fongicides de synthèse sont interdits aux particuliers.
// ─────────────────────────────────────────────────────────────────────────────
function checkMaladie(weather, profile, month, notifLog, today) {
  if (!weather) return null;
  const { temp_min, temp_max, humidity, precip } = weather;
  let m = null;
  if (typeof temp_min === "number" && temp_min < 5 && (humidity || 0) > 85 && [10, 11, 2, 3, 4].includes(month)
    && !gazonAuRepos(profile, month))
    m = { type: "maladie_fusariose", title: `🦠 Risque de fusariose${ici(profile)}`,
      body: "Froid humide : ramasse les feuilles, évite l'engrais azoté et ne marche pas sur le gazon mouillé. Plaques rondes beige-rosé ? Fais un diagnostic photo." };
  else if ((temp_max || 0) > 30 && (precip || 0) > 3 && [6, 7, 8].includes(month))
    m = { type: "maladie_pythium", title: `🦠 Risque de pythium${ici(profile)}`,
      body: "Chaleur et pluie : n'arrose pas le soir et évite l'engrais. Taches grasses gris-vert ? Fais un diagnostic photo." };
  else if (aType(profile, "ombre") && (temp_max || 0) >= 18 && (temp_max || 0) <= 24 && (humidity || 0) >= 70 && [4, 5, 9, 10].includes(month))
    m = { type: "maladie_oidium", title: `🦠 Risque d'oïdium${ici(profile)}`,
      body: "Temps doux et humide à l'ombre : surveille une poudre blanche sur les brins. Tonds un peu plus haut et aère." };
  else if ((aType(profile, "sport") || aType(profile, "bermuda")) && (temp_max || 0) > 25 && (precip || 0) < 2 && [5, 6, 7, 8, 9].includes(month))
    m = { type: "maladie_helmintho", title: `🦠 Risque d'helminthosporiose${ici(profile)}`,
      body: "Chaleur et sécheresse : arrose tôt le matin, en profondeur. Taches brun-noir ? Fais un diagnostic photo." };
  if (!m) return null;
  const h = (notifLog && Array.isArray(notifLog.history)) ? notifLog.history : [];
  const semaine = new Date(Date.parse(today || new Date().toISOString().slice(0, 10)) - 7 * 86400000).toISOString().slice(0, 10);
  if (h.some(x => x.type === m.type && x.date > semaine)) return null;
  return { priority: 3, ...m };
}

// ─────────────────────────────────────────────────────────────────────────────
// NIVEAU 4 bis — Travaux d'hiver et reprise du printemps (octobre → avril). Matin.
// Chaque travail repart au plus tous les 14 jours (journal notif_log) ; les fenêtres courtes (pH, hivernage du matériel) ne
// le déclenchent donc qu'une fois par saison. Reprise du printemps (plan prêt, révision, 1re tonte) : une fois par saison,
// même quand la météo déplace la date de la 1re tonte.
// ─────────────────────────────────────────────────────────────────────────────
function checkTravauxHiver(profile, weather, history, month, notifLog, today) {
  if (!weather || !today) return null;
  const { temp_min, temp_max, precip, wind } = weather;
  const sec = (precip || 0) < 1 && (wind || 0) < 30;
  const robot = hasRobotTondeuse(profile);
  const t = Date.parse(today);
  const tonte = datePremiereTonte(profile, weather, today);
  const jours = joursEntre(tonte, today); // jours depuis la 1re tonte (négatif : avant)
  const ecart = weather.premiere_tonte?.ecart || 0;
  const tondu = tonteNotee(history, today.slice(0, 4));
  const dateTonte = new Date(tonte).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" }).replace(/^1 /, "1er ")
    + (Math.abs(ecart) >= 3 ? `, ${Math.abs(ecart)} jours plus ${ecart < 0 ? "tôt" : "tard"} qu'une année normale` : "");

  const travaux = [
    [10, 11, 12].includes(month) && typeof temp_min === "number" && temp_min > 2 && temp_min <= 5 && {
      type: "hiver_arrosage", title: "🚿 Premières gelées en vue",
      body: hasArrosageAuto(profile)
        ? "Coupe l'eau, purge le programmateur et les tuyaux enterrés avant le gel."
        : "Vide et range le tuyau, l'arroseur et le programmateur à l'abri du gel." },
    [10, 11, 12].includes(month) && sec && {
      type: "hiver_feuilles", title: `🍂 Journée sèche${ici(profile)} : ramasse les feuilles`,
      body: "Sous un tapis de feuilles, le gazon s'asphyxie et la mousse s'installe. Tondeuse en ramassage ou râteau.",
      url: "/conseils/feuilles-mortes-pelouse" },
    month === 11 && !robot && sec && (temp_max || 0) >= 10 && !gazonAuRepos(profile, month) && {
      type: "hiver_derniere_tonte", title: "✂️ Dernière tonte de l'année",
      body: "Temps sec et doux : une dernière tonte à 5-6 cm aide le gazon à passer l'hiver.",
      url: "/conseils/preparer-gazon-hiver" },
    month === 11 && new Date(t).getUTCDate() >= 15 && {
      type: "hiver_materiel", title: robot ? "🧰 Hiverne ton robot tondeuse" : "🧰 Hiverne ta tondeuse",
      body: robot
        ? "La saison de tonte est finie : robot nettoyé sans jet d'eau, lames contrôlées, batterie chargée selon la notice, rangé au sec et hors gel."
        : "La saison de tonte est finie : carter nettoyé, lame vérifiée, batterie rentrée hors gel, tondeuse rangée au sec.",
      url: "/conseils/hiverner-tondeuse-robot-arrosage" },
    month === 10 && new Date(t).getUTCDate() >= 1 && new Date(t).getUTCDate() <= 12 && profile?.sol !== "calcaire" && {
      type: "hiver_ph", title: "🧪 Mesure le pH de ton sol",
      body: "Sous pH 6, le sol est acide : l'automne est le moment de chauler (chaux, ou chaux dolomitique entre 5 et 6). Un test de jardinerie suffit.",
      url: "/conseils/chaulage-ph-pelouse" },
    jours >= -35 && jours <= -22 && {
      type: "printemps_liste", title: "🌱 Ton plan de printemps est prêt",
      body: "Tes dates, que l'app ajuste à la météo de ton jardin, et ta liste d'achats (engrais, semences, matériel) pour ta surface.",
      url: "/printemps" },
    jours >= -21 && jours <= -14 && !tondu && {
      type: "printemps_revision", title: robot ? "🤖 Prépare ton robot tondeuse" : "🔧 Révise ta tondeuse",
      body: robot
        ? `Remise en route vers le ${dateTonte} : nettoyage, lames neuves, mise à jour et hauteur haute.`
        : `1re tonte vers le ${dateTonte} : fais affûter la lame et réviser la tondeuse avant le rush du printemps.` },
    jours >= -3 && jours <= 7 && !tondu && sec && (temp_max || 0) >= 10 && !solAuRepos(weather)
      && !tonteContraire(weather, profile) && {
      type: "printemps_premiere_tonte", title: robot ? "🤖 Remets ton robot en route" : "✂️ C'est le moment de la 1re tonte",
      body: robot
        ? "L'herbe repart : relance le robot avec une hauteur de coupe haute, puis descends par paliers."
        : "Temps sec et doux : si ton gazon a nettement poussé, 1re tonte en haut de la fourchette de printemps (6 cm pour un gazon universel), sans couper plus d'un tiers.",
      url: "/conseils/premiere-tonte-printemps" },
  ].filter(Boolean);

  const h = (notifLog && Array.isArray(notifLog.history)) ? notifLog.history : [];
  const depuis = (jours) => new Date(t - jours * 86400000).toISOString().slice(0, 10);
  const travail = travaux.find(x => !h.some(e => e.type === x.type && e.date > depuis(x.type.startsWith("printemps_") ? 90 : 14)));
  return travail ? { priority: 4, ...travail } : null;
}

// ─────────────────────────────────────────────────────────────────────────────
// NIVEAU 4 ter — Bilan de saison prêt (page /bilan) : une fois, entre le 15 et le 28 novembre
// ─────────────────────────────────────────────────────────────────────────────
function checkBilanSaison(month, today, notifLog) {
  const jour = Number(String(today || "").slice(8, 10));
  if (month !== 11 || jour < 15 || jour > 28) return null;
  const h = (notifLog && Array.isArray(notifLog.history)) ? notifLog.history : [];
  if (h.some(e => e.type === "bilan_saison")) return null;
  return { priority: 4, type: "bilan_saison", title: `🏆 Ton bilan de saison ${today.slice(0, 4)} est prêt`,
    body: "Tontes, arrosages, badges : découvre ton année au jardin et partage-la avec tes proches.", url: "/bilan" };
}

// ─────────────────────────────────────────────────────────────────────────────
// NIVEAU 4 quater — Bilan du mois (api/bilanMois.cjs : { nom, texte }, calculé par send.js) : le matin des 1er, 2 et 3 du
// mois, une fois par mois ; rien pour un compte qui n'a rien fait le mois précédent
// ─────────────────────────────────────────────────────────────────────────────
function checkBilanMois(bilan, notifLog, today) {
  if (!bilan || !today || Number(today.slice(8, 10)) > 3) return null;
  if ((notifLog?.history || []).some(x => x.type === "bilan_mois" && x.date >= `${today.slice(0, 8)}01`)) return null;
  return { priority: 4, type: "bilan_mois", title: `📅 Ta pelouse en ${bilan.nom}`, body: bilan.texte, url: "/my-lawn" };
}

// ─────────────────────────────────────────────────────────────────────────────
// NIVEAU 6 — Éducatif (dernier filet) et socle quotidien de send.js : astuces de Bob,
// filtrées par saison (mois), rotation déterministe par jour.
// ─────────────────────────────────────────────────────────────────────────────
// Liste partagée avec l'accueil des visiteurs (conseil de Bob du jour) : src/lib/conseilsBob.json
const CONSEILS_QUOTIDIENS = require("../src/lib/conseilsBob.json");

// Astuce du jour pour le mois donné (rotation déterministe par jour), avec les astuces de la ligue d'hiver
function conseilDuJour(today, month, astucesLigue = []) {
  const liste = [...CONSEILS_QUOTIDIENS.filter(c => !c.mois || c.mois.includes(month)), ...astucesLigue];
  const jour = Math.floor(Date.parse(today || new Date().toISOString().slice(0, 10)) / 86400000);
  return liste[jour % liste.length];
}

// ── Annonces aux utilisateurs (src/lib/annonces.json) ─────────────────────
// Annonce en cours ce jour-là (dates de Paris, bornes incluses)
function annonceDuJour(today) {
  return ANNONCES.find(a => today >= a.debut && today <= a.fin) || null;
}

// Texte de l'annonce pour un compte : seulement les comptes créés avant l'annonce ; l'offre de saison pour un compte
// sans Premium quand elle est en cours ({ prix, fin }), sinon le texte général
function annoncePour(annonce, { creeLe, premium, offre }) {
  if (!annonce || !creeLe || new Date(creeLe).toISOString().slice(0, 10) >= annonce.comptesAvant) return null;
  const corps = !premium && offre
    ? annonce.corpsGratuit.replace("{prixOffre}", offre.prix).replace("{finOffre}", offre.fin)
    : annonce.corps;
  return { id: annonce.id, titre: annonce.titre, corps, url: annonce.url };
}

// NIVEAU 4 — une seule fois par compte (notif_log), avant les autres conseils du niveau 4
function checkAnnonce(annonce, notifLog) {
  if (!annonce) return null;
  const type = `annonce_${annonce.id}`;
  if ((notifLog?.history || []).some(x => x.type === type)) return null;
  return { priority: 4, type, title: annonce.titre, body: annonce.corps, url: annonce.url };
}

// NIVEAU 4 — Le conseil de la semaine (même article que la carte de l'accueil, src/lib/conseilSemaine.mjs, choisi par
// send.js : { slug, titre, nouveau }) : une fois par semaine, du lundi au dimanche, à partir du mardi ; lu dans l'app
function checkArticleSemaine(article, notifLog, today) {
  if (!article || !today) return null;
  const jour = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7; // 0 = lundi
  if (jour === 0 || envoyeeDepuis(notifLog, "article_semaine", today, jour + 1)) return null;
  return { priority: 4, type: "article_semaine", title: article.nouveau ? "📖 Nouveau conseil gazon" : "📖 Le conseil de la semaine",
    body: article.titre, url: `/lire/${article.slug}` };
}

function checkEducatif(today, month, astucesLigue) {
  const c = conseilDuJour(today, month, astucesLigue);
  return { priority: 6, type: "educatif", title: c.title, body: c.body };
}

// ─────────────────────────────────────────────────────────────────────────────
// FONCTION PRINCIPALE — decideNotification
// Renvoie UNE notif (la plus prioritaire dispo, non déjà servie, permise par ses préférences) ou null, mise à la forme
// de son expérience au jardin.
// ─────────────────────────────────────────────────────────────────────────────
function decideNotification(ctx) {
  const notif = choisirNotification(ctx);
  return notif && adapterExperience(notif, { profile: ctx?.profile || {}, weather: ctx?.weather || null, month: ctx?.month });
}

function choisirNotification(ctx) {
  const {
    profile = {}, weather = null, reminderPrefs = {}, history = [],
    notifLog = null, month = null, slot = "matin", today = null,
    serie = null, parcours: parcoursState = null, joursInactif = 0, ligue = null, annonce = null, article = null, bilanMois = null,
  } = ctx || {};

  const sent = sentTodayInfo(notifLog, today);
  const permis = (n) => (n && permisParPreferences(n.type, profile, notifLog, today) ? n : null);

  // ── Ligue d'hiver : le quiz de la semaine passe avant toute autre notification du matin (voir checkLigueQuiz) ──────
  if (slot === "matin" && !sent.slots.includes("matin")) {
    const quiz = permis(checkLigueQuiz(ligue, notifLog));
    if (quiz) return finalize(quiz, "matin");
  }

  // Ancien profil « gazon synthétique » (type supprimé de l'app) : ni tonte, ni engrais, ni arrosage
  const synth = isGazonSynth(profile);

  // ── Plafond 2/jour (hors urgence niveau 1) ────────────────────────────────
  // L'urgence niveau 1 peut s'ajouter même si le plafond est atteint.
  let urgence = checkUrgenceMeteo(weather, profile, parcoursState);
  if (urgence && synth && urgence.type !== "urgence_canicule") urgence = null;
  // Repos d'hiver sans parcours de semis : on ne tond pas et rien n'est à protéger, l'alerte gel repart au plus tous les
  // 7 jours (première nuit de gel d'une vague de froid, puis rappel chaque semaine s'il dure)
  if (urgence?.type === "urgence_gel" && !parcoursState && reposHiver(profile, month) && today
    && envoyeeDepuis(notifLog, "urgence_gel", today, 7)) urgence = null;
  urgence = permis(urgence);
  if (urgence) {
    // éviter de renvoyer la même urgence 2x le même jour
    if (!sent.priorities.includes(1) || !sameTypeSentToday(notifLog, today, urgence.type)) {
      return finalize(urgence, slot);
    }
  }

  if (synth) return null;

  // Pays pas encore couvert : ni calendrier ni conseil de saison, seulement les alertes météo et les annonces de l'app
  if (!paysCouvert(profile)) {
    const nouvelle = slot === "matin" && !sent.slots.includes("matin") && permis(checkAnnonce(annonce, notifLog));
    return nouvelle ? finalize(nouvelle, "matin") : null;
  }

  // Si déjà 2 notifs aujourd'hui (hors urgence) → stop
  const nonUrgentSent = sent.count - countUrgentToday(notifLog, today);
  if (nonUrgentSent >= 2) return null;

  // ── Anti-fatigue selon les jours sans visite dans l'app (urgences, parcours et ligue d'hiver exemptés) :
  //    ≥ 7 j → 1 notification par jour (matin), sans série ni astuce ;
  //    ≥ 21 j → en plus, au plus une tous les 3 jours (2 à 3 par semaine).
  const fatigue = joursInactif >= 21 ? 2 : joursInactif >= 7 ? 1 : 0;
  const recentNonUrgent = (notifLog?.history || []).some(x => x.priority !== 1 && x.priority !== 2 &&
    x.date > new Date(Date.parse(today || new Date().toISOString().slice(0, 10)) - 3 * 86400000).toISOString().slice(0, 10));

  // ── Créneau SOIR : dédié à l'arrosage (N10) ───────────────────────────────
  if (slot === "soir") {
    // déjà envoyé au soir aujourd'hui ?
    if (sent.slots.includes("soir")) return null;
    // parcours actif d'abord (germination), sinon arrosage entretien
    const parcours = checkParcoursActif(parcoursState, weather, "soir");
    if (parcours) return finalize(parcours, "soir");
    if (fatigue) return null;
    const ars = deSaison(["arrosage"], profile, month) && !pluieSuffit(profile, weather) ? decideArrosageSoir(weather, profile) : null;
    const arrosage = ars && permis({ priority: 2, type: "arrosage_soir", title: ars.title, body: ars.body });
    if (arrosage) return finalize(arrosage, "soir");
    return null; // rien de pertinent le soir → on n'envoie pas pour envoyer
  }

  // ── Créneau MATIN : la priorité la plus haute disponible (2 → 6) ──────────
  if (sent.slots.includes("matin")) return null;

  const parcoursMatin = checkParcoursActif(parcoursState, weather, "matin");  // 2 (exempté d'anti-fatigue)
  if (parcoursMatin) return finalize(parcoursMatin, "matin");
  const defi = permis(checkLigueDefi(ligue, today, notifLog));  // 3 (défi de la ligue d'hiver, exempté d'anti-fatigue)
  if (defi) return finalize(defi, "matin");
  if (fatigue === 2 && recentNonUrgent) return null;

  const candidates = [
    checkEntretienDu(profile, reminderPrefs, history, month, weather, today), // 3 (N08)
    checkMaladie(weather, profile, month, notifLog, today),   // 3 bis
    checkAnnonce(annonce, notifLog),                  // 4 (annonce aux utilisateurs, une seule fois)
    checkBilanSaison(month, today, notifLog),         // 4 (bilan de saison, novembre)
    checkBilanMois(bilanMois, notifLog, today),       // 4 (bilan du mois, du 1er au 3)
    checkTravauxHiver(profile, weather, history, month, notifLog, today), // 4 (travaux d'hiver)
    checkArticleSemaine(article, notifLog, today),    // 4 (le conseil de la semaine, une fois par semaine)
    checkConseilMeteo(weather, profile, month, today), // 4
    ...(fatigue ? [] : [
      checkSerie(serie, notifLog, today),             // 5
      checkEducatif(today, month, ligue?.astuces),    // 6 (toujours dispo = filet ultime)
    ]),
  ].filter(permis);

  if (!candidates.length) return null;
  // la plus prioritaire (priority la plus basse en nombre)
  candidates.sort((a, b) => a.priority - b.priority);
  return finalize(candidates[0], "matin");
}

// ── Helpers internes ──────────────────────────────────────────────────────
function finalize(notif, slot) {
  return {
    priority: notif.priority,
    type: notif.type,
    title: notif.title,
    body: notif.body,
    tag: `mg360-${notif.type}`,
    url: notif.url || "/today",
    slot,
    ...(notif.rappels ? { rappels: notif.rappels } : {}), // rappels d'entretien envoyés (send.js met à jour lastSent)
  };
}

function countUrgentToday(notifLog, today) {
  const h = (notifLog && Array.isArray(notifLog.history)) ? notifLog.history : [];
  return h.filter(x => x.date === today && x.priority === 1).length;
}

function sameTypeSentToday(notifLog, today, type) {
  const h = (notifLog && Array.isArray(notifLog.history)) ? notifLog.history : [];
  return h.some(x => x.date === today && x.type === type);
}

// ── Mise à jour du notif_log (appelée par send.js après envoi réussi) ────────
function appendNotifLog(notifLog, entry) {
  const base = (notifLog && typeof notifLog === "object") ? notifLog : { history: [], ignored_streak: 0 };
  const history = Array.isArray(base.history) ? base.history.slice() : [];
  // Conserve tous les champs fournis (date, priority, type, slot, et channel si présent)
  history.push({ ...entry });
  // Historique complet, jamais tronqué : chaque message envoyé reste tracé (règles et mesures filtrent par date) ; les
  // autres clés sont gardées (notification en attente de son heure : api/send.js)
  return { ...base, history, ignored_streak: base.ignored_streak || 0 };
}

module.exports = { decideNotification, appendNotifLog, conseilDuJour, annonceDuJour, annoncePour, permisParPreferences,
  heureParis, instantParis, moisCalendrier, permisDansLePays, typesGazon, ici, INTERVALLES, LABELS };
