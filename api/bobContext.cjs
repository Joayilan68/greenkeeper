// api/bobContext.cjs
// Dossier de l'utilisateur lu par Bob avant de répondre (api/ai-assistant.js), construit côté serveur :
// profil (dont son expérience au jardin), zone climatique et calendrier du mois, hauteurs de tonte et arrosage selon le sol
// (base de connaissances), équipement et dépenses gazon de l'année, dernières actions, dernier diagnostic photo, parcours
// en cours, météo des 5 jours (température du sol et évaporation pour Premium). Texte compact pour limiter les jetons.

const { datesJardin, currentPhase, zoneDuJardin, nomDeZone, zoneMeteo, PAYS_COUVERTS, paysCouvert, enFrance, ZONES } = require("./parcoursEngine.cjs");
const { pays: PAYS, altitude: { max: ALTITUDE_MAX } } = require("../src/lib/zonesClimat.json");
// Mois de chaque action dans le calendrier unique, avec les exceptions par pays, zone, sol et gazon (comme les notifications)
const { moisCalendrier, periodeStarter, permisDansLePays, typesGazon } = require("./notificationEngine.cjs");
const REGLES_GAZON = require("../src/lib/reglesGazon.json");
const TONTE_GAZON = require("../src/lib/tonteGazon.json");
const HAUTEURS_AUTOMOWER = require("../src/lib/automowerHauteurs.json");
// Expérience au jardin (src/lib/experienceJardinier.json) : forme des réponses de Bob
const EXPERIENCE = require("../src/lib/experienceJardinier.json");

// Hauteur de coupe de l'Automower en cm (même conversion que src/lib/robot.js), ou null si le modèle est inconnu ou manuel
function cmAutomower(robot) {
  const modele = String(robot.modele || "").toUpperCase();
  if (robot.marque === "gardena" || typeof robot.hauteur !== "number" || new RegExp(HAUTEURS_AUTOMOWER.manuels).test(modele)) return null;
  const p = HAUTEURS_AUTOMOWER.modeles.find(m => new RegExp(m.motif).test(modele));
  return p ? Math.round((p.min + (p.max - p.min) * (robot.hauteur - 1) / 8) * 2) / 2 : null;
}
// Onglet « Arrosage Précis » (src/lib/arrosageSol.json, partagé avec le plan annuel) : volume, fréquence et heure selon le sol
const ARROSAGE = require("../src/lib/arrosageSol.json");
const { mesuresStation, etatRobot, etatArrosage, mesureSol, etatSol } = require("./equipements.cjs");
const { marques: ARROSAGES } = require("../src/lib/arrosages.json");
const { marques: BOXES } = require("../src/lib/boxes.json");
const CAPTEUR_SOL = require("../src/lib/capteurSol.json");

const DIAG_MAX_JOURS = 60; // un diagnostic plus ancien ne décrit plus l'état actuel
// Valeurs stockées sans accents → libellés lisibles
const LIBELLES = { elevee: "élevée", ensoleille: "ensoleillé", ombrage: "ombragé", electrique_batterie: "électrique sur batterie",
  electrique_filaire: "électrique filaire", thermique: "thermique", robot: "robot", naturel: "naturel", parfait: "parfait" };
