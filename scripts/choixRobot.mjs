// scripts/choixRobot.mjs — « Trouvez votre robot en 2 questions » : le comparateur du guide « Quel robot tondeuse choisir ? » (en-tête
// « tondeuses: comparateur »), à la place de l'encadré « Le matériel conseillé » et sous la même ancre (#materiel).
// Robots du catalogue Amazon (dont ceux qui se relient à l'app) et de la boutique LawnMaster (src/lib/amazonProducts.js, boutiques.json) :
// faits lus sur les fiches des fabricants. L'avis vient des hauteurs de tonte de la base (« Tonte Précise » : tonteGazon.json) par la
// règle commune aux tondeuses (src/lib/tondeuses.mjs) ; il est calculé ici pour chaque gazon, la page ne fait que trier et cacher
// (jamais à la sortie du champ de surface : déplacer un robot pendant l'appui sur son bouton ferait perdre le clic).
// Ordre : assez haut pour le gazon, puis la plus petite surface, puis la plus grande plage de hauteurs ; jamais la commission.
// Lien direct vers les seuls robots qui se relient à l'app (publications) : ?relie=1#materiel.
import AMAZON_PRODUCTS, { ROBOTS_RELIES } from "../src/lib/amazonProducts.js";
import { atteint } from "../src/lib/tondeuses.mjs";
import ouverture from "../api/ouverture.cjs";
import { esc, typo } from "./conseils-template.mjs";
import { BOUTIQUE, codeBoutique, horsCode, lienTondeuse, MENTION_AMAZON, PRIX_RELEVES, TONDEUSES_BOUTIQUE, TONTE, euros, nombre, scriptBoutique } from "./materielArticle.mjs";

const GAZONS = [["universel", "Universel, ou je ne sais pas"], ["sport", "Sport et jeux"], ["ombre", "À l'ombre"], ["ornemental", "Ornement"],
  ["sec", "Sec ou rustique"], ["chaud", "Gazon chaud (bermuda)"]];
const GUIDAGES = { cable: "câble périphérique à poser", satellite: "sans câble, guidé par satellite", satellite_laser: "sans câble, guidé par satellite et laser",
  laser: "sans câble, guidé par laser et, selon la version, par satellite", camera: "sans câble, guidé par caméra" };

// [note, avis] d'un robot pour un gazon : 3 toute l'année, 2 du printemps à l'automne, 1 au printemps ou en automne seulement, 0 jamais
function avis({ coupe }, gazon) {
  const hauteurs = TONTE.types[TONTE.alias[gazon]], max = `${nombre(coupe[1])} cm au plus`;
  const conseil = (saison) => `${hauteurs[saison].replace("-", " à ")} cm conseillés`;
  const ok = (...saisons) => saisons.every(s => atteint(coupe, s, TONTE, { pelouse: gazon }));
  if (!ok("ete") || !ok("printemps", "automne")) return [Number(ok("printemps") || ok("automne")), `Trop court en été : ${max}, ${conseil("ete")}.`];
  if (ok("canicule")) return [3, "Assez haut toute l'année, canicule comprise."];
  const juste = coupe[1] < Number(hauteurs.ete.split("-")[1].replace(",", "."));
  return [2, `${juste ? `Juste assez haut en été : ${max}, ${conseil("ete")}. Trop` : "Assez haut du printemps à l'automne, trop"} court pendant une canicule (${conseil("canicule")}).`];
}

const amazon = [...new Set(Object.values(AMAZON_PRODUCTS.tonte.tiers).flat())].filter(p => p.type === "robot");
const plage = (p) => p.coupe[1] - p.coupe[0];
const ROBOTS = [
  ...TONDEUSES_BOUTIQUE.filter(p => p.type === "robot").map(p => ({ ...p, boutique: true })),
  ...amazon, ...ROBOTS_RELIES.map(p => ({ ...p, relie: true })),
].map(p => ({ ...p, avis: Object.fromEntries(GAZONS.map(([g]) => [g, avis(p, g)])) }))
  .sort((a, b) => b.avis.universel[0] - a.avis.universel[0] || a.surfaceMax - b.surfaceMax || plage(b) - plage(a));

