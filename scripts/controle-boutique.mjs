// scripts/controle-boutique.mjs — prix affichés par nos pages et nos publications, comparés aux boutiques, sans rien commander : LawnMaster
// (src/lib/boutiques.json : prix, stock et code de réduction, dans la boutique française et dans un panier), puis robots Husqvarna et
// Gardena des pages d'offre (src/lib/offresRobots.json). Chaque matin pendant la campagne des robots (.github/workflows/controle-prix.yml,
// « --alerte » : un écart arrive dans Pilotage → Bugs et par email, avant la publication de midi), et à la main :
// node scripts/controle-boutique.mjs (écart : code de sortie 1)
import { readFileSync } from "node:fs";
import { offreBoutique } from "../src/lib/cookieBoutique.mjs";

const B = JSON.parse(readFileSync(new URL("../src/lib/boutiques.json", import.meta.url), "utf8"));
const [boutique, fiches] = [new URL(B.code.adresse).origin, new URL(B.code.adresse).searchParams.get("redirect")], pays = fiches.replace("products/", "");
const euros = (centimes) => `${(centimes / 100).toLocaleString("fr-FR")} €`, centimes = (prix) => Math.round(prix * 100);
const cookies = new Map();
async function lire(chemin, corps) {
  const r = await fetch(boutique + chemin, { method: corps ? "POST" : "GET", body: corps && JSON.stringify(corps), signal: AbortSignal.timeout(20000),
    headers: { ...(corps && { "Content-Type": "application/json" }), Cookie: [...cookies].map(c => c.join("=")).join("; ") } });
  if (!r.ok) throw new Error(`${chemin} : réponse ${r.status}`);
  for (const c of r.headers.getSetCookie()) { const [nom, ...valeur] = c.split(";")[0].split("="); cookies.set(nom, valeur.join("=")); }
  return r.json();
}

const ecarts = [];
const noter = (bon, texte) => { if (!bon) ecarts.push(texte); console.log(`${bon ? "✓" : "✗"} ${texte}`); };
try {
  for (const p of B.tondeuses) {
    const [v] = (await lire(`${fiches}${p.page}.js`)).variants;
    noter(v.price === centimes(p.prix) && v.available, `${p.id} : ${euros(v.price)}${v.price === centimes(p.prix) ? "" : ` (chez nous : ${euros(centimes(p.prix))})`}${v.available ? "" : ", épuisé"}`);
    if (p.type === "robot") await lire(`${pays}cart/add.js`, { items: [{ id: v.id, quantity: 1 }] });
  }
  if (B.code.pays.length) {
    const robot = offreBoutique(B, B.tondeuses.find(p => p.type === "robot"), B.code.pays[0]), panier = await lire(`${pays}cart/update.js`, { discount: B.code.nom });
    noter(panier.discount_codes?.some(c => c.code === B.code.nom && c.applicable) && panier.total_price === centimes(robot.prixCode), `code ${B.code.nom} : ${robot.id} à ${euros(panier.total_price)} dans le panier (chez nous : ${euros(centimes(robot.prixCode))})`);
  }
} catch (e) { noter(false, `LawnMaster : boutique illisible (${e.message})`); }

// Husqvarna et Gardena : prix et stock des données structurées de la fiche
const { marques } = JSON.parse(readFileSync(new URL("../src/lib/offresRobots.json", import.meta.url), "utf8"));
for (const r of marques.flatMap(m => m.robots).filter(r => r.adresse)) {
  let lu = "", bon = false;
  for (let essai = 0; essai < 2 && !bon; essai++) try { // un refus passager de leur site : un seul nouvel essai, 15 s plus tard
    if (essai) await new Promise(ok => setTimeout(ok, 15000));
    const page = await fetch(r.adresse, { signal: AbortSignal.timeout(30000) });
    const [, vu, stock] = (await page.text()).match(/"price"\s*:\s*"?([\d.]+)"?\s*,(?:(?!"@type")[^}])*?"availability"\s*:\s*"[^"]*\/(\w+)/) || [];
    bon = Number(vu) === r.prix && stock === "InStock";
    lu = !vu ? `prix illisible (réponse ${page.status})` : `${euros(centimes(vu))}${Number(vu) === r.prix ? "" : ` (chez nous : ${euros(centimes(r.prix))})`}${stock === "InStock" ? "" : `, ${stock}`}`;
    if (vu) break;
  } catch (e) { lu = `fiche illisible (${e.message})`; }
  noter(bon, `${r.nom} : ${lu}`);
}

if (ecarts.length && process.argv.includes("--alerte")) await fetch("https://mongazon360.fr/api/send?type=alert", {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ kind: "Prix d'un robot à vérifier", severity: "error", path: "/lawnmaster", message: ecarts.join(" ; ").slice(0, 900), userAgent: "GitHub Actions (scripts/controle-boutique.mjs)",
    details: { "Que faire": "Dans Pilotage → Réseaux, refuser la publication du jour qui cite ce robot, puis prévenir Claude : prix à corriger dans src/lib/offresRobots.json ou boutiques.json" } }),
}).catch((e) => console.error(`Alerte non envoyée : ${e.message}`));
process.exitCode = ecarts.length ? 1 : 0;
