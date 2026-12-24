// scripts/calendrierPelouse.mjs — page « Le calendrier de ma pelouse » (/calendrier-pelouse), outil gratuit du site (décision
// de Jordan du 12/12/2026) : le visiteur tape sa commune, la page affiche les dates de sa zone (révision, première tonte,
// scarification, semis), l'année d'un coup d'œil et les gestes mois par mois. Toutes les dates viennent des règles communes à
// l'app, tirées de la base de connaissances : zones (zonesClimat.json), dates et besoins en eau (zonesGazon.json), mois des
// actions (calendrierActions.json), hauteurs de tonte (tonteGazon.json) ; aucune règle propre à cette page.
// Page statique : le calendrier complet des 7 zones est dans la page (lisible sans JavaScript et par Google) ; le script place
// celui de la commune en tête. Commune cherchée chez Open-Meteo, position nommée par OpenStreetMap (comme l'accueil visiteur) ;
// elle reste sur l'appareil (même clé que l'accueil visiteur) : ni notre serveur ni la mesure ne la reçoivent (lien partagé :
// #commune=…, un fragment d'adresse que le navigateur n'envoie pas). Mesure : étape « calendrier_pelouse » de funnel_events
// (zone, pays, moyen d'accès), une fois par zone et par onglet, au premier geste ; « partage_calendrier » pour un partage.
import { readFileSync } from "node:fs";
import { page, lien, esc, typo, THEME, PRINTEMPS, SUPABASE_URL, SUPABASE_ANON, HUMAIN, CSS_MAGAZINE, CSS_LECTURE, CSS_EMAIL, SCRIPT_LECTURE,
  encartEmail, CALENDRIER_OFFERT, themesRubrique, aImage, etiquette, iconeTheme } from "./conseils-template.mjs";
import { zoneDe, zoneDuLieu } from "../src/lib/zoneClimat.mjs";
import { ROBOT_UA } from "../src/lib/platform.js";

const SITE = "https://mongazon360.fr";
const CHEMIN = "/calendrier-pelouse";
const CAMPAGNE = "calendrier-pelouse";
const lire = (fichier) => JSON.parse(readFileSync(new URL(`../src/lib/${fichier}`, import.meta.url), "utf8"));
export const ZONES = lire("zonesGazon.json");
const ACTIONS = lire("calendrierActions.json"), CLIMAT = lire("zonesClimat.json");
export const GAZONS = lire("tonteGazon.json").types;
const TONTE = GAZONS.universel;

export const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const ABREGES = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juill.", "août", "sept.", "oct.", "nov.", "déc."];
export const majuscule = (t) => t[0].toUpperCase() + t.slice(1);
// Zones, de la première tonte la plus précoce à la plus tardive ; « ou » : début des phrases
const OU = { sud: "Dans le Sud", corse: "En Corse", sud_ouest: "Dans le Sud-Ouest", ouest: "Dans l'Ouest", centre: "Dans le Centre",
  nord: "Dans le Nord", nord_est: "Dans le Nord-Est" };
export const ORDRE = Object.keys(OU);
export const ancre = (cle) => cle.replace("_", "-");
export const regions = (cle) => ZONES[cle].regions || "toute l'île";

// ── Dates d'une zone ([mois, jour]) ──────────────────────────────────────────────────────────────────────────────────────
const AN = 2027; // année de 365 jours, pour compter les jours : seules les dates du calendrier comptent
export const decale = ([m, j], jours) => { const d = new Date(Date.UTC(AN, m - 1, j + jours)); return [d.getUTCMonth() + 1, d.getUTCDate()]; };
export const plusTard = (a, b) => (a[0] - b[0] || a[1] - b[1]) > 0 ? a : b;
export const jour = ([m, j]) => `${j === 1 ? "1er" : j}\u00a0${MOIS[m - 1]}`;
export const periode = (f) => `du ${jour(f.debutOptimal)} au ${jour(f.finOptimal)}`;
export const cm = (hauteur) => `${hauteur.replace("-", " à ")} cm`;
const entre = (hauteur) => `entre ${hauteur.replace("-", " et ")} cm`;
export const mm = (volume) => `${volume.replace("-", " à ")} mm`;

// Mêmes règles que le plan de printemps de l'app (src/lib/printemps.js) : révision 3 semaines avant la première tonte,
// scarification 2 semaines après, regarnissage juste après la scarification, jamais avant la fenêtre de semis
export const DATES = Object.fromEntries(ORDRE.map((cle) => {
  const z = ZONES[cle], scarif = decale(z.premiereTonte, 14);
  return [cle, { tonte: z.premiereTonte, revision: decale(z.premiereTonte, -21), scarif,
    regarnissage: plusTard(z.printemps.debutOptimal, decale(scarif, 2)), printemps: z.printemps, automne: z.automne, eau: z.eau }];
}));
export const moisDe = (action, cle) => ACTIONS[action].zones?.[cle] || ACTIONS[action].mois;
export const liste = (mois) => mois.length > 1 ? `${mois.slice(0, -1).map((m) => MOIS[m - 1]).join(", ")} et ${MOIS[mois.at(-1) - 1]}` : MOIS[mois[0] - 1];

