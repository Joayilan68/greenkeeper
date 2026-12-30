// Contrôle des traductions (plan des langues), lancé à chaque build après les pages Conseils (package.json).
// Relève les textes à traduire du code de l'app : t("…"), tn("singulier", "pluriel", n), <T texte="…" /> et aTraduire("…")
// (texte défini hors d'un écran, traduit par t() à l'affichage ; dans api/, message du serveur traduit par tMessage()), et ceux
// des fichiers de données listés plus bas, le texte français servant de clé (src/lib/langue.js). Dans api/, t("…") et tn("…") sont
// les textes envoyés par le serveur (notifications, emails : api/langue.cjs), traduits à part pour que l'app ne les télécharge pas ;
// de même pour les pages Conseils écrites au build (scripts/langueSite.mjs) et les textes légaux (src/pages/Legal.jsx), chargés avec
// leurs pages ; un texte commun avec l'app garde la traduction de l'app.
// Pour chaque autre langue de src/lib/langues.json, compte les textes traduits dans src/lib/traductions/<code>.json (app),
// src/lib/traductions/serveur/<code>.json (envois), site/<code>.json (pages Conseils) et legal/<code>.json (textes légaux), et
// vérifie que chaque traduction garde les variables {…} et les balises <0>…</0>.
// Le build échoue si une traduction casse un texte, ou s'il manque un texte dans une langue ouverte en production
// (règle : tout nouveau texte est écrit dans toutes les langues ouvertes).
// Textes manquants d'une langue, à traduire : node scripts/traductions.mjs --manquants en (envois : --manquants en serveur ; pages
// Conseils : --manquants en site ; textes légaux : --manquants en legal) ;
// traductions que le code n'utilise plus, à retirer : node scripts/traductions.mjs --nettoyer
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import CATALOGUE from "../src/lib/amazonProducts.js";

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
  new RegExp(String.raw`(?<![\w.$])t\(\s*` + CHAINE, "g"),
  new RegExp(String.raw`(?<![\w.$])tn\(\s*` + CHAINE + String.raw`\s*,\s*` + CHAINE, "g"),
  new RegExp(String.raw`<T\s[^>]*?texte=\{?` + CHAINE, "g"),
  new RegExp(String.raw`(?<![\w.$])aTraduire\(\s*` + CHAINE, "g"),
];

const app = new Map(), serveur = new Map(), site = new Map(), legal = new Map(); // texte français → sa forme au pluriel, ou null
const ajouter = (texte, pluriel, textes = app) => { if (!textes.has(texte)) textes.set(texte, pluriel || null); };
// Accès d'un équipement chez sa marque (« Mes équipements ») : modèles, étapes, champs à remplir, notes ; noms des clés de la
// marque (« API Key »…) laissés tels quels
const accesMarques = (marques) => Object.values(marques).flatMap((m) => [m.modeles, m.cle, m.aucune, m.note, ...(m.aide || []),
  ...(m.champs || []).map((c) => c.nom).filter((nom) => !NOMS_DE_CLES.includes(nom))]);
