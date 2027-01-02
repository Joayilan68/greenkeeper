// api/parcoursEngine.cjs
// ─────────────────────────────────────────────────────────────────────────────
// MOTEUR DE PARCOURS — Création / Regarnissage (P-1 : décision de semis)
//
// CommonJS pur : aucun import ESM, aucun appel réseau, aucun effet de bord.
// 100% testable. Le front et le cron l'appellent ; eux gèrent la base et la météo.
//
// Zones et pays : mêmes règles que l'app (src/lib/zonesClimat.json, lu par src/lib/zoneClimat.mjs).
// Les fenêtres de semis viennent de la KB "Fenêtres Semis par Zone".
//
// P-1 couvre : mapping lat/lon → zone + canSow (3 vérifications KB).
// P-2 (échéancier) et P-3 (phase courante) viendront ensuite.
// ─────────────────────────────────────────────────────────────────────────────

const { aTraduire } = require("./langue.cjs"); // textes affichés par l'app dans la langue de l'utilisateur
const { ouvert } = require("./ouverture.cjs");
const CLIMAT = require("../src/lib/zonesClimat.json");

// Zone climatique en France : première règle qui convient (une borne absente n'écarte aucun lieu), centre sans GPS
function zoneFromLatLon(lat, lon) {
  if (typeof lat !== "number" || typeof lon !== "number") return CLIMAT.defaut;
  const regle = CLIMAT.france.find((r) => !(lat < r.latMin || lat > r.latMax || lat >= r.latSous || lat <= r.latSur
    || lon < r.lonMin || lon > r.lonMax || lon >= r.lonSous || lon <= r.lonSur));
  return regle ? regle.zone : CLIMAT.defaut;
}

// Zone du jardin d'un compte (profil : lat, lon, pays, departement) ; pays inconnu ou non couvert : règle de la France
function zoneDuJardin(p) {
  const pays = CLIMAT.pays[p?.pays];
  if (!pays?.zone) return zoneFromLatLon(p?.lat, p?.lon);
  const [zone, latSous] = pays.regions?.[p.departement] || [];
  return zone && !(p.lat >= latSous) ? zone : pays.zone;
}
// Nom de cette zone : hors de France, celui du lieu (« Irlande »), que « Ouest » ne dirait pas
const nomDeZone = (p) => CLIMAT.pays[p?.pays]?.noms?.[zoneDuJardin(p)]?.[0] || ZONES[zoneDuJardin(p)].label;
const fuseauJardin = (p) => CLIMAT.pays[p?.pays]?.fuseau || "Europe/Paris";

// Jardin dans un pays que l'app ne couvre pas encore : ni calendrier, ni date, ni rappel de saison
const PAYS_COUVERTS = Object.keys(CLIMAT.pays).filter((code) => ouvert("pays", code));
const paysCouvert = (p) => !p?.pays || PAYS_COUVERTS.includes(p.pays);
const zoneMeteo = (p) => (paysCouvert(p) ? zoneDuJardin(p) : "hors"); // pour la date de 1re tonte (api/weather.js)
// Jardin en France, outre-mer compris (« Besoin d'un pro ? », lois françaises) ; liens Amazon.fr : pas dans tous les pays couverts
const enFrance = (p) => !p?.pays || p.pays === "FR" || CLIMAT.outreMer.includes(p.pays);
const liensAmazon = (p) => enFrance(p) || Boolean(CLIMAT.pays[p.pays]?.amazon);

// ── Prochaine fenêtre indicative (texte) selon la zone et le mois courant ────
// Sert au message de blocage. Les mois sont INDICATIFS (la vraie décision = sol réel).

// ── Données des zones : fenêtres de semis en DATES FINES + temp. sol ────────
// Chaque fenêtre = { debutPossible, debutOptimal, finOptimal } en [mois, jour].
// Verdict : avant debutPossible → bloqué (trop tôt) ; entre debutPossible et
// debutOptimal → avertissement ; dans [debutOptimal, finOptimal] → feu vert ;
// après finOptimal → bloqué (trop tard). La temp. sol (si dispo) peut rétrograder
// un feu vert en avertissement, jamais débloquer hors-saison.
// Bornes = DÉBUT des fourchettes fournies (choix : permissif).
// Données dans src/lib/zonesGazon.json, partagées avec l'app (compte à rebours du printemps).
const ZONES = require("../src/lib/zonesGazon.json");