// Dates clés d'une zone, dans l'ordre de l'année. « phrase » : titre du résultat ; « du », « au » : compte à rebours du script
const cles = (cle) => {
  const d = DATES[cle];
  return [
    { id: "revision", icone: "🔧", nom: "Révision de la tondeuse", date: `vers le ${jour(d.revision)}`, phrase: `révision de la tondeuse vers le ${jour(d.revision)}`, du: d.revision },
    { id: "tonte", icone: "✂️", nom: "Première tonte", date: `vers le ${jour(d.tonte)}`, phrase: `première tonte vers le ${jour(d.tonte)}`, du: d.tonte },
    { id: "scarif", icone: "🧹", nom: "Scarification, si mousse ou feutre", date: `vers le ${jour(d.scarif)}`, phrase: `scarification vers le ${jour(d.scarif)}, si mousse ou feutre`, du: d.scarif },
    { id: "printemps", icone: "🌾", nom: "Semis de printemps", date: periode(d.printemps), phrase: `semis de printemps ${periode(d.printemps)}`, du: d.printemps.debutOptimal, au: d.printemps.finOptimal },
    { id: "automne", icone: "🌾", nom: "Semis d'automne", date: periode(d.automne), phrase: `semis d'automne ${periode(d.automne)}`, du: d.automne.debutOptimal, au: d.automne.finOptimal },
    { id: "derniere", icone: "🍂", nom: "Dernière tonte", date: "en novembre", phrase: "dernière tonte en novembre, un jour sec", du: [11, 1], au: [11, 30] },
  ];
};
const md = ([m, j]) => `${m}-${j}`;
const blocDates = (cle) => `<ol class="dates">${cles(cle).map((k) => `<li data-id="${k.id}" data-du="${md(k.du)}"${k.au ? ` data-au="${md(k.au)}"` : ""} data-phrase="${esc(k.phrase)}"><span aria-hidden="true">${k.icone}</span><b>${esc(k.nom)}</b><strong>${esc(k.date)}</strong></li>`).join("")}</ol>`;

// ── L'année d'un coup d'œil : une ligne par geste, une barre par période (12 mois de même largeur) ────────────────────────
const FIN_MOIS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const position = ([m, j]) => (m - 1 + j / FIN_MOIS[m - 1]) / 12 * 100;
const barre = ([debut, fin, nom], plein) => {
  const gauche = position([debut[0], debut[1] - 1]);
  return `<i${plein ? ' class="plein"' : ""} style="left:${gauche.toFixed(2)}%;width:${(position(fin) - gauche).toFixed(2)}%" title="${esc(nom)}"></i>`;
};
// Mois qui se suivent réunis en une période, du 1er au dernier jour
const periodes = (mois) => mois.reduce((l, m) => { if (l.length && l.at(-1)[1] === m - 1) l.at(-1)[1] = m; else l.push([m, m]); return l; }, [])
  .map(([a, b]) => [[a, 1], [b, FIN_MOIS[b - 1]]]);
function blocAnnee(cle) {
  const d = DATES[cle];
  const parMois = (action, nom) => periodes(moisDe(action, cle)).map(([a, b]) => [a, b, `${nom} : ${a[0] === b[0] ? MOIS[a[0] - 1] : `${MOIS[a[0] - 1]} à ${MOIS[b[0] - 1]}`}`]);
  const starter = moisDe("engrais_starter", cle);
  const lignes = [
    ["✂️ Tonte", `du ${jour(d.tonte)} à fin novembre`, [[d.tonte, [11, 30], `Tonte : du ${jour(d.tonte)} à fin novembre`]], true],
    ["🌱 Engrais", `${starter.length > 1 ? "février ou mars" : "mars"}, mai ou juin, septembre ou octobre, novembre`, [...parMois("engrais_starter", "Engrais de démarrage"),
      ...parMois("engrais_ete", "Engrais d'été"), ...parMois("engrais_automne", "Engrais d'automne"), ...parMois("engrais_hiver", "Engrais d'hiver")], true],
    ["🌾 Semis, regarnissage", `${periode(d.printemps)}, ${periode(d.automne)}`, [[d.printemps.debutOptimal, d.printemps.finOptimal, `Semis de printemps : ${periode(d.printemps)}`],
      [d.automne.debutOptimal, d.automne.finOptimal, `Semis d'automne : ${periode(d.automne)}`]]],
    ["🧹 Scarification", `à partir du ${jour(d.scarif)}, ou en septembre`, [[d.scarif, [4, 30], `Scarification de printemps : à partir du ${jour(d.scarif)}`], [[9, 1], [9, 30], "Scarification d'automne : septembre"]]],
    ["🌀 Aération", liste(moisDe("aeration", cle)), parMois("aeration", "Aération")],
    ["💊 Anti-mousse", liste(moisDe("antimousse", cle)), parMois("antimousse", "Anti-mousse")],
    ["🪴 Désherbage à la main", "d'avril à octobre", parMois("desherbage", "Désherbage à la main")],
    ["💧 Arrosage", `de ${MOIS[moisDe("arrosage", cle)[0] - 1]} à octobre`, parMois("arrosage", "Arrosage")],
  ];
  return `<h3>L'année d'un coup d'œil</h3><div class="frise"><p class="legende"><span><i class="plein"></i> chaque année</span><span><i></i> seulement si besoin</span><span class="auj"><i></i> aujourd'hui</span></p>
<div class="tete-mois" aria-hidden="true">${ABREGES.map((m) => `<span><b>${m[0].toUpperCase()}</b><em>${m}</em></span>`).join("")}</div>
<ul>${lignes.map(([nom, quand, barres, plein]) => `<li><span class="nom">${nom}</span><span class="quand">${esc(quand)}</span><span class="piste" aria-hidden="true">${barres.map((b) => barre(b, plein)).join("")}</span></li>`).join("")}</ul></div>`;
}

