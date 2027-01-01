// scripts/seo-build.mjs — exécuté après « vite build »
// 1. Pages publiques de l'app (src/lib/seoPages.json) : dist/<page>/index.html avec leur titre,
//    description, adresse canonique et balises de partage (lues sans JavaScript). Accueil (dist/index.html) : l'écran des
//    visiteurs y est écrit en entier (scripts/accueilStatique.mjs). dist/app.html : la page de l'app sans contenu, pour toutes
//    les autres adresses (règle générale de vercel.json).
// 2. Rubrique « Conseils gazon » : articles Markdown de content/conseils → pages HTML statiques,
//    page « Qui sommes-nous » (content/a-propos.md → dist/a-propos/index.html), page « Devenir partenaire » des
//    professionnels (dist/partenaires/index.html), page « Presse » (dist/presse/index.html), outil « Le calendrier de ma
//    pelouse » (dist/calendrier-pelouse/index.html : scripts/calendrierPelouse.mjs ; ses PDF à imprimer, public/calendrier,
//    doivent être à jour : scripts/calendrierImprimer.mjs), page « Télécharger l'app » (dist/telecharger/index.html :
//    scripts/telechargerApp.mjs) et page /email de l'email du vendredi (non indexée).
// 3. dist/sitemap.xml, dist/conseils.json et dist/produits.json (articles et catalogue Amazon lus par Bob), et dist/llms.txt
//    (présentation du site et liste des articles pour les assistants IA, format llmstxt.org).
// 4. Conseils en mode app : dist/conseils-app/index.json (liste) et dist/conseils-app/<slug>.json (article découpé aux
//    places des encarts, thèmes de l'app, « À lire aussi »), chargés à la demande par src/pages/ConseilsApp.jsx.
// 5. Articles traduits (content/en/guides, content/de/ratgeber), dans chaque langue publiée (scripts/langueSite.mjs ; aucune en
//    production tant que Jordan n'a pas donné son go) : dist/en/guides et dist/de/ratgeber (rubrique et articles), calendrier et
//    textes légaux (scripts/legalStatique.mjs), et, là où l'app est ouverte, leur version lue dans l'app, au nom de l'article
//    français (dist/conseils-app/<langue>/<slug français>.json). Page 404 de ces adresses ; plan du site de mongazon360.com.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, statSync, rmSync } from "node:fs";
import { marked } from "marked";
import { articlePage, ARTICLES_DATES, aProposPage, IDS_APP, partenairesPage, pressePage, SUJETS_PRESSE, emailPage, introuvablePage, themesArticle, decouper, typo, faqArticle, ancres, themesRubrique } from "./conseils-template.mjs";
import { indexPage, GUIDES_PRINTEMPS } from "./rubriqueConseils.mjs";
import { appOuverte, ARTICLES, enFrancais, enLangue, langueSite, LANGUES_SITE } from "./langueSite.mjs";
import { calendrierPage, GUIDES_CALENDRIER, parCommune } from "./calendrierPelouse.mjs";
import { alertePage } from "./alerteTonte.mjs";
import { verifierCalendriers } from "./calendrierImprimer.mjs";
import { telechargerPage } from "./telechargerApp.mjs";
import { PAGES_OFFRE } from "./offreRobot.mjs";
import { trouverUnProPage, espacePage, conditionsPage } from "./trouverUnPro.mjs";
import ouverture from "../api/ouverture.cjs";
import { accueilStatique } from "./accueilStatique.mjs";
import { pagesLegales } from "./legalStatique.mjs";
import { CATALOGUE, TONDEUSES } from "./materielArticle.mjs";
import { tableauRobots } from "./choixRobot.mjs";

const SITE  = "https://mongazon360.fr";
// Site de STA réduit (décision de Jordan du 21/12/2026, plan de stockage) : sur une préversion (STA), le site ne garde que
// 4 articles de test, sans le kit presse ; l'app reste identique à la prod (tous les articles lus dans l'app, /conseils.json
// lu par l'accueil et Bob). Les contrôles du build portent toujours sur tous les articles.
const PREVERSION = process.env.VERCEL_ENV === "preview";
const ARTICLES_STA = ["pelouse-en-fevrier", "preparer-pelouse-printemps", "quand-tondre-pelouse", "quel-robot-tondeuse-choisir"];
const surLeSite = (a) => !PREVERSION || ARTICLES_STA.includes(a.slug);
const pages = JSON.parse(readFileSync("src/lib/seoPages.json", "utf8"));
const base  = readFileSync("dist/index.html", "utf8");
const esc   = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