// Dates d'une zone à l'altitude du jardin (base, « Pays et zones » n° 11) : mêmes règles que l'app (zoneEnAltitude, src/lib/zoneClimat.mjs)
function zoneEnAltitude(cle, alt) {
  const a = CLIMAT.altitude, z = ZONES[cle], tranches = Math.max(0, Math.min(alt || 0, a.max) - a.de) / 100;
  const decale = ([mois, jour], parTranche) => {
    const d = new Date(Date.UTC(2001, mois - 1, jour + Math.round(parTranche * tranches)));
    return [d.getUTCMonth() + 1, d.getUTCDate()];
  };
  const saison = (f, debut, fin) => ({ debutPossible: decale(f.debutPossible, debut), debutOptimal: decale(f.debutOptimal, debut), finOptimal: decale(f.finOptimal, fin) });
  return { ...z, retard: Math.round(a.tonte * tranches), premiereTonte: decale(z.premiereTonte, a.tonte),
    printemps: saison(z.printemps, a.sud.includes(cle) ? a.debutPrintempsSud : a.debutPrintemps, a.finPrintemps),
    automne: saison(z.automne, a.automne, a.automne) };
}
const datesJardin = (p) => zoneEnAltitude(zoneDuJardin(p), p?.alt);

// Convertit [mois, jour] en "jour de l'année" (1-366) pour comparaisons, année de réf.
function dayOfYear(month, day, year = 2026) {
  const d = new Date(year, month - 1, day);
  const start = new Date(year, 0, 0);
  return Math.floor((d - start) / 86400000);
}

// Détermine, pour une date de semis donnée, dans quelle fenêtre on se situe
// et le verdict de DATE (avant temp. sol).
// Retourne { statut: "trop_tot"|"avertissement"|"optimal"|"trop_tard",
//            fenetre: "automne"|"printemps", prochaine: {saison, debutPossible} }
function verdictDate(zone, dateSemis) {
  const d = dateSemis ? new Date(dateSemis) : new Date();
  if (isNaN(d.getTime())) return null;
  const jour = dayOfYear(d.getMonth() + 1, d.getDate());

  // Bornes en jour de l'année pour les 2 fenêtres
  const fenetres = [
    { saison: "printemps", ...zone.printemps },
    { saison: "automne",   ...zone.automne },
  ].map(f => ({
    saison: f.saison,
    dp: dayOfYear(f.debutPossible[0], f.debutPossible[1]),
    do: dayOfYear(f.debutOptimal[0], f.debutOptimal[1]),
    fo: dayOfYear(f.finOptimal[0], f.finOptimal[1]),
    debutPossible: f.debutPossible,
    debutOptimal: f.debutOptimal,
    finOptimal: f.finOptimal,
  }));

  // Dans quelle fenêtre tombe-t-on ?
  for (const f of fenetres) {
    if (jour >= f.dp && jour <= f.fo) {
      const statut = (jour < f.do) ? "avertissement" : "optimal";
      return { statut, fenetre: f.saison, f };
    }
  }

  // Hors fenêtre : trouver la PROCHAINE fenêtre (celle dont debutPossible > jour, la plus proche)
  const futures = fenetres
    .map(f => ({ ...f, delta: f.dp - jour }))
    .filter(f => f.delta > 0)
    .sort((a, b) => a.delta - b.delta);

  let prochaine;
  if (futures.length) {
    prochaine = futures[0];
  } else {
    // Aucune fenêtre restante cette année → la 1re de l'an prochain (printemps)
    prochaine = fenetres.reduce((a, b) => (a.dp < b.dp ? a : b));
  }
  return { statut: "trop_tot", fenetre: null, prochaine };
}

// ─────────────────────────────────────────────────────────────────────────────
// canSow — DÉCISION DE SEMIS (dates fines par zone + temp. sol cumulative)
//
// Logique : le verdict de DATE (grille par zone) donne la base.
//   - hors saison (trop tôt / trop tard) → bloque + prochaine fenêtre
//   - entre début possible et optimal → avertissement
//   - optimal → feu_vert
// La TEMP. SOL (si fournie) peut RÉTROGRADER un feu_vert en avertissement
//   (sol hors [soilMin,soilMax]), jamais débloquer un blocage de saison.
// Décision seulement (motif, saison, date, sol) : l'app écrit l'explication dans la langue de l'utilisateur
// (raisonDuVerdict, src/pages/Parcours.jsx), le serveur aussi (prochaineFenetre, api/relances.cjs).
// ─────────────────────────────────────────────────────────────────────────────
function canSow({ zoneKey, lat, lon, alt, soilTemp, dateSemis, soilTempSource = "reel" }) {
  const cle = zoneKey || zoneFromLatLon(lat, lon), zone = zoneEnAltitude(cle in ZONES ? cle : CLIMAT.defaut, Number(alt));
  const vd = verdictDate(zone, dateSemis);
  if (!vd) return { verdict: "bloque", motif: "date_invalide" };

  if (vd.statut === "trop_tot") {
    const { saison, debutPossible } = vd.prochaine;
    return { verdict: "bloque", motif: "hors_saison", saison, date: debutPossible };
  }

  const optimal = vd.statut === "optimal", mesure = typeof soilTemp === "number";
  const sens = !mesure ? null : soilTemp < zone.soilMin ? "froid" : soilTemp > zone.soilMax ? "chaud" : null;
  return {
    verdict: optimal && !sens ? "feu_vert" : "avertissement",
    motif: !optimal ? "bientot" : sens ? "sol" : "optimal",
    saison: vd.fenetre, date: vd.f.debutOptimal,
    sol: sens && { sens, temperature: Math.round(soilTemp), min: zone.soilMin, max: zone.soilMax },
    estime: !mesure && soilTempSource === "estime",
  };
}


