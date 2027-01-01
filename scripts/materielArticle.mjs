// scripts/materielArticle.mjs — « Le matériel conseillé » d'un article Conseils : produits du catalogue Amazon
// (src/lib/amazonProducts.js, catégories listées dans l'en-tête « produits »), sans leur prix (règle d'Amazon), et, pour la tonte,
// tondeuses de la boutique LawnMaster, avec le leur, leur photo et notre code de réduction (src/lib/boutiques.json, réseau Awin : cookie
// demandé au premier clic, src/lib/cookieBoutique.mjs). Un bouton « Voir … › » sur chaque ligne (constat de Jordan du 17/11/2026 : sans lui, les lignes ne
// ressemblaient pas à des liens).
import { readFileSync } from "node:fs";
import AMAZON_PRODUCTS from "../src/lib/amazonProducts.js";
import { choisirTondeuse, atteint } from "../src/lib/tondeuses.mjs";
import { choixAwin, noterChoixAwin, lienBoutique, fenetreBoutique, offreBoutique } from "../src/lib/cookieBoutique.mjs";
import ouverture from "../api/ouverture.cjs";
import { esc, typo } from "./conseils-template.mjs";

const lire = (nom) => JSON.parse(readFileSync(new URL(`../src/lib/${nom}`, import.meta.url), "utf8"));
export const TONTE = lire("tonteGazon.json");
export const BOUTIQUE = lire("boutiques.json");
export const nombre = (n, decimales = 0) => Number(n).toLocaleString("fr-FR", { minimumFractionDigits: decimales });
export const euros = (n) => `${nombre(n, Number.isInteger(n) ? 0 : 2)} €`;
export const MENTION_AMAZON = "En tant que Partenaire Amazon, je réalise un bénéfice sur les achats remplissant les conditions requises."; // mot pour mot
// Tondeuses de la boutique, prêtes à afficher : prix et adresse avec notre code de réduction (livraison en France : dit à côté), et
// adresse sans lui. Un visiteur d'un autre pays (Belgique, Luxembourg…) voit le prix sans le code, et pas un mot sur lui : les deux
// versions sont dans la page (classes « avec-code » et « sans-code »), horsCode() choisit avant l'affichage, d'après le pays connu de la
// mesure ; pays inconnu, ou sans JavaScript : version de France.
export const TONDEUSES_BOUTIQUE = ouverture.ouvert("boutique")
  ? BOUTIQUE.tondeuses.map(p => ({ marque: BOUTIQUE.nom, ...offreBoutique(BOUTIQUE, p, "FR"), urlSansCode: offreBoutique(BOUTIQUE, p).url })) : [];
export const horsCode = () => (BOUTIQUE.code.pays.length ? `<script>(function(p){if(p&&${JSON.stringify([...BOUTIQUE.code.pays, "OM"])}.indexOf(p)<0)document.documentElement.classList.add("hors-code");})(mesure.lieu().pays);</script>` : "");
export const lienTondeuse = (p) => `rel="sponsored noopener" data-boutique="${esc(p.id)}"${p.prixCode ? ` data-sans-code="${esc(p.urlSansCode)}"` : ""}`;
export const PRIX_RELEVES = new Date(BOUTIQUE.prixLe).toLocaleDateString("fr-FR");
// Code de réduction ; si la marque le retire, « pays » vide dans boutiques.json suffit : plus un mot sur lui, prix et liens d'avant
export const codeBoutique = () => (BOUTIQUE.code.pays.length ? typo(`<p class="code avec-code">🏷️ <b>Code ${BOUTIQUE.code.nom} : −${BOUTIQUE.code.remise} % chez ${BOUTIQUE.nom}</b>, même sur leurs prix déjà réduits. Nos liens l'appliquent tout seuls, pour une livraison en France.</p>`) : "");
const reperes = (p) => `coupe de ${p.coupe.map(n => nombre(n)).join(" à ")} cm, jusqu'à ${nombre(p.surfaceMax)} m²`;

// Catalogue de Bob (/produits.json) : fiches complètes, une tondeuse par gamme (pour un gazon universel), avec ses hauteurs ;
// graines selon le gazon en place (« gazons »)
const fiche = (p) => ({ label: p.coupe ? `${p.label} (${reperes(p)})` : p.label, marque: p.marque, url: p.url });
export const CATALOGUE = Object.fromEntries(Object.entries(AMAZON_PRODUCTS)
  .map(([cle, cat]) => [cle, { label: cat.label, tiers: Object.fromEntries(Object.entries(cat.tiers || {})
    .map(([gamme, p]) => [gamme, Array.isArray(p) ? choisirTondeuse(p, TONTE, { gamme }) : p])
    .filter(([, p]) => p?.label && p.url).map(([gamme, p]) => [gamme, fiche(p)])),
  ...(cat.gazons && { gazons: Object.fromEntries(Object.entries(cat.gazons).map(([type, v]) => [type, v && fiche(cat.tiers.qualite[v])])) }) }])
  .filter(([, cat]) => Object.keys(cat.tiers).length));