// ── Gestes mois par mois ─────────────────────────────────────────────────────────────────────────────────────────────────
export function gestes(cle, m) {
  const d = DATES[cle], l = [];
  const geste = (icone, titre, texte) => l.push([icone, titre, texte]);
  const a = (action) => moisDe(action, cle).includes(m);
  const froid = cle === "nord" || cle === "nord_est", sud = !!d.eau.fevrier;
  const premier = (dates) => dates[0] === m;

  if (m === 12) geste("❄️", "Repos", "Ni tonte, ni engrais, ni semis. Évitez de marcher sur l'herbe gelée : elle casse et laisse des traces brunes.");
  if (m === 1) geste("❄️", "Repos", "Toujours ni tonte, ni engrais, ni semis, et pas de passage sur l'herbe gelée.");
  if (m === 1) geste("🔎", "Flaques et taupinières", "Notez où l'eau stagne : il faudra aérer ces zones au printemps. Étalez les taupinières au râteau et laissez fondre la neige sans la tasser.");
  if (m === 2 && !premier(d.tonte)) geste("❄️", "Pas encore de tonte", `La première se fait vers le ${jour(d.tonte)} une année normale, plus tôt après un hiver doux.`);
  if (premier(d.revision)) geste("🔧", `Révision de la tondeuse, vers le ${jour(d.revision)}`, "Lame affûtée, vidange, filtre : 3 semaines avant la première tonte.");
  if (premier(d.tonte)) geste("✂️", `Première tonte, vers le ${jour(d.tonte)}`, "C'est la date d'une année normale : tondez dès que l'herbe a nettement poussé, un jour sec, à 6 cm, sans couper plus d'un tiers de la hauteur.");
  else if (m === 11) geste("✂️", "Dernière tonte", `Un jour sec, avec au moins 10 °C, ${entre(TONTE.automne)}.`);
  else if (a("tonte") && m > d.tonte[0]) geste("✂️", "Tonte", m >= 6 && m <= 8
    ? `2 à 3 fois par semaine, plus haut : ${cm(TONTE.ete)}, et ${cm(TONTE.canicule)} en canicule.`
    : `${m === 5 ? "2 à 3" : "1 à 2"} fois par semaine, ${entre(m >= 9 ? TONTE.automne : TONTE.printemps)}.`);
  if (premier(d.scarif)) geste("🧹", `Scarification, vers le ${jour(d.scarif)}`, "S'il y a de la mousse ou du feutre, 2 semaines après la première tonte.");
  else if (m === 4 && a("scarification")) geste("🧹", "Scarification", "Encore possible en avril, si elle n'a pas été faite en mars.");
  else if (m === 9) geste("🧹", "Scarification", "S'il y a de la mousse ou du feutre, et au moins 6 mois après la précédente.");
  if (a("aeration")) geste("🌀", "Aération", "Si le sol est tassé, jamais le même jour que la scarification.");
  else if (ACTIONS.aeration.sols.argileux.includes(m)) geste("🌀", "Aération", "Encore possible sur un sol argileux ou tassé.");
  if (a("antimousse")) geste("💊", "Anti-mousse", "Sur les zones moussues seulement, puis ratissez la mousse morte.");
  const semis = [[d.printemps, true], [d.automne, false]].filter(([f]) => m >= f.debutOptimal[0] && m <= f.finOptimal[0]);
  for (const [f, printemps] of semis) {
    const apres = printemps && d.regarnissage[0] >= m && plusTard(d.regarnissage, f.debutOptimal) !== f.debutOptimal
      ? ` Si vous scarifiez, regarnissez juste après, à partir du ${jour(d.regarnissage)}.` : "";
    geste("🌾", "Semis et regarnissage", `${majuscule(periode(f))}, sur un sol à ${ZONES[cle].soilMin} °C au moins, gardé humide jusqu'à la levée.${apres}`);
  }
  if ((m === 7 || m === 8) && !semis.length) geste("🚫", "Ni semis, ni engrais", "La chaleur et la sécheresse font échouer la levée ; le prochain engrais attend septembre.");
  if (a("engrais_starter")) geste("🌱", "Engrais de démarrage", `Sur la pelouse en place, par temps doux (${froid ? 10 : 8} °C au moins l'après-midi) et sans gel${
    moisDe("engrais_starter", cle).length > 1 ? m === 2 ? " ; sinon en mars." : ", s'il n'a pas été fait en février." : "."}`);
  if (a("engrais_ete")) geste("☀️", "Engrais d'été", m === 5 ? "En mai ou en juin, au moins 90 jours après le précédent, jamais sur un sol détrempé." : "S'il n'a pas été fait en mai, au moins 90 jours après le précédent.");
  if (a("engrais_automne")) geste("🍂", "Engrais d'automne", m === 9 ? "Riche en potassium, en septembre ou en octobre, au moins 90 jours après le précédent." : "S'il n'a pas été fait en septembre.");
  if (a("engrais_hiver")) geste("❄️", "Engrais d'hiver", "Riche en potassium, au moins 45 jours après l'engrais d'automne.");
  if (a("desherbage")) geste("🪴", "Désherbage à la main", m === 4 ? "Pissenlits et plantains arrachés avec leur racine, quand la pluie a assoupli le sol."
    : m <= 8 ? "Une fois par semaine, avec la racine." : "Deux fois par mois, avec la racine.");
  if (a("arrosage")) geste("💧", "Arrosage, s'il ne pleut pas assez", `${mm(m === 2 ? d.eau.fevrier : m <= 5 ? d.eau.printemps : m <= 8 ? d.eau.ete : d.eau.automne)} par semaine, pluie comprise${
    m >= 6 && m <= 8 ? ` (${mm(d.eau.canicule)} en canicule)` : ""}, tôt le matin.`);
  if (m === 10) geste("🧪", "Mesure du pH", "Au début du mois, avec un test de jardinerie : sous 6, chaulez à l'automne.");
  if (m >= 10) geste("🍂", "Feuilles mortes", m === 12 ? "Ramassez les dernières par temps sec : dessous, le gazon étouffe et la mousse s'installe."
    : "À ramasser par temps sec, une fois par semaine pendant la chute.");
  if (m === (sud ? 11 : 10)) geste("🚿", "Avant les premières gelées", "Purgez l'arrosage automatique, rangez tuyaux et arroseurs.");
  if (m === 11) geste("🧰", "Matériel", "Tondeuse nettoyée, lame vérifiée, rangée au sec pour l'hiver.");
  return l;
}
const blocMois = (cle) => `<h3>Les gestes, mois par mois</h3><div class="mois">${MOIS.map((nom, i) => `<details data-mois="${i + 1}"><summary>${majuscule(nom)}</summary><ul>${gestes(cle, i + 1)
  .map(([icone, titre, texte]) => `<li><span aria-hidden="true">${icone}</span><p><b>${esc(titre)}.</b> ${esc(texte)}</p></li>`).join("")}</ul></details>`).join("")}</div>`;

