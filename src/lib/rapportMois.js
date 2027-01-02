// src/lib/rapportMois.js
// Rapport du mois de Bob, « Ce qui a changé » (page /rapport, inclus dans Premium) : du dernier jour du mois d'avant au dernier jour du
// mois. Tout est calculé par l'app avec ses règles : score santé (lawnScore.js), actions notées, diagnostics photo
// (suiviDiagnostic.js), travaux du mois qui vient et leurs dates (planAnnuel.js). Aucune règle propre à ce fichier, aucun texte
// écrit par une IA.
import { calcLawnScore } from "./lawnScore";
import { TYPES_ACTIONS } from "./bilanSaison";
import { ACTIONS_PLAN, moisCalendrier, zoneClimatique } from "./planEntretien";
import { calcArrosage } from "./lawn";
import { phaseRequise } from "./actionsDuJour";
import { debutDePhase } from "./useParcours";
import { planAnnuel } from "./planAnnuel";
import { motsDuProbleme, travauxDetectes } from "./diagnosticPhoto";
import { comparerProblemes } from "./suiviDiagnostic";
import { jourMois, nomMois, t, tn } from "./langue";

const JOUR = 86400000;
export const JOURS_PHOTO = 90; // photos supprimées ensuite (RETENTION_DAYS de api/photoRetention.cjs)
const MAX_RAPPORTS = 12, MAX_PRIORITES = 3;

const finDeMois = (d) => new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59);
const dateDe = (action) => { const [j, m, an] = String(action.date || "").split("/").map(Number); return new Date(an, m - 1, j); };
const correspond = (action, mots) => mots.some(mot => String(action.action || "").toLowerCase().includes(mot));

// 1er jour du mois du rapport : le dernier mois entier, ou un mois plus ancien
export const moisDuRapport = (now = new Date(), recul = 0) => new Date(now.getFullYear(), now.getMonth() - 1 - recul, 1);

// Rapports à lire : un par mois entier depuis celui de l'inscription, 12 au plus ; 0 le premier mois
export function nombreDeRapports(creation, now = new Date()) {
  const c = new Date(creation || 0);
  return Math.max(0, Math.min(MAX_RAPPORTS, (now.getFullYear() - c.getFullYear()) * 12 + now.getMonth() - c.getMonth()));
}

// Dernier rapport déjà ouvert sur cet appareil (carte de l'accueil) ; noter : le garder comme lu
export function rapportLu(noter) {
  const d = moisDuRapport(), cle = `${d.getFullYear()}-${d.getMonth() + 1}`;
  try {
    if (noter) localStorage.setItem("mg360_rapport_lu", cle);
    return localStorage.getItem("mg360_rapport_lu") === cle;
  } catch { return false; } // navigation privée
}

// debut : 1er jour du mois ; actions : toutes celles de l'année écoulée (table histories) ; diagnostics : du plus récent au plus ancien
export function calculerRapport({ debut, creation, profile, weather, actions = [], diagnostics = [], parcours, now = new Date() }) {
  const fin = finDeMois(debut), veille = new Date(debut - 1000), inscription = new Date(creation || 0);
  const depart = inscription > veille ? inscription : veille; // compte créé pendant le mois : depuis son inscription
  const notees = actions.map(a => ({ ...a, le: dateDe(a) })).filter(a => !isNaN(a.le));
  const photos = diagnostics.filter(d => typeof d.analysis?.score_visuel === "number").map(d => ({ ...d, le: new Date(d.date) }));

  // Score à une date, avec ce qui était noté ce jour-là ; sans la météo du jour, pour ne comparer que ce qui dépend du jardin
  const saison = { premiere_tonte: weather?.premiere_tonte };
  const scoreAu = (ref, faites) => calcLawnScore({ profile, weather: saison, month: ref.getMonth() + 1, ref: ref.getTime(),
    history: faites.filter(a => a.le <= ref), diagnostics: photos.filter(d => d.le <= Math.min(ref, fin)) });
  const avant = scoreAu(depart, notees), apres = scoreAu(fin, notees);

  // Actions du mois, et ce que chaque type apporte au score : l'écart avec un mois où il manquerait
  const duMois = notees.filter(a => a.le >= debut && a.le <= fin);
  const sans = (retirees) => scoreAu(fin, notees.filter(a => !retirees.includes(a))).score;
  const typeDe = (a) => TYPES_ACTIONS.find(({ motif }) => motif.test(String(a.action || "").toLowerCase()));
  const lignes = TYPES_ACTIONS.map(type => ({ ...type, faites: duMois.filter(a => typeDe(a) === type) })).filter(l => l.faites.length)
    .map(({ faites, ...type }) => ({ ...type, n: faites.length, points: apres.score - sans(faites) }));

  // Dernière photo du mois, comparée à la précédente
  const [derniere, precedente] = photos.filter(d => d.le <= fin);
  const photo = derniere?.le >= debut ? { derniere, precedente, ...(precedente && { ecart: derniere.analysis.score_visuel - precedente.analysis.score_visuel,
    ...comparerProblemes(precedente.analysis.problemes || [], derniere.analysis.problemes || []) }) } : null;

  const rapport = {
    debut, fin, depart, inscrit: depart !== veille,
    score: { avant, apres, ecart: apres.score - avant.score, sansActions: duMois.length ? sans(duMois) : null },
    actions: { total: duMois.length, lignes }, photo,
    // Travaux du mois qui vient : dans le dernier rapport seulement, un mois passé n'a plus rien à prévoir
    priorites: debut.getTime() === moisDuRapport(now).getTime() ? priorites({ profile, weather, notees, photos, parcours, fin, scoreAu }) : [],
  };
  return { ...rapport, mot: motDeBob(rapport) };
}