const surface = (p) => p.surfaces || `jusqu'à ${nombre(p.surfaceMax)} m²`;
const coupe = (p) => `${p.coupe.map(n => nombre(n)).join(" à ")} cm`;
const carte = (p) => `<div class="robot">${p.photo ? `<img src="${p.photo}" alt="${esc(p.marque)}" width="120" height="120" loading="lazy" />` : ""}<h3>${esc(p.marque)}</h3>${p.relie ? `<span class="relie">📲 Se relie à l'app Mongazon360</span>` : ""}
<p class="faits">Coupe de ${coupe(p)} · ${surface(p)} · ${GUIDAGES[p.guidage]}</p><p class="avis" data-note="${p.avis.universel[0]}">${p.avis.universel[1]}</p>
<p class="voir"><a class="btn" href="${esc(p.url)}" target="_blank" ${p.boutique ? lienTondeuse(p)
  : `rel="sponsored noopener noreferrer" data-amazon="robot : ${esc(p.marque)}"`}>Voir ${p.boutique ? `chez ${BOUTIQUE.nom}` : "sur Amazon"} ›</a>${p.boutique
  ? ` ${p.prixCode ? `<span class="avec-code"><b>${euros(p.prixCode)}</b> avec le code, ${euros(p.prix)} sans, prix relevés le ${PRIX_RELEVES}</span>` : ""}<span${p.prixCode ? ` class="sans-code"` : ""}><b>${euros(p.prix)}</b>, prix relevé le ${PRIX_RELEVES}</span>` : ""}</p>${p.boutique ? codeBoutique() : ""}</div>`;

export const comparateurRobots = () => horsCode() + typo(`<section class="robots" id="materiel"><h2>Trouvez votre robot en 2\u00a0questions</h2>
<form><label>Surface à tondre<span><input name="surface" type="number" inputmode="numeric" min="1" step="1" placeholder="300" /> m²</span></label>
<label>Votre gazon<select name="gazon">${GAZONS.map(([g, nom]) => `<option value="${g}">${nom}</option>`).join("")}</select></label>
<label class="filtre"><input name="relie" type="checkbox" /> Seulement les robots qui se relient à l'app (avec Premium)</label></form>
<p class="bilan" role="status">Robots classés pour un gazon universel.</p>
<p class="mention">Liens partenaires, sans surcoût pour vous. ${MENTION_AMAZON}</p>
<div class="liste">${ROBOTS.map(carte).join("")}</div>
<small>Comparaison faite sur les fiches des fabricants, relues le 30/12/2026, sans essai de notre part. Photo : LawnMaster. Ordre : les robots assez hauts pour votre gazon, puis la surface la plus proche de la vôtre ; nos commissions n'y changent rien.</small></section>`)
  + `<script>(function(){var R=${JSON.stringify(ROBOTS.map(p => ({ s: p.surfaceMax, r: p.relie ? 1 : 0, p: plage(p), a: Object.fromEntries(Object.entries(p.avis).map(([g, [n, texte]]) => [g, [n, typo(texte)]])) }))).replace(/</g, "\\u003c")},
b=document.getElementById("materiel"),f=b.querySelector("form"),l=b.querySelector(".liste"),e=[].slice.call(l.children),dit=b.querySelector(".bilan");
function pl(n,un,plusieurs){return n+"\\u00a0"+(n>1?plusieurs:un);}
function trier(){var m=parseInt(f.surface.value,10)||0,g=f.gazon.value,seuls=f.relie.checked,vus=0,bons=0,justes=0,petits=0;
R.forEach(function(x,i){var a=e[i].querySelector(".avis"),v=x.a[g],loin=m>x.s,hors=seuls&&!x.r;a.textContent=v[1];a.setAttribute("data-note",v[0]);e[i].hidden=loin||hors;
if(loin&&!hors)petits++;if(!e[i].hidden){vus++;if(v[0]>2)bons++;else if(v[0]>1)justes++;}});
R.map(function(x,i){return i;}).sort(function(i,j){return R[j].a[g][0]-R[i].a[g][0]||R[i].s-R[j].s||R[j].p-R[i].p;}).forEach(function(i,k){if(l.children[k]!==e[i])l.insertBefore(e[i],l.children[k]);});
var m2=m.toLocaleString("fr-FR")+"\\u00a0m²";
dit.textContent=!vus?"Aucun robot de cette liste ne couvre "+m2+"\\u00a0: demandez conseil à un revendeur spécialisé."
:(bons||justes?pl(bons||justes,"robot coupe","robots coupent")+" assez haut pour ce gazon, "+(bons?"toute l'année":"sauf pendant une canicule")+(m?", et "+((bons||justes)>1?"couvrent ":"couvre ")+m2:"")+".":"Aucun de ces robots ne coupe assez haut en été pour ce gazon.")
+(petits?" "+pl(petits,"robot trop petit n'est pas affiché","robots trop petits ne sont pas affichés")+".":"")
+(g==="sec"?" Un gazon rustique se tond toutes les 2 à 3\\u00a0semaines\\u00a0: une tondeuse classique suffit.":"");}
if(/[?&]relie=1/.test(location.search))f.relie.checked=true;
f.surface.addEventListener("input",trier);f.gazon.addEventListener("change",trier);f.relie.addEventListener("change",trier);
f.addEventListener("submit",function(x){x.preventDefault();f.surface.blur();});trier();
if("IntersectionObserver" in window)new IntersectionObserver(function(x){document.documentElement.classList.toggle("outil-robots",x[x.length-1].isIntersecting);}).observe(b);})();</script>${ouverture.ouvert("boutique") ? scriptBoutique() : ""}`;

