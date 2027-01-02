// scripts/calendrierPelouse.mjs — page « Le calendrier de ma pelouse » (/calendrier-pelouse), outil gratuit du site (décision
// de Jordan du 12/12/2026) : le visiteur tape sa commune, la page affiche les dates de sa zone (révision, première tonte,
// scarification, semis), l'année d'un coup d'œil et les gestes mois par mois. Toutes les dates viennent des règles communes à
// l'app, tirées de la base de connaissances : zones (zonesClimat.json), dates et besoins en eau (zonesGazon.json), mois des
// actions (calendrierActions.json), hauteurs de tonte (tonteGazon.json) ; aucune règle propre à cette page.
// Une page par langue (PAGES ; adresse : « calendrier » de src/lib/langues.json), traduite comme les articles
// (scripts/langueSite.mjs) ; en anglais, une seule zone, l'Irlande : son calendrier est affiché d'office, sans recherche.
// Page statique : le calendrier complet de chaque zone est dans la page (lisible sans JavaScript et par Google) ; le script place
// celui de la commune en tête. Même recherche de commune que l'app (api/communes.cjs), position nommée par OpenStreetMap ; la
// commune n'est gardée que sur l'appareil (même clé que l'accueil visiteur), et la mesure ne la reçoit jamais (lien partagé :
// #commune=…, un fragment d'adresse que le navigateur n'envoie pas). Mesure : étape « calendrier_pelouse » de funnel_events
// (zone, pays, moyen d'accès), une fois par zone et par onglet, au premier geste ; « partage_calendrier » pour un partage.
import { readFileSync } from "node:fs";
import { page, lien, esc, typo, THEME, PRINTEMPS, CSS_MAGAZINE, CSS_LECTURE, CSS_EMAIL, SCRIPT_LECTURE,
  encartEmail, CALENDRIER_OFFERT, themesRubrique, aImage, etiquette, iconeTheme } from "./conseils-template.mjs";
import { avecRegion, CSS_ALERTE, encartAlerte, scriptAlerte } from "./alerteTonte.mjs";
import { aTraduire, avecApp, enFrancais, langueSite, t } from "./langueSite.mjs";
import ouverture from "../api/ouverture.cjs";
import { zoneDe, zoneDuLieu } from "../src/lib/zoneClimat.mjs";

const SITE = "https://mongazon360.fr";
const CAMPAGNE = "calendrier-pelouse";
const lire = (fichier) => JSON.parse(readFileSync(new URL(`../src/lib/${fichier}`, import.meta.url), "utf8"));
export const ZONES = lire("zonesGazon.json");
const ACTIONS = lire("calendrierActions.json"), CLIMAT = lire("zonesClimat.json");
export const GAZONS = lire("tonteGazon.json").types;
const TONTE = GAZONS.universel;

// Page de chaque langue : pays dont une commune y trouve son calendrier, et zones, de la première tonte la plus précoce à la plus
// tardive ; « ou » : début des phrases ; hors de France, la zone porte le nom de ses lieux (« plus » : à la suite des Länder)
const PAGES = {
  fr: { pays: ["FR", "MC", "BE", "LU", "CH"], zones: { sud: { ou: "Dans le Sud" }, corse: { ou: "En Corse" }, sud_ouest: { ou: "Dans le Sud-Ouest" },
    ouest: { ou: "Dans l'Ouest" }, centre: { ou: "Dans le Centre" }, nord: { ou: "Dans le Nord" }, nord_est: { ou: "Dans le Nord-Est" } } },
  en: { pays: ["IE"], zones: { ouest: { nom: aTraduire("Irlande"), ou: aTraduire("En Irlande") } } },
  de: { pays: ["DE", "AT", "CH", "LU"], zones: {
    nord_est: { nom: aTraduire("Allemagne du Sud-Ouest, Luxembourg, Suisse"), ou: aTraduire("En Allemagne du Sud-Ouest, au Luxembourg et en Suisse"), plus: aTraduire("Luxembourg, Plateau suisse") },
    nord_allemagne: { nom: aTraduire("Allemagne du Nord"), ou: aTraduire("En Allemagne du Nord") },
    continental: { nom: aTraduire("Est de l'Allemagne, Bavière, Autriche"), ou: aTraduire("Dans l'est de l'Allemagne, en Bavière et en Autriche"), plus: aTraduire("Autriche") } } },
};
const laPage = () => PAGES[langueSite().code], zonesPage = () => Object.keys(laPage().zones);
export const parCommune = () => zonesPage().length > 1; // plusieurs zones : la commune donne la sienne
const avecAlerte = () => avecApp() && parCommune() && ouverture.ouvert("alerteTonte"); // alerte « première tonte » par email (scripts/alerteTonte.mjs)
const paysDe = (code) => Object.fromEntries(PAGES[code].pays.map((p) => [p, { zone: CLIMAT.pays[p].zone, regions: CLIMAT.pays[p].regions }]));
export const ORDRE = Object.keys(PAGES.fr.zones), PAYS = paysDe("fr"); // calendriers à imprimer, en français
export const ancre = (cle) => cle.replace("_", "-");
const ALLEMAGNE = CLIMAT.pays.DE, laender = (cle) => Object.values(ALLEMAGNE.geonames).filter((land) => (ALLEMAGNE.regions[land]?.[0] || ALLEMAGNE.zone) === cle).sort();
export const regions = (cle) => enFrancais() ? ZONES[cle].regions || "toute l'île" : [...laender(cle), t(laPage().zones[cle].plus)].filter(Boolean).join(", ");
const nomZone = (cle) => enFrancais() ? ZONES[cle].label : t(laPage().zones[cle].nom), dansZone = (cle) => t(laPage().zones[cle].ou);

// ── Dates et nombres, écrits dans la langue de la page ───────────────────────────────────────────────────────────────────
const AN = 2027; // année de 365 jours, pour compter les jours : seules les dates du calendrier comptent
export const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const ABREGES = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juill.", "août", "sept.", "oct.", "nov.", "déc."];
export const majuscule = (texte) => texte[0].toUpperCase() + texte.slice(1);
const minuscule = (texte) => texte[0].toLowerCase() + texte.slice(1);
const selonLangue = ([m, j], options) => new Date(Date.UTC(AN, m - 1, j)).toLocaleDateString(langueSite().locale, { timeZone: "UTC", ...options });
const nomMois = (m) => enFrancais() ? MOIS[m - 1] : selonLangue([m, 1], { month: "long" });
const moisCourt = (m) => enFrancais() ? ABREGES[m - 1] : selonLangue([m, 1], { month: "short" });
export const jour = ([m, j]) => enFrancais() ? `${j === 1 ? "1er" : j}\u00a0${MOIS[m - 1]}` : selonLangue([m, j], { day: "numeric", month: "long" }).replace(" ", "\u00a0");
export const decale = ([m, j], jours) => { const d = new Date(Date.UTC(AN, m - 1, j + jours)); return [d.getUTCMonth() + 1, d.getUTCDate()]; };
export const plusTard = (a, b) => (a[0] - b[0] || a[1] - b[1]) > 0 ? a : b;
export const periode = (f) => t("du {debut} au {fin}", { debut: jour(f.debutOptimal), fin: jour(f.finOptimal) });
export const liste = (mois) => mois.length > 1 ? `${mois.slice(0, -1).map(nomMois).join(", ")} ${t("et")} ${nomMois(mois.at(-1))}` : nomMois(mois[0]);
const auChoix = (mois) => mois.map(nomMois).join(` ${t("ou")} `);
const bornes = (valeur) => (langueSite().code === "en" ? valeur.replace(/(\d),(\d)/g, "$1.$2") : valeur).split("-");
const mesure = (valeur, unite) => { const [a, b] = bornes(valeur); return `${b ? t("{a} à {b}", { a, b }) : a} ${unite}`; };
export const cm = (hauteur) => mesure(hauteur, "cm");
export const mm = (volume) => mesure(volume, "mm");
const entre = (hauteur) => { const [a, b] = bornes(hauteur); return t("entre {a} et {b} cm", { a, b }); };
const libelle = (nom, texte) => `${nom}${enFrancais() ? " " : ""}: ${texte}`;

