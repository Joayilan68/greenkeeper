// Contrôle des traductions (plan des langues), lancé à chaque build après les pages Conseils (package.json).
// Relève les textes à traduire du code de l'app : t("…"), tn("singulier", "pluriel", n), <T texte="…" /> et aTraduire("…")
// (texte défini hors d'un écran, traduit par t() à l'affichage ; dans api/, message du serveur traduit par tMessage()), et ceux
// des fichiers JSON listés plus bas, le texte français servant de clé (src/lib/langue.js). Pour chaque autre langue de src/lib/langues.json, compte les textes traduits
// dans src/lib/traductions/<code>.json et vérifie que chaque traduction garde les variables {…} et les balises <0>…</0>.
// Le build échoue si une traduction casse un texte, ou s'il manque un texte dans une langue ouverte en production
// (règle : tout nouveau texte est écrit dans toutes les langues ouvertes).
// Textes manquants d'une langue, à traduire : node scripts/traductions.mjs --manquants en
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const RACINE = new URL("..", import.meta.url).pathname;
const LANGUES = JSON.parse(readFileSync(join(RACINE, "src/lib/langues.json"), "utf8")).langues.filter((l) => l.code !== "fr");

function fichiers(dossier) {
  return readdirSync(dossier).flatMap((nom) => {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) return fichiers(chemin);
    return /\.(jsx?|mjs|cjs)$/.test(nom) ? [chemin] : [];
  });
}

// Littéral de chaîne JavaScript : "…", '…' ou `…` sans ${}
const CHAINE = String.raw`("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|` + "`(?:\\\\.|[^`\\\\$])*`)";
const lire = (litteral) => litteral.slice(1, -1).replace(/\\(.)/g, (_, c) => ({ n: "\n", t: "\t" })[c] ?? c);
const MOTIFS = [
  { type: "simple", motif: new RegExp(String.raw`(?<![\w.$])t\(\s*` + CHAINE, "g") },
  { type: "pluriel", motif: new RegExp(String.raw`(?<![\w.$])tn\(\s*` + CHAINE + String.raw`\s*,\s*` + CHAINE, "g") },
  { type: "simple", motif: new RegExp(String.raw`<T\s[^>]*?texte=\{?` + CHAINE, "g") },
  { type: "simple", motif: new RegExp(String.raw`(?<![\w.$])aTraduire\(\s*` + CHAINE, "g") },
];

const textes = new Map(); // texte français → { type, pluriel, fichiers }
// Accès d'un équipement chez sa marque (« Mes équipements ») : modèles, étapes, champs à remplir, notes ; noms des clés de la
// marque (« API Key »…) laissés tels quels
const accesMarques = (marques) => Object.values(marques).flatMap((m) => [m.modeles, m.cle, m.aucune, m.note, ...(m.aide || []),
  ...(m.champs || []).map((c) => c.nom).filter((nom) => !NOMS_DE_CLES.includes(nom))]);