// ─────────────────────────────────────────────────────────────────────────────
// P-2 — ÉCHÉANCIER DES 6 PHASES (buildSchedule)
//
// Définition des phases (KB "Parcours Semis"). Bornes en JOURS relatifs à J0
// (= date de semis). Phase 0 et 1 sont AVANT J0 (jours négatifs).
// ─────────────────────────────────────────────────────────────────────────────
const PHASES = [
  {
    phase: 0, cle: "fenetre", nom: aTraduire("Fenêtre de semis"),
    jourDebut: null, jourFin: -7,   // avant la préparation
    action: aTraduire("Surveillance de la fenêtre optimale (température du sol)."),
    arrosage: null,
  },
  {
    phase: 1, cle: "preparation", nom: aTraduire("Préparation du sol"),
    jourDebut: -7, jourFin: 0,
    action: {
      creation: aTraduire("Travail complet : décompactage, nivellement, amendement."),
      regarnissage: aTraduire("Scarification + apport d'un terreau de surface."),
    },
    arrosage: null,
  },
  {
    phase: 2, cle: "semis", nom: aTraduire("Semis"),
    jourDebut: 0, jourFin: 0,
    action: {
      creation: aTraduire("Semis (~35 g/m²) + roulage + premier arrosage copieux."),
      regarnissage: aTraduire("Semis des zones (~25 g/m²) + roulage + premier arrosage copieux."),
    },
    arrosage: aTraduire("Premier arrosage copieux (contact graine/sol)."),
  },
  {
    phase: 3, cle: "germination", nom: aTraduire("Germination"),
    jourDebut: 1, jourFin: 21,
    action: aTraduire("Maintenir l'humidité constante en surface (phase critique)."),
    arrosage: aTraduire("Quotidien léger — garder le sol humide sans détremper."),
  },
  {
    phase: 4, cle: "levee", nom: aTraduire("Levée"),
    jourDebut: 21, jourFin: 45,
    action: {
      creation: aTraduire("Espacer les arrosages ; première tonte haute quand ~8-10 cm."),
      regarnissage: aTraduire("Repérer les zones clairsemées à re-semer ; première tonte quand ~8-10 cm."),
    },
    arrosage: aTraduire("Progressivement espacé."),
  },
  {
    phase: 5, cle: "consolidation", nom: aTraduire("Consolidation"),
    jourDebut: 45, jourFin: 60,
    action: aTraduire("Premier engrais de démarrage puis bascule en entretien classique."),
    arrosage: aTraduire("Retour au cycle normal."),
  },
];

// Ajoute n jours à une date (Date ou ISO string) → renvoie une Date.
function addDays(base, n) {
  const d = (base instanceof Date) ? new Date(base) : new Date(base);
  d.setDate(d.getDate() + n);
  return d;
}
function isoDay(d) { return d.toISOString().slice(0, 10); }

// buildSchedule — génère l'échéancier daté des 6 phases à partir de dateSemis (J0).
//   type      : "creation" | "regarnissage"
//   dateSemis : date du semis (Date ou "YYYY-MM-DD"). = J0.
// Retourne un tableau de phases datées, avec action/arrosage résolus selon le type.
function buildSchedule({ type, dateSemis }) {
  if (!dateSemis) return null;
  const j0 = (dateSemis instanceof Date) ? new Date(dateSemis) : new Date(dateSemis);
  if (isNaN(j0.getTime())) return null;
  const t = (type === "regarnissage") ? "regarnissage" : "creation";

  return PHASES.map(p => {
    const action = (typeof p.action === "object" && p.action !== null) ? p.action[t] : p.action;
    // Phase 0 : pas de date de début fixe (surveillance) → on borne à J-7 en fin.
    const debut = (p.jourDebut === null) ? null : isoDay(addDays(j0, p.jourDebut));
    const fin   = (p.jourFin === null)   ? null : isoDay(addDays(j0, p.jourFin));
    return {
      phase: p.phase,
      cle: p.cle,
      nom: p.nom,
      jourDebut: p.jourDebut,
      jourFin: p.jourFin,
      dateDebut: debut,
      dateFin: fin,
      action,
      arrosage: p.arrosage,
    };
  });
}