// Lecture dans l'app (/lire/<slug>) : les mêmes robots en tableau, sans lien d'achat
export const tableauRobots = () => typo(`<table><thead><tr><th>Robot</th><th>Surface</th><th>Coupe</th><th>Se relie à l'app</th></tr></thead><tbody>${ROBOTS
  .map(p => `<tr><td>${esc(p.marque)}</td><td>${surface(p)}</td><td>${coupe(p)}</td><td>${p.relie ? "Oui" : "Non"}</td></tr>`).join("")}</tbody></table>`);

// Sur téléphone, le bouton fixe de l'app s'efface tant que l'outil est à l'écran : il cachait le prix et les liens des robots
export const CSS_ROBOTS = `
.outil-robots .fixe{display:none}
.robots{margin:26px 0;padding:22px;border:1px solid #cfe3d3;border-radius:20px;background:#fff;box-shadow:0 10px 28px rgba(26,71,49,.08);scroll-margin-top:90px}
.lecture article .robots h2{margin:0 0 14px;font-size:24px}.lecture article .robots h2::before{display:none}
.robots form{display:grid;grid-template-columns:1fr 1fr;gap:12px 16px}.robots label{display:block;font-size:15px;font-weight:700;color:#1a4731}
.robots label>span{display:flex;align-items:center;gap:8px;font-weight:400}.robots input[type=number],.robots select{width:100%;margin-top:5px;padding:11px 12px;border:1px solid #c9d8cc;border-radius:10px;background:#fff;color:#1f2d24;font:inherit;font-size:16px;font-weight:400}
.robots .filtre{grid-column:1/-1;display:flex;align-items:center;gap:10px;font-weight:400}.robots .filtre input{width:20px;height:20px;accent-color:#2e7d32;flex:none}
.lecture article .robots p{margin:0;font-size:15px;line-height:1.5}.lecture article .robots .bilan{margin:16px 0 8px;padding:10px 14px;border-radius:12px;background:#e8f5e9;color:#1a4731;font-weight:700}
.lecture article .robots .mention{font-size:13px;color:#5b6f61}
.robot{padding:16px 0;border-bottom:1px solid #eef3ef}.robot[hidden]{display:none}.lecture article .robot h3{display:inline;margin:0 10px 0 0;font-size:17px;line-height:1.4;color:#1a4731}
.robot .relie{display:inline-block;padding:2px 10px;border-radius:999px;background:#1a4731;color:#fff;font-size:12px;font-weight:700}
.lecture article .robot .faits{margin:4px 0;color:#3b4d41}.robot .avis{font-weight:700;color:#2e7d32}.robot .avis::before{content:"✓ "}
.robot .avis[data-note="2"]{color:#6b5b00}.robot .avis[data-note="2"]::before{content:"≈ "}.robot .avis[data-note="0"],.robot .avis[data-note="1"]{color:#a14d00}.robot .avis[data-note="0"]::before,.robot .avis[data-note="1"]::before{content:"⚠ "}
.robot .voir{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px}.lecture article .robot .voir{margin-top:10px}.robot .voir span{font-size:14px;color:#3b4d41}
.robot img{float:right;width:120px;height:120px;margin:0 0 6px 14px;object-fit:contain}.lecture article .robot .code{margin-top:10px;padding:9px 12px;border-radius:10px;background:#fff8e1;font-size:14px}
.robots small{display:block;margin-top:14px;font-size:12.5px;line-height:1.5;color:#5b6f61}
@media(max-width:520px){.robots{padding:18px 16px}.robots form{grid-template-columns:1fr}.robot .btn{flex:1 0 100%;text-align:center}}`;