// Base de connaissances Mongazon360 (docs/kb) — onglet « Fenêtres Semis par Zone » : note agronomique et
// contraintes de chaque zone ; onglet « Gazons Spécifiques » : bermuda déconseillé en Nord-Est
const CLIMATS = {
  nord_est:  "semi-continental : printemps tardif, automne court mais fiable ; contraintes : canicule juil.-août, gel dès novembre ; semis à privilégier en automne ; bermuda déconseillé",
  nord:      "été doux, refroidissement rapide en automne ; contraintes : chaleur juil.-août, gel précoce en novembre ; semis à privilégier en automne",
  ouest:     "océanique doux et humide : large fenêtre de semis, surveiller les maladies fongiques (excès d'humidité) ; contraintes : sécheresse possible en août, gel rare ; semis à privilégier en automne (fenêtre longue)",
  centre:    "tempéré : deux fenêtres de semis équilibrées ; contraintes : sécheresse juil.-août, gel déc.-janv. ; semis au printemps et à l'automne",
  sud_ouest: "sol qui se réchauffe tôt (printemps précoce), automne long et favorable ; contraintes : chaleur et sécheresse dès juin, hiver doux ; semis à privilégier en automne, jamais l'été",
  sud:       "méditerranéen : semer avant la chaleur ou en automne, jamais l'été (canicule = échec) ; contraintes : canicule mai→sept., hiver très doux ; semis à privilégier en automne (fenêtre très longue)",
  corse:     "méditerranéen insulaire : automne privilégié, arrosage indispensable au printemps ; contraintes : sécheresse marquée l'été, hiver doux",
  continental: "hivers plus froids et printemps plus tardif que dans le Nord-Est de la France (environ 10 jours), automne court mais fiable ; contraintes : canicule juil.-août, gel dès novembre ; semis à privilégier en automne (dès la mi-août) ; bermuda déconseillé",
  nord_allemagne: "été doux, printemps plus tardif que dans le Nord de la France (environ 10 jours), refroidissement rapide en automne ; contraintes : chaleur juil.-août, gel précoce en novembre ; semis à privilégier en automne (dès la mi-août)",
};
// Onglet « Tonte Précise » (src/lib/tonteGazon.json, partagé avec le plan de printemps) : hauteurs (cm)
// printemps / été / canicule / automne et minimum absolu, par type de gazon
const TONTE = Object.fromEntries(Object.entries(TONTE_GAZON.types).map(([type, t]) =>
  [type, `${t.printemps} / ${t.ete} / ${t.canicule} / ${t.automne}, jamais sous ${t.min}${t.note ? ` ; ${t.note}` : ""}`]));

// Plafond de chaque tranche de budget du profil (même règle que src/lib/depenses.js)
const PLAFONDS = { "0-50": 50, "50-150": 150, "150-300": 300, "300-600": 600 };
const euros = (n) => { const v = Math.round(n * 100) / 100; return `${Number.isInteger(v) ? v : v.toFixed(2).replace(".", ",")} €`; };
const lisible = (v) => Array.isArray(v) ? v.map(lisible).filter(Boolean).join(", ")
  : v ? (LIBELLES[v] || String(v).replace(/_/g, " ")) : "";

// Météo des 5 prochains jours dans son jardin, et date de la 1re tonte qu'elle ajuste (api/premiereTonte.cjs)
async function meteo(profile, premium) {
  const { lat, lon } = profile || {};
  if (typeof lat !== "number" || typeof lon !== "number") return null;
  try {
    const base = process.env.SELF_BASE_URL || "https://mongazon360.fr";
    const r = await fetch(`${base}/api/weather?lat=${lat}&lon=${lon}&zone=${zoneMeteo(profile)}&alt=${profile.alt ?? ""}${premium ? "&premium=true" : ""}`,
      { signal: AbortSignal.timeout(4000) });
    if (!r.ok) return null;
    const { daily: d = {}, recue_le: recueLe } = await r.json();
    const jours = (d.time || []).slice(0, 5).map((jour, i) => {
      const val = (k, n = 0) => typeof d[k]?.[i] === "number" ? Number(d[k][i].toFixed(n)) : null;
      const parts = [`${jour.slice(8, 10)}/${jour.slice(5, 7)}`, `${val("temperature_2m_min")}/${val("temperature_2m_max")}°C`,
        `pluie ${val("precipitation_sum", 1)} mm`, `vent ${val("windspeed_10m_max")} km/h`];
      if (premium && val("soil_temp", 1) !== null) parts.push(`sol ${val("soil_temp", 1)}°C`);
      if (premium && val("et0", 1) !== null) parts.push(`évaporation ${val("et0", 1)} mm`);
      return parts.join(", ");
    });
    return { jours, recueLe, premiereTonte: d.premiere_tonte };
  } catch { return null; }
}

