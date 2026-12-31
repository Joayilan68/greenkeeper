// Articles en anglais et en allemand (décisions de Jordan du 19/12/2026 ; CLAUDE.md, « Articles en anglais et en allemand ») :
// contrôle des versions traduites et ordre des traductions. Une version traduite = content/en/guides/<slug-en>.md ou
// content/de/ratgeber/<slug-de>.md, en-tête de l'article français plus « fr: <slug français> », sans « produits ».
//   node scripts/articles-traduits.mjs [dépôt]               contrôle les traductions du dépôt (dossier courant par défaut)
//   node scripts/articles-traduits.mjs [dépôt] --suivants 3  slugs français des 3 prochains articles à traduire
// Le contrôle échoue (code 1) sur un en-tête incomplet, un article français inconnu, un doublon, un bloc manquant
// (« In short » / « Kurz gesagt » en tête, questions fréquentes), un lien vers un article qui n'existe pas, un mot français, ou l'app
// citée ailleurs que dans la dernière partie : le site retire celle-ci tant que l'app n'est pas ouverte dans la langue.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { ARTICLES } from "./langueSite.mjs";

const args = process.argv.slice(2);
const suivants = args.includes("--suivants") ? Number(args[args.indexOf("--suivants") + 1]) || 3 : 0;
const racine = resolve(args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--suivants") || ".");

// Ordre des traductions : fin d'hiver et printemps d'abord (lancement de mars), puis été, automne, hiver ; un article absent
// de la liste vient ensuite, du plus ancien au plus récent
export const ORDRE = [
  "pelouse-en-fevrier", "pelouse-en-mars", "premiere-tonte-printemps", "preparer-pelouse-printemps", "engrais-gazon-printemps",
  "scarifier-pelouse", "aerer-pelouse-carottage", "mousse-pelouse", "semer-gazon-printemps", "pelouse-en-avril",
  "quand-tondre-pelouse", "hauteur-tonte-gazon", "temps-pousse-gazon", "quand-semer-gazon", "renover-pelouse", "creer-pelouse",
  "gazon-en-plaques", "quel-gazon-choisir", "calendrier-entretien-pelouse", "pelouse-en-mai", "robot-tondeuse-reglages-entretien",
  "desherber-pelouse-sans-chimie", "taupes-pelouse", "engrais-gazon", "chaulage-ph-pelouse", "chaux-mousse-gazon",
  "sulfate-de-fer-pelouse", "pelouse-sol-calcaire", "gazon-ombre", "mulching-pelouse", "biostimulant-gazon",
  "pelouse-naturelle-sans-chimie", "taches-jaunes-pelouse", "maladies-gazon", "champignons-pelouse", "fourmis-pelouse",
  "oiseaux-picorent-pelouse", "vers-blancs-pelouse", "combien-arroser-pelouse", "arrosage-automatique-pelouse", "pelouse-canicule",
  "regarnir-gazon-automne", "engrais-gazon-automne", "feuilles-mortes-pelouse", "derniere-tonte-pelouse", "semer-gazon-novembre",
  "preparer-gazon-hiver", "hiverner-tondeuse-robot-arrosage", "fusariose-gazon", "gel-pelouse", "pelouse-jaune-hiver",
  "pelouse-detrempee-flaques", "pelouse-en-decembre", "pelouse-en-janvier",
];

const { fr: _, ...LANGUES } = ARTICLES; // dossier et titres des blocs de chaque langue
const SAISONS = ["hiver", "printemps", "ete", "automne"];
// Mots français qui ne s'écrivent pas dans la langue (oubli de traduction) ; « des » et « du » sont aussi allemands
const MOTS_FR = "le|la|les|une|vous|votre|vos|est|pour|avec|dans|sur|pas|gazon|pelouse|tonte|engrais";
const FRANCAIS = { en: new RegExp(`\\b(${MOTS_FR}|des|du)\\b|[éèêàùç]`, "i"), de: new RegExp(`\\b(${MOTS_FR})\\b|[éèêàùç]`, "i") };

export function lireArticle(fichier) {
  const m = readFileSync(fichier, "utf8").match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!m) return null;
  const meta = Object.fromEntries(m[1].split("\n").map(l => [l.slice(0, l.indexOf(":")).trim(), l.slice(l.indexOf(":") + 1).trim()]));
  return { meta, md: m[2] };
}

