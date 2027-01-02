// ─── LAWN HEALTH SCORE ENGINE v5 ─────────────────────────────────────────────
// REFACTOR juin 2026 : suppression de la lecture localStorage des diagnostics.
// Les diagnostics sont désormais passés en paramètre depuis le hook useDiagnostics
// qui les charge depuis Supabase (source de vérité unique multi-device).
// ─────────────────────────────────────────────────────────────────────────────
import { ACTIONS_PLAN, zoneClimatique, moisCalendrier, enSaison, joursEntreTontes, avantPremiereTonte, avantScarification } from "./planEntretien";
import { pluieSuffit, typesGazon } from "./lawn";
import { libelleEtat } from "./diagnosticPhoto";
import { localeActive, t } from "./langue";

const DIAG_MAX_AGE = 7;

// ── Équipement déclaré (profil) — ne pas pénaliser ce que le matériel gère ────
const hasRobotTondeuse = (p) =>
  Array.isArray(p?.tondeuse) && p.tondeuse.includes("robot");
const hasArrosageAuto = (p) =>
  p?.arrosage === "automatique" ||
  (Array.isArray(p?.materiel) && p.materiel.includes("arroseur"));

// ref = date de référence (maintenant par défaut ; une date passée pour la courbe d'évolution du score)
function daysSince(dateStr, ref = Date.now()) {
  const parts = dateStr?.split('/');
  if (!parts || parts.length !== 3) return 999;
  const date = new Date(parts[2], parts[1]-1, parts[0]);
  return Math.floor((ref - date.getTime()) / (1000 * 60 * 60 * 24));
}

function daysSinceISO(isoStr, ref = Date.now()) {
  if (!isoStr) return 999;
  return Math.floor((ref - new Date(isoStr).getTime()) / (1000 * 60 * 60 * 24));
}

// Valeur sentinelle : action JAMAIS réalisée (aucun historique).
// Utilisée pour le calcul (pénalise le score comme "très en retard") ET
// détectée à l'affichage pour montrer "Aucun ... enregistré" au lieu de "999j".
const JAMAIS = 999;

function lastAction(history, keyword, ref) {
  const found = history?.filter(h => h.action?.toLowerCase().includes(keyword.toLowerCase()));
  if (!found?.length) return JAMAIS;
  return Math.min(...found.map(h => daysSince(h.date, ref)));
}

// ── Récupère le diagnostic récent valide depuis le tableau fourni ──────────
// `diagnostics` est attendu trié par date décroissante (le plus récent en [0])
// Format attendu : [{ date: ISO string, analysis: { score_visuel, emoji, etat_general, problemes } }, ...]
function pickLastDiagnostic(diagnostics, ref) {
  if (!Array.isArray(diagnostics) || diagnostics.length === 0) return null;
  const last = diagnostics[0];
  if (!last?.date) return null;
  if (daysSinceISO(last.date, ref) > DIAG_MAX_AGE) return null;
  return last;
}

// ── REPOS D'HIVER (décision de Jordan du 1/12/2026) ─────────────────────────
// Quand aucune action n'est au calendrier de la zone (décembre, janvier, et février dans les zones froides), plus rien
// n'est « en retard » : sans ce gel, le score bondissait le 1er décembre. Il reste donc celui du dernier jour de la
// saison d'entretien (30/11), calculé sans la météo du jour ; un diagnostic photo récent l'ajuste comme le reste de
// l'année. Renvoie le mois et la date de ce dernier jour, ou null hors repos.
function finDeSaison({ weather, profile, history, ref, zone }) {
  const jour = new Date(ref);
  if (ACTIONS_PLAN.some(a => enSaison(a.id, zone, profile, weather, history, jour))) return null;
  const auCalendrier = (m) => ACTIONS_PLAN.some(a => moisCalendrier(a.id, zone, profile).includes(m));
  for (let i = 1; i <= 12; i++) {
    const fin = new Date(jour.getFullYear(), jour.getMonth() - i + 1, 0, 23, 59, 59);
    if (auCalendrier(fin.getMonth() + 1)) return { month: fin.getMonth() + 1, ref: fin.getTime() };
  }
  return null;
}

