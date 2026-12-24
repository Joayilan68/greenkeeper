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
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, statSync, rmSync } from "node:fs";
import { marked } from "marked";
import { articlePage, aProposPage, IDS_APP, partenairesPage, pressePage, emailPage, themesArticle, decouper, typo, faqArticle, ancres, themesRubrique } from "./conseils-template.mjs";
import { indexPage, GUIDES_PRINTEMPS } from "./rubriqueConseils.mjs";
import { calendrierPage, GUIDES_CALENDRIER } from "./calendrierPelouse.mjs";
import { verifierCalendriers } from "./calendrierImprimer.mjs";
import { telechargerPage } from "./telechargerApp.mjs";
import { accueilStatique } from "./accueilStatique.mjs";
import AMAZON_PRODUCTS from "../src/lib/amazonProducts.js";

const SITE  = "https://mongazon360.fr";
// Site de STA réduit (décision de Jordan du 21/12/2026, plan de stockage) : sur une préversion (STA), le site ne garde que
// 4 articles de test, sans le kit presse ; l'app reste identique à la prod (tous les articles lus dans l'app, /conseils.json
// lu par l'accueil et Bob). Les contrôles du build portent toujours sur tous les articles.
const PREVERSION = process.env.VERCEL_ENV === "preview";
const ARTICLES_STA = ["pelouse-en-fevrier", "pelouse-en-mars", "preparer-pelouse-printemps", "scarifier-pelouse"];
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
// Visuels et vidéos des réseaux, épingles Pinterest : dans le stockage de Supabase (src/lib/medias.json, scripts/medias.mjs),
// servis à leur adresse habituelle par vercel.json ; jamais dans public/, qui les remettrait dans chaque version du site
const MEDIAS = JSON.parse(readFileSync("src/lib/medias.json", "utf8"));
for (const dossier of ["reseaux", "pinterest"]) {
  if (!JSON.parse(vercel).rewrites.some(r => r.source.startsWith(`/images/${dossier}/`) && r.destination.startsWith(`${MEDIAS.base}/${dossier}/`)))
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
// produits facultatif = catégories du catalogue Amazon pour l'encadré « matériel conseillé »,
// image facultative = photo de public/images/conseils avec son texte de remplacement image_alt,
// app facultatif = thèmes des encarts de l'app, ids de src/lib/argumentsApp.json séparés par des virgules).
const articles = readdirSync("content/conseils").filter(f => f.endsWith(".md")).map(f => {
  const [, head, md] = readFileSync(`content/conseils/${f}`, "utf8").match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/)
    || (() => { throw new Error(`[seo] en-tête manquant : ${f}`); })();
  const meta = Object.fromEntries(head.split("\n").map(l => [l.slice(0, l.indexOf(":")).trim(), l.slice(l.indexOf(":") + 1).trim()]));
  for (const k of ["title", "description", "saison", "date"]) if (!meta[k]) throw new Error(`[seo] ${f} : « ${k} » manquant`);
  if (meta.image && (!existsSync(`public${meta.image}`) || !meta.image_alt)) throw new Error(`[seo] ${f} : image introuvable ou sans image_alt`);
  return { ...meta, slug: f.replace(/\.md$/, ""), html: typo(ancres(marked.parse(md))), faq: faqArticle(md) };
}).filter(a => a.brouillon !== "oui").sort((a, b) => a.date.localeCompare(b.date));

// Catalogue proposé par Bob et par les articles : fiches complètes uniquement
const produits = Object.fromEntries(Object.entries(AMAZON_PRODUCTS)
  .map(([cle, cat]) => [cle, { label: cat.label, tiers: Object.fromEntries(Object.entries(cat.tiers || {})
    .filter(([, p]) => p?.label && p.prix && p.url)
    .map(([tier, p]) => [tier, { label: p.label, marque: p.marque, prix: p.prix, url: p.url }])) }])
  .filter(([, cat]) => Object.keys(cat.tiers).length));
writeFileSync("dist/produits.json", JSON.stringify(produits));

for (const a of articles) for (const cle of (a.produits || "").split(",").map(x => x.trim()).filter(Boolean)) {
  if (!produits[cle]) throw new Error(`[seo] ${a.slug} : catégorie de produits inconnue « ${cle} »`);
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
mkdirSync("dist/conseils", { recursive: true });
writeFileSync("dist/conseils/index.html", indexPage(articles.filter(surLeSite)));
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
  "> Application française d'entretien de la pelouse : chaque jour, le bon geste selon la région, la saison, la météo et le sol (tonte, arrosage, engrais, semis), avec un diagnostic photo et Bob, l'assistant gazon. Les conseils viennent d'une base de connaissances agronomique.",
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
  "## À propos",
  "",
  `- [Télécharger l'app](${SITE}/telecharger): gratuite, sur Android avec Google Play et sur iPhone depuis le site`,
  `- [Qui sommes-nous](${SITE}/a-propos): l'application Mongazon360 et sa méthode`,
  `- [Devenir partenaire](${SITE}/partenaires): pour les paysagistes et jardiniers professionnels`,
  `- [Presse](${SITE}/presse): présentation, chiffres clés, kit presse et contacts`,
  "",
].join("\n"));