const francais = Object.fromEntries(readdirSync(join(racine, "content/conseils")).filter(f => f.endsWith(".md")).map(f => {
  const a = lireArticle(join(racine, "content/conseils", f));
  return [f.replace(/\.md$/, ""), a?.meta || {}];
}).filter(([, meta]) => meta.brouillon !== "oui"));

const erreurs = [];
const traduits = {};
for (const [code, langue] of Object.entries(LANGUES)) {
  traduits[code] = new Set();
  const dossier = join(racine, langue.dossier);
  if (!existsSync(dossier)) continue;
  for (const f of readdirSync(dossier).filter(f => f.endsWith(".md"))) {
    const nom = `${langue.dossier}/${f}`, slug = f.replace(/\.md$/, "");
    const a = lireArticle(join(dossier, f));
    if (!a) { erreurs.push(`${nom} : en-tête manquant`); continue; }
    const { meta, md } = a;
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) erreurs.push(`${nom} : adresse en minuscules sans accent, mots séparés par des tirets`);
    for (const k of ["title", "description", "saison", "date", "fr"]) if (!meta[k]) erreurs.push(`${nom} : « ${k} » manquant`);
    if (meta.saison && !SAISONS.includes(meta.saison)) erreurs.push(`${nom} : saison inconnue « ${meta.saison} »`);
    if (meta.date && !/^\d{4}-\d{2}-\d{2}$/.test(meta.date)) erreurs.push(`${nom} : date au format AAAA-MM-JJ`);
    if (meta.produits) erreurs.push(`${nom} : pas d'en-tête « produits » (liens Amazon par pays plus tard)`);
    if (meta.fr && !francais[meta.fr]) erreurs.push(`${nom} : article français inconnu « ${meta.fr} »`);
    if (meta.fr && traduits[code].has(meta.fr)) erreurs.push(`${nom} : « ${meta.fr} » a déjà une version ${code}`);
    if (meta.fr) traduits[code].add(meta.fr);
    if (!new RegExp(`^> \\*\\*${langue.bref}\\*\\*$`, "m").test(md)) erreurs.push(`${nom} : bloc « > **${langue.bref}** » manquant`);
    const faq = md.split(new RegExp(`^## ${langue.faq}\\s*$`, "m"))[1];
    if (!faq || !/^### /m.test(faq.split(/^## /m)[0])) erreurs.push(`${nom} : section « ## ${langue.faq} » avec des questions « ### » manquante`);
    for (const [, cible] of md.matchAll(/\]\(\/conseils\/([a-z0-9-]+)[^)]*\)/g))
      if (!francais[cible]) erreurs.push(`${nom} : lien vers un article inconnu « /conseils/${cible} »`);
    const texte = [meta.title, meta.description, meta.image_alt || "", md].join("\n")
      .replace(/\]\([^)]*\)/g, "]").replace(/ src="[^"]*"/g, ""); // adresses des liens et des images : françaises, comme les fichiers
    const ligne = texte.split("\n").find(l => FRANCAIS[code].test(l));
    if (ligne) erreurs.push(`${nom} : mot français oublié ? « ${ligne.trim().slice(0, 90)} »`);
    const parties = md.split(/^(?=## )/m), app = /^## .*mongazon360/i.test(parties.at(-1)) ? parties.pop() : "";
    const citee = [meta.title, meta.description, ...parties.join("").split("\n")].find(l => /\bapp\b|mongazon360/i.test(l.replace(/(Photo|Foto)s?: Mongazon360/g, "")));
    if (citee) erreurs.push(`${nom} : l'app se cite seulement dans la dernière partie, « ## … Mongazon360 … »${app ? "" : " (absente)"} : « ${citee.trim().slice(0, 90)} »`);
  }
}

const restants = [...ORDRE.filter(s => francais[s]), ...Object.keys(francais).filter(s => !ORDRE.includes(s))
  .sort((a, b) => (francais[a].date || "").localeCompare(francais[b].date || ""))]
  .filter(s => !Object.keys(LANGUES).every(code => traduits[code].has(s)));
if (suivants) { console.log(restants.slice(0, suivants).join("\n")); process.exit(0); }

const total = Object.keys(francais).length;
console.log(`[articles traduits] ${Object.keys(LANGUES).map(code => `${code} ${traduits[code].size}/${total}`).join(" · ")} · reste ${restants.length}`);
if (erreurs.length) {
  console.error(`[articles traduits] ${erreurs.length} erreur(s) :\n- ${erreurs.join("\n- ")}`);
  process.exit(1);
}
