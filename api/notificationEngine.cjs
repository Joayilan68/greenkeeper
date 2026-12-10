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
// aux dates de la zone climatique (src/lib/zonesGazon.json, comme le compte à rebours du printemps).
// Ligue d'hiver (api/ligueHiver.cjs) : quiz de la semaine avant toute autre notification du matin, alerte urgente comprise,
// défi de la semaine avant les conseils de saison (décision de Jordan du 7/11/2026), astuces « Le savais-tu ? » tirées des
// quiz passés au niveau 6 — même rythme (une notification le matin au plus).
// Annonces aux utilisateurs (src/lib/annonces.json) : une seule fois par compte, au niveau 4.
// Repos d'hiver (aucune action au calendrier de la zone ce mois-là) sans parcours de semis : alerte gel au plus une fois
// tous les 7 jours, et le conseil de la semaine (un article lu dans l'app) une fois par semaine, au niveau 4 : le contenu
// change d'un matin à l'autre (décision de Jordan du 10/12/2026, base « Règles Notifications »).
// ─────────────────────────────────────────────────────────────────────────────

const { zoneFromLatLon, ZONES } = require("./parcoursEngine.cjs");
const CALENDRIER = require("../src/lib/calendrierActions.json");
const PLUIE_TONTE = require("../src/lib/tonteGazon.json").pluie;
const CAPTEUR_SOL = require("../src/lib/capteurSol.json");
const ANNONCES = require("../src/lib/annonces.json").annonces;

// Mois où une action est proposée : même calendrier et mêmes exceptions que le plan d'entretien de l'app
// (moisCalendrier de src/lib/planEntretien.js) — une notification ne propose jamais une action hors saison
function moisCalendrier(id, zone, profile) {
  const c = CALENDRIER[id];
  if (!c) return [];
  const gazon = Object.keys(c.gazons || {}).find(g => aType(profile, g));
  if (gazon) return c.gazons[gazon];
  return c.sols?.[profile?.sol] || c.zones?.[zone] || c.mois;
}
const deSaison = (ids, profile, month) =>
  ids.some(id => moisCalendrier(id, zoneFromLatLon(profile?.lat, profile?.lon), profile).includes(month));

// Repos d'hiver : aucune action au calendrier de la zone ce mois-là (décembre, janvier, et février au Nord et au Nord-Est),
// même règle que le score santé (finDeSaison, src/lib/lawnScore.js)
const ACTIONS = Object.keys(CALENDRIER).filter(id => !id.startsWith("_"));
const reposHiver = (profile, month) => !deSaison(ACTIONS, profile, month);

// Notification de ce type envoyée dans les `jours` derniers jours (aujourd'hui compris)
function envoyeeDepuis(notifLog, type, today, jours) {
  const depuis = new Date(Date.parse(today) - (jours - 1) * 86400000).toISOString().slice(0, 10);
  return (notifLog?.history || []).some(x => x.type === type && x.date >= depuis);
}

// Avant la 1re tonte de la zone (3 jours de marge), pas de tonte, sauf sol déjà réchauffé (même règle que l'app)
function avantPremiereTonte(profile, weather, today) {
  const z = ZONES[zoneFromLatLon(profile?.lat, profile?.lon)] || ZONES.centre;
  const t = new Date(Date.parse(today || new Date().toISOString().slice(0, 10)));
  const [m, j] = z.premiereTonte;
  if (t.getUTCMonth() >= 5 || t >= new Date(Date.UTC(t.getUTCFullYear(), m - 1, j - 3))) return false;
  return !(typeof weather?.soil_temp === "number" && weather.soil_temp >= z.solPousse);
}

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

// Corps spécifiques (sinon « Il est temps de faire votre … »)
const CORPS = {
  fongicide: "Surveillez les taches (fil rouge, rouille, plaques rondes) et évitez d'arroser le soir. Un doute ? Faites un diagnostic photo.",
  desherbage: "Arrachez pissenlits et plantains avec leur racine, sur sol souple, puis regarnissez les trous.",
};