// Le mot de Bob : une phrase choisie d'après l'écart du score, ce qui l'a fait bouger et le repos d'hiver
function motDeBob({ debut, score: { avant, apres, ecart, sansActions }, actions, inscrit }) {
  const n = Math.abs(ecart), vars = { mois: nomMois(debut.getMonth() + 1) };
  if (apres.repos) return apres.hasDiag ? t("En {mois}, ton gazon dort : seule ta dernière photo fait bouger son score.", vars)
    : t("En {mois}, ton gazon dort : il ne pousse plus et ne te demande rien. C'est le moment de préparer la reprise.", vars);
  if (inscrit) return t("Bienvenue ! Voici le point de départ de ta pelouse : le mois prochain, je te dirai ce qui a changé.");
  if (ecart >= 5) return apres.score > sansActions && actions.total
    ? tn("Belle progression en {mois} : +{n} point, grâce à tes gestes. Continue comme ça !", "Belle progression en {mois} : +{n} points, grâce à tes gestes. Continue comme ça !", n, vars)
    : tn("Ton score a gagné {n} point en {mois}. Note tes gestes dans « Aujourd'hui » : tu verras ce que chacun t'apporte.",
      "Ton score a gagné {n} points en {mois}. Note tes gestes dans « Aujourd'hui » : tu verras ce que chacun t'apporte.", n, vars);
  if (ecart > -5 && apres.score >= 70) return t("Ta pelouse tient bon : son score n'a presque pas bougé en {mois}.", vars);
  if (ecart > -5) return actions.total ? t("Ton score n'a presque pas bougé en {mois}, et il te reste de la marge. Pour le faire monter, suis tes actions dans « Aujourd'hui ».", vars)
    : t("Aucune action notée en {mois} : ton score est à {n}/100. Si tu as travaillé au jardin, note tes gestes le jour même dans « Aujourd'hui » : ils comptent.", { ...vars, n: apres.score });
  if (apres.diagInfluence - avant.diagInfluence <= -5) return tn("Ton score a perdu {n} point en {mois} : ta dernière photo montre une pelouse à soigner.",
    "Ton score a perdu {n} points en {mois} : ta dernière photo montre une pelouse à soigner.", n, vars);
  return actions.total ? tn("Ton score a perdu {n} point en {mois} : la saison demandait plus que ce qui a été noté.",
      "Ton score a perdu {n} points en {mois} : la saison demandait plus que ce qui a été noté.", n, vars)
    : tn("Ton score a perdu {n} point en {mois}, et aucune action n'est notée. Si tu as travaillé au jardin, note tes gestes le jour même dans « Aujourd'hui » : ils comptent.",
      "Ton score a perdu {n} points en {mois}, et aucune action n'est notée. Si tu as travaillé au jardin, note tes gestes le jour même dans « Aujourd'hui » : ils comptent.", n, vars);
}