// ── Dates d'une zone ([mois, jour]) ──────────────────────────────────────────────────────────────────────────────────────
// Mêmes règles que le plan de printemps de l'app (src/lib/printemps.js) : révision 3 semaines avant la première tonte,
// scarification 2 semaines après, regarnissage juste après la scarification, jamais avant la fenêtre de semis
export const DATES = Object.fromEntries(Object.keys(ZONES).map((cle) => {
  const z = ZONES[cle], scarif = decale(z.premiereTonte, 14);
  return [cle, { tonte: z.premiereTonte, revision: decale(z.premiereTonte, -21), scarif,
    regarnissage: plusTard(z.printemps.debutOptimal, decale(scarif, 2)), printemps: z.printemps, automne: z.automne, eau: z.eau }];
}));
export const moisDe = (action, cle) => ACTIONS[action].zones?.[cle] || ACTIONS[action].mois;

// Dates clés d'une zone, dans l'ordre de l'année. « phrase » : titre du résultat ; « du », « au » : compte à rebours du script
const cles = (cle) => {
  const d = DATES[cle], vers = (date) => t("vers le {date}", { date: jour(date) });
  return [
    { id: "revision", icone: "🔧", nom: t("Révision de la tondeuse"), date: vers(d.revision), phrase: t("révision de la tondeuse vers le {date}", { date: jour(d.revision) }), du: d.revision },
    { id: "tonte", icone: "✂️", nom: t("Première tonte"), date: vers(d.tonte), phrase: t("première tonte vers le {date}", { date: jour(d.tonte) }), du: d.tonte },
    { id: "scarif", icone: "🧹", nom: t("Scarification, si mousse ou feutre"), date: vers(d.scarif), phrase: t("scarification vers le {date}, si mousse ou feutre", { date: jour(d.scarif) }), du: d.scarif },
    { id: "printemps", icone: "🌾", nom: t("Semis de printemps"), date: periode(d.printemps), phrase: t("semis de printemps {periode}", { periode: periode(d.printemps) }), du: d.printemps.debutOptimal, au: d.printemps.finOptimal },
    { id: "automne", icone: "🌾", nom: t("Semis d'automne"), date: periode(d.automne), phrase: t("semis d'automne {periode}", { periode: periode(d.automne) }), du: d.automne.debutOptimal, au: d.automne.finOptimal },
    { id: "derniere", icone: "🍂", nom: t("Dernière tonte"), date: t("en novembre"), phrase: t("dernière tonte en novembre, un jour sec"), du: [11, 1], au: [11, 30] },
  ];
};
const md = ([m, j]) => `${m}-${j}`;
const blocDates = (cle) => `<ol class="dates">${cles(cle).map((k) => `<li data-id="${k.id}" data-du="${md(k.du)}"${k.au ? ` data-au="${md(k.au)}"` : ""} data-phrase="${esc(k.phrase)}" data-base="${[md(k.du), k.au && md(k.au)].filter(Boolean)}"><span aria-hidden="true">${k.icone}</span><b>${esc(k.nom)}</b><strong>${esc(k.date)}</strong></li>`).join("")}</ol>`;

// ── L'année d'un coup d'œil : une ligne par geste, une barre par période (12 mois de même largeur) ────────────────────────
const FIN_MOIS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const position = ([m, j]) => (m - 1 + j / FIN_MOIS[m - 1]) / 12 * 100;
// Anti-mousse (💊) : caché pour une commune d'un pays où il n'est pas cité (base, « Pays et zones » n° 13)
const produit = (nom) => nom.includes("💊") ? ' class="antimousse"' : "";
export const antimousseCite = (pays) => ACTIONS.antimousse.pays.includes(pays);
const barre = ([debut, fin, nom], plein) => {
  const gauche = position([debut[0], debut[1] - 1]);
  return `<i${plein ? ' class="plein"' : ""} style="left:${gauche.toFixed(2)}%;width:${(position(fin) - gauche).toFixed(2)}%" title="${esc(nom)}"></i>`;
};
// Mois qui se suivent réunis en une période, du 1er au dernier jour
const periodes = (mois) => mois.reduce((l, m) => { if (l.length && l.at(-1)[1] === m - 1) l.at(-1)[1] = m; else l.push([m, m]); return l; }, [])
  .map(([a, b]) => [[a, 1], [b, FIN_MOIS[b - 1]]]);
function blocAnnee(cle) {
  const d = DATES[cle], tonte = t("du {date} à fin novembre", { date: jour(d.tonte) });
  const parMois = (action, nom) => periodes(moisDe(action, cle)).map(([a, b]) => [a, b, libelle(nom, a[0] === b[0] ? nomMois(a[0]) : t("{a} à {b}", { a: nomMois(a[0]), b: nomMois(b[0]) }))]);
  const lignes = [
    [`✂️ ${t("Tonte")}`, tonte, [[d.tonte, [11, 30], libelle(t("Tonte"), tonte)]], true],
    [`🌱 ${t("Engrais")}`, t("{demarrage}, mai ou juin, septembre ou octobre, novembre", { demarrage: auChoix(moisDe("engrais_starter", cle)) }), [...parMois("engrais_starter", t("Engrais de démarrage")),
      ...parMois("engrais_ete", t("Engrais d'été")), ...parMois("engrais_automne", t("Engrais d'automne")), ...parMois("engrais_hiver", t("Engrais d'hiver"))], true],
    [`🌾 ${t("Semis, regarnissage")}`, `${periode(d.printemps)}, ${periode(d.automne)}`, [[d.printemps.debutOptimal, d.printemps.finOptimal, libelle(t("Semis de printemps"), periode(d.printemps))],
      [d.automne.debutOptimal, d.automne.finOptimal, libelle(t("Semis d'automne"), periode(d.automne))]]],
    [`🧹 ${t("Scarification")}`, t("à partir du {date}, ou en septembre", { date: jour(d.scarif) }), [[d.scarif, [4, 30], libelle(t("Scarification de printemps"), t("à partir du {date}", { date: jour(d.scarif) }))], [[9, 1], [9, 30], libelle(t("Scarification d'automne"), nomMois(9))]]],
    [`🌀 ${t("Aération")}`, liste(moisDe("aeration", cle)), parMois("aeration", t("Aération"))],
    [`💊 ${t("Anti-mousse")}`, liste(moisDe("antimousse", cle)), parMois("antimousse", t("Anti-mousse"))],
    [`🪴 ${t("Désherbage à la main")}`, t("d'avril à octobre"), parMois("desherbage", t("Désherbage à la main"))],
    [`💧 ${t("Arrosage")}`, t("de {mois} à octobre", { mois: nomMois(moisDe("arrosage", cle)[0]) }), parMois("arrosage", t("Arrosage"))],
  ];
  return `<h3>${t("L'année d'un coup d'œil")}</h3><div class="frise"><p class="legende"><span><i class="plein"></i> ${t("chaque année")}</span><span><i></i> ${t("seulement si besoin")}</span><span class="auj"><i></i> ${t("aujourd'hui")}</span></p>
<div class="tete-mois" aria-hidden="true">${MOIS.map((_, i) => moisCourt(i + 1)).map((m) => `<span><b>${m[0].toUpperCase()}</b><em>${m}</em></span>`).join("")}</div>
<ul>${lignes.map(([nom, quand, barres, plein]) => `<li${produit(nom)}><span class="nom">${nom}</span><span class="quand">${esc(quand)}</span><span class="piste" aria-hidden="true">${barres.map((b) => barre(b, plein)).join("")}</span></li>`).join("")}</ul></div>`;
}