// ── Questions fréquentes (texte brut, repris tel quel dans les données structurées FAQPage) ───────────────────────────────
const jours = (cle) => jour(DATES[cle].tonte);
const FAQ = [
  ["Quand faire la première tonte au printemps ?", `Du ${jours("sud")} dans le Sud et en Corse au ${jours("nord_est")} dans le Nord-Est : ${ORDRE.slice(2, -1).map((c) => `le ${jours(c)} ${OU[c][0].toLowerCase()}${OU[c].slice(1)}`).join(", ")}. Ce sont les dates d'une année normale : un hiver doux les avance, un printemps froid les retarde, de quelques jours à deux semaines. L'herbe repart quand le sol atteint 8 °C : tondez dès qu'elle a nettement poussé, sur une herbe sèche, à 6 cm pour un gazon universel, sans couper plus d'un tiers de la hauteur.`],
  ["Quand semer ou regarnir sa pelouse ?", `Quand le sol dépasse 10 °C, au printemps ou à l'automne. Dans le Centre et en Île-de-France : ${periode(DATES.centre.printemps)}, puis ${periode(DATES.centre.automne)}. Dans le Sud : ${periode(DATES.sud.printemps)}, puis ${periode(DATES.sud.automne)}. Jamais en plein été ni en hiver.`],
  ["Quand scarifier le gazon ?", "Environ 2 semaines après la première tonte, ou en septembre, seulement s'il y a de la mousse ou du feutre. Laissez au moins 6 mois entre deux scarifications, et ne scarifiez pas un gazon d'ombre : aérez-le."],
  ["Quels engrais mettre, et quand ?", "Quatre apports au plus dans l'année : démarrage en février ou en mars (en mars dans le Nord et le Nord-Est), été en mai ou en juin, automne en septembre ou en octobre, hiver en novembre. Il faut au moins 90 jours entre deux apports, sauf pour l'engrais d'hiver : 45 jours après celui d'automne. Après un semis, attendez 45 à 60 jours."],
  ["Ces dates valent-elles pour tous les gazons ?", `Oui pour les gazons courants ; c'est la hauteur de coupe qui change. Au printemps : ${cm(TONTE.printemps)} pour un gazon universel, ${cm(GAZONS.sport.printemps)} pour un gazon de sport, ${cm(GAZONS.ombre.printemps)} à l'ombre, ${cm(GAZONS.rustique.printemps)} pour un gazon rustique. Un gazon de climat chaud, comme le bermuda, dort de novembre à mars.`],
  ["Et en montagne ?", `Au-dessus de ${CLIMAT.altitudeMax} m, le printemps arrive plus tard : ces dates ne conviennent pas. Fiez-vous au sol : à 8 °C, l'herbe repart ; à 10 °C, vous pouvez semer.`],
];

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
.zones{display:grid;gap:12px;margin:16px 0}.zone{border:1px solid #dfe8e1;border-radius:18px;background:#fff}.zone>summary{padding:15px 18px}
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

// Script de la page : commune (recherche, position, région, lien #commune=…, dernière commune de l'appareil) → zone →
// calendrier de la zone placé en tête, compte à rebours et mois en cours
const script = () => `<script>(function(){
var C=${JSON.stringify({ france: CLIMAT.france, defaut: CLIMAT.defaut, pays: CLIMAT.pays })},Z=${JSON.stringify(Object.fromEntries(ORDRE.map((c) => [c, { l: ZONES[c].label, ou: OU[c], r: regions(c) }])))};
${zoneDe}
${zoneDuLieu}
function q(s,p){return (p||document).querySelector(s);}function qa(s,p){return [].slice.call((p||document).querySelectorAll(s));}
var K="mg360_visiteur_commune",f=q("#commune"),champ=q("#ville"),choix=q("#communes"),etat=q("#etat-commune"),res=q("#mon-calendrier"),titre=q("#titre-resultat"),actuel=null,lieuActuel=null,numero=0,minuteur;
var auj=new Date().toLocaleDateString("fr-CA",{timeZone:"Europe/Paris"}),an=+auj.slice(0,4),mois=+auj.slice(5,7),j=+auj.slice(8),T0=Date.parse(auj);
var ancre=location.hash.slice(1),demande="",origine=/\\/conseils$/.test(document.referrer.split(/[?#]/)[0])?"rubrique":"lien";
if(/^commune=/.test(ancre)){try{demande=decodeURIComponent(ancre.slice(8)).trim().slice(0,80);}catch(e){}history.replaceState(null,"",location.pathname+location.search);}
if("IntersectionObserver" in window)new IntersectionObserver(function(e){document.body.classList.toggle("commune-vue",e[0].isIntersecting);}).observe(f);
function dire(t){etat.textContent=t;}
function sansAccent(s){return s.normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();}
function a(nom){return /^Le /.test(nom)?"Au "+nom.slice(3):/^Les /.test(nom)?"Aux "+nom.slice(4):"À "+nom;}
function date(md,an){md=md.split("-");return Date.UTC(an,md[0]-1,md[1]);}
/* Compte à rebours de chaque date clé : prochaine date à venir, ou période en cours */
qa(".dates").forEach(function(l){var proche=null,min=1e9;qa("li",l).forEach(function(e){var du=e.getAttribute("data-du"),au=e.getAttribute("data-au"),t=date(du,an),encours=au&&T0>=t&&T0<=date(au,an);
if(!encours&&t<T0)t=date(du,an+1);var n=encours?0:Math.round((t-T0)/864e5),s=document.createElement("small");e.setAttribute("data-jours",n);
s.textContent=encours?"en ce moment":n===0?"aujourd'hui":n===1?"demain":n<100?"dans "+n+" jours":"dans "+Math.round(n/30.4)+" mois";e.appendChild(s);if(n<min){min=n;proche=e;}});if(proche)proche.className="proche";});
/* Mois en cours en premier, ouvert avec le suivant ; trait du jour sur l'année */
qa(".mois").forEach(function(l){for(var i=1;i<mois;i++)l.appendChild(l.firstElementChild);var d=l.children;d[0].open=d[1].open=true;d[0].className="ce-mois";d[0].firstElementChild.insertAdjacentHTML("beforeend"," <em>en ce moment</em>");});
qa(".frise").forEach(function(e){e.className+=" avec-jour";e.style.setProperty("--jour",((mois-1+(j-.5)/new Date(an,mois,0).getDate())/12*100).toFixed(2)+"%");q(".tete-mois",e).children[mois-1].className="ce-mois";});
/* Mesure : zone, pays et moyen d'accès, jamais la commune */
var U="${SUPABASE_URL}",A="${SUPABASE_ANON}";
${HUMAIN}
function note(etape,meta){if(!U||!A||/__client_uat=[1-9]/.test(document.cookie)||navigator.webdriver||${ROBOT_UA}.test(navigator.userAgent))return;
setTimeout(function(){var vis=null;try{meta.source=String((JSON.parse(sessionStorage.getItem("mg360_utm_capture"))||{}).source||"direct").slice(0,40);vis=sessionStorage.getItem("mg360_visite");}catch(e){}
fetch(U+"/rest/v1/funnel_events",{method:"POST",keepalive:true,headers:{apikey:A,Authorization:"Bearer "+A,"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({step:etape,meta:meta,path:location.pathname,visite:vis})}).catch(function(){});},0);}
function compter(zone,pays,acces){humain(function(){var c="mg360_calendrier_"+(zone||"hors");try{if(sessionStorage.getItem(c))return;sessionStorage.setItem(c,"1");}catch(e){}note("calendrier_pelouse",{zone:zone||"hors",pays:pays,acces:acces});});}
/* Calendrier de la zone placé en tête (déplacé, pas copié) */
function placer(zone){if(actuel===zone)return;["dates","annee"].forEach(function(m){var ou=q("[data-place="+m+"]",res);if(actuel)q("#z-"+actuel+" [data-morceau="+m+"]").appendChild(ou.firstElementChild);ou.appendChild(q("#z-"+zone+" [data-morceau="+m+"]").firstElementChild);});
qa(".zone .ici").forEach(function(e){e.hidden=e.parentNode.id!=="z-"+zone;});actuel=zone;}
/* Région envoyée avec la demande du calendrier à imprimer (encart « recevoir ») */
function regionEncart(zone){var e=q("#recevoir"),r=q(".offre",e);if(zone)e.setAttribute("data-region",zone.replace("_","-"));else e.removeAttribute("data-region");if(r){r.hidden=!zone;if(zone)q("span",r).textContent=Z[zone].l;}}
function afficher(lieu,acces){var zone=lieu.zone||zoneDuLieu(C,lieu);dire("");choix.hidden=true;lieuActuel=lieu;regionEncart(zone);
q(".suite",res).hidden=!zone;q(".zone-nom",res).hidden=!zone;q("#montagne").hidden=!(zone&&lieu.alt>=${CLIMAT.altitudeMax});q("#non-couvert").hidden=!!zone;
if(!zone){titre.textContent="Pas encore de calendrier pour "+lieu.nom;}
else{placer(zone);var l=q(".dates",res),t=q("[data-id=tonte]",l),avant=mois>10||T0<=date(t.getAttribute("data-du"),an),k=avant?t:q(".proche",l);
titre.textContent=(lieu.nom?a(lieu.nom):Z[zone].ou)+", "+k.getAttribute("data-phrase");
q(".zone-nom",res).textContent=(lieu.pays&&lieu.pays!=="FR"?"Mêmes dates que notre zone "+Z[zone].l+" ("+Z[zone].r+").":"Zone "+Z[zone].l+" : "+Z[zone].r+".")+" Dates d'une année normale\\u00a0: un hiver doux les avance, un printemps froid les retarde.";
if(lieu.alt>=${CLIMAT.altitudeMax})q("#montagne").textContent="⛰️ "+lieu.nom+" est à "+Math.round(lieu.alt)+"\\u00a0m d'altitude\\u00a0: ces dates ne sont pas faites pour la montagne, où le printemps arrive plus tard. Attendez un sol à 8\\u00a0°C pour la première tonte, à 10\\u00a0°C pour semer.";}
res.hidden=false;if(lieu.nom){champ.value=lieu.nom;if(lieu.lat)try{localStorage.setItem(K,JSON.stringify(lieu));}catch(e){}}
if(acces!=="memoire"){res.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion:reduce)").matches?"auto":"smooth"});titre.focus({preventScroll:true});}
compter(zone,lieu.pays||null,acces);}
/* Recherche : communes seulement, pays couverts d'abord */
function lieux(nom){nom=nom.replace(/\\b(s(?:ain)?te?)[ .]+(?=\\S)/gi,function(m,s){return /^ste|^sainte/i.test(s)?"Sainte-":"Saint-";});
return fetch("https://geocoding-api.open-meteo.com/v1/search?name="+encodeURIComponent(nom)+"&count=20&language=fr&format=json").then(function(r){if(!r.ok)throw 0;return r.json();}).then(function(d){var vus={};
return (d.results||[]).filter(function(x){return /^PPL/.test(x.feature_code);}).map(function(x){var pays=C.pays[x.country_code];return {nom:x.name,detail:[x.admin2&&x.admin2!==x.name?x.admin2:x.admin1,x.country_code==="FR"?"":pays?pays.nom:x.country].filter(Boolean).join(", "),lat:x.latitude,lon:x.longitude,pays:x.country_code,departement:x.admin2||"",alt:x.elevation>-500?x.elevation:null};})
.filter(function(x){var c=x.nom+x.detail;return !vus[c]&&(vus[c]=1);}).sort(function(x,y){return !!C.pays[y.pays]-!!C.pays[x.pays];}).slice(0,6);});}
function proposer(l){choix.textContent="";l.forEach(function(x){var li=document.createElement("li"),b=document.createElement("button"),s=document.createElement("small");b.type="button";b.textContent=x.nom;s.textContent=x.detail;b.appendChild(s);b.addEventListener("click",function(){afficher(x,"commune");});li.appendChild(b);choix.appendChild(li);});choix.hidden=!l.length;}
var PANNE="La recherche de communes ne répond pas. Choisissez votre région ci-dessous.";
function chercher(nom,valider,acces,dep){var n=++numero;if(nom.length<2){choix.hidden=true;return;}
lieux(nom).then(function(l){if(n!==numero)return;var x=dep&&l.filter(function(x){return sansAccent(x.departement||x.detail)===dep;})[0];if(x)return afficher(x,acces);if(!l.length){choix.hidden=true;if(valider)dire("Commune introuvable. Vérifiez l'orthographe, tapez le code postal ou choisissez votre région.");return;}
var s=sansAccent(nom),exacts=l.filter(function(x){return C.pays[x.pays]&&sansAccent(x.nom)===s;});
if(valider&&(l.length===1||exacts.length===1))return afficher(exacts[0]||l[0],acces||"commune");
if(valider)dire(l.length+" communes trouvées\\u00a0: choisissez la vôtre.");proposer(l);}).catch(function(){if(n===numero&&valider)dire(PANNE);});}
champ.addEventListener("input",function(){clearTimeout(minuteur);dire("");minuteur=setTimeout(function(){chercher(champ.value.trim(),false);},300);});
f.addEventListener("submit",function(e){e.preventDefault();clearTimeout(minuteur);chercher(champ.value.trim(),true);});
f.addEventListener("keydown",function(e){var b=qa("button",choix),i=b.indexOf(document.activeElement);if(e.key==="Escape"){choix.hidden=true;champ.focus();}
if(choix.hidden||(e.key!=="ArrowDown"&&e.key!=="ArrowUp"))return;e.preventDefault();i+=e.key==="ArrowDown"?1:-1;(b[i]||champ).focus();});
document.addEventListener("click",function(e){if(!f.contains(e.target))choix.hidden=true;});
qa("a[data-zone]").forEach(function(l){l.addEventListener("click",function(e){e.preventDefault();afficher({zone:l.getAttribute("data-zone")},"region");});});
/* Position : nom de la commune (OpenStreetMap), puis la même recherche : la plus proche (30 km au plus) donne le pays et l'altitude */
function proche(l,la,lo){var m=null,d=.1;l.forEach(function(x){var e=Math.pow(x.lat-la,2)+Math.pow((x.lon-lo)*.7,2);if(e<d){d=e;m=x;}});return m;}
var pos=q("#position");if(navigator.geolocation)pos.hidden=false;
pos.addEventListener("click",function(){dire("Recherche de votre commune…");navigator.geolocation.getCurrentPosition(function(g){var la=g.coords.latitude,lo=g.coords.longitude;
fetch("https://nominatim.openstreetmap.org/reverse?lat="+la+"&lon="+lo+"&format=json&accept-language=fr").then(function(r){return r.json();}).then(function(d){var v=d.address||{},nom=v.city||v.town||v.village||v.municipality||"";if(!nom)throw 0;
return lieux(nom).then(function(l){afficher(proche(l,la,lo)||{nom:nom,lat:la,lon:lo,pays:String(v.country_code||"").toUpperCase(),departement:v.county||"",alt:null},"position");});}).catch(function(){dire(PANNE);});
},function(){dire("Position non disponible. Tapez votre commune ou choisissez votre région.");},{timeout:10000,maximumAge:6e5});});
/* Partage : lien vers cette page avec la commune */
q(".partage button").addEventListener("click",function(){var x=lieuActuel,l=location.origin+location.pathname+"?utm_source=partage&utm_medium=lien&utm_campaign=calendrier-pelouse#"+(x.nom?"commune="+encodeURIComponent(x.nom+(x.departement?", "+x.departement:"")):actuel.replace("_","-")),t=titre.textContent+". Le calendrier complet de la pelouse\\u00a0:",s=q(".partage span");
if(navigator.share){navigator.share({title:document.title,text:t,url:l}).then(function(){note("partage_calendrier",{canal:"menu",zone:actuel});}).catch(function(){});}
else if(navigator.clipboard)navigator.clipboard.writeText(t+" "+l).then(function(){s.textContent="✅ Lien copié";note("partage_calendrier",{canal:"copie",zone:actuel});}).catch(function(){s.textContent=l;});else s.textContent=l;});
/* À l'ouverture : commune ou région de l'adresse, sinon la dernière commune de l'appareil */
ancre=ancre.replace("-","_");
if(demande){champ.value=demande.split(",")[0].trim();chercher(champ.value,true,origine,sansAccent(demande.split(",").slice(1).join(",")));}
else if(Z[ancre])afficher({zone:ancre},"lien");
else{var m=null;try{m=JSON.parse(localStorage.getItem(K));}catch(e){}if(m&&m.lat&&m.lon){if(m.pays)afficher(m,"memoire");
else lieux(m.nom).then(function(l){var x=proche(l,m.lat,m.lon);if(x)afficher(x,"memoire");}).catch(function(){});}}
})();</script>`;

const FOND = "/images/conseils/pelouse-en-tete";
// Guides liés, dans l'ordre : les 3 premiers publiés sur le site (celui de STA est réduit)
export const GUIDES_CALENDRIER = ["calendrier-entretien-pelouse", "premiere-tonte-printemps", "semer-gazon-printemps", "scarifier-pelouse", "pelouse-en-mars", "preparer-pelouse-printemps"];

export function calendrierPage(articles) {
  const titre = "Calendrier gazon par commune : 1re tonte, semis, engrais";
  const description = `Tapez votre commune : date de la première tonte, périodes de semis, engrais et scarification de votre région. Calendrier gazon gratuit, ${CALENDRIER_OFFERT ? "en ligne et à imprimer" : "sans inscription"}.`;
  const faq = FAQ.map(([question, reponse]) => ({ question, reponse }));
  const jsonLd = { "@context": "https://schema.org", "@graph": [
    { "@type": "WebApplication", name: "Le calendrier de ma pelouse", url: `${SITE}${CHEMIN}`, description, inLanguage: "fr", applicationCategory: "UtilitiesApplication",
      operatingSystem: "Web", isAccessibleForFree: true, offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
      publisher: { "@type": "Organization", name: "Mongazon360", url: `${SITE}/a-propos`, logo: { "@type": "ImageObject", url: `${SITE}/icon-512x512.png` } } },
    { "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Accueil", item: `${SITE}/` },
      { "@type": "ListItem", position: 2, name: "Conseils gazon", item: `${SITE}/conseils` },
      { "@type": "ListItem", position: 3, name: "Le calendrier de ma pelouse", item: `${SITE}${CHEMIN}` } ] },
    { "@type": "FAQPage", mainEntity: faq.map((x) => ({ "@type": "Question", name: x.question, acceptedAnswer: { "@type": "Answer", text: x.reponse } })) } ] };

  const avant = `<section class="ent lec outil-tete" aria-labelledby="titre-calendrier"><img class="fond" src="${FOND}-800.webp" srcset="${FOND}-800.webp 800w, ${FOND}-1600.webp 1600w" sizes="100vw" alt="" fetchpriority="high" /><div class="in">
<nav class="crumb" aria-label="Fil d'Ariane"><a href="/">Accueil</a> › <a href="/conseils">Conseils gazon</a> › Calendrier</nav>
<h1 id="titre-calendrier">Le calendrier de ma pelouse</h1>
<p class="chapo">${typo("Première tonte, semis, engrais, scarification : les dates de votre commune et les gestes de l'année, mois par mois. Gratuit, sans inscription.")}</p>
<form class="commune" id="commune" action="${CHEMIN}#regions" method="get" role="search"><label for="ville">Votre commune ou votre code postal</label>
<div class="champ"><span aria-hidden="true">📍</span><input id="ville" type="search" placeholder="Orléans, 45000…" autocomplete="off" enterkeyhint="search" required minlength="2" maxlength="80" aria-describedby="etat-commune" /><button class="btn" type="submit">Voir mon calendrier</button></div>
<ul class="communes" id="communes" aria-label="Communes trouvées" hidden></ul><p class="etat-commune" id="etat-commune" role="status" aria-live="polite"></p></form>
<p class="choix"><button type="button" id="position" hidden>🧭 Ma position</button><span>${typo("ou votre région :")}</span>${ORDRE.map((c) => `<a href="#${ancre(c)}" data-zone="${c}">${ZONES[c].label}</a>`).join("")}</p>
<p class="petit">${typo("Votre commune reste sur votre appareil : nous ne l'enregistrons pas. Recherche : Open-Meteo et OpenStreetMap.")}</p></div></section>`;

  // Appel à créer un compte : plan de printemps de décembre à février, plan jour par jour ensuite (éléments data-hiver)
  const appel = (t, hiver) => `<aside class="app fin" data-hiver${hiver ? " hidden" : ""}><span class="ico" aria-hidden="true">${t.icone}</span><div><strong>${typo(esc(t.titre))}</strong><p>${typo(esc(t.texte))}</p><a class="btn" href="${lien(t.cible, `${t.id}-calendrier`, CAMPAGNE)}">${esc(t.bouton)}</a></div></aside>`;
  const resultat = `<section class="resultat" id="mon-calendrier" aria-labelledby="titre-resultat" hidden><h2 id="titre-resultat" tabindex="-1"></h2><p class="zone-nom"></p>
<p class="avis" id="montagne" hidden></p><p class="avis" id="non-couvert" hidden>${typo("Nos dates sont faites pour la France métropolitaine, la Belgique, le Luxembourg et la Suisse. Pour les bons gestes, quel que soit votre jardin :")} <a href="/conseils">lire nos guides</a>.</p>
<div class="suite"><div data-place="dates"></div>${appel(THEME.plan, false)}${PRINTEMPS ? appel(PRINTEMPS, true) : ""}
<div data-place="annee"></div><p class="partage"><button type="button">📤 Partager ce calendrier</button>${CALENDRIER_OFFERT ? `<a href="#recevoir">🖨️ Le recevoir à imprimer</a>` : ""}<span role="status"></span></p></div></section>`;

  const tableau = `<div class="tableau"><table><thead><tr><th>Région</th><th>1re tonte</th><th>Scarification</th><th>Semis de printemps</th><th>Semis d'automne</th></tr></thead><tbody>${ORDRE.map((c) => `<tr><td><a href="#${ancre(c)}" data-zone="${c}">${ZONES[c].label}</a><small>${esc(regions(c))}</small></td><td>${jour(DATES[c].tonte)}</td><td>${jour(DATES[c].scarif)}</td><td>${periode(DATES[c].printemps)}</td><td>${periode(DATES[c].automne)}</td></tr>`).join("")}</tbody></table></div>`;
  const zone = (c) => `<details class="zone" id="z-${c}"><summary><b>${ZONES[c].label}</b><span>${esc(majuscule(regions(c)))}</span><em>1re tonte : ${jour(DATES[c].tonte)}</em></summary><p class="cal ici" hidden>${typo("C'est votre calendrier : il est affiché en haut de la page.")} <a href="#mon-calendrier">Le revoir</a></p>
<div class="cal" id="${ancre(c)}"><div data-morceau="dates">${blocDates(c)}</div><div data-morceau="annee"><div>${blocAnnee(c)}${blocMois(c)}</div></div></div></details>`;

  const lies = GUIDES_CALENDRIER.map((s) => articles.find((x) => x.slug === s)).filter(Boolean).slice(0, 3).map((o) => {
    const ids = themesRubrique(o.slug).map((r) => r.id);
    const image = aImage("vignettes", o.slug) ? `<img src="/images/conseils/vignettes/${o.slug}.webp" alt="" loading="lazy" width="480" height="300" />` : `<span class="vignette" aria-hidden="true">${iconeTheme(ids)}</span>`;
    return `<a class="fiche" href="/conseils/${o.slug}">${image}<span class="c"><span class="et">${etiquette(ids, o.saison)}</span><b>${typo(esc(o.title))}</b><span class="d">${typo(esc(o.description))}</span></span></a>`;
  }).join("");

  const body = `<article class="outil">${resultat}
<h2 id="regions">Les dates des 7 régions</h2>
<p>${typo(`Le printemps n'arrive pas en même temps à Nice et à Strasbourg : la première tonte se fait du ${jours("sud")} au ${jours("nord_est")}. Votre commune décide de votre zone ; les régions ci-dessous sont des repères.`)}</p>
${typo(tableau)}
<h2 id="calendriers">Le calendrier de chaque région</h2><div class="zones">${ORDRE.map((c) => typo(zone(c))).join("")}</div>
${CALENDRIER_OFFERT ? `<h2 id="a-imprimer">Le calendrier ${CALENDRIER_OFFERT} à imprimer (PDF)</h2>
${encartEmail(CAMPAGNE, true)}` : ""}
<h2 id="sources">D'où viennent ces dates ?</h2>
<p>${typo("De la base agronomique de Mongazon360, la même que celle de l'application. Ce sont des repères pour un gazon universel sur un sol ordinaire : la météo de l'année les avance ou les retarde. Le vrai signal est la température du sol : à 8 °C, l'herbe repousse ; à 10 °C, les graines germent. Dans l'application, la date de la première tonte est ajustée chaque jour à la météo de votre jardin, du 1er février au 30 avril.")}</p>
<h2 id="questions-frequentes">Questions fréquentes</h2><div class="faq">${faq.map((x) => `<div class="qr"><h3>${typo(esc(x.question))}</h3><p>${typo(esc(x.reponse))}</p></div>`).join("")}</div>
${CALENDRIER_OFFERT ? "" : encartEmail(CAMPAGNE)}</article>
<section class="lies"><h2>À lire aussi</h2><div class="cartes-lies">${lies}</div></section>${script()}${SCRIPT_LECTURE}`;
  return page({ title: `${titre} — Mongazon360®`, description, path: CHEMIN, ogType: "website", jsonLd, body, campagne: CAMPAGNE, lecture: true, avant,
    style: CSS_MAGAZINE + CSS_LECTURE + CSS_EMAIL + CSS_CALENDRIER });
}
