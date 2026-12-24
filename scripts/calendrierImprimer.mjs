// scripts/calendrierImprimer.mjs — « Calendrier de la pelouse » à imprimer (décision de Jordan du 12/12/2026) : une feuille A4
// recto verso par zone, offerte avec l'inscription à l'email du vendredi (textes, année et adresse des fichiers :
// src/lib/emailSemaine.json, « calendrier »). Recto : les 12 mois, gestes à cocher, périodes de semis et de première tonte ;
// verso : chaque geste expliqué, hauteurs de tonte, dates à noter. Mêmes règles que la page « Le calendrier de ma pelouse »
// (scripts/calendrierPelouse.mjs), donc que la base de connaissances ; seuls les textes du verso (modeEmploi) sont à relire
// quand une règle change.
// Fichiers créés ici, à la main, pas à chaque construction du site : NODE_PATH=$(npm root -g) node scripts/calendrierImprimer.mjs
//   → public/calendrier (7 PDF et leur aperçu) et scripts/calendrier-imprimer/empreintes.json. À refaire quand une date, un
//   geste ou un texte change (le build refuse un calendrier périmé : verifierCalendriers) et chaque mois de novembre, avec la
//   nouvelle année. Il faut Playwright (Chromium) et les polices Inter et Noto Color Emoji ; l'impression s'arrête si un
//   calendrier ne tient plus sur ses deux pages.
// scripts/calendrier-imprimer : bandeau.jpg (notre pelouse et Bob) et qr.json (tracé du code à scanner : « lien », version 5,
//   correction M, paquet npm « qrcode », relu avec « jsqr »).
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { esc, typo, THEME } from "./conseils-template.mjs";
import { ORDRE, ZONES, DATES, GAZONS, MOIS, majuscule, regions, ancre, decale, plusTard, jour, periode, liste, moisDe, mm, gestes, antimousseCite } from "./calendrierPelouse.mjs";

const lire = (chemin) => readFileSync(new URL(chemin, import.meta.url));
const { annee: ANNEE, fichier: FICHIER, apercu: APERCU } = JSON.parse(lire("../src/lib/emailSemaine.json")).calendrier;
const QR = JSON.parse(lire("./calendrier-imprimer/qr.json")), CLIMAT = JSON.parse(lire("../src/lib/zonesClimat.json"));
const EMPREINTES = new URL("./calendrier-imprimer/empreintes.json", import.meta.url);
const dansPublic = (adresse) => fileURLToPath(new URL(`../public${adresse}`, import.meta.url));
const pdf = (cle) => dansPublic(FICHIER.replace("{annee}", ANNEE).replace("{region}", ancre(cle)));
const LIEN = esc("https://mongazon360.fr/?utm_source=calendrier&utm_campaign=pdf");