// « À lire aussi » : les articles les plus liés à celui-ci (liens dans un sens ou dans l'autre), puis ceux de la même saison
const liens = new Map(articles.map(a => [a.slug, new Set([...a.html.matchAll(/href="\/conseils\/([a-z0-9-]+)"/g)].map(m => m[1]))]));
const proximite = (a, o) => (liens.get(a.slug).has(o.slug) ? 2 : 0) + (liens.get(o.slug).has(a.slug) ? 2 : 0) + (o.saison === a.saison ? 1 : 0);
// Conseils en mode app : fiche de chaque article (liste) et article complet, sans les encarts des pages web (l'app place
// les siens aux mêmes endroits, selon les thèmes de l'article)
mkdirSync("dist/conseils-app", { recursive: true });
const fiche = (a) => ({ slug: a.slug, title: typo(a.title), description: typo(a.description), saison: a.saison, date: a.date,
  maj: a.maj || a.date, image: a.image || null, image_alt: a.image_alt || null });
writeFileSync("dist/conseils-app/index.json", JSON.stringify(articles.map(fiche)));
for (const a of articles) {
  const autres = articles.filter(o => o.slug !== a.slug)
    .sort((x, y) => proximite(a, y) - proximite(a, x) || (y.maj || y.date).localeCompare(x.maj || x.date)).slice(0, 3);
  if (surLeSite(a)) {
    mkdirSync(`dist/conseils/${a.slug}`, { recursive: true });
    writeFileSync(`dist/conseils/${a.slug}/index.html`, articlePage(a, autres, produits));
  } else {
    for (const dossier of ["vignettes", "bandeaux"]) rmSync(`dist/images/conseils/${dossier}/${a.slug}.webp`, { force: true });
  }
  writeFileSync(`dist/conseils-app/${a.slug}.json`, JSON.stringify({ ...fiche(a), parties: decouper(a.html),
    themes: themesArticle(a).map(t => t.id), autres: autres.map(({ slug, title, description, date }) => ({ slug, title: typo(title), description: typo(description), date })) }));
}

// « Lire l'article » des actions d'Aujourd'hui : chaque article cité doit exister
const slugs = new Set(articles.map(a => a.slug));
for (const [liste, l] of Object.entries({ ARTICLES_STA, GUIDES_PRINTEMPS, GUIDES_CALENDRIER })) for (const s of l) if (!slugs.has(s)) throw new Error(`[seo] article inconnu « ${s} » (${liste})`);
const ARTICLES_ACTIONS = JSON.parse(readFileSync("src/lib/articlesActions.json", "utf8")).actions;
for (const [action, r] of Object.entries(ARTICLES_ACTIONS)) for (const s of [r.article, ...Object.values(r.mois || {})]) {
  if (!slugs.has(s)) throw new Error(`[seo] src/lib/articlesActions.json : article inconnu « ${s} » (action ${action})`);
}

mkdirSync("dist/a-propos", { recursive: true });
writeFileSync("dist/a-propos/index.html", aProposPage(typo(marked.parse(readFileSync("content/a-propos.md", "utf8")))));
mkdirSync("dist/calendrier-pelouse", { recursive: true });
writeFileSync("dist/calendrier-pelouse/index.html", calendrierPage(articles.filter(surLeSite)));
mkdirSync("dist/telecharger", { recursive: true });
writeFileSync("dist/telecharger/index.html", telechargerPage());
verifierCalendriers();
mkdirSync("dist/partenaires", { recursive: true });
writeFileSync("dist/partenaires/index.html", partenairesPage());
// Page « Presse » : nombre d'articles et poids du kit (public/presse, copié dans dist par Vite) écrits au build
const KIT = "dist/presse/kit-presse-mongazon360.zip";
if (!existsSync(KIT)) throw new Error("[seo] kit presse absent : public/presse/kit-presse-mongazon360.zip");
writeFileSync("dist/presse/index.html", pressePage(articles.length, Math.round(statSync(KIT).size / 104857.6) / 10));
if (PREVERSION) for (const f of readdirSync("dist/presse")) if (f !== "index.html") rmSync(`dist/presse/${f}`, { force: true });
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
  `  <url><loc>${SITE}/partenaires</loc><lastmod>${today}</lastmod><priority>0.4</priority></url>`,
  `  <url><loc>${SITE}/presse</loc><lastmod>${today}</lastmod><priority>0.4</priority></url>`,
  ...articles.map(a => `  <url><loc>${SITE}/conseils/${a.slug}</loc><lastmod>${a.maj || a.date}</lastmod><priority>0.7</priority></url>`),
];
writeFileSync("dist/sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`);
// Articles traduits (levier 1 du plan de stockage, décision de Jordan du 21/12/2026) : tant que le site ne les publie pas,
// vercel.json ne reconstruit pas pour content/en et content/de ; la construction qui les publie doit retirer cette exclusion
const traduitsPublies = ["dist/en", "dist/de", "dist/conseils-app/en", "dist/conseils-app/de"].filter(existsSync);
if (traduitsPublies.length && /content\/(en|de)/.test(JSON.parse(vercel).ignoreCommand || ""))
  throw new Error(`[seo] ${traduitsPublies.join(", ")} : retirer content/en et content/de de l'ignoreCommand de vercel.json`);
console.log(`[seo] ${pages.length} pages, ${articles.length} articles${PREVERSION ? ` (site de STA : ${articles.filter(surLeSite).length})` : ""}, sitemap : ${urls.length} adresses`);