// Entretien, météo, nutriments et sol, avant le diagnostic photo
function scoreSaison({ weather, profile, history, month, ref, zone }) {
  // Actions jugées seulement pendant leurs mois (même calendrier que « Aujourd'hui »)
  const deSaison  = (...ids) => ids.some(id => enSaison(id, zone, profile, weather, history, new Date(ref)));
  const issues    = [];
  const strengths = [];
  // Gazon synthétique supprimé de l'app — aucune branche spéciale nécessaire

  let deductEntretien  = 0;
  let deductNutriments = 0;
  let deductMeteo      = 0;
  let deductSol        = 0;

  // ── 1. TONTE — rythme d'« Aujourd'hui », selon le gazon et la saison ──
  // Robot tondeuse déclaré → tonte gérée automatiquement : on ne pénalise pas.
  // Avant la date de la 1re tonte, rien à juger non plus, même si une tonte plus précoce a été notée.
  if (!deSaison("tonte") || avantPremiereTonte(weather, profile, null, new Date(ref))) {
    // hors saison de tonte
  } else if (!hasRobotTondeuse(profile)) {
    // Novembre : une seule tonte, la dernière de l'année (base, « Règles complémentaires » n° 26)
    const tonteFreq     = month === 11 ? 30 : joursEntreTontes(profile, month);
    const derniereTonte = lastAction(history, "tonte", ref);
    if (derniereTonte > tonteFreq * 3)      { deductEntretien += 25; issues.push({ icon:"✂️", label: derniereTonte >= JAMAIS ? t("Aucune tonte enregistrée") : t("Tonte abandonnée depuis {n}j", { n: derniereTonte }), impact:-25 }); }
    else if (derniereTonte > tonteFreq * 2) { deductEntretien += 18; issues.push({ icon:"✂️", label: derniereTonte >= JAMAIS ? t("Aucune tonte enregistrée") : t("Tonte très en retard ({n}j)", { n: derniereTonte }), impact:-18 }); }
    else if (derniereTonte > tonteFreq + 2) { deductEntretien += 10; issues.push({ icon:"✂️", label:t("Tonte en retard"), impact:-10 }); }
    else if (derniereTonte <= tonteFreq)    { strengths.push({ icon:"✂️", label:t("Tonte régulière ✓") }); }
  } else {
    strengths.push({ icon:"🤖", label:t("Tonte gérée par robot ✓") });
  }

  // ── 2. ENGRAIS — base : 90 j minimum entre deux engrais (1 par saison, 4 au plus par an) ; gazon rustique : 2 par an au plus ──
  if (deSaison("engrais_starter", "engrais_ete", "engrais_automne", "engrais_hiver")) {
    const dernierEngrais = lastAction(history, "engrais", ref);
    const rythme = typesGazon(profile).includes("rustique") ? 180 : 90;
    if (dernierEngrais > rythme + 60) { deductNutriments += 15; issues.push({ icon:"🌱", label: dernierEngrais >= JAMAIS ? t("Aucun engrais enregistré") : t("Aucun engrais depuis {n}j", { n: dernierEngrais }), impact:-15 }); }
    else if (dernierEngrais > rythme) { deductNutriments += 8; issues.push({ icon:"🌱", label:t("Engrais de saison à prévoir"), impact:-8 }); }
    else                              { strengths.push({ icon:"🌱", label:t("Fertilisation à jour ✓") }); }
  }

  // ── 3. AÉRATION — KB v4 : délai min 90j ─────────────────────────────────
  if (deSaison("aeration")) {
    const derniereAeration = lastAction(history, "aération", ref);
    if (derniereAeration > 90)      { deductEntretien += 10; issues.push({ icon:"🌀", label:t("Aération recommandée — sol compacté"), impact:-10 }); }
    else if (derniereAeration > 60) { deductEntretien += 5;  issues.push({ icon:"🌀", label:t("Aération à prévoir"), impact:-5 }); }
    else                            { strengths.push({ icon:"🌀", label:t("Aération effectuée ✓") }); }
  }

  // ── 4. VERTICUT — KB v4, pas avant les 2 semaines qui suivent la 1re tonte ─
  if (deSaison("verticut") && !avantScarification(weather, profile, history, new Date(ref))) {
    const dernierVerticut = lastAction(history, "verticut", ref);
    if (dernierVerticut > 120)      { deductEntretien += 7; issues.push({ icon:"🔧", label:t("Verticut recommandé ce mois"), impact:-7 }); }
    else if (dernierVerticut > 90)  { deductEntretien += 3; issues.push({ icon:"🔧", label:t("Verticut à prévoir"), impact:-3 }); }
    else                            { strengths.push({ icon:"🔧", label:t("Verticut effectué ✓") }); }
  }

  // ── 5. ARROSAGE ──────────────────────────────────────────────────────────
  // Ne pas pénaliser si l'utilisateur a déclaré ne pas arroser (choix assumé)
  // ni s'il a un arrosage automatique/programmateur (géré par le matériel), ni un gazon rustique quand la pluie suffit.
  const pluieAssez = pluieSuffit(profile, weather);
  if (deSaison("arrosage") && !pluieAssez) {
    const skipArrosage = profile?.arrosage === "aucun" || profile?.arrosage === "rarement" || hasArrosageAuto(profile);
    if (!skipArrosage) {
      const dernierArrosage = lastAction(history, "arrosage", ref);
      if (dernierArrosage > 10 && (!weather || weather.precip < 5))      { deductEntretien += 12; issues.push({ icon:"💧", label:t("Arrosage insuffisant"), impact:-12 }); }
      else if (dernierArrosage > 5 && (!weather || weather.precip < 3))  { deductEntretien += 5;  issues.push({ icon:"💧", label:t("Arrosage en retard"), impact:-5 }); }
      else if (dernierArrosage <= 3)                                      { strengths.push({ icon:"💧", label:t("Arrosage régulier ✓") }); }
    }
  }

  // ── 6. MÉTÉO ─────────────────────────────────────────────────────────────
  if (weather) {
    if (weather.temp_max >= 35)      { deductMeteo += 15; issues.push({ icon:"🔥", label:t("Canicule {temp}°C", { temp: weather.temp_max }), impact:-15 }); }
    else if (weather.temp_max >= 30) { deductMeteo += 8;  issues.push({ icon:"☀️", label:t("Forte chaleur {temp}°C", { temp: weather.temp_max }), impact:-8 }); }
    else if (weather.temp_max >= 26) { deductMeteo += 3;  issues.push({ icon:"☀️", label:t("Chaleur modérée"), impact:-3 }); }
    if (weather.temp_min <= -2)      { deductMeteo += 12; issues.push({ icon:"❄️", label:t("Gel — stress racinaire sévère"), impact:-12 }); }
    else if (weather.temp_min <= 2)  { deductMeteo += 6;  issues.push({ icon:"🌡️", label:t("Risque de gel"), impact:-6 }); }
    if (weather.precip < 1 && weather.temp_max > 20 && lastAction(history, "arrosage", ref) > 4 && !hasArrosageAuto(profile) && !pluieAssez) { deductMeteo += 10; issues.push({ icon:"🌵", label:t("Sécheresse sans arrosage"), impact:-10 }); }
    if (weather.humidity > 80 && weather.temp_max > 18)      { deductMeteo += 10; issues.push({ icon:"🦠", label:t("Conditions fongiques critiques"), impact:-10 }); }
    else if (weather.humidity > 70 && weather.temp_max > 15) { deductMeteo += 5;  issues.push({ icon:"🦠", label:t("Risque fongique modéré"), impact:-5 }); }
    if (lastAction(history, "fongicide", ref) <= 14) strengths.push({ icon:"💊", label:t("Traitement fongicide récent ✓") });
  }

  // ── 7. SOL ───────────────────────────────────────────────────────────────
  // Sol argileux ou compacté : l'aération n'est reprochée que pendant ses mois (mars-avril, septembre-octobre)
  if (profile?.sol) {
    if (profile.sol === "argileux" && deSaison("aeration")) {
      if (lastAction(history, "aération", ref) > 60) { deductSol += 8;  issues.push({ icon:"🏔️", label:t("Sol argileux — compaction sans aération récente"), impact:-8 }); }
      else strengths.push({ icon:"🌀", label:t("Aération récente — compaction compensée ✓") });
    }
    if (profile.sol === "compacte" && deSaison("aeration")) {
      if (lastAction(history, "aération", ref) > 45) { deductSol += 10; issues.push({ icon:"🧱", label:t("Sol compacté — aération urgente"), impact:-10 }); }
      else strengths.push({ icon:"🌀", label:t("Aération récente sur sol compacté ✓") });
    }
    if (profile.sol === "sableux" && weather?.temp_max > 22) { deductSol += 5; issues.push({ icon:"🏖️", label:t("Sol sableux — sèche rapidement par chaleur"), impact:-5 }); }
    if (profile.sol === "calcaire")                          { deductSol += 4; issues.push({ icon:"🪨", label:t("Sol calcaire — surveiller pH et carence Fe"), impact:-4 }); }
  }

  // ── 8. ACTIVITÉ GÉNÉRALE ─────────────────────────────────────────────────
  const actions30j = (Array.isArray(history) ? history : []).filter(h => daysSince(h.date, ref) <= 30).length;
  const actions14j = (Array.isArray(history) ? history : []).filter(h => daysSince(h.date, ref) <= 14).length;
  const actions7j  = (Array.isArray(history) ? history : []).filter(h => daysSince(h.date, ref) <= 7).length;
  if (!deSaison(...ACTIONS_PLAN.map(a => a.id))) {
    // cœur de l'hiver : aucune action au calendrier, rien à reprocher
  } else if (actions30j === 0)     { deductEntretien += 12; issues.push({ icon:"📋", label:t("Aucune intervention ce mois"), impact:-12 }); }
  else if (actions14j === 0){ deductEntretien += 6;  issues.push({ icon:"📋", label:t("Aucune intervention ces 14 derniers jours"), impact:-6 }); }
  else if (actions7j >= 3)  strengths.push({ icon:"✅", label:t("Entretien très régulier cette semaine ✓") });
  else if (actions14j >= 3) strengths.push({ icon:"✅", label:t("Entretien régulier ✓") });

  // ── SOUS-SCORES (0-100) ───────────────────────────────────────────────────
  const composantes = {
    entretien:   Math.max(0, Math.round(100 - (deductEntretien  / 54) * 100)),
    nutriments:  Math.max(0, Math.round(100 - (deductNutriments / 15) * 100)),
    hydratation: Math.max(0, Math.round(100 - (deductMeteo      / 50) * 100)),
    sol:         Math.max(0, Math.round(100 - (deductSol        / 12) * 100)),
  };

  // ── SCORE GLOBAL = MOYENNE PONDÉRÉE 40/30/20/10 ──────────────────────────
  let score = Math.round(
    composantes.entretien   * 0.40 +
    composantes.hydratation * 0.30 +
    composantes.nutriments  * 0.20 +
    composantes.sol         * 0.10
  );

  // ── PLAFOND PROFIL INCOMPLET ──────────────────────────────────────────────
  // Supporte les deux formats : profile.pelouse (string) et profile.gazons[] (multi-select)
  const hasPelouse = profile?.pelouse || (Array.isArray(profile?.gazons) && profile.gazons.length > 0);
  const profilComplet = hasPelouse && profile?.sol && profile?.surface && profile?.ville;
  if (!profilComplet && score > 80) score = 80;
  return { score, composantes, issues, strengths };
}