// Tondeuses d'un article : la moins chère de chaque type (filaire, batterie, robot) parmi celles qui atteignent les hauteurs
// d'un gazon universel toute l'année (prix : repère du catalogue Amazon, ou prix de la boutique). En-tête « tondeuses » :
// « mulching », celles qui l'ont ; « robot », seulement des robots ; « comparateur », à la place de l'encadré, le choix du robot en
// 2 questions (scripts/choixRobot.mjs).
export const TONDEUSES = ["mulching", "robot", "comparateur"];
const SAISONS = ["printemps", "ete", "canicule", "automne"];
function tondeuses(liste, besoin) {
  const bonnes = liste.filter(p => SAISONS.every(s => atteint(p.coupe, s, TONTE)) && (!besoin || p.type === besoin || p[besoin]))
    .sort((a, b) => a.prix - b.prix);
  return besoin === "robot" ? bonnes.slice(0, 3) : ["filaire", "batterie", "robot"].map(type => bonnes.find(p => p.type === type)).filter(Boolean);
}

const ligne = (p, vendeur, attributs) => `<a href="${esc(p.url)}" target="_blank" ${attributs}${p.photo ? ` class="photo"><img src="${p.photo}" alt="" width="72" height="72" loading="lazy" />` : ">"}<span>${typo(esc(p.label))}${p.marque ? ` — ${esc(p.marque)}` : ""}${p.coupe
  ? `<i>${typo(esc(reperes(p).replace(/^c/, "C")))}${p.prixCode ? typo(`<em class="avec-code"> · ${euros(p.prix)} sans le code</em>`) : ""}</i>` : ""}</span><span>${p.prixCode
  ? typo(`<em class="avec-code">${euros(p.prixCode)}</em><i class="avec-code">avec le code</i><em class="sans-code">${euros(p.prix)}</em>`) : p.photo ? typo(euros(p.prix)) : ""}<b>Voir ${vendeur} ›</b></span></a>`;

// Premier clic vers la boutique : choix du cookie, puis choix gardé ; chaque clic est annoncé à la mesure des pages
// (événement « boutique », compté par le script suivi() de scripts/conseils-template.mjs)
export const scriptBoutique = () => `<script>(function(){
${[choixAwin, noterChoixAwin, lienBoutique, fenetreBoutique].join("\n")}
var A=${JSON.stringify(BOUTIQUE.awin)},T=${JSON.stringify(Object.fromEntries(Object.entries(BOUTIQUE.textes).map(([cle, texte]) => [cle, typo(texte)])))};
[].forEach.call(document.querySelectorAll("a[data-boutique]"),function(a){var sans=a.getAttribute("data-sans-code");if(sans&&document.documentElement.classList.contains("hors-code"))a.href=sans;var page=a.href;
a.addEventListener("click",function(e){var c=choixAwin(A);
function compter(ok){a.dispatchEvent(new CustomEvent("boutique",{bubbles:true,detail:ok}));}
if(c){a.href=lienBoutique(A,page,c.ok);compter(c.ok);}
else if(fenetreBoutique(A,page,T,compter))e.preventDefault();
else compter(false);});});})();</script>`;

// Encadré d'un article (#materiel, lien direct des publications) : 3 gammes par catégorie et 4 produits Amazon au plus ;
// tondeuses LawnMaster avec celles d'Amazon, de la plus petite surface à la plus grande, LawnMaster d'abord à surface égale ; renvoi
// vers le kit de saison de l'app (lienKit).
export function blocMateriel(a, lienKit) {
  const cles = (a.produits || "").split(",").map(x => x.trim()).filter(Boolean);
  const amazon = cles.flatMap(cle => (cle === "tonte" ? tondeuses([...new Set(Object.values(AMAZON_PRODUCTS.tonte.tiers).flat())], a.tondeuses)
    : Object.values(CATALOGUE[cle]?.tiers || {}).slice(0, 3)).map(p => ({ ...p, cle }))).slice(0, 4);
  const boutique = cles.includes("tonte") ? tondeuses(TONDEUSES_BOUTIQUE, a.tondeuses) : [];
  if (!amazon.length) return "";
  const lignes = [
    ...boutique.map(p => ({ cle: "tonte", surfaceMax: p.surfaceMax, html: ligne(p, `chez ${BOUTIQUE.nom}`, lienTondeuse(p)) })),
    ...amazon.map(p => ({ cle: p.cle, surfaceMax: p.surfaceMax, html: ligne(p, "sur Amazon", `rel="sponsored noopener noreferrer" data-amazon="${esc(p.cle)}"`) })),
  ].sort((x, y) => cles.indexOf(x.cle) - cles.indexOf(y.cle) || (x.cle === "tonte" ? x.surfaceMax - y.surfaceMax : 0));
  return `${boutique.length ? horsCode() : ""}<div class="shop" id="materiel"><h2>🛒 Le matériel conseillé</h2>${lignes.map(l => l.html).join("")}${boutique.length ? codeBoutique() : ""}
<p class="kit">📱 Dans l'app Mongazon360 : le <b>kit de saison</b> calculé pour votre surface et votre budget. <a href="${lienKit}">Essayer l'app gratuitement</a></p>
<small>Liens partenaires, sans surcoût pour vous. ${MENTION_AMAZON}${boutique.length
    ? ` ${BOUTIQUE.nom} : même principe, par le réseau d'affiliation Awin ; prix relevés le ${PRIX_RELEVES}, photos de la marque. Tondeuses classées par surface.` : ""}</small></div>${boutique.length ? scriptBoutique() : ""}`;
}