const NOMS_DE_CLES = ["Application Key", "API Key", "AppId", "AppSecret"];
// Fichiers JSON partagés avec le serveur, dont l'app affiche les textes avec t() : mêmes règles que les textes du code
const JSON_A_TRADUIRE = {
  "src/lib/niveaux.json": (j) => Object.values(j).flatMap((n) => [n.nom, n.sousTitre, n.intro, n.accroche, ...(n.avantages || []),
    ...(n.piliers || []).flatMap((p) => [p.titre, ...p.avantages])]),
  "src/lib/experienceJardinier.json": (j) => j.niveaux.flatMap((n) => [n.label, n.desc]),
  "src/lib/preferencesNotifs.json": (j) => [...j.themes, ...j.rythmes, ...j.heures].flatMap((x) => [x.label, x.desc]),
  "src/lib/conseilsBob.json": (j) => j.flatMap((c) => [c.title, c.body]),
  "src/lib/argumentsApp.json": (j) => j.themes.flatMap((th) => [th.court, th.ligne]),
  "src/lib/arrosageSol.json": ({ _source, ...sols }) => Object.values(sols).map((repere) => repere.split(",")[0]), // arrosageConnecte.js
  "src/lib/arrosages.json": (j) => accesMarques(j.marques),
  "src/lib/cameras.json": (j) => [j.observation, ...accesMarques(j.marques)],
  "src/lib/boxes.json": (j) => accesMarques(j.marques),
  "src/lib/boutiques.json": (j) => [...Object.values(j.textes), ...j.tondeuses.map((p) => p.label)],
  "src/lib/servicesPartenaires.json": (j) => Object.values(j),
  "src/lib/trouverUnPro.json": (j) => [j.ouverture],
  "src/lib/zonesGazon.json": (j) => Object.values(j).map((zone) => zone.label),
  "src/lib/diagnosticExemple.json": ({ analysis: a }) => [a.resume, ...a.problemes.flatMap((p) => [p.nom, p.description, p.solution]),
    ...a.points_positifs, ...a.observations],
};
for (const [fichier, extraire] of Object.entries(JSON_A_TRADUIRE)) {
  for (const texte of extraire(JSON.parse(readFileSync(join(RACINE, fichier), "utf8"))).filter(Boolean)) {
    const deja = textes.get(texte);
    if (deja) deja.fichiers.add(fichier);
    else textes.set(texte, { type: "simple", pluriel: null, fichiers: new Set([fichier]) });
  }
}
for (const fichier of ["src", "api"].flatMap((dossier) => fichiers(join(RACINE, dossier)))) {
  // lignes de commentaire ignorées (exemples d'emploi dans les explications)
  const code = readFileSync(fichier, "utf8").split("\n").filter((l) => !/^\s*(\/\/|\/\*|\*|\{\/\*)/.test(l)).join("\n");
  for (const { type, motif } of MOTIFS) {
    for (const m of code.matchAll(motif)) {
      const texte = lire(m[1]);
      const deja = textes.get(texte);
      if (deja) deja.fichiers.add(fichier.slice(RACINE.length));
      else textes.set(texte, { type, pluriel: m[2] ? lire(m[2]) : null, fichiers: new Set([fichier.slice(RACINE.length)]) });
    }
  }
}

const marques = (s) => [...String(s).matchAll(/\{\w+\}|<\/?\d+\/?>/g)].map((x) => x[0]).sort().join(" ");
const erreurs = [];
const bilan = [];
const demande = process.argv.indexOf("--manquants");

for (const langue of LANGUES) {
  const dico = JSON.parse(readFileSync(join(RACINE, `src/lib/traductions/${langue.code}.json`), "utf8"));
  const manquants = [];
  for (const [texte, info] of textes) {
    const trad = dico[texte];
    if (trad === undefined) { manquants.push(texte); continue; }
    const formes = info.type === "pluriel" ? [[trad?.one, texte], [trad?.other, info.pluriel]] : [[trad, texte]];
    for (const [traduit, source] of formes) {
      if (typeof traduit !== "string") erreurs.push(`${langue.code} : « ${texte} » attend ${info.type === "pluriel" ? "{ one, other }" : "un texte"}`);
      else if (marques(traduit) !== marques(source)) erreurs.push(`${langue.code} : « ${source} » → « ${traduit} » (variables ou balises différentes)`);
    }
  }
  const inutiles = Object.keys(dico).filter((k) => !textes.has(k));
  bilan.push(`${langue.code} ${textes.size - manquants.length}/${textes.size}` + (inutiles.length ? ` (${inutiles.length} inutilisés)` : ""));
  if (langue.production && manquants.length) erreurs.push(`${langue.code} (ouverte en production) : ${manquants.length} textes sans traduction`);
  if (demande > -1 && process.argv[demande + 1] === langue.code) {
    console.log(JSON.stringify(Object.fromEntries(manquants.map((k) => [k, textes.get(k).type === "pluriel" ? { one: "", other: "" } : ""])), null, 1));
    process.exit(0);
  }
}

console.log(`[langues] textes traduits : ${bilan.join(" · ")}`);
if (erreurs.length) {
  console.error(`[langues] ${erreurs.length} erreur(s) :\n- ${erreurs.join("\n- ")}`);
  process.exit(1);
}