// ── Gestes mois par mois ─────────────────────────────────────────────────────────────────────────────────────────────────
export function gestes(cle, m) {
  const d = DATES[cle], l = [];
  const geste = (icone, titre, texte) => l.push([icone, titre, texte]);
  const a = (action) => moisDe(action, cle).includes(m);
  const froid = ZONES[cle].froid, sud = !!d.eau.fevrier;
  const premier = (dates) => dates[0] === m;

  if (m === 12) geste("❄️", t("Repos¦hiver"), t("Ni tonte, ni engrais, ni semis. Évitez de marcher sur l'herbe gelée : elle casse et laisse des traces brunes."));
  if (m === 1) geste("❄️", t("Repos¦hiver"), t("Toujours ni tonte, ni engrais, ni semis, et pas de passage sur l'herbe gelée."));
  if (m === 1) geste("🔎", t("Flaques et taupinières"), t("Notez où l'eau stagne : il faudra aérer ces zones au printemps. Étalez les taupinières au râteau et laissez fondre la neige sans la tasser."));
  if (m === 2 && !premier(d.tonte)) geste("❄️", t("Pas encore de tonte"), t("La première se fait vers le {date} une année normale, plus tôt après un hiver doux.", { date: jour(d.tonte) }));
  if (premier(d.revision)) geste("🔧", t("Révision de la tondeuse, vers le {date}", { date: jour(d.revision) }), t("Lame affûtée, vidange, filtre : 3 semaines avant la première tonte."));
  if (premier(d.tonte)) geste("✂️", t("Première tonte, vers le {date}", { date: jour(d.tonte) }), t("C'est la date d'une année normale : tondez dès que l'herbe a nettement poussé, un jour sec, à 6 cm, sans couper plus d'un tiers de la hauteur."));
  else if (m === 11) geste("✂️", t("Dernière tonte"), t("Un jour sec, avec au moins 10 °C, {hauteur}.", { hauteur: entre(TONTE.automne) }));
  else if (a("tonte") && m > d.tonte[0]) geste("✂️", t("Tonte"), m >= 6 && m <= 8
    ? t("2 à 3 fois par semaine, plus haut : {ete}, et {canicule} en canicule.", { ete: cm(TONTE.ete), canicule: cm(TONTE.canicule) })
    : t("{fois} fois par semaine, {hauteur}.", { fois: m === 5 ? t("{a} à {b}", { a: 2, b: 3 }) : t("{a} à {b}", { a: 1, b: 2 }), hauteur: entre(m >= 9 ? TONTE.automne : TONTE.printemps) }));
  if (premier(d.scarif)) geste("🧹", t("Scarification, vers le {date}", { date: jour(d.scarif) }), t("S'il y a de la mousse ou du feutre, 2 semaines après la première tonte."));
  else if (m === 4 && a("scarification")) geste("🧹", t("Scarification"), t("Encore possible en avril, si elle n'a pas été faite en mars."));
  else if (m === 9) geste("🧹", t("Scarification"), t("S'il y a de la mousse ou du feutre, et au moins 6 mois après la précédente."));
  if (a("aeration")) geste("🌀", t("Aération"), t("Si le sol est tassé, jamais le même jour que la scarification."));
  else if (ACTIONS.aeration.sols.argileux.includes(m)) geste("🌀", t("Aération"), t("Encore possible sur un sol argileux ou tassé."));
  if (a("antimousse")) geste("💊", t("Anti-mousse"), t("Sur les zones moussues seulement, puis ratissez la mousse morte."));
  const semis = [[d.printemps, true], [d.automne, false]].filter(([f]) => m >= f.debutOptimal[0] && m <= f.finOptimal[0]);
  for (const [f, printemps] of semis) {
    const apres = printemps && d.regarnissage[0] >= m && plusTard(d.regarnissage, f.debutOptimal) !== f.debutOptimal
      ? ` ${t("Si vous scarifiez, regarnissez juste après, à partir du {date}.", { date: jour(d.regarnissage) })}` : "";
    geste("🌾", t("Semis et regarnissage"), `${t("{periode}, sur un sol à {min} °C au moins, gardé humide jusqu'à la levée.", { periode: majuscule(periode(f)), min: ZONES[cle].soilMin })}${apres}`);
  }
  if ((m === 7 || m === 8) && !semis.length) geste("🚫", t("Ni semis, ni engrais"), t("La chaleur et la sécheresse font échouer la levée ; le prochain engrais attend septembre."));
  if (a("engrais_starter")) {
    const min = froid ? 10 : 8;
    geste("🌱", t("Engrais de démarrage"), moisDe("engrais_starter", cle).length === 1 ? t("Sur la pelouse en place, par temps doux ({min} °C au moins l'après-midi) et sans gel : un peu plus tôt après un hiver doux, plus tard quand le printemps tarde.", { min })
      : m === 2 ? t("Sur la pelouse en place, par temps doux ({min} °C au moins l'après-midi) et sans gel ; sinon en mars.", { min })
      : t("Sur la pelouse en place, par temps doux ({min} °C au moins l'après-midi) et sans gel, s'il n'a pas été fait en février.", { min }));
  }
  if (a("engrais_ete")) geste("☀️", t("Engrais d'été"), m === 5 ? t("En mai ou en juin, au moins 90 jours après le précédent, jamais sur un sol détrempé.") : t("S'il n'a pas été fait en mai, au moins 90 jours après le précédent."));
  if (a("engrais_automne")) geste("🍂", t("Engrais d'automne"), m === 9 ? t("Riche en potassium, en septembre ou en octobre, au moins 90 jours après le précédent.") : t("S'il n'a pas été fait en septembre."));
  if (a("engrais_hiver")) geste("❄️", t("Engrais d'hiver"), t("Riche en potassium, au moins 45 jours après l'engrais d'automne."));
  if (a("desherbage")) geste("🪴", t("Désherbage à la main"), m === 4 ? t("Pissenlits et plantains arrachés avec leur racine, quand la pluie a assoupli le sol.")
    : m <= 8 ? t("Une fois par semaine, avec la racine.") : t("Deux fois par mois, avec la racine."));
  if (a("arrosage")) {
    const eau = mm(m === 2 ? d.eau.fevrier : m <= 5 ? d.eau.printemps : m <= 8 ? d.eau.ete : d.eau.automne);
    geste("💧", t("Arrosage, s'il ne pleut pas assez"), m >= 6 && m <= 8 ? t("{eau} par semaine, pluie comprise ({canicule} en canicule), tôt le matin.", { eau, canicule: mm(d.eau.canicule) })
      : t("{eau} par semaine, pluie comprise, tôt le matin.", { eau }));
  }
  if (m === 10) geste("🧪", t("Mesure du pH"), t("Au début du mois, avec un test de jardinerie : sous 6, chaulez à l'automne."));
  if (m >= 10) geste("🍂", t("Feuilles mortes"), m === 12 ? t("Ramassez les dernières par temps sec : dessous, le gazon étouffe et la mousse s'installe.")
    : t("À ramasser par temps sec, une fois par semaine pendant la chute."));
  if (m === (sud ? 11 : 10)) geste("🚿", t("Avant les premières gelées"), t("Purgez l'arrosage automatique, rangez tuyaux et arroseurs."));
  if (m === 11) geste("🧰", t("Matériel"), t("Tondeuse nettoyée, lame vérifiée, rangée au sec pour l'hiver."));
  return l;
}
const blocMois = (cle) => `<h3>${t("Les gestes, mois par mois")}</h3><div class="mois">${MOIS.map((_, i) => `<details data-mois="${i + 1}"><summary>${majuscule(nomMois(i + 1))}</summary><ul>${gestes(cle, i + 1)
  .map(([icone, titre, texte]) => `<li${produit(icone)}><span aria-hidden="true">${icone}</span><p><b>${esc(titre)}.</b> ${esc(texte)}</p></li>`).join("")}</ul></details>`).join("")}</div>`;