// ── Recto : les 12 mois ──────────────────────────────────────────────────────────────────────────────────────────────────
const utc = (a, m, j) => new Date(Date.UTC(a, m - 1, j));
// Dimanche de Pâques (calcul de Meeus)
function paques(a) {
  const n = a % 19, s = Math.floor(a / 100), r = a % 100, h = (19 * n + s - Math.floor(s / 4) - Math.floor((s - Math.floor((s + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (s % 4) + 2 * Math.floor(r / 4) - h - r % 4) % 7, k = h + l - 7 * Math.floor((n + 11 * h + 22 * l) / 451) + 114;
  return utc(a, Math.floor(k / 31), k % 31 + 1);
}
const FERIES = new Set(["1-1", "5-1", "5-8", "7-14", "8-15", "11-1", "11-11", "12-25",
  ...[1, 39, 50].map((n) => new Date(paques(ANNEE).getTime() + n * 864e5)).map((d) => `${d.getUTCMonth() + 1}-${d.getUTCDate()}`)]);
const dans = ([m, j], [a, b]) => (m - a[0] || j - a[1]) >= 0 && (m - b[0] || j - b[1]) <= 0;

// Jours du mois ; cachés aux lecteurs d'écran, qui ont les gestes du mois et les dates du verso
function grille(cle, m) {
  const d = DATES[cle], semis = [d.printemps, d.automne].map((f) => [f.debutOptimal, f.finOptimal]);
  const tonte = [plusTard([3, 1], decale(d.tonte, -7)), decale(d.tonte, 7)]; // autour de la date d'une année normale, jamais avant le 1er mars
  const vides = (utc(ANNEE, m, 1).getUTCDay() + 6) % 7, nombre = utc(ANNEE, m + 1, 0).getUTCDate();
  const cases = [...Array(vides).fill(0), ...Array.from({ length: nombre }, (_, i) => i + 1)].map((j, i) => {
    if (!j) return "<td></td>";
    const c = [i % 7 === 6 && "dim", FERIES.has(`${m}-${j}`) && "dim ferie", semis.some((f) => dans([m, j], f)) && "semis",
      dans([m, j], tonte) && "tonte", `${tonte[0]}` === `${m},${j}` && "debut", `${tonte[1]}` === `${m},${j}` && "fin"].filter(Boolean).join(" ");
    return `<td${c ? ` class="${c}"` : ""}><span>${j}</span></td>`;
  });
  return `<table class="jours" aria-hidden="true"><thead><tr>${[..."LMMJVSD"].map((x) => `<th>${x}</th>`).join("")}</tr></thead><tbody>${
    Array.from({ length: Math.ceil(cases.length / 7) }, (_, s) => `<tr>${cases.slice(s * 7, s * 7 + 7).join("")}</tr>`).join("")}</tbody></table>`;
}
const SANS_CASE = /^(Repos|Pas encore|Ni )/; // ce qui n'est pas à faire : pas de case à cocher
const geste = ([icone, titre]) => {
  const [nom, date] = titre.replace(/(vers le (?:1er|\d+)).*/, "$1").split(/, (?=vers le )/);
  return `<li${SANS_CASE.test(titre) ? ' class="note"' : ""}><i></i><span>${icone} ${date ? `<b>${esc(nom)}</b>, ${esc(date)}` : esc(nom)}</span></li>`;
};

// ── Verso : chaque geste, une fois ───────────────────────────────────────────────────────────────────────────────────────
function modeEmploi(cle) {
  const d = DATES[cle], froid = cle === "nord" || cle === "nord_est", fevrier = d.eau.fevrier;
  const starter = moisDe("engrais_starter", cle).map((m) => MOIS[m - 1]).join(" ou en ");
  const voisin = Object.entries(CLIMAT.pays).some(([pays, p]) => p.zone === cle && !antimousseCite(pays)); // Luxembourg, Suisse
  return [
    ["✂️", "Tonte", `La première vers le ${jour(d.tonte)}, dès que l'herbe a nettement poussé : un jour sec, à 6 cm. Ensuite 1 à 2 fois par semaine, et 2 à 3 de mai à août. La dernière en novembre, un jour sec, avec au moins 10 °C. Ne coupez jamais plus d'un tiers de la hauteur.`],
    ["🔧", "Tondeuse", `Révision vers le ${jour(d.revision)}, 3 semaines avant la première tonte : lame affûtée, vidange, filtre. En novembre, nettoyez-la et rangez-la au sec.`],
    ["🌱", "Engrais, quatre apports au plus", `Démarrage en ${starter}, par temps doux (${froid ? 10 : 8} °C au moins l'après-midi) et sans gel. Été en mai ou en juin, jamais sur un sol détrempé. Automne en septembre ou en octobre, puis hiver en novembre, tous deux riches en potassium. Laissez au moins 90 jours entre deux apports, 45 avant celui d'hiver.`],
    ["🌾", "Semis et regarnissage", `${majuscule(periode(d.printemps))}, puis ${periode(d.automne)}, sur un sol à ${ZONES[cle].soilMin} °C au moins, gardé humide jusqu'à la levée. Comptez 35 g de graines par m² pour une pelouse neuve, 25 g pour regarnir. Premier engrais 45 à 60 jours après.`],
    ["🧹", "Scarification", `Seulement s'il y a de la mousse ou du feutre : vers le ${jour(d.scarif)}, 2 semaines après la première tonte, ou en septembre. Laissez au moins 6 mois entre deux. Au printemps, regarnissez ensuite, à partir du ${jour(d.regarnissage)}. Un gazon d'ombre ne se scarifie pas : aérez-le.`],
    ["🌀", "Aération", "Si le sol est tassé : en mars ou en septembre, et aussi en avril ou en octobre sur un sol argileux. Jamais le même jour que la scarification."],
    ["💊", "Anti-mousse", `${voisin ? "En France et en Belgique, en" : "En"} ${liste(moisDe("antimousse", cle)).replace(" et ", " ou ")}, sur les zones moussues seulement. Ratissez ensuite la mousse morte.`],
    ["🪴", "Désherbage à la main", "D'avril à octobre, avec la racine, quand la pluie a assoupli le sol : une fois par semaine jusqu'en août, puis deux fois par mois."],
    ["💧", "Arrosage", `De ${MOIS[moisDe("arrosage", cle)[0] - 1]} à octobre, s'il ne pleut pas assez, tôt le matin. Par semaine, pluie comprise : ${fevrier ? `${mm(fevrier)} en février, ` : ""}${mm(d.eau.printemps)} au printemps, ${mm(d.eau.ete)} en été (${mm(d.eau.canicule)} en canicule), ${mm(d.eau.automne)} en automne. 1 mm, c'est 1 litre par m².`],
    ["🧪", "pH du sol", "Au début d'octobre, avec un test de jardinerie : sous 6, chaulez à l'automne, à 3 ou 4 semaines au moins d'un engrais azoté ou d'un anti-mousse au sulfate de fer."],
    ["🍂", "Feuilles mortes", "D'octobre à décembre, par temps sec, une fois par semaine pendant la chute : dessous, le gazon étouffe et la mousse s'installe."],
    ["❄️", "Hiver", "Avant les premières gelées, purgez l'arrosage automatique et rangez les tuyaux. En décembre et en janvier : ni tonte, ni engrais, ni semis, et pas de passage sur l'herbe gelée, elle casse. Notez où l'eau stagne : ces zones seront à aérer."],
  ];
}
const NOMS_GAZONS = { universel: "Universel", sport: "Sport et jeux", ombre: "Ombre", rustique: "Rustique, sec", ornement: "Ornement", bermuda: "Climat chaud (bermuda)" };
const SAISONS = [["printemps", "Printemps"], ["ete", "Été"], ["canicule", "Canicule"], ["automne", "Automne"]];
const A_NOTER = ["Première tonte", "Engrais 1", "Engrais 2", "Engrais 3", "Engrais 4", "Scarification", "Aération", "Semis"];

// ── Feuille A4 recto verso ───────────────────────────────────────────────────────────────────────────────────────────────
const CSS = `
@page{size:210mm 297mm;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0}
body{font-family:Inter,"Noto Color Emoji",sans-serif;font-size:8.4pt;line-height:1.3;color:#1f2d24;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.page{width:210mm;height:297mm;padding:8mm 9mm 7mm;overflow:hidden;display:flex;flex-direction:column}.page+.page{break-before:page}a{color:#1a4731;font-weight:700;text-decoration:none}
.tete{position:relative;flex:none;height:21.5mm;border-radius:4mm;overflow:hidden;background:#123524;color:#fff}.tete img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.tete div{position:absolute;inset:0;display:flex;align-items:center;gap:5mm;padding:0 6mm}.tete b{font-size:36pt;font-weight:800;letter-spacing:-.04em;line-height:1}
.tete span{max-width:112mm}.tete h1{margin:.3mm 0 0;font-size:17.5pt;font-weight:800;line-height:1.12;letter-spacing:-.01em}.tete p{margin:.7mm 0 0;font-size:9pt;line-height:1.25;color:#dcefdc}.tete .marque{margin:0;font-size:8.6pt;font-weight:700;color:#a5d6a7}
.mois{flex:1;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));grid-template-rows:repeat(4,auto);align-content:space-between;column-gap:6mm;margin:3.2mm 0 2.6mm}
.mois h2{margin:0 0 .8mm;padding-bottom:.5mm;border-bottom:.45mm solid #2e7d32;font-size:11.5pt;font-weight:800;line-height:1.1;color:#1a4731}
.jours{width:100%;border-collapse:separate;border-spacing:0;table-layout:fixed;font-size:7.8pt;line-height:1;text-align:center;font-variant-numeric:tabular-nums}
.jours th{height:3mm;padding:0;font-size:6.2pt;font-weight:600;color:#5b6f61}.jours td{height:3.75mm;padding:0}.jours span{display:flex;align-items:center;justify-content:center;height:3.45mm}
.jours .semis span{background:#cbe7ce}.jours .tonte span{border:solid #1a4731;border-width:.35mm 0;font-weight:700}.jours .debut span{border-left-width:.35mm;border-radius:1mm 0 0 1mm}.jours .fin span{border-right-width:.35mm;border-radius:0 1mm 1mm 0}
.jours .dim{color:#b3261e;font-weight:600}.jours .ferie{font-weight:800}
.mois ul{margin:.9mm 0 0;padding:0;list-style:none}.mois li{display:flex;gap:1.3mm;line-height:1.23}.mois li i{flex:none;width:2.5mm;height:2.5mm;margin-top:.45mm;border:.3mm solid #1a4731;border-radius:.5mm}
.mois .note{color:#3b4d41}.mois .note i{border:none}
.pied{flex:none;display:flex;gap:4mm;align-items:center;padding-top:2.2mm;border-top:.3mm solid #cfe3d3}.pied svg{display:block;width:19mm;height:19mm}.pied p{margin:0;line-height:1.36}.pied strong{color:#1a4731}
.pied .legende{display:flex;flex-wrap:wrap;gap:.4mm 5mm;margin-top:1.1mm;font-size:7.7pt;color:#3b4d41}.legende i{display:inline-block;width:5mm;height:2.8mm;margin-right:1.2mm;vertical-align:-.3mm}.legende .semis{background:#cbe7ce}.legende .tonte{border:.35mm solid #1a4731;border-radius:1mm}.legende b{color:#b3261e}
.verso{font-size:9pt;line-height:1.36}.verso h1{margin:0;font-size:17.5pt;font-weight:800;line-height:1.15;color:#1a4731}.sous{margin:.8mm 0 3.6mm;color:#3b4d41}
.gestes{flex:none;column-count:2;column-gap:8mm}.gestes section{break-inside:avoid;padding:0 0 2.3mm 6.6mm;position:relative}.gestes span{position:absolute;left:0;top:0}.gestes h2,.verso h3{margin:0;font-size:10.4pt;font-weight:800;line-height:1.3;color:#1a4731}.gestes p{margin:.2mm 0 0}
.verso table{width:100%;border-collapse:collapse}.verso h3{margin:0 0 1.2mm}
.hauteurs{font-size:8.8pt}.hauteurs th,.hauteurs td{padding:.6mm 1mm;border-top:.25mm solid #cfe3d3;text-align:center}.hauteurs th{font-weight:700;color:#1a4731}.hauteurs th:first-child,.hauteurs td:first-child{padding-left:0;text-align:left}
.dates{table-layout:fixed}.dates td{height:12mm;padding:1mm 1.6mm;border:.3mm solid #9dbfa3;font-size:8.2pt;vertical-align:top;color:#3b4d41}
.reste{flex:1;display:flex;flex-direction:column;justify-content:space-between;margin-top:1mm}
.app{padding:3mm 5mm 3.2mm;border:.45mm solid #2e7d32;border-radius:3.5mm}.app p{margin:0}.mentions{margin:0;font-size:7.6pt;color:#5b6f61}`;

function calendrier(cle) {
  const zone = `${ZONES[cle].label} : ${[regions(cle), ZONES[cle].voisins].filter(Boolean).join(", ")}`, chaud = !!DATES[cle].eau.fevrier;
  const t = (x) => typo(esc(x));
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Calendrier ${ANNEE} de la pelouse, ${esc(ZONES[cle].label)} — Mongazon360</title><style>${CSS}</style></head><body>
<section class="page"><header class="tete"><img src="data:image/jpeg;base64,${lire("./calendrier-imprimer/bandeau.jpg").toString("base64")}" alt=""><div><b>${ANNEE}</b><span><p class="marque">Mongazon360®</p><h1>Le calendrier de ma pelouse</h1><p>${t(zone)}</p></span></div></header>
<div class="mois">${MOIS.map((nom, i) => `<article><h2>${majuscule(nom)}</h2>${grille(cle, i + 1)}<ul>${gestes(cle, i + 1).map(geste).join("")}</ul></article>`).join("")}</div>
<footer class="pied"><a href="${esc(QR.lien)}"><svg viewBox="0 0 ${QR.taille} ${QR.taille}" role="img" aria-label="Code à scanner pour ouvrir Mongazon360"><path d="${QR.trace}"/></svg></a><div><p><strong>${t("Ces dates sont celles d'une année normale : un hiver doux les avance, un printemps froid les retarde, de quelques jours à deux semaines.")}</strong> ${t("La date ajustée à la météo de votre jardin est dans l'app Mongazon360, gratuite : scannez ce code ou allez sur")} <a href="${LIEN}">mongazon360.fr</a>.</p>
<p class="legende"><span><i class="semis"></i>période de semis</span><span><i class="tonte"></i>première tonte, selon le temps</span><span><b>en rouge</b>, dimanches et jours fériés : tonte souvent limitée, voyez votre mairie</span></p></div></footer></section>
<section class="page verso"><h1>Chaque geste, au bon moment</h1><p class="sous">${t(zone)}</p>
<div class="gestes">${modeEmploi(cle).map(([icone, titre, texte]) => `<section><span>${icone}</span><h2>${esc(titre)}</h2><p>${t(texte)}</p></section>`).join("")}</div>
<div class="reste"><div><h3>Hauteur de tonte selon le gazon, en cm</h3><table class="hauteurs"><thead><tr><th>Gazon</th>${SAISONS.map(([, s]) => `<th>${s}</th>`).join("")}</tr></thead><tbody>${Object.entries(NOMS_GAZONS).filter(([g]) => g !== "bermuda" || chaud)
    .map(([g, nom]) => `<tr><td>${nom}</td>${SAISONS.map(([s]) => `<td>${GAZONS[g][s].replace("-", " à ")}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
<div><h3>Mes dates ${ANNEE}</h3><table class="dates">${[0, 4].map((n) => `<tr>${A_NOTER.slice(n, n + 4).map((x) => `<td>${x}</td>`).join("")}</tr>`).join("")}</table></div>
<div class="app"><h3>${t(THEME.plan.titre)}</h3><p>${t(THEME.plan.texte)} <a href="${LIEN}">mongazon360.fr</a></p></div>
<p class="mentions">${t("Au-dessus de 800 m, le printemps arrive plus tard : ces dates ne conviennent pas. Mongazon360® · contact@mongazon360.fr")}</p></div></section></body></html>`;
}

// ── Contrôle au build (scripts/seo-build.mjs) et création des fichiers ─────────────────────────────────────────────────────
const empreinte = (cle) => createHash("sha256").update(calendrier(cle)).digest("hex").slice(0, 16);
export function verifierCalendriers() {
  const notees = existsSync(EMPREINTES) ? JSON.parse(readFileSync(EMPREINTES, "utf8")) : {};
  const perimes = ORDRE.filter((cle) => notees[cle] !== empreinte(cle) || !existsSync(pdf(cle)));
  if (perimes.length) throw new Error(`Calendrier à imprimer à refaire (${perimes.join(", ")}) : NODE_PATH=$(npm root -g) node scripts/calendrierImprimer.mjs`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { chromium } = createRequire(import.meta.url)("playwright");
  const dossier = dansPublic("/calendrier/");
  mkdirSync(dossier, { recursive: true });
  const nav = await chromium.launch();
  const page = await nav.newPage({ viewport: { width: 794, height: 1123 } });
  await page.emulateMedia({ media: "print" });
  const crees = new Map();
  for (const cle of ORDRE) {
    await page.setContent(calendrier(cle), { waitUntil: "load" });
    // Plus petit espace, en mm, entre deux rangées de mois (recto) et entre deux blocs (verso)
    const espaces = await page.evaluate(() => {
      const haut = (e) => e.getBoundingClientRect().top, bas = (e) => e.getBoundingClientRect().bottom;
      const mois = [...document.querySelectorAll(".mois article")], blocs = [...document.querySelector(".reste").children];
      const recto = [0, 3, 6].map((i) => haut(mois[i + 3]) - Math.max(...mois.slice(i, i + 3).map(bas)));
      const verso = [haut(blocs[0]) - bas(document.querySelector(".gestes")), ...blocs.slice(1).map((e, i) => haut(e) - bas(blocs[i]))];
      return [recto, verso].map((l) => Math.round(Math.min(...l) / 96 * 254) / 10);
    });
    console.log(`${ZONES[cle].label} : ${espaces[0]} mm entre les mois, ${espaces[1]} mm au verso`);
    if (espaces.some((e) => e < 0.9)) throw new Error(`${ZONES[cle].label} : le calendrier ne tient plus sur ses deux pages`);
    crees.set(pdf(cle), await page.pdf({ preferCSSPageSize: true, printBackground: true, tagged: true }));
    if (cle !== "centre") continue;
    const image = (await page.locator(".page").first().screenshot()).toString("base64"); // aperçu de l'encart : le recto du Centre
    const webp = await page.evaluate(async (source) => {
      const i = new Image(); i.src = `data:image/png;base64,${source}`; await i.decode();
      const c = Object.assign(document.createElement("canvas"), { width: 420, height: Math.round(420 * i.height / i.width) });
      const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(i, 0, 0, c.width, c.height);
      return c.toDataURL("image/webp", 0.8).split(",")[1];
    }, image);
    crees.set(dansPublic(APERCU.replace("{annee}", ANNEE)), Buffer.from(webp, "base64"));
  }
  await nav.close();
  for (const f of readdirSync(dossier)) if (![...crees.keys()].some((c) => c.endsWith(`/${f}`))) rmSync(`${dossier}${f}`); // année passée
  for (const [fichier, contenu] of crees) writeFileSync(fichier, contenu);
  writeFileSync(EMPREINTES, `${JSON.stringify(Object.fromEntries(ORDRE.map((cle) => [cle, empreinte(cle)])), null, 2)}\n`);
}
