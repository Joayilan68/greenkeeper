// scripts/controle-boutique.mjs — boutique LawnMaster : prix, stock et code de réduction comparés à src/lib/boutiques.json, dans la
// boutique française et dans un panier, sans rien commander. À lancer avant toute publication qui cite un prix ou le code, chaque semaine
// pendant les soldes et à chaque printemps : node scripts/controle-boutique.mjs (écart : code de sortie 1)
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

let ecarts = 0;
const noter = (bon, texte) => { if (!bon) ecarts++; console.log(`${bon ? "✓" : "✗"} ${texte}`); };
for (const p of B.tondeuses) {
  const [v] = (await lire(`${fiches}${p.page}.js`)).variants;
  noter(v.price === centimes(p.prix) && v.available, `${p.id} : ${euros(v.price)}${v.price === centimes(p.prix) ? "" : ` (chez nous : ${euros(centimes(p.prix))})`}${v.available ? "" : ", épuisé"}`);
  if (p.type === "robot") await lire(`${pays}cart/add.js`, { items: [{ id: v.id, quantity: 1 }] });
}
if (B.code.pays.length) {
  const robot = offreBoutique(B, B.tondeuses.find(p => p.type === "robot"), B.code.pays[0]), panier = await lire(`${pays}cart/update.js`, { discount: B.code.nom });
  noter(panier.discount_codes?.some(c => c.code === B.code.nom && c.applicable) && panier.total_price === centimes(robot.prixCode), `code ${B.code.nom} : ${robot.id} à ${euros(panier.total_price)} dans le panier (chez nous : ${euros(centimes(robot.prixCode))})`);
}
process.exitCode = ecarts ? 1 : 0;