// ─────────────────────────────────────────────────────────────────────────────
// P-3 — PHASE COURANTE + BLOCAGES (currentPhase)
//
// Détermine où en est un parcours ACTIF : phase du jour, jour relatif (Jx),
// action du jour, et les blocages applicables (KB colonne "Cas bloquant").
//
// Le moteur RENVOIE les blocages applicables ; c'est le FRONT qui empêche
// concrètement l'action (ex. griser le bouton "tonte" en phase < 4).
// ─────────────────────────────────────────────────────────────────────────────

// Blocages par phase (KB "Parcours Semis" — colonne Cas bloquant).
// Chaque blocage : { action visée, condition, message }.
const BLOCAGES = {
  // Phase 4 : tonte trop tôt (<8cm) — bloquée tant que le gazon n'a pas atteint
  // la hauteur. Comme on n'a pas la hauteur réelle, on borne par le jour : la
  // 1re tonte n'est possible qu'à partir de la levée établie (~J21).
  tonte: {
    nom: aTraduire("Tonte"),
    phasesMin: 4,       // avant la phase 4, tonte bloquée
    message: aTraduire("Première tonte déconseillée avant la levée établie (~3 semaines). Tondre trop tôt arrache les jeunes pousses."),
  },
  // Phase 5 : engrais trop précoce — bloqué avant la consolidation (~J45).
  engrais: {
    nom: aTraduire("Engrais"),
    phasesMin: 5,
    message: aTraduire("Engrais de démarrage déconseillé avant la consolidation (45 à 60 jours après le semis). Trop précoce, il brûle les jeunes racines."),
  },
};

// Calcule le jour relatif (Jx) : nb de jours depuis le semis (J0).
function jourRelatif(dateSemis, today) {
  const j0 = (dateSemis instanceof Date) ? new Date(dateSemis) : new Date(dateSemis);
  const now = today ? new Date(today) : new Date();
  if (isNaN(j0.getTime()) || isNaN(now.getTime())) return null;
  return Math.floor((now.getTime() - j0.getTime()) / 86400000);
}

// currentPhase — état du jour d'un parcours actif.
//   type, dateSemis : comme buildSchedule
//   today : date courante (défaut aujourd'hui)
// Retourne { phase, cle, nom, jour, action, arrosage, blocages:[{nom,message}] }
// ou un état terminé si J > 60.
function currentPhase({ type, dateSemis, today }) {
  if (!dateSemis) return null;
  const j = jourRelatif(dateSemis, today);
  if (j === null) return null;

  const t = (type === "regarnissage") ? "regarnissage" : "creation";
  const schedule = buildSchedule({ type: t, dateSemis });
  if (!schedule) return null;

  // Parcours terminé au-delà de J60
  if (j > 60) {
    return { phase: 5, cle: "termine", nom: aTraduire("Parcours terminé"), jour: j,
      action: aTraduire("Votre gazon est établi. Retour à l'entretien classique."),
      arrosage: aTraduire("Cycle normal."), blocages: [], termine: true };
  }

  // Trouver la phase dont [jourDebut, jourFin] contient j.
  // Phase 0 (jourDebut null) couvre tout ce qui est avant J-7.
  // Sur chevauchement de bornes (ex. J0 = fin prépa ET début semis), on prend
  // la phase la PLUS AVANCÉE (le parcours progresse : le semis prime sur la prépa).
  const matches = schedule.filter(p => {
    const deb = (p.jourDebut === null) ? -Infinity : p.jourDebut;
    const fin = (p.jourFin === null) ? Infinity : p.jourFin;
    return j >= deb && j <= fin;
  });
  let ph = matches.length
    ? matches.reduce((a, b) => (b.phase > a.phase ? b : a))
    : null;
  // Sécurité : si aucune phase trouvée (j entre deux bornes), prendre la plus proche passée.
  if (!ph) {
    ph = schedule.reduce((best, p) => {
      const fin = (p.jourFin === null) ? Infinity : p.jourFin;
      return (j > fin && (!best || fin > best.jourFin)) ? p : best;
    }, null) || schedule[0];
  }

  // Blocages applicables à cette phase
  const blocages = [];
  for (const { nom, phasesMin, message } of Object.values(BLOCAGES)) {
    if (ph.phase < phasesMin) blocages.push({ nom, message });
  }

  return {
    phase: ph.phase,
    cle: ph.cle,
    nom: ph.nom,
    jour: j,               // Jx (peut être négatif en préparation)
    action: ph.action,
    arrosage: ph.arrosage,
    blocages,
    termine: false,
  };
}

module.exports = { canSow, zoneFromLatLon, zoneDuJardin, nomDeZone, zoneMeteo, fuseauJardin, PAYS_COUVERTS, paysCouvert, enFrance, liensAmazon,
  ZONES, zoneEnAltitude, datesJardin, currentPhase };