export function calcLawnScore({ weather, profile, history = [], month, diagnostics = [], ref = Date.now() }) {
  const zone = zoneClimatique(profile);
  const gel  = finDeSaison({ weather, profile, history, ref, zone });
  const base = gel
    ? scoreSaison({ weather: null, profile, month: gel.month, ref: gel.ref, zone,
        history: (Array.isArray(history) ? history : []).filter(h => daysSince(h.date, gel.ref) >= 0) })
    : scoreSaison({ weather, profile, history, month, ref, zone });
  let score = base.score;
  const { composantes, strengths } = base;
  const issues = gel ? [] : base.issues; // en repos d'hiver, rien à corriger avant la reprise

  // ── DIAGNOSTIC PHOTO ─────────────────────────────────────────────────────
  // Source de vérité : tableau `diagnostics` fourni par le caller (depuis Supabase via useDiagnostics)
  const lastDiag    = pickLastDiagnostic(diagnostics, ref);
  let diagScore     = null;
  let diagEmoji     = null;
  let diagAge       = null;
  let diagInfluence = 0;
  const SCORE_MAX_SANS_DIAG = 88;
  const scoreAvantDiag = Math.max(0, Math.min(100, score));

  if (lastDiag?.analysis?.score_visuel !== undefined) {
    const scoreVisuel  = lastDiag.analysis.score_visuel;
    diagAge            = daysSinceISO(lastDiag.date, ref);
    diagEmoji          = lastDiag.analysis.emoji;
    const poids        = Math.max(0, 1 - diagAge / DIAG_MAX_AGE);
    const scoreCombine = Math.round(scoreAvantDiag * (1 - 0.3 * poids) + scoreVisuel * 0.3 * poids);
    const deltaClamped = Math.max(-20, Math.min(10, scoreCombine - scoreAvantDiag));
    diagScore     = scoreVisuel;
    diagInfluence = deltaClamped;
    score         = scoreAvantDiag + deltaClamped;
    lastDiag.analysis.problemes?.filter(p => p.severite === "elevee" || p.severite === "critique").slice(0, 2)
      .forEach(p => issues.push({ icon:"🔬", label:t("[Photo] {nom}", { nom: p.nom }), impact: p.impact_score || -5 }));
    if (scoreVisuel >= 70) strengths.push({ icon:"📸", label:t("Diagnostic photo : {etat} ✓", { etat: libelleEtat(lastDiag.analysis.etat_general) }) });
  } else {
    if (score > SCORE_MAX_SANS_DIAG) score = SCORE_MAX_SANS_DIAG;
    issues.push({ icon:"📸", label:t("Diagnostic photo recommandé (+12 pts possibles)"), impact:0 });
  }

  // ── SCORE FINAL ───────────────────────────────────────────────────────────
  const finalScore = Math.max(0, Math.min(100, Math.round(score)));
  const potential  = gel ? Math.min(100, finalScore + 10) : Math.min(100, finalScore + 10 + Math.min(20,
    issues.filter(i => i.impact < 0).reduce((a, i) => a + Math.abs(i.impact), 0) / 2
  ));

  let labelText, color;
  if (finalScore >= 85)      { labelText = t("Excellent 🏆"); color = "#43a047"; }
  else if (finalScore >= 70) { labelText = t("Bon");          color = "#7cb342"; }
  else if (finalScore >= 55) { labelText = t("Moyen");        color = "#f9a825"; }
  else if (finalScore >= 40) { labelText = t("Faible");       color = "#ef6c00"; }
  else                       { labelText = t("Critique");     color = "#c62828"; }

  return {
    score: finalScore,
    potential: Math.round(potential),
    label: labelText,
    color,
    issues: issues.filter(i => i.impact < 0).slice(0, 6),
    strengths: strengths.slice(0, 4),
    composantes,
    diagScore,
    diagEmoji,
    diagAge,
    diagInfluence,
    hasDiag: lastDiag !== null,
    // Repos d'hiver : date du score figé (« 30/11 »), sinon null
    repos: gel ? new Date(gel.ref).toLocaleDateString(localeActive(), { day: "2-digit", month: "2-digit" }) : null,
  };
}