// ── Type de gazon (profil) ─────────────────────────────────────────────────────
const aType = (p, t) => p?.pelouse === t || (Array.isArray(p?.gazons) && p.gazons.includes(t));
const isGazonSynth    = (p) => p?.isSynthetique === true || aType(p, "synthetique");
const isGazonBermuda  = (p) => aType(p, "bermuda");
const isGazonRustique = (p) => aType(p, "rustique");
const isGazonOmbre    = (p) => aType(p, "ombre");
const isGazonSport    = (p) => aType(p, "sport");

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
function checkUrgenceMeteo(weather) {
  if (!weather) return null;
  const { temp_min, temp_max, precip, wind } = weather;
  if (typeof temp_min === "number" && temp_min <= 2) {
    return { priority: 1, type: "urgence_gel",
      title: "❄️ Gel cette nuit",
      body: "Ne tondez pas et protégez les jeunes semis. Évitez de marcher sur le gazon gelé." };
  }
  if (typeof temp_max === "number" && temp_max >= 33) {
    return { priority: 1, type: "urgence_canicule",
      title: "🔥 Canicule aujourd'hui",
      body: `${temp_max}°C prévus : arrosage renforcé tôt le matin, évitez la tonte.` };
  }
  if (typeof precip === "number" && precip >= 20) {
    return { priority: 1, type: "urgence_pluie",
      title: "🌧️ Fortes pluies",
      body: "Reportez tonte et traitements. Surveillez le drainage." };
  }
  if (typeof wind === "number" && wind >= 40) {
    return { priority: 1, type: "urgence_vent",
      title: "💨 Vents forts",
      body: "Reportez la tonte et les traitements (dérive)." };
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
    body: parcoursState.action || "Suivez votre programme du jour dans l'app pour réussir votre gazon." };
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
      body: `Sol encore humide (${sol.humidite} % mesurés par votre capteur) : inutile d'arroser, économisez l'eau.` };
  }
  if (sol?.etat === "sec" && !((Number(pluie) || 0) >= CAPTEUR_SOL.pluieMaxSolSec)) {
    return auto
      ? { title: "💧 Ajustez votre programmateur",
          body: `Sol sec (${sol.humidite} % mesurés par votre capteur) : programmez un arrosage demain matin tôt.` }
      : { title: "💧 Arrosage demain matin",
          body: `Sol sec (${sol.humidite} % mesurés par votre capteur) : arrosez demain matin tôt, moins d'évaporation et de maladies.` };
  }

  // Cas premium : bilan hydrique quantitatif
  if (typeof et0 === "number" && et0 > 0) {
    const p = typeof pluie === "number" ? pluie : 0;
    const ratio = p / et0;
    if (ratio >= 0.80) {
      return { title: "✓ Pas d'arrosage demain matin",
        body: `Il a plu ~${p.toFixed(1)} mm, suffisant pour le besoin du jour (${et0.toFixed(1)} mm). Économisez l'eau.` };
    }
    if (ratio >= 0.20) {
      const manque = Math.max(0, et0 - p);
      return auto
        ? { title: "💧 Ajustez votre programmateur",
            body: `Pluie partielle (${p.toFixed(1)} mm). Réglez votre programmateur pour compléter ~${manque.toFixed(1)} mm demain matin, tôt.` }
        : { title: "💧 Complétez l'arrosage",
            body: `Pluie partielle (${p.toFixed(1)} mm). Complétez d'environ ${manque.toFixed(1)} mm demain matin, tôt.` };
    }
    return auto
      ? { title: "💧 Ajustez votre programmateur",
          body: `Besoin du jour ~${et0.toFixed(1)} mm, peu de pluie. Programmez l'arrosage pour demain matin tôt : moins d'évaporation et de maladies.` }
      : { title: "💧 Arrosage demain matin",
          body: `Besoin du jour ~${et0.toFixed(1)} mm, peu de pluie. Arrosez demain matin tôt : moins d'évaporation et de maladies.` };
  }

  // Fallback sans ET₀ : logique simple sur la pluie
  if (typeof pluie === "number" && pluie >= 8) return null; // assez plu → pas de notif
  return auto
    ? { title: "💧 Vérifiez votre programmateur",
        body: "Peu de pluie prévue : assurez-vous que votre programmateur arrose demain matin tôt." }
    : { title: "💧 Pensez à arroser",
        body: "Peu de pluie prévue : un arrosage demain matin tôt aidera votre gazon." };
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
    // Gazon rustique : trèfle et fleurs font partie du gazon → pas de désherbage
    if (id === "desherbage" && isGazonRustique(profile)) continue;
    // Hors saison dans sa zone (calendrier de l'app), ou tonte avant la 1re tonte de la zone : pas de rappel
    if (id === "fongicide" ? !MOIS_MALADIES.includes(month) : !SAISON_RAPPEL[id] || !deSaison(SAISON_RAPPEL[id], profile, month)) continue;
    if (id === "tonte" && (avantPremiereTonte(profile, weather, today) || tonteMouillee(weather))) continue;
    // Robot déclaré → on ne rappelle pas "tondez" mais une SUPERVISION espacée (14j) :
    // filet de sécurité si le robot ne tond pas (panne / débranché / non connecté).
    const robotTonte = id === "tonte" && hasRobotTondeuse(profile);
    const lastSent = r.lastSent ? new Date(r.lastSent) : null;
    const daysSince = lastSent ? Math.floor((Date.now() - lastSent.getTime()) / 86400000) : 999;
    const interval = robotTonte ? 14 : (INTERVALLES[id] || 7);
    if (daysSince >= interval) {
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
    const body = a.supervision
      ? "Votre robot tondeuse a-t-il bien tondu ? Vérifiez la lame et la hauteur de coupe."
      : CORPS[a.id] || `Il est temps de faire votre ${a.label.toLowerCase()}.`;
    return { priority: 3, type: `entretien_${a.id}`,
      title: `${a.icon} ${a.label}`, body, rappels: [a.id] };
  }
  const noms = dus.slice(0, 3).map(a => a.label.toLowerCase());
  const reste = dus.length > 3 ? ` et ${dus.length - 3} autre(s)` : "";
  return { priority: 3, type: "entretien_groupe",
    title: "🌿 Plusieurs entretiens à prévoir",
    body: `Aujourd'hui : ${noms.join(", ")}${reste}. Ouvrez l'app pour le détail.`, rappels: dus.map(a => a.id) };
}