function render(page) {
  const url = SITE + (page.path === "/" ? "" : page.path);
  const t = esc(page.title), d = esc(page.description);
  const set = (html, re, value) => {
    if (!re.test(html)) throw new Error(`Balise introuvable dans index.html : ${re}`);
    return html.replace(re, value);
  };
  let html = base;
  html = set(html, /<title>[^<]*<\/title>/, `<title>${t}</title>`);
  html = set(html, /(<meta name="description" content=")[^"]*(")/, `$1${d}$2`);
  html = set(html, /(<meta name="robots" content=")[^"]*(")/, `$1${page.noindex ? "noindex, follow" : "index, follow, max-image-preview:large"}$2`);
  html = set(html, /(<link rel="canonical" href=")[^"]*(")/, `$1${url}$2`);
  html = set(html, /(<meta property="og:url"\s+content=")[^"]*(")/, `$1${url}$2`);
  html = set(html, /(<meta property="og:title"\s+content=")[^"]*(")/, `$1${t}$2`);
  html = set(html, /(<meta property="og:description"\s+content=")[^"]*(")/, `$1${d}$2`);
  html = set(html, /(<meta name="twitter:url"\s+content=")[^"]*(")/, `$1${url}$2`);
  html = set(html, /(<meta name="twitter:title"\s+content=")[^"]*(")/, `$1${t}$2`);
  html = set(html, /(<meta name="twitter:description"\s+content=")[^"]*(")/, `$1${d}$2`);
  return html;
}

// Chaque page pré-générée doit être servie par la règle dédiée de vercel.json (sinon Vercel
// renverrait l'index de l'app avec les balises de l'accueil)
const vercel = readFileSync("vercel.json", "utf8");
for (const page of pages) {
  if (page.path !== "/" && !vercel.includes(page.path.slice(1))) {
    throw new Error(`[seo] ${page.path} absent de la règle de vercel.json (rewrites)`);
  }
}
// Pages en anglais et en allemand (scripts/langueSite.mjs) : une seule règle pour toutes leurs adresses, sur mongazon360.com en
// production. Le jour où elles y sont publiées : les articles traduits reconstruisent le site (levier 1 du plan de stockage, décision de
// Jordan du 21/12/2026 : tant qu'aucune autre langue n'est ouverte, « ignoreCommand » les ignore, et la STA les prend à sa construction
// suivante), et mongazon360.fr y renvoie
const REGLES = JSON.parse(vercel), PRODUCTION = process.env.VERCEL_ENV === "production";
const AUTRES = LANGUES_SITE.filter(l => l.code !== "fr");
const regleDe = (regles, code) => regles.find(r => r.source.match(/^\/:langue\(([a-z|]+)\)\/:chemin\*$/)?.[1].split("|").includes(code));
for (const { code, site } of AUTRES) {
  if (!regleDe(REGLES.rewrites, code)) throw new Error(`[seo] adresses /${code}/… absentes de vercel.json (rewrites)`);
  if (PRODUCTION && !regleDe(REGLES.redirects, code)?.destination.startsWith(site)) throw new Error(`[seo] adresses /${code}/… publiées en production : renvoi de mongazon360.fr vers ${site} absent de vercel.json (redirects) : ${JSON.stringify({ source: `/:langue(${AUTRES.map(l => l.code).join("|")})/:chemin*`, has: [{ type: "host", value: "mongazon360.fr" }], destination: `${site}/:langue/:chemin*`, permanent: true })}`);
}
if (AUTRES.length && PRODUCTION && /content\/(en|de)/.test(REGLES.ignoreCommand || ""))
  throw new Error("[seo] articles traduits publiés en production : retirer content/en et content/de de l'ignoreCommand de vercel.json");
// Visuels et vidéos des réseaux, épingles Pinterest : dans le stockage de Supabase (src/lib/medias.json, scripts/medias.mjs),
// servis à leur adresse habituelle par vercel.json ; jamais dans public/, qui les remettrait dans chaque version du site
const MEDIAS = JSON.parse(readFileSync("src/lib/medias.json", "utf8"));
for (const dossier of ["reseaux", "pinterest"]) {
  if (!REGLES.rewrites.some(r => r.source.startsWith(`/images/${dossier}/`) && r.destination.startsWith(`${MEDIAS.base}/${dossier}/`)))
    throw new Error(`[seo] vercel.json : réécriture de /images/${dossier}/ vers le stockage (${MEDIAS.base}/${dossier}/) absente`);
  if (existsSync(`public/images/${dossier}`)) {
    const message = `[seo] public/images/${dossier} : ces fichiers vont dans le stockage de Supabase (scripts/medias.mjs)`;
    if (PREVERSION) console.warn(message); else throw new Error(message);
  }
}

for (const page of pages) {
  if (page.path === "/") { writeFileSync("dist/app.html", render(page)); continue; }
  mkdirSync(`dist${page.path}`, { recursive: true });
  writeFileSync(`dist${page.path}/index.html`, render(page));
}

// ── Conseils gazon ──────────────────────────────────────────────────────────
// Chaque fichier : en-tête « clé: valeur » entre deux lignes « --- » (title, description,
// saison = automne|hiver|printemps|ete, date AAAA-MM-JJ, maj facultative, brouillon: oui pour masquer,
// produits facultatif = catégories du catalogue Amazon pour l'encadré « matériel conseillé » (scripts/materielArticle.mjs),
// tondeuses facultatif = « mulching » ou « robot » : celles que propose l'encadré d'un article sur la tonte,
// image facultative = photo de public/images/conseils avec son texte de remplacement image_alt,
// app facultatif = thèmes des encarts de l'app, ids de src/lib/argumentsApp.json séparés par des virgules).
const lireArticles = (dossier) => readdirSync(dossier).filter(f => f.endsWith(".md")).map(f => {
  const [, head, md] = readFileSync(`${dossier}/${f}`, "utf8").match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/)
    || (() => { throw new Error(`[seo] en-tête manquant : ${f}`); })();
  const meta = Object.fromEntries(head.split("\n").map(l => [l.slice(0, l.indexOf(":")).trim(), l.slice(l.indexOf(":") + 1).trim()]));
  for (const k of ["title", "description", "saison", "date"]) if (!meta[k]) throw new Error(`[seo] ${f} : « ${k} » manquant`);
  if (meta.image && (!existsSync(`public${meta.image}`) || !meta.image_alt)) throw new Error(`[seo] ${f} : image introuvable ou sans image_alt`);
  return { ...meta, slug: f.replace(/\.md$/, ""), html: typo(ancres(marked.parse(md))), faq: faqArticle(md) };
}).filter(a => a.brouillon !== "oui").sort((a, b) => a.date.localeCompare(b.date));
const articles = lireArticles(ARTICLES.fr.dossier);

// Catalogue proposé par Bob (scripts/materielArticle.mjs)
writeFileSync("dist/produits.json", JSON.stringify(CATALOGUE));

for (const a of articles) {
  for (const cle of (a.produits || "").split(",").map(x => x.trim()).filter(Boolean)) {
    if (!CATALOGUE[cle]) throw new Error(`[seo] ${a.slug} : catégorie de produits inconnue « ${cle} »`);
  }
  if (a.tondeuses && !TONDEUSES.includes(a.tondeuses)) throw new Error(`[seo] ${a.slug} : « tondeuses: ${a.tondeuses} » inconnu (scripts/materielArticle.mjs)`);
}
for (const a of articles) for (const id of (a.app || "").split(",").map(x => x.trim()).filter(Boolean)) {
  if (!IDS_APP.has(id)) throw new Error(`[seo] ${a.slug} : thème de l'app inconnu « ${id} » (src/lib/argumentsApp.json)`);
}
// Page de la rubrique (scripts/rubriqueConseils.mjs) : chaque article a au moins un thème (src/lib/themesConseils.json) ;
// sa vignette et sa photo d'en-tête (public/images/conseils/vignettes et bandeaux/<slug>.webp : photo de son sujet et de sa
// saison, sinon tirées de son épingle par scripts/vignettes-conseils.py) sont conseillées
for (const a of articles) {
  if (!themesRubrique(a.slug).length) throw new Error(`[seo] ${a.slug} : aucun thème de la rubrique (src/lib/themesConseils.json)`);
  for (const dossier of ["vignettes", "bandeaux"])
    if (!existsSync(`public/images/conseils/${dossier}/${a.slug}.webp`)) console.warn(`[seo] ${a.slug} : image absente (public/images/conseils/${dossier})`);
}
const listeConseils = articles.map(({ slug, title, saison }) => ({ slug, title, saison }));
writeFileSync("dist/conseils.json", JSON.stringify(listeConseils));
writeFileSync("dist/index.html", await accueilStatique(readFileSync("dist/app.html", "utf8"), listeConseils));

// llms.txt (décision de Jordan du 8/12/2026) : présentation du site et liste des articles par saison, pour les assistants IA
// qui le lisent ; texte public seulement, refait à chaque build (rien à tenir à la main)
const SAISONS = [["printemps", "Printemps"], ["ete", "Été"], ["automne", "Automne"], ["hiver", "Hiver"]];
for (const a of articles) if (!SAISONS.some(([cle]) => cle === a.saison)) SAISONS.push([a.saison, a.saison]);
writeFileSync("dist/llms.txt", [
  "# Mongazon360",
  "",
  "> Application française d'entretien de la pelouse : le bon geste, au bon moment, selon la région, la saison, la météo et le sol (tonte, arrosage, engrais, semis), avec un diagnostic photo et Bob, l'assistant gazon. Les conseils viennent d'une base de connaissances agronomique.",
  "",
  `Guides pratiques gratuits, en français, pour les pelouses de France : ${SITE}/conseils`,
  "",
  "## Outil gratuit",
  "",
  `- [Le calendrier de ma pelouse](${SITE}/calendrier-pelouse): dates de la première tonte, des semis, de la scarification et des engrais dans chaque région de France, et gestes mois par mois ; recherche par commune, sans inscription`,
  ...SAISONS.flatMap(([cle, nom]) => {
    const liste = articles.filter(a => a.saison === cle);
    return liste.length ? ["", `## Conseils gazon : ${nom}`, "", ...liste.map(a => `- [${a.title}](${SITE}/conseils/${a.slug}): ${a.description}`)] : [];
  }),
  "",
  ...(PRODUCTION && AUTRES.length ? ["## Guides et calendrier dans d'autres langues", "", ...AUTRES.map(l => `- [${l.nom}](${l.site}${l.guides})`), ""] : []),
  "## À propos",
  "",
  `- [Télécharger l'app](${SITE}/telecharger): gratuite, sur Android avec Google Play et sur iPhone depuis le site`,
  `- [Qui sommes-nous](${SITE}/a-propos): l'application Mongazon360 et sa méthode`,
  ...(ouverture.ouvert("trouverUnPro", "demandes") ? [`- [Trouver un pro](${SITE}/trouver-un-pro): demande gratuite de travaux (tonte, haies, regarnissage, création de pelouse) à des paysagistes de son secteur, partout en France`] : []),
  `- [Devenir partenaire](${SITE}/partenaires): pour les paysagistes et jardiniers professionnels`,
  `- [Presse](${SITE}/presse): présentation, chiffres clés, kit presse et contacts`,
  "",
].join("\n"));


// Articles de chaque langue ouverte ; un article traduit (« fr : » = son article français) garde les images et les thèmes de
// l'article français, et ses liens vers les autres articles et vers la page calendrier (écrits avec leur adresse française) mènent
// à leur version traduite, ou restent du texte tant qu'elle n'existe pas
const publies = { fr: articles };
for (const { code } of LANGUES_SITE) if (code !== "fr") enLangue(code, () => {
  publies[code] = lireArticles(ARTICLES[code].dossier).map(a => {
    const original = articles.find(o => o.slug === a.fr);
    if (!original) throw new Error(`[seo] ${ARTICLES[code].dossier}/${a.slug}.md : article français inconnu « ${a.fr} » (en-tête « fr »)`);
    return { ...a, original };
  });
});
const source = (a) => a.original || a; // article français d'un article
const LIEN_ARTICLE = /<a href="\/conseils\/([a-z0-9-]+)">([\s\S]*?)<\/a>/g;
const lierArticles = (html, adresseDe) => html.replace(LIEN_ARTICLE, (_, slug, texte) => { const vers = adresseDe(slug); return vers ? `<a href="${vers}">${texte}</a>` : texte; })
  .replaceAll('href="/calendrier-pelouse"', `href="${langueSite().calendrier}"`);

// « À lire aussi » : les articles les plus liés à celui-ci (liens dans un sens ou dans l'autre), puis ceux de la même saison
const liens = new Map(articles.map(a => [a.slug, new Set([...a.html.matchAll(LIEN_ARTICLE)].map(m => m[1]))]));
const proximite = (a, o) => (liens.get(a.slug).has(o.slug) ? 2 : 0) + (liens.get(o.slug).has(a.slug) ? 2 : 0) + (o.saison === a.saison ? 1 : 0);
// Pages et articles lus dans l'app, langue par langue. Conseils en mode app : fiche de chaque article (liste) et article complet,
// sans les encarts des pages web (l'app place les siens aux mêmes endroits, selon les thèmes de l'article) ; dans toutes les
// langues, un article y garde le nom de l'article français
const ecrire = (chemin, contenu) => { mkdirSync(chemin.slice(0, chemin.lastIndexOf("/")), { recursive: true }); writeFileSync(chemin, contenu); };
const langues = LANGUES_SITE.filter(({ code }) => publies[code].length);
for (const { code } of langues) enLangue(code, () => {
  const { guides } = langueSite(), liste = publies[code], app = appOuverte(langueSite()) && `dist/conseils-app${enFrancais() ? "" : `/${code}`}`;
  const traduit = new Map(liste.map(a => [source(a).slug, a]));
  const versions = (a) => Object.fromEntries(langues.map(l => [l, publies[l.code].find(o => source(o) === source(a))]).filter(([, o]) => o)
    .map(([l, o]) => [l.code, `${l.guides}/${o.slug}`]));
  const fiche = (a) => ({ slug: source(a).slug, title: typo(a.title), description: typo(a.description), saison: a.saison, date: a.date,
    maj: a.maj || a.date, image: a.image || null, image_alt: a.image_alt || null });
  ecrire(`dist${guides}/index.html`, indexPage(liste.filter(a => surLeSite(source(a))), Object.fromEntries(langues.map(l => [l.code, l.guides]))));
  if (app) ecrire(`${app}/index.json`, JSON.stringify(liste.map(fiche)));
  for (const a of liste) {
    const autres = (parmi) => parmi.filter(o => o !== a).sort((x, y) => proximite(source(a), source(y)) - proximite(source(a), source(x))
      || (y.maj || y.date).localeCompare(x.maj || x.date)).slice(0, 3);
    if (surLeSite(source(a))) ecrire(`dist${guides}/${a.slug}/index.html`, articlePage(
      enFrancais() ? a : { ...a, html: lierArticles(a.html, slug => traduit.has(slug) && `${guides}/${traduit.get(slug).slug}`) },
      autres(liste.filter(o => surLeSite(source(o)))), versions(a)));
    if (!app) continue;
    // L'encadré « Le matériel conseillé » n'est pas dans la lecture de l'app : un lien vers lui y redevient du texte, et le choix du
    // robot, un tableau après « En bref »
    const html = (enFrancais() ? a.html : lierArticles(a.html, slug => traduit.has(slug) && `/lire/${slug}`)).replace(/<a href="#materiel">(.*?)<\/a>/g, "$1");
    ecrire(`${app}/${source(a).slug}.json`, JSON.stringify({ ...fiche(a), parties: decouper(html).map((p, i) => p + (!i && a.tondeuses === "comparateur" ? tableauRobots() : "")),
      themes: themesArticle(a).map(t => t.id), autres: autres(liste).map(o => ({ slug: source(o).slug, title: typo(o.title), description: typo(o.description), date: o.date })) }));
  }
});
for (const a of articles) if (!surLeSite(a)) for (const dossier of ["vignettes", "bandeaux"]) rmSync(`dist/images/conseils/${dossier}/${a.slug}.webp`, { force: true });

// « Lire l'article » des actions d'Aujourd'hui : chaque article cité doit exister
const slugs = new Set(articles.map(a => a.slug));
for (const [liste, l] of Object.entries({ ARTICLES_STA, ARTICLES_DATES, GUIDES_PRINTEMPS, GUIDES_CALENDRIER, SUJETS_PRESSE: SUJETS_PRESSE.map(s => s[3]) })) for (const s of l) if (!slugs.has(s)) throw new Error(`[seo] article inconnu « ${s} » (${liste})`);
const ARTICLES_ACTIONS = JSON.parse(readFileSync("src/lib/articlesActions.json", "utf8")).actions;
for (const [action, r] of Object.entries(ARTICLES_ACTIONS)) for (const s of [r.article, ...Object.values(r.mois || {})]) {
  if (!slugs.has(s)) throw new Error(`[seo] src/lib/articlesActions.json : article inconnu « ${s} » (action ${action})`);
}

mkdirSync("dist/a-propos", { recursive: true });
writeFileSync("dist/a-propos/index.html", aProposPage(typo(marked.parse(readFileSync("content/a-propos.md", "utf8")))));
// « Le calendrier de ma pelouse » dans chaque langue
const calendriers = Object.fromEntries(langues.map(l => [l.code, l.calendrier]));
for (const { code, calendrier } of langues) enLangue(code, () => ecrire(`dist${calendrier}/index.html`, calendrierPage(publies[code].filter(a => surLeSite(source(a))), calendriers)));
// Textes légaux en anglais et en allemand, et page des adresses introuvables dans ces langues
if (langues.length > 1) for (const [chemin, html] of await pagesLegales(langues)) ecrire(`dist${chemin}/index.html`, html);
writeFileSync("dist/404.html", enLangue((langues[1] || langues[0]).code, () => introuvablePage([...langues.slice(1), langues[0]])));
mkdirSync("dist/telecharger", { recursive: true });
writeFileSync("dist/telecharger/index.html", telechargerPage());
// Offres de robots (scripts/offreRobot.mjs) : non indexées, hors du plan du site
if (ouverture.ouvert("boutique")) for (const [chemin, html] of PAGES_OFFRE) {
  if (!vercel.includes(`|${chemin.slice(1)}`)) throw new Error(`[seo] ${chemin} absent de vercel.json (rewrites)`);
  ecrire(`dist${chemin}/index.html`, html());
}
verifierCalendriers();
mkdirSync("dist/partenaires", { recursive: true });
writeFileSync("dist/partenaires/index.html", partenairesPage());
// « Trouver un pro » (scripts/trouverUnPro.mjs) : pages écrites seulement une fois le service ouvert (enAttente.json)
const PRO_DEMANDES = ouverture.ouvert("trouverUnPro", "demandes"), PRO_PARTENAIRES = ouverture.ouvert("trouverUnPro", "partenaires");
for (const [chemin, ouverte, html] of [["trouver-un-pro", PRO_DEMANDES, trouverUnProPage], ["pro", PRO_DEMANDES || PRO_PARTENAIRES, espacePage], ["conditions-partenaires", PRO_PARTENAIRES, conditionsPage]]) {
  if (!vercel.includes(`|${chemin}`)) throw new Error(`[seo] /${chemin} absent de vercel.json (rewrites)`);
  if (ouverte) ecrire(`dist/${chemin}/index.html`, html());
}
// Page « Presse » : nombre d'articles et poids du kit (public/presse, copié dans dist par Vite) écrits au build
const KIT = "dist/presse/kit-presse-mongazon360.zip";
if (!existsSync(KIT)) throw new Error("[seo] kit presse absent : public/presse/kit-presse-mongazon360.zip");
writeFileSync("dist/presse/index.html", pressePage(articles.length, Math.round(statSync(KIT).size / 104857.6) / 10));
if (PREVERSION) for (const f of readdirSync("dist/presse")) if (f !== "index.html") rmSync(`dist/presse/${f}`, { force: true });
// Alerte « première tonte » : page /alerte de chaque langue de l'app (scripts/alerteTonte.mjs), non indexée, hors du plan du site
if (ouverture.ouvert("alerteTonte")) for (const { code } of langues.filter(appOuverte)) {
  const chemin = `${code === "fr" ? "" : `/${code}`}/alerte`;
  if (code === "fr" && !vercel.includes("|alerte|")) throw new Error(`[seo] ${chemin} absent de vercel.json (rewrites)`);
  enLangue(code, () => ecrire(`dist${chemin}/index.html`, alertePage(parCommune())));
}
// Page /email de l'email du vendredi (confirmation, désinscription) : non indexée, hors du plan du site
mkdirSync("dist/email", { recursive: true });
writeFileSync("dist/email/index.html", emailPage());

const today = new Date().toISOString().slice(0, 10);
const urls  = [
  ...pages.filter(p => !p.noindex).map(p =>
    `  <url><loc>${SITE}${p.path === "/" ? "/" : p.path}</loc><lastmod>${today}</lastmod><priority>${p.priority}</priority></url>`),
  `  <url><loc>${SITE}/conseils</loc><lastmod>${today}</lastmod><priority>0.8</priority></url>`,
  `  <url><loc>${SITE}/calendrier-pelouse</loc><lastmod>${today}</lastmod><priority>0.8</priority></url>`,
  `  <url><loc>${SITE}/telecharger</loc><lastmod>${today}</lastmod><priority>0.8</priority></url>`,
  `  <url><loc>${SITE}/a-propos</loc><lastmod>${today}</lastmod><priority>0.5</priority></url>`,
  ...(PRO_DEMANDES ? [`  <url><loc>${SITE}/trouver-un-pro</loc><lastmod>${today}</lastmod><priority>0.8</priority></url>`] : []),
  `  <url><loc>${SITE}/partenaires</loc><lastmod>${today}</lastmod><priority>0.4</priority></url>`,
  `  <url><loc>${SITE}/presse</loc><lastmod>${today}</lastmod><priority>0.4</priority></url>`,
  ...articles.map(a => `  <url><loc>${SITE}/conseils/${a.slug}</loc><lastmod>${a.maj || a.date}</lastmod><priority>0.7</priority></url>`),
];
const planDuSite = (adresses) => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${adresses.join("\n")}\n</urlset>\n`;
writeFileSync("dist/sitemap.xml", planDuSite(urls));
// mongazon360.com : son plan du site, annoncé dans le robots.txt commun aux deux domaines
if (langues.length > 1) {
  writeFileSync("dist/sitemap-com.xml", planDuSite(langues.filter(l => l.code !== "fr").flatMap(({ code, site, guides, calendrier }) => [
    `  <url><loc>${site}${guides}</loc><lastmod>${today}</lastmod><priority>0.8</priority></url>`, `  <url><loc>${site}${calendrier}</loc><lastmod>${today}</lastmod><priority>0.8</priority></url>`,
    ...publies[code].map(a => `  <url><loc>${site}${guides}/${a.slug}</loc><lastmod>${a.maj || a.date}</lastmod><priority>0.7</priority></url>`)])));
  if (PRODUCTION) writeFileSync("dist/robots.txt", `${readFileSync("dist/robots.txt", "utf8").trimEnd()}\nSitemap: ${AUTRES[0].site}/sitemap-com.xml\n`);
}
console.log(`[seo] ${pages.length} pages, articles : ${langues.map(({ code }) => `${publies[code].length} ${code}`).join(", ")}${PREVERSION ? ` (site de STA : ${ARTICLES_STA.length} par langue)` : ""}, sitemap : ${urls.length} adresses`);
