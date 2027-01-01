// scripts/controle-prod.mjs — contrôle après chaque mise en prod (plan de stockage, levier 5, décision de Jordan du
// 21/12/2026) : lancé par .github/workflows/controle-prod.yml quand Vercel a fini un déploiement de production. Les pages
// clés de mongazon360.fr répondent, l'app se charge (son script principal), les articles, leurs versions de l'app, les
// épingles (stockage de Supabase), le calendrier à imprimer et le lien de l'app Android sont servis ; sur mongazon360.com, les
// pages des langues dont le site est ouvert (src/lib/langues.json). 3 essais par adresse, à 20 s d'écart. Une adresse en erreur : alerte (Pilotage → Bugs et email : api/send.js ?type=alert) et tâche GitHub en
// échec (email de GitHub).
import { readFileSync } from "node:fs";

const SITE = "https://mongazon360.fr";
const donnees = (nom) => JSON.parse(readFileSync(new URL(`../src/lib/${nom}.json`, import.meta.url), "utf8"));
const { annee, fichier } = donnees("emailSemaine").calendrier;
const AUTRES = donnees("langues").langues.filter((l) => l.code !== "fr" && (l.siteOuvert || l.production));
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const html = (t) => /<html/i.test(t) && /Mongazon360/.test(t);
const json = (t) => { try { return !!JSON.parse(t); } catch { return false; } };

const ADRESSES = [
  ["/", "text/html", (t) => html(t) && /<div id="root"><div id="accueil">[\s\S]*<h1/.test(t)], // accueil écrit dans la page
  ["/today", "text/html", (t) => html(t) && /<div id="root"><\/div>/.test(t)], // autres écrans : page de l'app sans contenu
  ...["/conseils", "/calendrier-pelouse", "/telecharger", "/presse", "/lawnmaster", "/husqvarna", "/gardena", "/partenaires", "/a-propos", "/login", "/signup", "/printemps", "/essai", "/lire",
    "/mentions-legales", "/confidentialite", "/cgu", "/cgv", "/cookies", "/resilier", "/renoncer"].map((p) => [p, "text/html", html]),
  ["/sitemap.xml", "xml", (t) => /<urlset/.test(t)],
  ["/llms.txt", "text/plain", (t) => /Mongazon360/.test(t)],
  ...["/conseils.json", "/produits.json", "/manifest.json", "/.well-known/assetlinks.json"].map((p) => [p, "json", json]),
  ["/sw.js", "javascript", (t) => t.length > 100],
  ["/images/pinterest/pelouse-en-fevrier.jpg", "image/jpeg", null],
  [fichier.replace("{annee}", annee).replace("{region}", "centre"), "application/pdf", null],
  ...AUTRES.flatMap((l) => [`/${l.code}`, l.guides, l.calendrier, ...Object.values(l.legal)].map((p) => [l.site + p, "text/html", html])),
  ...(AUTRES.length ? [[`${AUTRES[0].site}/sitemap-com.xml`, "xml", (t) => /<urlset/.test(t)]] : []),
];

async function lire(chemin, type, test) {
  const r = await fetch(new URL(chemin, SITE), { redirect: "follow", signal: AbortSignal.timeout(20000), headers: { "User-Agent": "Mongazon360 controle-prod" } });
  if (!r.ok) return `HTTP ${r.status}`;
  if (!(r.headers.get("content-type") || "").includes(type)) return `type ${r.headers.get("content-type")}`;
  if (test && !test(await r.text())) return "contenu inattendu";
  return null;
}

async function controler(chemin, type, test) {
  let erreur;
  for (let essai = 1; essai <= 3; essai++) {
    erreur = await lire(chemin, type, test).catch((e) => e.message);
    if (!erreur) return null;
    if (essai < 3) await pause(20000);
  }
  return `${chemin} : ${erreur}`;
}

await pause(30000); // le domaine passe sur la nouvelle version juste après la fin du déploiement
const erreurs = [];
for (const [chemin, type, test] of ADRESSES) { const e = await controler(chemin, type, test); if (e) erreurs.push(e); }
// Script principal de l'app, et 3 articles (début, milieu, fin de la liste) avec leur version de l'app
const accueil = await fetch(SITE).then((r) => r.text()).catch(() => "");
const script = /<script[^>]+src="(\/assets\/[^"]+\.js)"/.exec(accueil)?.[1];
if (!script) erreurs.push("/ : script principal de l'app introuvable");
else { const e = await controler(script, "javascript", (t) => t.length > 100000); if (e) erreurs.push(e); }
const liste = await fetch(`${SITE}/conseils-app/index.json`).then((r) => r.json()).catch(() => []);
if (!Array.isArray(liste) || liste.length < 10) erreurs.push(`/conseils-app/index.json : ${Array.isArray(liste) ? liste.length : 0} article(s)`);
else for (const a of [liste[0], liste[Math.floor(liste.length / 2)], liste.at(-1)]) {
  for (const [chemin, type, test] of [[`/conseils/${a.slug}`, "text/html", (t) => html(t) && /<h1/.test(t)],
    [`/conseils-app/${a.slug}.json`, "json", json]]) { const e = await controler(chemin, type, test); if (e) erreurs.push(e); }
}

const deploiement = process.env.DEPLOIEMENT || "";
const suivi = process.env.GITHUB_RUN_ID ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}` : "";
if (!erreurs.length) { console.log(`Mise en prod ${deploiement.slice(0, 7)} : toutes les adresses répondent.`); process.exit(0); }
console.error(`Mise en prod ${deploiement.slice(0, 7)} : ${erreurs.length} adresse(s) en erreur\n${erreurs.join("\n")}`);
await fetch(`${SITE}/api/send?type=alert`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    kind: "Contrôle après mise en prod", severity: "error", path: erreurs[0].split(" : ")[0],
    message: `${erreurs.length} adresse(s) en erreur après la mise en prod ${deploiement.slice(0, 7)} : ${erreurs.join(" ; ").slice(0, 900)}`,
    userAgent: "GitHub Actions (scripts/controle-prod.mjs)",
    details: { "Déploiement": deploiement, "Contrôle": suivi, "Que faire": "Vérifier les pages ; si le site est cassé, retour à la version d'avant dans Vercel (Instant Rollback)" },
  }),
}).catch((e) => console.error(`Alerte non envoyée : ${e.message}`));
process.exit(1);