// ─────────────────────────────────────────────────────────────────────────────
// NIVEAU 4 — Conseil météo du jour. Matin. (pertinent seulement si météo dispo)
// ─────────────────────────────────────────────────────────────────────────────
function checkConseilMeteo(weather, profile, month) {
  if (!weather) return null;
  const { temp_max, soil_temp } = weather;
  if (typeof temp_max === "number" && temp_max >= 26) {
    return { priority: 4, type: "conseil_chaleur",
      title: `☀️ ${temp_max}°C aujourd'hui`,
      body: "Arrosez tôt le matin, jamais en plein soleil : moins d'évaporation, et le soir favorise les maladies." };
  }
  if (typeof soil_temp === "number" && soil_temp >= 10 && soil_temp <= 14 && deSaison(["regarnissage"], profile, month)) {
    return { priority: 4, type: "conseil_sol_semis",
      title: "🌱 Sol favorable au semis",
      body: `Température du sol ~${soil_temp.toFixed(0)}°C : conditions idéales pour semer ou regarnir.` };
  }
  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// NIVEAU 5 — Gamification (filet rétention jours creux). Matin. Jamais deux jours de suite : elle alterne avec l'astuce
// du jour (niveau 6), pour que le contenu change d'un matin à l'autre (décision de Jordan du 10/12/2026).
// ─────────────────────────────────────────────────────────────────────────────
function checkGamification(gami, notifLog, today) {
  if (!gami) return null;
  if (today && ["gami_streak", "gami_league"].some(type => envoyeeDepuis(notifLog, type, today, 2))) return null;
  if (typeof gami.streak === "number" && gami.streak >= 2) {
    return { priority: 5, type: "gami_streak",
      title: `🔥 Série de ${gami.streak} jours !`,
      body: "Ouvrez l'app aujourd'hui pour maintenir votre série." };
  }
  if (typeof gami.leagueRank === "number" && gami.leagueRank <= 5) {
    return { priority: 5, type: "gami_league",
      title: `⬆️ ${gami.leagueRank}e de votre ligue`,
      body: "Gagnez des GreenPoints pour grimper au classement." };
  }
  return null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Ligue d'hiver : quiz de la semaine tant qu'il n'est pas fait (dimanche, sinon les jours suivants), défi de la semaine à
// partir du mercredi s'il n'est pas fait ; chacun une fois par semaine au plus, le matin. Décision de Jordan du 7/11/2026
// (en niveau 5, ils ne partaient jamais : un conseil de saison ou une alerte gel prenait le créneau chaque matin) : le
// quiz passe avant toute autre notification du matin, alerte urgente comprise (elle part alors au créneau du soir), sans
// anti-fatigue ; le défi passe avant les conseils de saison (niveau 3), après les alertes urgentes et le parcours.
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
  if (typeof temp_min === "number" && temp_min < 5 && (humidity || 0) > 85 && [10, 11, 2, 3, 4].includes(month))
    m = { type: "maladie_fusariose", title: "🦠 Risque de fusariose",
      body: "Froid humide : ramassez les feuilles, évitez l'engrais azoté et ne marchez pas sur le gazon mouillé. Plaques rondes beige-rosé ? Faites un diagnostic photo." };
  else if ((temp_max || 0) > 30 && (precip || 0) > 3 && [6, 7, 8].includes(month))
    m = { type: "maladie_pythium", title: "🦠 Risque de pythium",
      body: "Chaleur et pluie : n'arrosez pas le soir et évitez l'engrais. Taches grasses gris-vert ? Faites un diagnostic photo." };
  else if (isGazonOmbre(profile) && (temp_max || 0) >= 18 && (temp_max || 0) <= 24 && (humidity || 0) >= 70 && [4, 5, 9, 10].includes(month))
    m = { type: "maladie_oidium", title: "🦠 Risque d'oïdium",
      body: "Temps doux et humide à l'ombre : surveillez une poudre blanche sur les brins. Tondez un peu plus haut et aérez." };
  else if (isGazonSport(profile) && (temp_max || 0) > 25 && (precip || 0) < 2 && [5, 6, 7, 8, 9].includes(month))
    m = { type: "maladie_helmintho", title: "🦠 Risque d'helminthosporiose",
      body: "Chaleur et sécheresse : arrosez tôt le matin, en profondeur. Taches brun-noir ? Faites un diagnostic photo." };
  if (!m) return null;
  const h = (notifLog && Array.isArray(notifLog.history)) ? notifLog.history : [];
  const semaine = new Date(Date.parse(today || new Date().toISOString().slice(0, 10)) - 7 * 86400000).toISOString().slice(0, 10);
  if (h.some(x => x.type === m.type && x.date > semaine)) return null;
  return { priority: 3, ...m };
}

// ─────────────────────────────────────────────────────────────────────────────
// NIVEAU 4 bis — Travaux d'hiver et reprise du printemps (octobre → avril). Matin.
// Chaque travail repart au plus tous les 14 jours (journal notif_log) ; les fenêtres courtes
// (pH, hivernage du matériel, plan de printemps, révision, 1re tonte) ne le déclenchent donc qu'une fois par saison.
// ─────────────────────────────────────────────────────────────────────────────
function checkTravauxHiver(profile, weather, month, notifLog, today) {
  if (!weather || !today) return null;
  const { temp_min, temp_max, precip, wind } = weather;
  const sec = (precip || 0) < 1 && (wind || 0) < 30;
  const robot = hasRobotTondeuse(profile);
  const t = Date.parse(today);
  const z = ZONES[zoneFromLatLon(profile?.lat, profile?.lon)];
  const an = new Date(t).getUTCFullYear();
  const ecart = ([m, j]) => Math.round((t - Date.UTC(an, m - 1, j)) / 86400000); // jours depuis la date de la zone
  const dateTonte = `${z.premiereTonte[1]} ${["", "janvier", "février", "mars", "avril"][z.premiereTonte[0]]}`;

  const travaux = [
    [10, 11, 12].includes(month) && typeof temp_min === "number" && temp_min > 2 && temp_min <= 5 && {
      type: "hiver_arrosage", title: "🚿 Premières gelées en vue",
      body: hasArrosageAuto(profile)
        ? "Coupe l'eau, purge le programmateur et les tuyaux enterrés avant le gel."
        : "Vide et range le tuyau, l'arroseur et le programmateur à l'abri du gel." },
    [10, 11, 12].includes(month) && sec && {
      type: "hiver_feuilles", title: "🍂 Journée sèche : ramasse les feuilles",
      body: "Sous un tapis de feuilles, le gazon s'asphyxie et la mousse s'installe. Tondeuse en ramassage ou râteau.",
      url: "/conseils/feuilles-mortes-pelouse" },
    month === 11 && !robot && sec && (temp_max || 0) >= 10 && {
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
    ecart(z.premiereTonte) >= -35 && ecart(z.premiereTonte) <= -22 && {
      type: "printemps_liste", title: "🌱 Ton plan de printemps est prêt",
      body: "Le calendrier de ta zone et ta liste d'achats (engrais, semences, matériel) calculée pour ta surface.",
      url: "/printemps" },
    ecart(z.premiereTonte) >= -21 && ecart(z.premiereTonte) <= -14 && {
      type: "printemps_revision", title: robot ? "🤖 Prépare ton robot tondeuse" : "🔧 Révise ta tondeuse",
      body: robot
        ? `Remise en route vers le ${dateTonte} : nettoyage, lames neuves, mise à jour et hauteur haute.`
        : `1re tonte vers le ${dateTonte} : fais affûter la lame et réviser la tondeuse avant le rush du printemps.` },
    ecart(z.premiereTonte) >= -3 && ecart(z.premiereTonte) <= 7 && sec && (temp_max || 0) >= 10 && {
      type: "printemps_premiere_tonte", title: robot ? "🤖 Remets ton robot en route" : "✂️ C'est le moment de la 1re tonte",
      body: robot
        ? "L'herbe repart : relance le robot avec une hauteur de coupe haute, puis descends par paliers."
        : "Herbe sèche et douceur : 1re tonte en haut de la fourchette de printemps (6 cm pour un gazon universel), sans couper plus d'un tiers.",
      url: "/conseils/premiere-tonte-printemps" },
  ].filter(Boolean);

  const h = (notifLog && Array.isArray(notifLog.history)) ? notifLog.history : [];
  const quinzaine = new Date(t - 14 * 86400000).toISOString().slice(0, 10);
  const travail = travaux.find(x => !h.some(e => e.type === x.type && e.date > quinzaine));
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
// Renvoie UNE notif (la plus prioritaire dispo, non déjà servie) ou null.
// ─────────────────────────────────────────────────────────────────────────────
function decideNotification(ctx) {
  const {
    profile = {}, weather = null, reminderPrefs = {}, history = [],
    notifLog = null, month = null, slot = "matin", today = null,
    gami = null, parcours: parcoursState = null, joursInactif = 0, ligue = null, annonce = null, article = null,
  } = ctx || {};

  const sent = sentTodayInfo(notifLog, today);

  // ── Ligue d'hiver : le quiz de la semaine passe avant toute autre notification du matin (voir checkLigueQuiz) ──────
  if (slot === "matin" && !sent.slots.includes("matin")) {
    const quiz = checkLigueQuiz(ligue, notifLog);
    if (quiz) return finalize(quiz, "matin");
  }

  // ── Type de gazon : synthétique (pas de tonte, d'engrais ni d'arrosage) et bermuda en
  //    dormance hivernale (nov-mars : brun normal, aucune intervention) ─────────────────
  const synth   = isGazonSynth(profile);
  const dormant = isGazonBermuda(profile) && [11, 12, 1, 2, 3].includes(month);

  // ── Plafond 2/jour (hors urgence niveau 1) ────────────────────────────────
  // L'urgence niveau 1 peut s'ajouter même si le plafond est atteint.
  let urgence = checkUrgenceMeteo(weather);
  if (urgence && synth && urgence.type !== "urgence_canicule") urgence = null;
  if (urgence && dormant && urgence.type === "urgence_gel") urgence = null;
  // Repos d'hiver sans parcours de semis : on ne tond pas et rien n'est à protéger, l'alerte gel repart au plus tous les
  // 7 jours (première nuit de gel d'une vague de froid, puis rappel chaque semaine s'il dure)
  if (urgence?.type === "urgence_gel" && !parcoursState && reposHiver(profile, month) && today
    && envoyeeDepuis(notifLog, "urgence_gel", today, 7)) urgence = null;
  if (urgence) {
    // éviter de renvoyer la même urgence 2x le même jour
    if (!sent.priorities.includes(1) || !sameTypeSentToday(notifLog, today, urgence.type)) {
      return finalize(urgence, slot);
    }
  }

  if (synth || dormant) return null;

  // Si déjà 2 notifs aujourd'hui (hors urgence) → stop
  const nonUrgentSent = sent.count - countUrgentToday(notifLog, today);
  if (nonUrgentSent >= 2) return null;

  // ── Anti-fatigue selon les jours sans visite dans l'app (urgences et parcours exemptés) :
  //    ≥ 7 j → 1 notification par jour (matin), sans gamification ni astuce ;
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
    const ars = deSaison(["arrosage"], profile, month) ? decideArrosageSoir(weather, profile) : null;
    if (ars) return finalize({ priority: 2, type: "arrosage_soir", title: ars.title, body: ars.body }, "soir");
    return null; // rien de pertinent le soir → on n'envoie pas pour envoyer
  }

  // ── Créneau MATIN : la priorité la plus haute disponible (2 → 6) ──────────
  if (sent.slots.includes("matin")) return null;

  const parcoursMatin = checkParcoursActif(parcoursState, weather, "matin");  // 2 (exempté d'anti-fatigue)
  if (parcoursMatin) return finalize(parcoursMatin, "matin");
  if (fatigue === 2 && recentNonUrgent) return null;

  const candidates = [
    ...(fatigue ? [] : [checkLigueDefi(ligue, today, notifLog)]), // 3 (défi de la ligue d'hiver, avant les autres niveaux 3)
    checkEntretienDu(profile, reminderPrefs, history, month, weather, today), // 3 (N08)
    checkMaladie(weather, profile, month, notifLog, today),   // 3 bis
    checkAnnonce(annonce, notifLog),                  // 4 (annonce aux utilisateurs, une seule fois)
    checkBilanSaison(month, today, notifLog),         // 4 (bilan de saison, novembre)
    checkTravauxHiver(profile, weather, month, notifLog, today), // 4 (travaux d'hiver)
    checkArticleSemaine(article, notifLog, today),    // 4 (le conseil de la semaine, une fois par semaine)
    checkConseilMeteo(weather, profile, month),       // 4
    ...(fatigue ? [] : [
      checkGamification(gami, notifLog, today),       // 5
      checkEducatif(today, month, ligue?.astuces),    // 6 (toujours dispo = filet ultime)
    ]),
  ].filter(Boolean);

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
  // Historique complet, jamais tronqué : chaque message envoyé reste tracé (règles et mesures filtrent par date)
  return { history, ignored_streak: base.ignored_streak || 0 };
}

module.exports = { decideNotification, appendNotifLog, conseilDuJour, annonceDuJour, annoncePour, INTERVALLES, LABELS };