async function buildBobContext(supabase, { userId, premium, clientProfile = {}, score, month }) {
  const today = new Date().toISOString().slice(0, 10);
  const [{ data: prof }, { data: hist }, { data: diags }, { data: parcours }] = await Promise.all([
    supabase.from("profiles").select("data").eq("user_id", userId).maybeSingle(),
    supabase.from("histories").select("action, date").eq("user_id", userId).order("created_at", { ascending: false }).limit(12),
    supabase.from("diagnostics").select("created_at, etat_general, score_visuel, confiance, problemes, actions_urgentes")
      .eq("user_id", userId).order("created_at", { ascending: false }).limit(1),
    supabase.from("parcours").select("type, statut, date_semis, date_prevue")
      .eq("user_id", userId).in("statut", ["actif", "en_attente_fenetre"]).limit(1),
  ]);
  const p = prof?.data || clientProfile || {};
  const m = await meteo(p, premium);
  const MOIS = ["", "janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  const l = [];

  l.push(`Date du jour : ${today.split("-").reverse().join("/")} (${MOIS[month] || ""})${score === null ? "" : ` · Score de santé du gazon dans l'app : ${score}/100`}`);
  l.push(`Gazon : ${lisible(p.pelouse) || "non renseigné"} · sol : ${lisible(p.sol) || "?"} · surface : ${p.surface ? p.surface + " m²" : "?"} · exposition : ${lisible(p.exposition) || "?"}`);
  l.push(enFrance(p) ? "Jardin en France : les pesticides de synthèse y sont interdits aux particuliers depuis 2019 (loi Labbé)."
    : `Pays de son jardin : ${new Intl.DisplayNames(["fr"], { type: "region" }).of(p.pays)}. Ne cite ni loi ni région française ; « Besoin d'un pro pour ces travaux ? » `
    + `et la ligue d'hiver (onglet « Quiz ») n'y existent pas.${permisDansLePays("antimousse", p) ? "" : " Contre la mousse, aucun produit : scarifier, aérer, laisser entrer la lumière, corriger un sol acide."}`);
  if (!paysCouvert(p)) {
    l.push("Mongazon360 ne couvre pas encore cet endroit : ni zone climatique, ni calendrier, ni score ; l'app y garde Bob, le diagnostic photo, "
      + "les guides et les alertes météo. Explique les gestes et leurs conditions (température du sol, hauteur, météo), sans donner ni date ni "
      + "mois, et dis-le simplement s'il demande quand agir.");
  } else if (typeof p.lat === "number" && typeof p.lon === "number") {
    const cle = zoneDuJardin(p);
    l.push(`Zone climatique ${nomDeZone(p)} : ${CLIMATS[cle]}`);
    l.push(calendrierDuMois(cle, p, month, today, m?.premiereTonte, hist));
    if (p.alt >= ALTITUDE_MAX) l.push(`Jardin à ${Math.round(p.alt)} m d'altitude : les dates de Mongazon360 ne sont pas faites pour la haute montagne, `
      + "où le printemps arrive plus tard. Dis-le dès que tu cites une date, et fie-toi au sol : 8 °C pour la reprise de la pousse, 10 °C pour semer.");
    else if (datesJardin(p).retard) l.push(`Jardin à ${Math.round(p.alt)} m d'altitude : ses dates en tiennent déjà compte (1re tonte ${datesJardin(p).retard} j plus tard `
      + "qu'en plaine dans sa zone ; semis de printemps plus tard, semis d'automne plus tôt).");
  }
  const sol = String(p.sol || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (ARROSAGE[sol]) l.push(`Arrosage pour son sol (${lisible(p.sol)}) : ${ARROSAGE[sol]}`);
  const typeTonte = TONTE_GAZON.alias[p.pelouse];
  for (const type of typesGazon(p)) if (REGLES_GAZON[type]) l.push(REGLES_GAZON[type]);
  if (typeTonte) l.push(`Hauteurs de tonte de son gazon (${typeTonte}) — printemps / été / canicule / automne en cm : ${TONTE[typeTonte]}`);
  l.push(`Ville : ${p.ville || "?"} · objectif : ${lisible(p.objectif) || "?"} · usages : ${lisible(p.usages) || "?"}`);
  const experience = EXPERIENCE.niveaux.find(n => n.id === p.experience);
  if (experience) l.push(`Expérience au jardin : ${experience.label} → ${experience.bob}`);
  const GAMME = { "0-50": "eco", inconnu: "eco", "50-150": "standard", "150-300": "qualite", "300-600": "premium", "600+": "premium" };
  if (p.budget) l.push(`Budget entretien annuel : ${p.budget === "inconnu" ? "non précisé" : p.budget + " €"} (gamme de produits conseillée : ${GAMME[p.budget] || "standard"})`);
  const annee = today.slice(0, 4);
  const achats = (Array.isArray(p.achats) ? p.achats : []).filter(a => a.date?.startsWith(annee));
  const plafond = PLAFONDS[p.budget];
  if (achats.length) {
    const total = Math.round(achats.reduce((t, a) => t + (Number(a.prix) || 0), 0) * 100) / 100;
    const bilan = plafond ? (total > plafond ? `, budget de ${plafond} € dépassé de ${euros(total - plafond)}` : `, reste ${euros(plafond - total)} sur le budget de ${plafond} €`) : "";
    l.push(`Dépenses gazon notées dans l'app en ${annee} : ${euros(total)}${bilan}. Détail : ` +
      achats.slice(-12).map(a => `${a.date.slice(8, 10)}/${a.date.slice(5, 7)} ${a.label} ${euros(a.prix)}`).join(" · "));
  } else if (plafond) {
    l.push(`Aucune dépense gazon notée dans l'app en ${annee} (budget de ${plafond} €).`);
  }
  l.push(`Équipement : tondeuse ${lisible(p.tondeuse) || "?"} · arrosage ${lisible(p.arrosage) || "?"} · matériel ${lisible(p.materiel) || "?"}`);

  l.push(hist?.length
    ? `Dernières actions notées dans l'app : ${hist.map(h => `${h.date} ${h.action}`).join(" · ")}`
    : "Aucune action d'entretien notée dans l'app.");

  const diag = diags?.[0];
  const ageDiag = diag ? Math.floor((Date.now() - new Date(diag.created_at).getTime()) / 86400000) : null;
  if (diag && ageDiag <= DIAG_MAX_JOURS) {
    const pbs = (Array.isArray(diag.problemes) ? diag.problemes : []).map(x => `${x.nom}${x.severite ? ` (${lisible(x.severite)})` : ""}`).join(", ");
    const urg = (Array.isArray(diag.actions_urgentes) ? diag.actions_urgentes : []).join(" ; ");
    l.push(`Dernier diagnostic photo (il y a ${ageDiag} j) : état ${diag.etat_general || "?"}, score visuel ${diag.score_visuel ?? "?"}/100` +
      `${diag.confiance ? ` · confiance ${lisible(diag.confiance)}` : ""}${pbs ? ` · problèmes : ${pbs}` : ""}${urg ? ` · actions urgentes : ${urg}` : ""}`);
  } else {
    l.push("Pas de diagnostic photo récent.");
  }

  const pc = parcours?.[0];
  if (pc?.statut === "actif") {
    const ph = currentPhase({ type: pc.type, dateSemis: pc.date_semis, today });
    if (ph && !ph.termine) l.push(`Parcours ${pc.type} en cours : J${ph.jour}, phase « ${ph.nom} » · consigne : ${ph.action} · arrosage : ${ph.arrosage}`);
  } else if (pc?.statut === "en_attente_fenetre") {
    l.push(`Parcours ${pc.type} prévu, en attente de la bonne fenêtre de semis${pc.date_prevue ? ` (date visée ${pc.date_prevue})` : ""}.`);
  }

  const reserve = m?.recueLe ? ` (le service météo ne répond pas : prévisions reçues le ${m.recueLe.slice(0, 10).split("-").reverse().join("/")}, dis-le)` : "";
  l.push(m?.jours.length ? `Météo des 5 prochains jours${reserve} : ${m.jours.join(" | ")}` : "Météo : non disponible.");
  const [st, robot] = await Promise.all([mesuresStation(supabase, userId).catch(() => null), etatRobot(supabase, userId).catch(() => null)]);
  const arrosage = await etatArrosage(supabase, userId).catch(() => null); // après le robot : un jardin Gardena commun n'est relu qu'une fois
  if (arrosage?.zones.length) {
    const { nom: marque, commandes } = ARROSAGES[arrosage.marque];
    const enCours = arrosage.en_cours && `${arrosage.zones.find(z => z.id === arrosage.en_cours.zone)?.nom} en train d'arroser, arrêt prévu à `
      + new Date(arrosage.en_cours.fin).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
    l.push(`Arrosage connecté ${marque} (${arrosage.nom}, zones : ${arrosage.zones.map(z => z.nom).join(", ")})`
      + `${arrosage.suspendu === "veille" ? ", en veille" : arrosage.suspendu ? ", programmes suspendus" : ""}${enCours ? `, ${enCours}` : ""}`
      + ` — pour ${commandes.includes("suspendre") ? "lancer ou arrêter une zone, ou suspendre les programmes" : "ouvrir ou fermer une vanne"}, l'utilisateur valide la proposition dans « Aujourd'hui »`);
    for (const v of arrosage.vannes_ouvertes) l.push(`⚠️ La vanne « ${v.nom} » n'a pas confirmé sa fermeture : vérifier qu'elle est fermée, sinon fermer le robinet (l'app continue de lui envoyer l'arrêt)`);
  }
  if (robot) {
    const ACT = { mowing: "en train de tondre", going_home: "rentre à sa base", charging: "en charge", leaving: "part tondre",
      parked_in_cs: "garé à sa base", stopped_in_garden: "arrêté sur la pelouse", hors_base: "hors de sa base" };
    const ETATS = { error: "en erreur", paused: "en pause" };
    const box = BOXES[robot.marque]?.nom;
    l.push(`Robot tondeuse ${box ? `relié à ${box}` : robot.marque === "gardena" ? "Gardena" : "Husqvarna"} connecté (${robot.nom}${robot.modele ? `, ${robot.modele}` : ""}) : ${robot.erreur ? `en erreur (code ${robot.erreur})` : ETATS[robot.etat] || ACT[robot.activite] || robot.etat || "état inconnu"}`
      + `${robot.force === "force_park" || robot.restriction === "park_override" ? ", mis au repos" : ""}${typeof robot.hauteur === "number" ? `, hauteur de coupe au niveau ${robot.hauteur} sur 9${cmAutomower(robot) !== null ? ` (${String(cmAutomower(robot)).replace(".", ",")} cm)` : ""}` : ""}`
      + ` — pour ${box ? "le renvoyer à sa base ou lancer une tonte" : "le mettre au repos ou le relancer"}, l'utilisateur valide la proposition dans « Aujourd'hui »${box ? " ; son planning reste dans l'app de sa marque" : ""}`);
  }
  if (st) {
    const v = (x, u) => typeof x === "number" ? `${String(x).replace(".", ",")} ${u}` : null;
    const mesures = [v(st.temp, "°C"), st.humidite !== null && `humidité ${v(st.humidite, "%")}`, st.pluie_jour !== null && `pluie tombée aujourd'hui ${v(st.pluie_jour, "mm")}`,
      st.vent !== null && `vent ${v(st.vent, "km/h")}`].filter(Boolean);
    l.push(`Station météo connectée dans son jardin (mesure de ${new Date(st.at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" })}) : ${mesures.join(", ")} — plus fiable que les prévisions pour ce qui s'est passé aujourd'hui`);
  }
  // Capteur d'humidité du sol (base, « Température Sol & ET0 ») : état du sol selon les seuils de son type de sol
  const capteur = await mesureSol(supabase, userId, st).catch(() => null);
  if (capteur) {
    const seuils = CAPTEUR_SOL.seuils[sol] || CAPTEUR_SOL.seuils[CAPTEUR_SOL.defaut];
    const VERDICTS = { humide: "sol encore humide : pas d'arrosage aujourd'hui", sec: "sol sec : arrosage conseillé le matin, sans attendre l'intervalle habituel",
      normal: "humidité normale : arrosage selon le calcul habituel" };
    l.push(`Capteur d'humidité du sol ${ARROSAGES[capteur.source].nom} : ${String(capteur.humidite).replace(".", ",")} %`
      + `${typeof capteur.temperature === "number" ? `, sol à ${String(capteur.temperature).replace(".", ",")} °C` : ""} — ${VERDICTS[etatSol(capteur.humidite, sol)]}`
      + ` (pour son sol : arroser sous ${seuils.sec} %, humide dès ${seuils.humide} % ; capteur ignoré pendant un semis ou un regarnissage)`);
  }

  return l.map(x => `- ${x}`).join("\n");
}

// Repères semis et regarnissage de la base de connaissances, joints au message de Bob quand la conversation parle de
// semis (api/ai-assistant.js) : fenêtres optimales par zone (src/lib/zonesGazon.json, comme les parcours guidés),
// méthode, arrosage de germination, première tonte et engrais. Bob ne doit jamais inventer une période ou une dose.
const jourMois = ([m, j]) => `${String(j).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
// Mois de scarification et d'aération du calendrier unique (src/lib/calendrierActions.json)
const CAL = require("../src/lib/calendrierActions.json");
const NOMS_MOIS = ["", "janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const mois = (liste) => liste.map(m => NOMS_MOIS[m]).join(", ").replace(/, ([^,]*)$/, " ou $1");

// Calendrier de sa zone ce mois-ci (src/lib/calendrierActions.json, base : onglet « Zones x Mois ») et date de la 1re tonte du
// printemps (base, « Règles complémentaires » n° 1 et 22 : date de la zone une année normale, ajustée à la météo de son jardin
// à partir du 1er février), de l'arrêt de la tonte à 3 semaines après cette date ; période de l'engrais de démarrage cette année
// (n° 23), de janvier à sa fin : Bob ne propose jamais une action hors calendrier, n'invente pas de date de reprise et ne présente
// jamais la date comme obligatoire.
const NOMS_ACTIONS = { tonte: "tonte", arrosage: "arrosage", engrais_starter: "engrais de démarrage", engrais_ete: "engrais d'été",
  engrais_automne: "engrais d'automne", engrais_hiver: "engrais d'hiver", verticut: "verticut", aeration: "aération",
  scarification: "scarification", desherbage: "désherbage", antimousse: "anti-mousse", biostimulant: "biostimulant",
  regarnissage: "regarnissage (semis)" };
function calendrierDuMois(cle, profile, month, today, ajustee, actions) {
  const an = Number(today.slice(0, 4)), ceMois = today.slice(0, 7);
  const starter = periodeStarter(profile, { premiere_tonte: ajustee }, actions, an);
  const au = Object.keys(NOMS_ACTIONS).filter(id => id === "engrais_starter" ? starter?.debut.slice(0, 7) <= ceMois && ceMois <= starter?.fin.slice(0, 7)
    : moisCalendrier(id, cle, profile).includes(month)).map(id => NOMS_ACTIONS[id]);
  const dates = datesJardin(profile);
  const iso = (a, [m, j]) => `${a}-${String(m).padStart(2, "0")}-${String(j).padStart(2, "0")}`;
  const repere = (a) => iso(a, dates.premiereTonte);
  const date = ajustee?.date || (repere(an) >= today ? repere(an) : repere(an + 1));
  const lettres = (d) => `${Number(d.slice(8)) === 1 ? "1er" : Number(d.slice(8))} ${NOMS_MOIS[Number(d.slice(5, 7))]}`;
  const jours = (Date.parse(date) - Date.parse(today)) / 86400000;
  const origine = !ajustee ? "date d'une année normale dans son jardin, que l'app ajuste à la météo de son jardin à partir du 1er février"
    : `ajustée à la météo de son jardin : ${ajustee.ecart ? `${Math.abs(ajustee.ecart)} j plus ${ajustee.ecart < 0 ? "tôt" : "tard"} qu'une année normale dans son jardin, le ${lettres(repere(an))}` : "comme une année normale dans son jardin"}`;
  // Une tonte déjà notée ce printemps : l'herbe a repris, la date estimée n'a plus d'objet
  const tondu = (actions || []).some(a => /tonte/i.test(a.action || "") && new RegExp(`/0[2-5]/${date.slice(0, 4)}$`).test(a.date || ""));
  const scarif = moisCalendrier("scarification", cle, profile).some(m => m <= 5) ? "scarification si besoin environ 2 semaines après la 1re tonte (en mars ou en avril), puis " : "";
  const tonte = !tondu && jours >= -21 && jours <= 150 && (!au.includes("tonte") || jours <= 60)
    ? ` 1re tonte du printemps ${jours < 0 ? "possible depuis" : "vers"} le ${lettres(date)} (${origine}). C'est un repère, jamais une date obligatoire : on tond dès que l'herbe a nettement poussé, un jour sec, sans gel, avec au moins 10 °C. Ensuite, ${scarif}regarnissage à partir du ${lettres(iso(an, dates.printemps.debutOptimal))} (fenêtre de semis de sa zone).`
    : "";
  const engrais = starter && today <= starter.fin
    ? ` Engrais de démarrage dans son jardin : du ${lettres(starter.debut)} au ${lettres(starter.fin)} (${starter.decalage
      ? `printemps ${Math.abs(starter.decalage)} j plus ${starter.decalage < 0 ? "tôt" : "tard"} qu'une année normale` : "une année normale : un printemps précoce ou tardif décale cette période"}), un jour doux et sans gel.` : "";
  return (au.length
    ? `Calendrier de sa zone en ${NOMS_MOIS[month]} (calendrier unique de l'app) : ${au.join(", ")} ; toute autre action est hors calendrier ce mois-ci.`
    : `Repos d'hiver : aucune action au calendrier de sa zone en ${NOMS_MOIS[month]} (ni tonte, ni engrais, ni scarification, ni semis).`) + tonte + engrais;
}
// Pays voisins qui suivent les dates d'une zone ; la zone Continental n'existe que chez eux
const voisins = (cle) => PAYS_COUVERTS.map((code) => PAYS[code].noms?.[cle]?.[0]).filter(Boolean);
const LIEUX = Object.entries(ZONES).map(([cle, z]) => [z, [z.regions, ...voisins(cle)].filter(Boolean).join(", ")])
  .filter(([z, lieux]) => !z.horsFrance || lieux);
const REPERES_SEMIS = `REPÈRES SEMIS ET REGARNISSAGE (base de connaissances Mongazon360 : à suivre, ne jamais les contredire) :
- Germination : sol d'au moins 10 °C ; au-delà de 25 à 28 °C selon la zone, il fait trop chaud. Jamais de semis en hiver
  ni sur un sol froid ou gelé : les graines pourrissent ou sont mangées par les oiseaux.
- Fenêtres de semis optimales par zone (si l'utilisateur parle d'un autre lieu que son jardin, prends la zone de ce lieu) :
${LIEUX.map(([z, lieux]) => `  ${z.label}${lieux ? ` (${lieux})` : ""} : printemps ${jourMois(z.printemps.debutOptimal)} → `
  + `${jourMois(z.printemps.finOptimal)}, automne ${jourMois(z.automne.debutOptimal)} → ${jourMois(z.automne.finOptimal)}`).join("\n")}
  Après la fin de la fenêtre d'automne, il est trop tard pour semer : on attend le début de la fenêtre de printemps, et c'est
  juste avant ce semis qu'on griffe ou scarifie les zones abîmées. D'ici là : ramasser les feuilles, garder la hauteur de
  tonte habituelle de la saison, ne pas scarifier. Situe toujours ta réponse par rapport à la date du jour de son dossier :
  fenêtre ouverte (jusqu'à quelle date), pas encore ouverte (à partir de quand) ou déjà passée (la prochaine).
- Calendrier Mongazon360 : scarification en ${mois(CAL.scarification.mois)} seulement (jamais sur un gazon d'ombre ; en septembre
  seulement sur un gazon de sport ou rustique, au printemps seulement sur un bermuda) ;
  aération en ${mois(CAL.aeration.mois)} (${mois(CAL.aeration.sols.argileux)} sur sol argileux ou compacté). La tonte courte
  (2,5 à 4 cm) se fait uniquement juste avant de semer ; le reste du temps, la hauteur de la saison de son gazon.
- Méthode : juste avant le semis, tondre plus court que d'habitude (2,5 à 4 cm) et ramasser ; griffer ou scarifier,
  ramasser feutre et mousse ; si le sol est tassé, l'aérer aussi, mais pas le même jour que la scarification ; semer environ
  25 g/m² sur une zone clairsemée, 35 g/m² sur sol nu, en deux passages croisés ; faire descendre les graines au contact
  du sol au râteau léger, sans les enterrer ; rouler légèrement ; au plus un voile de terreau fin, sans ensevelir le gazon
  en place.
- Arrosage de germination : surface humide en permanence pendant environ 3 semaines, en pluie fine (pas de goutte-à-goutte),
  chaque jour, et plusieurs petits arrosages par jour par temps sec et ensoleillé, sauf s'il pleut assez (exception à la
  règle « en profondeur 2 à 3 fois par semaine »).
- Levée : 7 à 10 jours pour le ray-grass, 10 à 21 jours pour les fétuques, jusqu'à 3 semaines pour le pâturin.
- Première tonte : quand l'herbe nouvelle atteint 8 à 10 cm, à environ 6 cm, lame affûtée, jamais plus d'un tiers de la
  hauteur ; jamais sous 5 cm pendant 45 jours.
- Ni désherbant ni anti-mousse sur les zones semées pendant au moins 2 mois. Le 1er engrais (« spécial semis ») se met
  45 à 60 jours après le semis, quand le jeune gazon est dense (délai du parcours), pas avant.
- L'app accompagne tout cela avec les parcours guidés « Regarnissage » et « Création » : fenêtre de semis
  calculée avec la température du sol de sa commune, puis étapes jour par jour.`;

module.exports = { buildBobContext, REPERES_SEMIS };
