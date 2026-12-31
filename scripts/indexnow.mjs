// scripts/indexnow.mjs
// Signale à Bing et aux autres moteurs IndexNow (Yandex, Seznam, Naver…) les pages modifiées de mongazon360.fr, et celles de
// mongazon360.com dans les langues dont le site est ouvert (src/lib/langues.json).
// Lancé par .github/workflows/indexnow.yml après chaque mise en prod qui touche content/conseils ; à la main :
//   node scripts/indexnow.mjs content/conseils/mousse-pelouse.md https://mongazon360.fr/conseils/gel-pelouse
// La clé, publique par principe, est le fichier public/<clé>.txt servi à la racine des deux sites.
// Google n'utilise pas IndexNow : pour lui, plan du site (date « maj ») et demande d'indexation dans la Search Console.
import { readdirSync, readFileSync } from "node:fs";

// Page des guides de chaque langue ouverte, d'après leur dossier dans content/
const RUBRIQUES = Object.fromEntries(JSON.parse(readFileSync("src/lib/langues.json", "utf8")).langues.filter(l => l.production || l.siteOuvert)
  .map(l => [l.guides.slice(1), l.site + l.guides]));
const fichierCle = readdirSync("public").find(f => /^[0-9a-f]{32}\.txt$/.test(f));
if (!fichierCle) throw new Error("[indexnow] fichier de clé introuvable dans public/");
const key = fichierCle.slice(0, -4);

// Arguments : adresses complètes ou articles de content/ (sortie de git diff) ; la liste des articles de la langue suit
const pages = process.argv.slice(2).flatMap(a => {
  const [, dossier, slug] = a.match(/^content\/(.+)\/([a-z0-9-]+)\.md$/) || [];
  return dossier ? (RUBRIQUES[dossier] ? [`${RUBRIQUES[dossier]}/${slug}`, RUBRIQUES[dossier]] : []) : [a];
});
const hotes = ["mongazon360.fr", "mongazon360.com"].map(host => [host, [...new Set(pages.filter(u => u.startsWith(`https://${host}/`)))]]).filter(([, urls]) => urls.length);
if (!hotes.length) console.log("[indexnow] aucune page à signaler");

// Un envoi par site
for (const [host, urlList] of hotes) {
  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host, key, keyLocation: `https://${host}/${fichierCle}`, urlList }),
  });
  console.log(`[indexnow] ${res.status} ${res.statusText} · ${urlList.length} page(s)\n  ${urlList.join("\n  ")}`);
  if (res.status >= 400) process.exitCode = 1;
}