// ── Questions fréquentes (texte brut, repris tel quel dans les données structurées FAQPage) ───────────────────────────────
const jours = (cle) => jour(DATES[cle].tonte);
function questions() {
  const zones = zonesPage();
  const dates = enFrancais() ? `Du ${jours("sud")} dans le Sud et en Corse au ${jours("nord_est")} dans le Nord-Est : ${zones.slice(2, -1).map((c) => `le ${jours(c)} ${minuscule(dansZone(c))}`).join(", ")}`
    : majuscule(zones.map((c) => t("vers le {date} {ou}", { date: jours(c), ou: minuscule(dansZone(c)) })).join(", "));
  const semis = (ou, c) => `${libelle(ou, t("{printemps}, puis {automne}", { printemps: periode(DATES[c].printemps), automne: periode(DATES[c].automne) }))}.`;
  return [
    [t("Quand faire la première tonte au printemps ?"), t("{dates}. Ce sont les dates d'une année normale : un hiver doux les avance, un printemps froid les retarde, de quelques jours à deux semaines. L'herbe repart quand le sol atteint 8 °C : tondez dès qu'elle a nettement poussé, sur une herbe sèche, à 6 cm pour un gazon universel, sans couper plus d'un tiers de la hauteur.", { dates })],
    [t("Quand semer ou regarnir sa pelouse ?"), t("Quand le sol dépasse 10 °C, au printemps ou à l'automne. {periodes} Jamais en plein été ni en hiver.", { periodes: (enFrancais() ? [["Dans le Centre et en Île-de-France", "centre"], ["Dans le Sud", "sud"]] : zones.map((c) => [dansZone(c), c])).map(([ou, c]) => semis(ou, c)).join(" ") })],
    [t("Quand scarifier le gazon ?"), t("Environ 2 semaines après la première tonte, ou en septembre, seulement s'il y a de la mousse ou du feutre. Laissez au moins 6 mois entre deux scarifications, et ne scarifiez pas un gazon d'ombre : aérez-le.")],
    [t("Quels engrais mettre, et quand ?"), t("Quatre apports au plus dans l'année : démarrage {demarrage}, été en mai ou en juin, automne en septembre ou en octobre, hiver en novembre. Il faut au moins 90 jours entre deux apports, sauf pour l'engrais d'hiver : 45 jours après celui d'automne. Après un semis, attendez 45 à 60 jours.", {
      demarrage: enFrancais() ? "en mars (dès février dans le Sud et le Sud-Ouest)" : t("en mars") })],
    [t("Ces dates valent-elles pour tous les gazons ?"), t("Oui pour les gazons courants ; c'est la hauteur de coupe qui change. Au printemps : {universel} pour un gazon universel, {sport} pour un gazon de sport, {ombre} à l'ombre, {rustique} pour un gazon rustique. Un gazon de climat chaud, comme le bermuda, dort de novembre à mars.",
      { universel: cm(TONTE.printemps), sport: cm(GAZONS.sport.printemps), ombre: cm(GAZONS.ombre.printemps), rustique: cm(GAZONS.rustique.printemps) })],
    [t("Et en montagne ?"), t("Le printemps y arrive plus tard. Au-dessus de {de} m, ajoutez {n} jours par 100 m à la première tonte et au semis de printemps, et semez à l'automne {n} jours plus tôt par 100 m : à 700 m, cela fait environ deux semaines. Au-dessus de {altitude} m, ces dates ne conviennent plus. Fiez-vous au sol : à 8 °C, l'herbe repart ; à 10 °C, vous pouvez semer.", { de: CLIMAT.altitude.de, n: CLIMAT.altitude.tonte, altitude: enFrancais() ? "1 500" : CLIMAT.altitude.max })],
  ];
}

const CSS_CALENDRIER = `
.commune-vue .fixe{visibility:hidden}.lec .commune{position:relative;max-width:620px;margin:0 0 14px;scroll-margin-top:84px}.commune label{display:block;margin:0 0 6px;font-size:14px;font-weight:700;color:#e8f5e9}
.commune .champ{display:flex;align-items:center;gap:8px;padding:6px 6px 6px 16px;border-radius:16px;background:#fff;box-shadow:0 12px 32px rgba(0,0,0,.3)}
.commune .champ:focus-within{outline:3px solid #a5d6a7}
.commune input{flex:1;min-width:0;border:none;outline:none;background:transparent;font:inherit;font-size:17px;padding:11px 0;color:#1f2d24}
.commune input::-webkit-search-cancel-button{display:none}.commune .btn{flex:none;border:none;cursor:pointer;font:inherit;font-size:16px;font-weight:700;padding:12px 18px;border-radius:12px}
.communes{position:absolute;left:0;right:0;top:calc(100% + 8px);z-index:25;overflow:hidden;margin:0;padding:0;list-style:none;border-radius:16px;background:#fff;box-shadow:0 18px 44px rgba(0,0,0,.32)}
.communes button{display:block;width:100%;padding:12px 16px;border:none;border-top:1px solid #eef3ef;background:none;font:inherit;font-size:16px;line-height:1.35;text-align:left;color:#1a4731;cursor:pointer}
.communes li:first-child button{border-top:none}.communes button:hover,.communes button:focus{background:#e8f5e9;outline:none}.communes small{display:block;font-size:13px;color:#5b6f61}
.etat-commune{margin:8px 0 0;font-size:15px;color:#fff}.etat-commune:empty{display:none}
.choix{display:flex;flex-wrap:wrap;align-items:center;gap:8px;max-width:900px;margin:0;font-size:14px;color:#e3f1e6}
.choix a,.choix button{padding:7px 13px;border-radius:999px;border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.1);font:inherit;font-weight:700;color:#fff;text-decoration:none;cursor:pointer}
.choix a:hover,.choix button:hover{background:rgba(255,255,255,.24)}.lec .petit{margin:12px 0 0;font-size:12.5px;color:#cfe3d3}
.lecture article.outil{max-width:980px;margin:0 auto}.lecture .outil>h2:first-of-type{margin-top:0}
.resultat{margin:0 0 44px;padding:26px 28px 28px;border-radius:24px;background:#fff;border:1px solid #cfe3d3;box-shadow:0 14px 40px rgba(26,71,49,.1);scroll-margin-top:84px}
.lecture .resultat h2{margin:0 0 6px;font-size:30px;outline:none}.lecture .resultat h2::before{display:none}.lecture .resultat .zone-nom{margin:0 0 18px;font-size:16px;color:#3b4d41}
.lecture .resultat .avis{margin:0 0 18px;padding:14px 16px;border-radius:14px;background:#fff8e1;border:1px solid #ecd9a8;font-size:16px;line-height:1.55;color:#4a3a00}
.lecture .resultat h3,.zone h3{margin:28px 0 12px;font-size:20px}
.dates{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:0;padding:0;list-style:none}
.lecture article .dates li{display:flex;flex-direction:column;gap:2px;margin:0;padding:14px 16px;border-radius:18px;background:#f6f8f4;border:1px solid #dfe8e1;font-size:15px;line-height:1.35}
.dates li>span{font-size:22px;line-height:1.3}.dates b{font-weight:600;color:#3b4d41}.dates strong{font-size:19px;line-height:1.25;color:#1a4731}.dates small{margin-top:auto;padding-top:4px;font-size:13.5px;color:#5b6f61}
.lecture article .dates .proche{background:#e8f5e9;border-color:#43a047;box-shadow:inset 0 0 0 1px #43a047}.dates .proche small{font-weight:700;color:#1a4731}
.frise{margin:0;padding:18px 20px 12px;border-radius:18px;background:#fff;border:1px solid #dfe8e1}
.frise .legende{display:flex;flex-wrap:wrap;gap:4px 18px;margin:0 0 10px;font-size:14px;color:#3b4d41}.legende span{display:flex;align-items:center;gap:7px}.legende i{display:inline-block;width:26px;height:12px}
.legende .auj{display:none}.avec-jour .auj{display:flex}.frise .auj i{width:2px;height:16px;border:none;border-radius:0;background:#b3261e}.frise i{border-radius:4px;border:1.5px solid #2e7d32;background:repeating-linear-gradient(135deg,#81c784 0 2px,#f1f8f2 2px 6px)}.frise i.plein{background:#2e7d32;border-color:#2e7d32}
.tete-mois,.frise .piste{display:grid;grid-template-columns:repeat(12,1fr)}.tete-mois{margin-left:250px;font-size:12.5px;color:#5b6f61}.tete-mois span{text-align:center}.tete-mois b{display:none;font-weight:700}.tete-mois em{font-style:normal}
.tete-mois .ce-mois{border-radius:6px;background:#1a4731;color:#fff;font-weight:700}
.frise ul{margin:0;padding:0;list-style:none}.lecture article .frise li{display:grid;grid-template-columns:234px 1fr;gap:0 16px;align-items:center;margin:0;padding:7px 0;border-top:1px solid #eef3ef;font-size:14px;line-height:1.35}
.frise .nom{font-size:15px;font-weight:700;color:#1a4731}.frise .quand{grid-row:2;font-size:13px;color:#3b4d41}
.frise .piste{position:relative;grid-column:2;grid-row:1/3;align-self:stretch;min-height:34px;background:repeating-linear-gradient(90deg,#e3ebe5 0 1px,transparent 1px calc(100%/12));background-size:100% 100%}
.piste i{position:absolute;top:50%;height:18px;margin-top:-9px}.piste i+i{box-shadow:-2px 0 0 #fff}
.avec-jour .piste::after{content:"";position:absolute;left:var(--jour);top:0;bottom:0;width:2px;margin-left:-1px;background:#b3261e}
.mois{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;align-items:start}
.mois details{border:1px solid #dfe8e1;border-radius:16px;background:#fff}.mois summary,.zone>summary{cursor:pointer;list-style:none;display:flex;align-items:center;justify-content:space-between;gap:10px}
.mois summary{padding:13px 16px;font-size:17px;font-weight:800;color:#1a4731}.mois summary::-webkit-details-marker,.zone>summary::-webkit-details-marker{display:none}
.mois summary::after,.zone>summary::after{content:"▾";flex:none;margin-left:auto;font-size:16px;color:#2e7d32}.mois [open]>summary::after,.zone[open]>summary::after{content:"▴"}
.mois .ce-mois{border-color:#43a047;box-shadow:inset 0 0 0 1px #43a047}.mois .ce-mois summary em{padding:2px 10px;border-radius:999px;background:#1a4731;color:#fff;font-size:12px;font-style:normal;font-weight:700}
.mois ul{margin:0;padding:0 16px 12px;list-style:none}.lecture article .mois li{display:flex;gap:10px;margin:0;padding:8px 0;border-top:1px solid #eef3ef;font-size:15.5px;line-height:1.5}.mois li>span{flex:none;width:22px;text-align:center}
.lecture article .mois li p{margin:0;font-size:15.5px;line-height:1.5}.mois li b{color:#1a4731}
.lecture .resultat .app.fin{margin:18px 0 0}.partage{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;margin:22px 0 0;font-size:15px}.partage button,.partage a{padding:11px 18px;border-radius:12px;border:1px solid #1a4731;background:#fff;font:inherit;font-weight:700;color:#1a4731;text-decoration:none;cursor:pointer}
.lecture .sans-antimousse .antimousse{display:none}.zones{display:grid;gap:12px;margin:16px 0}.zone{border:1px solid #dfe8e1;border-radius:18px;background:#fff}.zone>summary{padding:15px 18px}
.zone>summary b{font-size:18px;color:#1a4731}.zone>summary span{flex:1;font-size:14.5px;line-height:1.4;color:#5b6f61}.zone>summary em{flex:none;font-style:normal;font-size:14.5px;font-weight:700;color:#2e7d32}
.zone .cal{padding:4px 18px 18px;scroll-margin-top:150px}.lecture .zone .ici{margin:0;font-size:16px}
.lecture .tableau small{display:block;font-size:13px;line-height:1.4;color:#5b6f61}.tableau a{font-weight:700}
.lecture .outil .faq{grid-template-columns:repeat(2,minmax(0,1fr))}
@media(max-width:760px){.dates{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.mois,.lecture .outil .faq{grid-template-columns:1fr}
.tete-mois{margin-left:0}.tete-mois em{display:none}.tete-mois b{display:block}
.lecture article .frise li{display:flex;flex-wrap:wrap;justify-content:space-between;gap:1px 10px;padding:9px 0 11px}.frise .piste{flex:0 0 100%;min-height:22px;margin-top:4px}
.piste i{height:16px;margin-top:-8px}}
@media(max-width:640px){.outil-tete .fond{height:150px}.outil-tete.lec::after{background:linear-gradient(180deg,rgba(18,53,36,.05) 0,rgba(18,53,36,.4) 70px,#123524 150px)}.outil-tete .in{padding-top:84px}.outil-tete .chapo{font-size:16px}.lecture .tableau small{display:none}.resultat{margin:0 -4px 36px;padding:20px 16px}.lecture .resultat h2{font-size:24px}.frise{padding:14px 12px 6px}
.commune .champ{flex-wrap:wrap;padding:6px 8px 8px 14px}.commune .btn{width:100%}.lecture article .dates li{padding:12px}.dates strong{font-size:17px}
.zone>summary{flex-wrap:wrap;padding:14px 16px}.zone>summary span{order:3;flex:0 0 100%}.zone .cal{padding:4px 12px 14px}}`;