const NOMS_DE_CLES = ["Application Key", "API Key", "AppId", "AppSecret"];
// Fichiers JSON partagés avec le serveur, dont l'app affiche les textes avec t(), ou tn() pour un couple [singulier, pluriel]
const JSON_A_TRADUIRE = {
  "src/lib/seoPages.json": (j) => j.flatMap((p) => [p.title, p.description]), // usePageMeta.js
  "src/lib/niveaux.json": (j) => Object.values(j).flatMap((n) => [n.nom, n.sousTitre, n.intro, n.accroche, ...(n.avantages || []),
    ...(n.piliers || []).flatMap((p) => [p.titre, ...p.avantages])]),
  "src/lib/experienceJardinier.json": (j) => j.niveaux.flatMap((n) => [n.label, n.desc]),
  "src/lib/preferencesNotifs.json": (j) => [...j.themes, ...j.rythmes, ...j.heures].flatMap((x) => [x.label, x.desc]),
  "src/lib/conseilsBob.json": (j) => j.flatMap((c) => [c.title, c.body]),
  "src/lib/argumentsApp.json": (j) => j.themes.flatMap((th) => [th.court, th.ligne, th.titre, th.texte, th.sansCompte?.texte, th.bouton, th.inscription]),
  "src/lib/arrosageSol.json": ({ _source, ...sols }) => Object.values(sols).flatMap((repere) => [repere, repere.split(",")[0]]), // arrosageConnecte.js
  "src/lib/typesActions.json": (j) => j.types.flatMap((type) => [type.court, [type.un, type.label]]),
  "src/lib/arrosages.json": (j) => accesMarques(j.marques),
  "src/lib/cameras.json": (j) => [j.observation, ...accesMarques(j.marques)],
  "src/lib/boxes.json": (j) => accesMarques(j.marques),
  "src/lib/boutiques.json": (j) => [...Object.values(j.textes), ...j.tondeuses.map((p) => p.label)],
  "src/lib/servicesPartenaires.json": (j) => Object.values(j),
  "src/lib/trouverUnPro.json": (j) => [j.ouverture],
  "src/lib/suiviDiagnostic.json": (j) => j.actions.flatMap((a) => [a.nom, a.libelle]),
  "src/lib/zonesGazon.json": (j) => Object.values(j).filter((zone) => !zone.horsFrance).map((zone) => zone.label),
  "src/lib/zonesClimat.json": (j) => Object.values(j.pays).flatMap((pays) => Object.values(pays.noms || {}).flat()),
  "src/lib/diagnosticExemple.json": ({ analysis: a }) => [a.resume, ...a.problemes.flatMap((p) => [p.nom, p.description, p.solution]),
    ...a.points_positifs, ...a.observations],
};
for (const [fichier, extraire] of Object.entries(JSON_A_TRADUIRE)) {
  for (const texte of extraire(JSON.parse(readFileSync(join(RACINE, fichier), "utf8"))).filter(Boolean)) {
    ajouter(...[texte, null].flat().slice(0, 2));
  }
}
// Catalogue Amazon : noms des catégories, des produits et des accessoires
const noms = (x) => Object.entries(x || {}).flatMap(([cle, v]) => cle === "label" ? [v] : typeof v === "object" ? noms(v) : []);
for (const nom of noms(CATALOGUE)) ajouter(nom);
// Annonces aux utilisateurs, envoyées par la tâche du matin
for (const a of JSON.parse(readFileSync(join(RACINE, "src/lib/annonces.json"), "utf8")).annonces) for (const texte of [a.titre, a.corps, a.corpsGratuit].filter(Boolean)) ajouter(texte, null, serveur);
for (const { label } of JSON.parse(readFileSync(join(RACINE, "src/lib/themesConseils.json"), "utf8")).themes) ajouter(label, null, site);
const PAGES_CONSEILS = ["scripts/conseils-template.mjs", "scripts/rubriqueConseils.mjs", "scripts/calendrierPelouse.mjs", "scripts/alerteTonte.mjs"].map((f) => join(RACINE, f));
const TEXTES_LEGAUX = join(RACINE, "src/pages/Legal.jsx");
for (const fichier of [...["src", "api"].flatMap((dossier) => fichiers(join(RACINE, dossier))), ...PAGES_CONSEILS]) {
  // lignes de commentaire ignorées (exemples d'emploi dans les explications)
  const code = readFileSync(fichier, "utf8").split("\n").filter((l) => !/^\s*(\/\/|\/\*|\*|\{\/\*)/.test(l)).join("\n");
  MOTIFS.forEach((motif, i) => {
    const envoi = i < 2 && fichier.startsWith(join(RACINE, "api")); // t() et tn() du serveur
    const textes = PAGES_CONSEILS.includes(fichier) ? site : fichier === TEXTES_LEGAUX ? legal : envoi ? serveur : app;
    for (const m of code.matchAll(motif)) ajouter(lire(m[1]), m[2] && lire(m[2]), textes);
  });
}
const erreurs = [];
for (const textes of [serveur, site, legal]) for (const [texte, pluriel] of textes) if (app.has(texte)) {
  if (!pluriel !== !app.get(texte)) erreurs.push(`« ${texte} » : au pluriel dans l'app seulement, ou hors de l'app seulement (ajouter un contexte après « ¦ »)`);
  textes.delete(texte);
}

const marques = (s) => [...String(s).matchAll(/\{\w+\}|<\/?\w+\/?>/g)].map((x) => x[0]).sort().join(" ");
const demande = process.argv.indexOf("--manquants");
const demandee = demande > -1 && process.argv[demande + 1], partie = process.argv[demande + 2] || "app";

const bilans = [];
for (const [nom, textes, dossier] of [["app", app, ""], ["serveur", serveur, "serveur/"], ["site", site, "site/"], ["legal", legal, "legal/"]]) {
  const bilan = [];
  for (const langue of LANGUES) {
    const fichier = join(RACINE, `src/lib/traductions/${dossier}${langue.code}.json`);
    const dico = JSON.parse(readFileSync(fichier, "utf8"));
    const manquants = [];
    for (const [texte, pluriel] of textes) {
      const trad = dico[texte];
      if (trad === undefined) { manquants.push(texte); continue; }
      for (const [traduit, source] of pluriel ? [[trad?.one, texte], [trad?.other, pluriel]] : [[trad, texte]]) {
        if (typeof traduit !== "string") erreurs.push(`${langue.code} : « ${texte} » attend ${pluriel ? "{ one, other }" : "un texte"}`);
        else if (marques(traduit) !== marques(source)) erreurs.push(`${langue.code} : « ${source} » → « ${traduit} » (variables ou balises différentes)`);
      }
    }
    const inutiles = Object.keys(dico).filter((k) => !textes.has(k));
    if (inutiles.length && process.argv.includes("--nettoyer")) {
      for (const k of inutiles) delete dico[k];
      writeFileSync(fichier, JSON.stringify(dico, null, 1) + "\n");
    }
    bilan.push(`${langue.code} ${textes.size - manquants.length}/${textes.size}` + (inutiles.length ? ` (${inutiles.length} inutilisés)` : ""));
    // Langue ouverte en production : tout est traduit ; site ouvert avant l'app (« siteOuvert ») : ses pages et ses textes légaux
    if ((langue.production || (langue.siteOuvert && ["site", "legal"].includes(nom))) && manquants.length) erreurs.push(`${langue.code} (ouverte en production) : ${manquants.length} textes sans traduction (${nom})`);
    if (demandee === langue.code && partie === nom) {
      console.log(JSON.stringify(Object.fromEntries(manquants.map((k) => [k, textes.get(k) ? { one: "", other: "" } : ""])), null, 1));
      process.exit(0);
    }
  }
  bilans.push(`${{ app: "textes de l'app", serveur: "notifications et emails", site: "pages Conseils", legal: "textes légaux" }[nom]} : ${bilan.join(" · ")}`);
}
console.log(`[langues] ${bilans.join(" ; ")}`);
if (erreurs.length) {
  console.error(`[langues] ${erreurs.length} erreur(s) :\n- ${erreurs.join("\n- ")}`);
  process.exit(1);
}