// ── Les 3 priorités du mois qui vient ───────────────────────────────────────
// Parmi les travaux de ce mois au plan annuel : d'abord ceux qu'appelle la dernière photo, puis ceux dont le score dépend le plus, puis
// ceux dont la période se termine le plus tôt. Un travail fait depuis trop peu de temps, ou déconseillé sur un jeune semis, attend sa date.
// Mois calme : complétées par les prochains travaux de la saison, à préparer.
function priorites({ profile, weather, notees, photos, parcours, fin, scoreAu }) {
  const connues = notees.filter(a => a.le <= fin), zone = zoneClimatique(profile), debut = new Date(fin.getFullYear(), fin.getMonth() + 1, 1);
  const semis = parcours?.statut === "actif" && parcours.date_semis ? new Date(parcours.date_semis) : null;
  const jeune = semis && debut - semis + JOUR / 2 < debutDePhase(5) * JOUR; // jusqu'à la consolidation, le parcours guide aussi l'arrosage

  // Problèmes de la dernière photo qui appellent ce travail
  const vue = photos.find(d => d.le <= fin && fin - d.le < JOURS_PHOTO * JOUR);
  const vusPour = (id) => (vue?.analysis.problemes || []).filter(p => {
    const travaux = travauxDetectes([p]);
    return id === "regarnissage" ? travaux.includes("regarnissage")
      : id === "scarification" ? travaux.includes("scarification")
      : id === "antimousse" && /mousse/i.test(motsDuProbleme(p));
  }).map(p => p.nom);

  const derniere = (mots) => Math.max(...connues.filter(a => correspond(a, mots)).map(a => a.le.getTime()), -Infinity);
  // Date à partir de laquelle une action est possible : intervalle, 30 jours entre deux gestes qui s'excluent, jeune semis
  const possibleDes = (a, mois) => Math.max(revient(a, mois, profile) ? -Infinity : derniere(a.keywords) + a.getInterval(mois, profile) * JOUR,
    ...a.exclusive.map(id => derniere(ACTIONS_PLAN.find(x => x.id === id).keywords) + (a.exclusiveDelai + 1) * JOUR),
    semis && phaseRequise(a.id) ? semis.getTime() + debutDePhase(phaseRequise(a.id)) * JOUR : -Infinity);
  // Écartés comme dans « Aujourd'hui » : arrosage que le jardinier ne fait pas ou dont le gazon n'a pas besoin, engrais d'été à l'ombre,
  // anti-mousse que ni le sol, ni l'ombre, ni le score n'appellent. Regarnissage et anti-mousse aussi quand la dernière photo ne montre ni
  // zone clairsemée, ni mousse (sauf un parcours de regarnissage déjà prêt)
  const attend = parcours?.statut === "en_attente_fenetre", absent = (id) => vue && !vusPour(id).length;
  const ecartee = (a, mois) => (a.id === "arrosage" && (jeune || ["aucun", "rarement"].includes(profile?.arrosage) || calcArrosage(mois, profile, {}).skip))
    || (a.id.startsWith("engrais") && a.getBlocked({}, profile, zone).blocked)
    || (a.id === "antimousse" && (absent(a.id) || !a.conditionActive(profile, scoreAu(fin, connues).score, {}, zone, vusPour(a.id).length > 0)))
    || (a.id === "regarnissage" && (semis || (absent(a.id) && !attend)));

  // Travaux d'un mois (son 1er jour), du plus au moins important ; aVenir : un des mois suivants, dans l'ordre des dates
  const travauxDe = (debut, aVenir) => {
    const cloture = finDeMois(debut), mois = debut.getMonth() + 1;
    // Points de score qui dépendent du travail : à la fin du mois, avec lui ou avec une autre action
    const autre = { action: "", le: debut, date: cloture.toLocaleDateString("fr-FR") }, temoin = scoreAu(cloture, [...connues, autre]).score;
    const pointsDe = (a) => scoreAu(cloture, [...connues, { ...autre, action: a.label }]).score - temoin;
    // Chaulage : seulement après un test de pH, que l'app ne connaît pas
    const travaux = planAnnuel(profile, debut.getFullYear(), { weather, history: connues }).mois[mois - 1].items.filter(i => !["repos", "chaulage"].includes(i.id));
    const verticut = moisCalendrier("verticut", zone, profile); // absent du plan annuel, mais compté dans le score
    if (verticut.includes(mois) && !travaux.some(i => i.id === "scarification")) {
      travaux.push({ id: "verticut", icone: "🔧", titre: t("Verticut"), au: new Date(debut.getFullYear(), Math.max(...verticut), 0),
        detail: t("Un passage léger, par temps sec et doux : il retire une partie du feutre et ouvre le passage de l'eau vers le sol. Jamais en même temps qu'une aération.") });
    }
    return travaux.map((i, rang) => {
      const actions = ACTIONS_PLAN.filter(a => i.id === "scarification_ou_aeration" ? ["aeration", "scarification"].includes(a.id) : a.id === i.id);
      const permises = actions.filter(a => !ecartee(a, mois) && possibleDes(a, mois) <= Math.min(cloture, i.au || cloture));
      if (actions.length && !permises.length) return null;
      const des = Math.max(actions.length ? Math.min(...permises.map(a => possibleDes(a, mois))) : 0, i.du || 0);
      return { ...i, actions, rang, mois, vus: [...new Set(actions.flatMap(a => vusPour(a.id)))], points: Math.max(0, ...permises.map(pointsDe)),
        attendu: i.id === "regarnissage" && attend, // sa fenêtre de semis s'ouvre
        quand: aVenir ? quand({ vers: i.vers, du: new Date(Math.max(des, debut)), au: i.au })
          : quand({ vers: i.vers, du: des > debut ? new Date(des) : null, au: i.au < new Date(debut.getFullYear(), mois + 1, 1) ? i.au : null }),
        fin: i.au || i.vers || cloture };
    }).filter(Boolean).sort((a, b) => b.attendu - a.attendu || (b.vus.length > 0) - (a.vus.length > 0) || (!aVenir && b.points - a.points) || a.fin - b.fin || a.rang - b.rang);
  };

  const choisies = [];
  const choisir = (travaux) => travaux.forEach(i => {
    if (choisies.length < MAX_PRIORITES && !choisies.some(c => c.actions.some(a => a.exclusive.some(id => i.actions.some(x => x.id === id))))) choisies.push(i);
  });
  if (jeune) choisir([{ id: "parcours", icone: "🌱", titre: t("Ton semis en cours"), actions: [],
    detail: t("Il passe avant tout le reste : suis ses étapes et ses arrosages jour par jour. Engrais, désherbage et scarification attendent qu'il soit installé.") }]);
  const duMois = travauxDe(debut), connus = new Set(["arrosage", "desherbage", ...duMois.map(i => i.id)]);
  choisir(duMois);
  for (let k = 1; k <= 4 && choisies.length < MAX_PRIORITES; k++) {
    const suivants = travauxDe(new Date(debut.getFullYear(), debut.getMonth() + k, 1), true).filter(i => !connus.has(i.id));
    suivants.forEach(i => connus.add(i.id));
    choisir(suivants.map(i => ({ ...i, points: 0, plusTard: true })));
  }

  // Déjà fait depuis le début du mois
  const cloture = finDeMois(debut), depuis = notees.filter(a => a.le > fin && a.le <= cloture), mois = debut.getMonth() + 1;
  return choisies.map(({ actions, id, icone, titre, detail, mois: sonMois, quand, points, plusTard, vus = [] }) => {
    const faites = depuis.filter(a => actions.some(x => correspond(a, x.keywords)));
    return { id, icone, titre, detail, mois: sonMois, quand, points, plusTard, photo: vus.length ? { date: vue.le, problemes: vus } : null,
      fait: faites.length ? { n: faites.length, le: faites[0].le, revient: actions.some(a => revient(a, mois, profile)) } : null };
  });
}

// Moins de 30 jours entre deux fois : un geste qui revient (tonte, arrosage, désherbage)
const revient = (action, mois, profile) => action.getInterval(mois, profile) < 30;
const quand = ({ vers, du, au }) => vers ? t("vers le {date}", { date: jourMois(vers, "short") })
  : du?.getDate() === 1 && au && au.getTime() === new Date(du.getFullYear(), du.getMonth() + 1, 0).getTime() ? t("en {mois}", { mois: nomMois(du.getMonth() + 1) })
  : du && au ? t("du {debut} au {fin}", { debut: jourMois(du, "short"), fin: jourMois(au, "short") })
  : du ? t("à partir du {date}", { date: jourMois(du, "short") })
  : au ? t("jusqu'au {date}", { date: jourMois(au, "short") }) : null;