// Textes du script ; {nom}, {alt} et {n} sont remplis dans la page
const messages = () => Object.fromEntries(Object.entries({
  encours: t("en ce moment"), auj: t("aujourd'hui"), demain: t("demain"), jours: t("dans {n} jours"), mois: t("dans {n} mois"),
  normale: t("Dates d'une année normale : un hiver doux les avance, un printemps froid les retarde."),
  hors: t("Pas encore de calendrier pour {nom}"),
  montagne: t("⛰️ {nom} est à {alt} d'altitude : ces dates ne sont pas faites pour la haute montagne, où le printemps arrive plus tard. Attendez un sol à 8 °C pour la première tonte, à 10 °C pour semer."),
  altitude: t("⛰️ Dates clés calculées pour {alt} d'altitude. L'année et les gestes ci-dessous sont ceux de la plaine : comptez {n} jours de plus au printemps, {n} de moins à l'automne."),
  septembre: t("en septembre"),
  panne: t("La recherche de communes ne répond pas. Choisissez votre région ci-dessous."),
  ...(avecRegion() && { panneAlerte: t("La recherche de communes ne répond pas. Réessayez dans un instant.") }),
  introuvable: t("Commune introuvable. Vérifiez l'orthographe, tapez le code postal ou choisissez votre région."),
  plusieurs: t("{n} communes trouvées : choisissez la vôtre."), recherche: t("Recherche de votre commune…"),
  position: t("Position non disponible. Tapez votre commune ou choisissez votre région."),
  partage: t("Le calendrier complet de la pelouse :"), copie: t("✅ Lien copié"),
}).map(([cle, texte]) => [cle, typo(texte)]));

// Script de la page : compte à rebours, mois en cours, mesure et partage ; avec plusieurs zones, commune (recherche, position,
// région, lien #commune=…, dernière commune de l'appareil) → calendrier de sa zone placé en tête
const script = () => { const zones = zonesPage(); return `<script>(function(){
var Z=${JSON.stringify(Object.fromEntries(zones.map((c) => [c, { l: nomZone(c), ou: dansZone(c), r: regions(c) }])))},M=${JSON.stringify(messages())};
function q(s,p){return (p||document).querySelector(s);}function qa(s,p){return [].slice.call((p||document).querySelectorAll(s));}
var res=q("#mon-calendrier"),titre=q("#titre-resultat"),actuel=null,lieuActuel=null;
var auj=new Date().toLocaleDateString("fr-CA",{timeZone:"Europe/Paris"}),an=+auj.slice(0,4),mois=+auj.slice(5,7),j=+auj.slice(8),T0=Date.parse(auj);
function date(md,an){md=md.split("-");return Date.UTC(an,md[0]-1,md[1]);}
/* Compte à rebours de chaque date clé : prochaine date à venir, ou période en cours */
function rebours(l){var proche=null,min=1e9;qa("li",l).forEach(function(e){e.className="";var du=e.getAttribute("data-du"),au=e.getAttribute("data-au"),t=date(du,an),encours=au&&T0>=t&&T0<=date(au,an);
if(!encours&&t<T0)t=date(du,an+1);var n=encours?0:Math.round((t-T0)/864e5),s=q("small",e)||e.appendChild(document.createElement("small"));e.setAttribute("data-jours",n);
s.textContent=encours?M.encours:n===0?M.auj:n===1?M.demain:n<100?M.jours.replace("{n}",n):M.mois.replace("{n}",Math.round(n/30.4));if(n<min){min=n;proche=e;}});if(proche)proche.className="proche";}
qa(".dates").forEach(rebours);
/* Mois en cours en premier, ouvert avec le suivant ; trait du jour sur l'année */
qa(".mois").forEach(function(l){for(var i=1;i<mois;i++)l.appendChild(l.firstElementChild);var d=l.children;d[0].open=d[1].open=true;d[0].className="ce-mois";d[0].firstElementChild.insertAdjacentHTML("beforeend"," <em>"+M.encours+"</em>");});
qa(".frise").forEach(function(e){e.className+=" avec-jour";e.style.setProperty("--jour",((mois-1+(j-.5)/new Date(an,mois,0).getDate())/12*100).toFixed(2)+"%");q(".tete-mois",e).children[mois-1].className="ce-mois";});
/* Mesure : zone, pays et moyen d'accès, jamais la commune */
function note(etape,meta){if(mesure.connecte)return;meta.source=mesure.origine;mesure.noter(etape,meta);}
function compter(zone,pays,acces){mesure.humain(function(){if(mesure.premiere("mg360_calendrier_"+(zone||"hors")))note("calendrier_pelouse",{zone:zone||"hors",pays:pays,acces:acces});});}
/* Titre : le lieu et sa première tonte à venir, sinon sa prochaine date */
function entete(lieu){var l=q(".dates",res),t=q("[data-id=tonte]",l),avant=mois>10||T0<=date(t.getAttribute("data-du"),an);titre.textContent=lieu+"${enFrancais() ? "," : ":"} "+(avant?t:q(".proche",l)).getAttribute("data-phrase");}
${parCommune() ? recherche() : `actuel=${JSON.stringify(zones[0])};lieuActuel={};entete(Z[actuel].ou);compter(actuel,${JSON.stringify(laPage().pays[0])},"page");`}
/* Partage : lien vers cette page avec la commune */
q(".partage button").addEventListener("click",function(){var x=lieuActuel,l=location.origin+location.pathname+"?utm_source=partage&utm_medium=lien&utm_campaign=${CAMPAGNE}"+(x.nom?"#commune="+encodeURIComponent(x.nom+(x.departement?", "+x.departement:"")):x.zone?"#"+x.zone.replace("_","-"):""),t=titre.textContent+". "+M.partage,s=q(".partage span");
if(navigator.share){navigator.share({title:document.title,text:t,url:l}).then(function(){note("partage_calendrier",{canal:"menu",zone:actuel});}).catch(function(){});}
else if(navigator.clipboard)navigator.clipboard.writeText(t+" "+l).then(function(){s.textContent=M.copie;note("partage_calendrier",{canal:"copie",zone:actuel});}).catch(function(){s.textContent=l;});else s.textContent=l;});
})();</script>`; };
const recherche = () => `var C=${JSON.stringify({ france: enFrancais() ? CLIMAT.france : [], defaut: CLIMAT.defaut, pays: paysDe(langueSite().code), antimousse: ACTIONS.antimousse.pays, altitude: CLIMAT.altitude })},LOCALE=${JSON.stringify(langueSite().locale)};
${zoneDe}
${zoneDuLieu}
var K="mg360_visiteur_commune",f=q("#commune"),champ,choix,etat,voie,numero=0,minuteur;
var ancre=location.hash.slice(1),demande="",avant=document.referrer.split(/[?#]/)[0],origine=/\\/(conseils|ratgeber)$/.test(avant)?"rubrique":/\\/(conseils|ratgeber)\\/[^/]+$/.test(avant)?"article":"lien";
if(/^commune=/.test(ancre)){try{demande=decodeURIComponent(ancre.slice(8)).trim().slice(0,80);}catch(e){}history.replaceState(null,"",location.pathname+location.search);}
if("IntersectionObserver" in window)new IntersectionObserver(function(e){document.body.classList.toggle("commune-vue",e[0].isIntersecting);}).observe(f);
function dire(t){etat.textContent=t;}
function sansAccent(s){return s.normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();}
function a(nom){return ${enFrancais() ? `/^Le /.test(nom)?"Au "+nom.slice(3):/^Les /.test(nom)?"Aux "+nom.slice(4):"À "+nom` : `${JSON.stringify(t("À {nom}"))}.replace("{nom}",nom)`};}
/* Calendrier de la zone placé en tête (déplacé, pas copié) */
function placer(zone){if(actuel===zone)return;["dates","annee"].forEach(function(m){var ou=q("[data-place="+m+"]",res);if(actuel)q("#z-"+actuel+" [data-morceau="+m+"]").appendChild(ou.firstElementChild);ou.appendChild(q("#z-"+zone+" [data-morceau="+m+"]").firstElementChild);});
qa(".zone .ici").forEach(function(e){e.hidden=e.parentNode.id!=="z-"+zone;});actuel=zone;}
/* Dates clés à l'altitude de la commune (même règle que zoneEnAltitude, src/lib/zoneClimat.mjs), à partir de celles de la zone */
function ecrite(d){return d.toLocaleDateString(LOCALE,{day:"numeric",month:"long",timeZone:"UTC"})${enFrancais() ? `.replace(/^1 /,"1er ")` : ""}.replace(" ","\\u00a0");}
function decalerDates(zone,alt){var A=C.altitude,n=Math.max(0,Math.min(alt||0,A.max)-A.de)/100,sud=A.sud.indexOf(zone)>=0;
qa(".dates li",res).forEach(function(e){var id=e.getAttribute("data-id"),base=e.getAttribute("data-base").split(","),s=q("strong",e);if(!e.origine)e.origine=[s.textContent,e.getAttribute("data-phrase")];
var texte=e.origine.slice(),pas=id==="printemps"?[sud?A.debutPrintempsSud:A.debutPrintemps,A.finPrintemps]:id==="automne"?[A.automne,A.automne]:id==="derniere"?[0,0]:[A.tonte],tard=false;
base.forEach(function(md,i){var avant=new Date(date(md,2027)),d=new Date(+avant+Math.round(pas[i]*n)*864e5);if(id==="scarif"&&d>date("4-30",2027)){tard=d-date("4-30",2027)>7*864e5;d=new Date(date("4-30",2027));}
e.setAttribute(i?"data-au":"data-du",(d.getUTCMonth()+1)+"-"+d.getUTCDate());texte=texte.map(function(x){return x.replace(ecrite(avant),"\\u0001"+i);});base[i]=d;});
texte=texte.map(function(x){base.forEach(function(d,i){if(d.getTime)x=x.replace("\\u0001"+i,ecrite(d));});return x;});s.textContent=texte[0];e.setAttribute("data-phrase",texte[1]);
if(id==="scarif"&&tard){s.textContent=M.septembre;e.setAttribute("data-du","9-1");}});
rebours(q(".dates",res));return Math.round(A.tonte*n);}
/* Région envoyée avec la demande du calendrier à imprimer (encart « recevoir ») */
function regionEncart(zone){var e=q("#recevoir"),r=e&&q(".offre",e);if(!e)return;if(zone)e.setAttribute("data-region",zone.replace("_","-"));else e.removeAttribute("data-region");if(r){r.hidden=!zone;if(zone)q("span",r).textContent=Z[zone].l;}}
${avecAlerte() ? scriptAlerte(CLIMAT.altitude.max) : ""}
function afficher(lieu,acces){var zone=lieu.zone||zoneDuLieu(C,lieu);dire("");choix.hidden=true;lieuActuel=lieu;regionEncart(zone);
res.classList.toggle("sans-antimousse",!!lieu.pays&&C.antimousse.indexOf(lieu.pays)<0);q(".suite",res).hidden=!zone;q(".zone-nom",res).hidden=!zone;q("#montagne").hidden=true;q("#non-couvert").hidden=!!zone;
if(!zone){titre.textContent=M.hors.replace("{nom}",lieu.nom);}
else{placer(zone);var retard=decalerDates(zone,lieu.alt);entete(lieu.nom?a(lieu.nom):Z[zone].ou);
q(".zone-nom",res).textContent=(${enFrancais() ? `lieu.pays&&lieu.pays!=="FR"?"Mêmes dates que notre zone "+Z[zone].l+" ("+Z[zone].r+").":"Zone "+Z[zone].l+" : "+Z[zone].r+"."` : `Z[zone].l+" ("+Z[zone].r+")."`})+" "+M.normale;
if(retard>2){q("#montagne").hidden=false;q("#montagne").textContent=(lieu.alt>=C.altitude.max?M.montagne:M.altitude).replace("{nom}",lieu.nom).replace("{alt}",Math.round(lieu.alt)+"\\u00a0m").replace(/\\{n\\}/g,retard);}}
${avecAlerte() ? "proposerAlerte(lieu,zone);" : ""}res.hidden=false;if(lieu.nom){q("#ville").value=lieu.nom;if(lieu.lat)try{localStorage.setItem(K,JSON.stringify(lieu));}catch(e){}}
${enFrancais() ? `/* Plan de printemps de l'app, sans compte : pour la région choisie, sinon pour la commune gardée sur l'appareil */
qa('a[href*="/printemps?"]').forEach(function(l){var u=new URL(l.href);if(lieu.zone)u.searchParams.set("region",zone);else u.searchParams.delete("region");l.href=u.href;});
` : ""}if(acces!=="memoire"){var ou=acces==="alerte"&&!q("#alerte").hidden?q("#alerte"):res;ou.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion:reduce)").matches?"auto":"smooth"});(ou===res?titre:q("input",ou)).focus({preventScroll:true});}
compter(zone,lieu.pays||null,acces);}
/* Recherche de commune de l'app (api/communes.cjs) : nom ou code postal, pays couverts d'abord */
function lieux(nom){return fetch("/api/weather?langue=${langueSite().code}&commune="+encodeURIComponent(nom)).then(function(r){if(!r.ok)throw 0;return r.json();});}
function proposer(l){choix.textContent="";l.forEach(function(x){var li=document.createElement("li"),b=document.createElement("button"),s=document.createElement("small");b.type="button";b.textContent=x.nom;s.textContent=x.detail;b.appendChild(s);b.addEventListener("click",function(){afficher(x,voie);});li.appendChild(b);choix.appendChild(li);});choix.hidden=!l.length;}
function chercher(nom,valider,acces,dep){var n=++numero;if(nom.length<2){choix.hidden=true;return;}
lieux(nom).then(function(l){if(n!==numero)return;var x=dep&&l.filter(function(x){return sansAccent(x.departement||x.detail)===dep;})[0];if(x)return afficher(x,acces);if(!l.length){choix.hidden=true;if(valider)dire(M.introuvable);return;}
var s=sansAccent(nom).replace(/^.*\\d{4,5} /,""),exacts=l.filter(function(x){return C.pays[x.pays]&&sansAccent(x.nom)===s;});
if(valider&&(l.length===1||exacts.length===1))return afficher(exacts[0]||l[0],acces||voie);
if(valider)dire(M.plusieurs.replace("{n}",l.length));proposer(l);}).catch(function(){if(n===numero&&valider)dire(${avecRegion() ? `voie==="alerte"?M.panneAlerte:` : ""}M.panne);});}
/* Champ de recherche : celui de l'en-tête${avecRegion() ? `, et celui de l'alerte quand une région est choisie` : ""} ; acces : par où la commune est donnée */
function brancher(f,acces){var c=q("input",f),l=q("ul",f),p=q("p",f);function ici(){champ=c;choix=l;etat=p;voie=acces;}
c.addEventListener("input",function(){ici();clearTimeout(minuteur);dire("");minuteur=setTimeout(function(){chercher(champ.value.trim(),false);},300);});
f.addEventListener("submit",function(e){e.preventDefault();ici();clearTimeout(minuteur);chercher(champ.value.trim(),true);});
f.addEventListener("keydown",function(e){var b=qa("button",l),i=b.indexOf(document.activeElement);if(e.key==="Escape"){l.hidden=true;c.focus();}
if(l.hidden||(e.key!=="ArrowDown"&&e.key!=="ArrowUp"))return;e.preventDefault();i+=e.key==="ArrowDown"?1:-1;(b[i]||c).focus();});
document.addEventListener("click",function(e){if(!f.contains(e.target))l.hidden=true;});return ici;}
${avecRegion() ? `brancher(q("#alerte-commune"),"alerte");` : ""}var enTete=brancher(f,"commune");enTete();
qa("a[data-zone]").forEach(function(l){l.addEventListener("click",function(e){e.preventDefault();afficher({zone:l.getAttribute("data-zone")},"region");});});
/* Position : nom de la commune (OpenStreetMap), puis la même recherche : la plus proche (30 km au plus) donne le pays et l'altitude */
function proche(l,la,lo){var m=null,d=.1;l.forEach(function(x){var e=Math.pow(x.lat-la,2)+Math.pow((x.lon-lo)*.7,2);if(e<d){d=e;m=x;}});return m;}
var pos=q("#position");if(navigator.geolocation)pos.hidden=false;
pos.addEventListener("click",function(){enTete();dire(M.recherche);navigator.geolocation.getCurrentPosition(function(g){var la=g.coords.latitude,lo=g.coords.longitude;
fetch("https://nominatim.openstreetmap.org/reverse?lat="+la+"&lon="+lo+"&format=json&accept-language=${langueSite().code}").then(function(r){return r.json();}).then(function(d){var v=d.address||{},nom=v.city||v.town||v.village||v.municipality||"",p=String(v.country_code||"").toUpperCase(),land=((C.pays[p]||{}).regions||{})[v.state];if(!nom)throw 0;
return lieux(nom).then(function(l){afficher(proche(l,la,lo)||{nom:nom,lat:la,lon:lo,pays:p,departement:(land?v.state:v.county)||"",alt:null},"position");});}).catch(function(){dire(M.panne);});
},function(){dire(M.position);},{timeout:10000,maximumAge:6e5});});
/* À l'ouverture : commune ou région de l'adresse, sinon la dernière commune de l'appareil */
ancre=ancre.replace("-","_");
if(demande){champ.value=demande.split(",")[0].trim();chercher(champ.value,true,origine,sansAccent(demande.split(",").slice(1).join(",")));}
else if(Z[ancre])afficher({zone:ancre},"lien");
else{var m=null;try{m=JSON.parse(localStorage.getItem(K));}catch(e){}if(m&&m.lat&&m.lon){if(m.pays)afficher(m,"memoire");
else lieux(m.nom).then(function(l){var x=proche(l,m.lat,m.lon);if(x)afficher(x,"memoire");}).catch(function(){});}}`;

const FOND = "/images/conseils/pelouse-en-tete";
// Guides liés, dans l'ordre : les 3 premiers publiés sur le site dans cette langue (celui de STA est réduit)
export const GUIDES_CALENDRIER = ["calendrier-entretien-pelouse", "premiere-tonte-printemps", "semer-gazon-printemps", "scarifier-pelouse", "pelouse-en-mars", "preparer-pelouse-printemps"];

// articles : ceux du site dans la langue de la page ; versions : adresse de la page dans chaque langue publiée
export function calendrierPage(articles, versions) {
  const { code, site, guides, calendrier: chemin } = langueSite(), zones = zonesPage(), plusieurs = parCommune();
  const imprimer = enFrancais() && CALENDRIER_OFFERT; // calendrier à imprimer et email du vendredi : en français
  const nom = t("Le calendrier de ma pelouse"), titre = t("Calendrier gazon par commune : 1re tonte, semis, engrais");
  const description = t("Tapez votre commune : date de la première tonte, périodes de semis, engrais et scarification de votre région. Calendrier gazon gratuit, {suite}.", { suite: imprimer ? "en ligne et à imprimer" : t("sans inscription") });
  const faq = questions().map(([question, reponse]) => ({ question, reponse }));
  const jsonLd = { "@context": "https://schema.org", "@graph": [
    { "@type": "WebApplication", name: nom, url: `${site}${chemin}`, description, inLanguage: code, applicationCategory: "UtilitiesApplication",
      operatingSystem: "Web", isAccessibleForFree: true, offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
      publisher: { "@type": "Organization", name: "Mongazon360", url: `${SITE}/a-propos`, logo: { "@type": "ImageObject", url: `${SITE}/icon-512x512.png` } } },
    { "@type": "BreadcrumbList", itemListElement: [...(enFrancais() ? [{ name: "Accueil", item: `${SITE}/` }] : []), { name: t("Conseils gazon"), item: `${site}${guides}` },
      { name: nom, item: `${site}${chemin}` }].map((x, i) => ({ "@type": "ListItem", position: i + 1, ...x })) },
    { "@type": "FAQPage", mainEntity: faq.map((x) => ({ "@type": "Question", name: x.question, acceptedAnswer: { "@type": "Answer", text: x.reponse } })) } ] };

  const formulaire = plusieurs ? `
<form class="commune" id="commune" action="${chemin}#regions" method="get" role="search"><label for="ville">${t("Votre commune ou votre code postal")}</label>
<div class="champ"><span aria-hidden="true">📍</span><input id="ville" type="search" placeholder="${t("Orléans, 45000…")}" autocomplete="off" enterkeyhint="search" required minlength="2" maxlength="80" aria-describedby="etat-commune" /><button class="btn" type="submit">${t("Voir mon calendrier")}</button></div>
<ul class="communes" id="communes" aria-label="${t("Communes trouvées")}" hidden></ul><p class="etat-commune" id="etat-commune" role="status" aria-live="polite"></p></form>
<p class="choix"><button type="button" id="position" hidden>🧭 ${t("Ma position")}</button><span>${typo(t("ou votre région :"))}</span>${zones.map((c) => `<a href="#${ancre(c)}" data-zone="${c}">${nomZone(c)}</a>`).join("")}</p>
<p class="petit">${typo(t("Votre commune n'est gardée que sur votre appareil. Recherche : Open-Meteo et OpenStreetMap."))}</p>` : "";
  const avant = `<section class="ent lec outil-tete" aria-labelledby="titre-calendrier"><img class="fond" src="${FOND}-800.webp" srcset="${FOND}-800.webp 800w, ${FOND}-1600.webp 1600w" sizes="100vw" alt="" fetchpriority="high" /><div class="in">
<nav class="crumb" aria-label="${t("Fil d'Ariane")}">${enFrancais() ? `<a href="/">Accueil</a> › ` : ""}<a href="${guides}">${t("Conseils gazon")}</a> › ${t("Calendrier")}</nav>
<h1 id="titre-calendrier">${nom}</h1>
<p class="chapo">${typo(t("Première tonte, semis, engrais, scarification : les dates de votre commune et les gestes de l'année, mois par mois. Gratuit, sans inscription."))}</p>${formulaire}</div></section>`;

  // Appel à créer un compte : plan de printemps de décembre à février, plan jour par jour ensuite (éléments data-hiver)
  const appel = (theme, hiver) => `<aside class="app fin" data-hiver${hiver ? " hidden" : ""}><span class="ico" aria-hidden="true">${theme.icone}</span><div><strong>${typo(esc(t(theme.titre)))}</strong><p>${typo(esc(t(theme.texte)))}</p><a class="btn" href="${lien(theme.cible, `${theme.id}-calendrier`, CAMPAGNE)}">${esc(t(theme.bouton))}</a></div></aside>`;
  // Une seule zone : ses dates et son année sont écrites en tête, sinon placées là par le script
  const [seule] = zones, annee = (c) => `<div>${blocAnnee(c)}${blocMois(c)}</div>`;
  const resultat = `<section class="resultat" id="mon-calendrier" aria-labelledby="titre-resultat"${plusieurs ? " hidden" : ""}><h2 id="titre-resultat" tabindex="-1">${plusieurs ? "" : typo(`${dansZone(seule)}: ${esc(cles(seule)[1].phrase)}`)}</h2><p class="zone-nom">${plusieurs ? "" : typo(t("Dates d'une année normale : un hiver doux les avance, un printemps froid les retarde."))}</p>
${plusieurs ? `<p class="avis" id="montagne" hidden></p><p class="avis" id="non-couvert" hidden>${typo(enFrancais() ? "Nos dates sont faites pour la France métropolitaine, la Belgique, le Luxembourg et la Suisse. Pour les bons gestes, quel que soit votre jardin :"
    : t("Ce calendrier est fait pour l'Allemagne, l'Autriche, le Luxembourg et la Suisse. Pour les bons gestes, quel que soit votre jardin :"))} <a href="${guides}">${t("lire nos guides")}</a>.</p>
` : ""}<div class="suite"><div data-place="dates">${plusieurs ? "" : blocDates(seule)}</div>${avecAlerte() ? encartAlerte() : ""}${avecApp() ? appel(THEME.plan, false) + (PRINTEMPS ? appel(PRINTEMPS, true) : "") : ""}
<div data-place="annee">${plusieurs ? "" : typo(annee(seule))}</div><p class="partage"><button type="button">${t("📤 Partager ce calendrier")}</button>${imprimer ? `<a href="#recevoir">🖨️ Le recevoir à imprimer</a>` : ""}<span role="status"></span></p></div></section>`;

  const tableau = () => `<div class="tableau"><table><thead><tr><th>${t("Région")}</th><th>${t("1re tonte")}</th><th>${t("Scarification")}</th><th>${t("Semis de printemps")}</th><th>${t("Semis d'automne")}</th></tr></thead><tbody>${zones.map((c) => `<tr><td><a href="#${ancre(c)}" data-zone="${c}">${nomZone(c)}</a><small>${esc(regions(c))}</small></td><td>${jour(DATES[c].tonte)}</td><td>${jour(DATES[c].scarif)}</td><td>${periode(DATES[c].printemps)}</td><td>${periode(DATES[c].automne)}</td></tr>`).join("")}</tbody></table></div>`;
  const zone = (c) => `<details class="zone" id="z-${c}"><summary><b>${nomZone(c)}</b><span>${esc(majuscule(regions(c)))}</span><em>${libelle(t("1re tonte"), jour(DATES[c].tonte))}</em></summary><p class="cal ici" hidden>${typo(t("C'est votre calendrier : il est affiché en haut de la page."))} <a href="#mon-calendrier">${t("Le revoir")}</a></p>
<div class="cal" id="${ancre(c)}"><div data-morceau="dates">${blocDates(c)}</div><div data-morceau="annee">${annee(c)}</div></div></details>`;
  const regionsPage = plusieurs ? `
<h2 id="regions">${t("Les dates des {n} régions", { n: zones.length })}</h2>
<p>${typo(enFrancais() ? `Le printemps n'arrive pas en même temps à Nice et à Strasbourg : la première tonte se fait du ${jours("sud")} au ${jours("nord_est")}. Votre commune décide de votre zone ; les régions ci-dessous sont des repères.`
    : t("Le printemps n'arrive pas partout en même temps : la première tonte se fait du {debut} au {fin}. Votre commune décide de votre région.", { debut: jours(zones[0]), fin: jours(zones.at(-1)) }))}</p>
${typo(tableau())}
<h2 id="calendriers">${t("Le calendrier de chaque région")}</h2><div class="zones">${zones.map((c) => typo(zone(c))).join("")}</div>` : "";

  const lies = GUIDES_CALENDRIER.map((s) => articles.find((x) => (x.original || x).slug === s)).filter(Boolean).slice(0, 3).map((o) => {
    const { slug } = o.original || o, ids = themesRubrique(slug).map((r) => r.id);
    const image = aImage("vignettes", slug) ? `<img src="/images/conseils/vignettes/${slug}.webp" alt="" loading="lazy" width="480" height="300" />` : `<span class="vignette" aria-hidden="true">${iconeTheme(ids)}</span>`;
    return `<a class="fiche" href="${guides}/${o.slug}">${image}<span class="c"><span class="et">${etiquette(ids, o.saison)}</span><b>${typo(esc(o.title))}</b><span class="d">${typo(esc(o.description))}</span></span></a>`;
  }).join("");

  const body = `<article class="outil">${resultat}${regionsPage}
${imprimer ? `<h2 id="a-imprimer">Le calendrier ${CALENDRIER_OFFERT} à imprimer (PDF)</h2>
${encartEmail(CAMPAGNE, true)}` : ""}
<h2 id="sources">${t("D'où viennent ces dates ?")}</h2>
<p>${typo([avecApp() ? t("De la base agronomique de Mongazon360, la même que celle de l'application.") : t("De la base agronomique de Mongazon360."),
  t("Ce sont des repères pour un gazon universel sur un sol ordinaire : la météo de l'année les avance ou les retarde. Le vrai signal est la température du sol : à 8 °C, l'herbe repousse ; à 10 °C, les graines germent."),
  avecApp() && t("Dans l'application, la date de la première tonte est ajustée chaque jour à la météo de votre jardin, du 1er février au 30 avril.")].filter(Boolean).join(" "))}</p>
<h2 id="questions-frequentes">${t("Questions fréquentes")}</h2><div class="faq">${faq.map((x) => `<div class="qr"><h3>${typo(esc(x.question))}</h3><p>${typo(esc(x.reponse))}</p></div>`).join("")}</div>
${enFrancais() && !imprimer ? encartEmail(CAMPAGNE) : ""}</article>
<section class="lies"><h2>${t("À lire aussi")}</h2><div class="cartes-lies">${lies}</div></section>${script()}${SCRIPT_LECTURE}`;
  return page({ title: `${titre} — Mongazon360®`, description, path: chemin, ogType: "website", jsonLd, body, campagne: CAMPAGNE, lecture: true, avant, versions,
    style: CSS_MAGAZINE + CSS_LECTURE + (enFrancais() || avecAlerte() ? CSS_EMAIL : "") + (avecAlerte() ? CSS_ALERTE : "") + CSS_CALENDRIER });
}
