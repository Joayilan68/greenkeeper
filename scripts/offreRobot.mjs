// scripts/offreRobot.mjs — pages d'offre /lawnmaster, /husqvarna et /gardena (demande de Jordan du 1/01/2027 : le chemin le plus court
// entre une publication et l'achat d'un robot). Une page par marque, une carte par robot (src/lib/offresRobots.json) : prix, ce qu'il
// faut savoir, puis l'offre en un seul toucher. Non indexées : elles ne servent qu'aux publications.
// LawnMaster (Awin) : l'accord pour le cookie est demandé par les deux boutons de l'offre, de même poids (règle d'Awin et de la CNIL) ;
// un choix déjà fait n'est plus demandé (même mémoire que les articles : src/lib/cookieBoutique.mjs). Lien direct d'un robot :
// /husqvarna#aspire-r6v. Sans JavaScript, tout marche. Mesure : « offre_vue » et « partenaire_clic » (origine « offre »).
import { readFileSync } from "node:fs";
import { page, esc, typo } from "./conseils-template.mjs";
import { TONDEUSES_BOUTIQUE, BOUTIQUE, horsCode, euros } from "./materielArticle.mjs";
import { choixAwin, noterChoixAwin, lienBoutique } from "../src/lib/cookieBoutique.mjs";

const { marques, prixLe } = JSON.parse(readFileSync(new URL("../src/lib/offresRobots.json", import.meta.url), "utf8"));
const GUIDE = "/conseils/quel-robot-tondeuse-choisir?utm_source=site&utm_medium=offre#materiel";
const date = (d) => new Date(d).toLocaleDateString("fr-FR");
const prix = (n) => euros(n).replace(" ", "\u00a0");

const CSS_OFFRE = `
.offres{max-width:600px;margin:0 auto}.offres .pubs{margin:0 0 10px;font-size:13px;font-weight:700;color:#5b6f61}
.offre{margin:0 0 22px;padding:20px;border:1px solid #dfe8e1;border-radius:20px;background:#fff;box-shadow:0 8px 24px rgba(26,71,49,.07);scroll-margin-top:12px}
.offre .tete{display:flex;gap:16px;align-items:center}.offre .tete img{flex:none;width:150px;height:150px;object-fit:contain}
.offre h1,.offre h2{margin:0 0 8px;font-size:22px;line-height:1.25}.offre h1 small,.offre h2 small{display:block;font-size:15px;font-weight:600;color:#5b6f61}
.offre .prix{margin:0;font-size:40px;line-height:1.05;font-weight:800;color:#1a4731;white-space:nowrap}.offre .prix+p{margin:6px 0 0;font-size:14.5px;line-height:1.45}
.offre .avec-code b{padding:2px 7px;border-radius:7px;background:#fff3c4}
.offre .question{margin:16px 0 10px;font-size:14px;line-height:1.5;color:#3b4d41}
.offre .choix{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:16px 0 0}.offre .question+.choix{margin-top:0}.offre .choix.un{grid-template-columns:1fr}
.offre .choix a{display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:58px;padding:8px 10px;border-radius:14px;background:#2e7d32;color:#fff;font-size:17px;line-height:1.25;font-weight:800;text-align:center;text-decoration:none}
.offre .choix small{font-size:13px;font-weight:600}
.offre ul{margin:18px 0 0;padding:0;list-style:none}.offre li{margin:0 0 8px;padding-left:28px;position:relative;font-size:16px;line-height:1.45}.offre li::before{content:"✓";position:absolute;left:4px;font-weight:800;color:#2e7d32}
.offre .savoir{margin:12px 0 0;padding:10px 12px;border-radius:12px;background:#f3f7f4;font-size:14.5px;line-height:1.5}.offre .vendeur{margin:12px 0 0;font-size:13px;line-height:1.5;color:#5b6f61}
.offres .autre{text-align:center;font-size:15px}
@media(max-width:420px){.offre{padding:16px}.offre .tete{gap:12px}.offre .tete img{width:118px;height:118px}.offre h1,.offre h2{font-size:19px}.offre .prix{font-size:34px}.offre .choix a{font-size:16px}}`;

const COURT = "Il coupe court : parfait pour un gazon fin ou de sport. Un gazon de jardin classique se garde plus haut, de 5 à 7 cm selon la saison.";

// Boutons de LawnMaster, une fois avec le code (France) et une fois sans : accord et refus ouvrent la même fiche
const boutonsAwin = (r, url, montant, classe) => `<div class="${classe}" data-awin="${esc(url)}"><p class="question">Si vous achetez, LawnMaster nous verse une commission, sans rien changer à votre prix. Le réseau Awin la compte avec un cookie, un an au plus (<a href="/cookies#boutiques">en savoir plus</a>).</p>
<div class="choix">${[[true, "cookie accepté"], [false, "sans cookie"]].map(([ok, texte]) => `<a href="${esc(lienBoutique(BOUTIQUE.awin, url, ok))}" rel="sponsored noopener" data-offre="${esc(r.id)}" data-cookie="${ok}">Voir l'offre à ${prix(montant)}<small>${texte}</small></a>`).join("")}</div></div>`;

function carte(marque, robot, premier) {
  const p = robot.tondeuse ? TONDEUSES_BOUTIQUE.find(x => x.id === robot.tondeuse) : null;
  if (robot.tondeuse && !p) return "";
  const r = { ...robot, id: robot.id || robot.tondeuse }, titre = premier ? "h1" : "h2", code = p?.prixCode;
  const montant = (n, classe = "") => `<p class="prix${classe}">${prix(n)}</p>`;
  const bloc = !p ? `${montant(r.prix)}<p>Livré chez vous par ${marque.nom}</p>`
    : code ? `<div class="avec-code">${montant(code)}<p>avec le code <b>${BOUTIQUE.code.nom}</b>, déjà appliqué par le lien, pour une livraison en France (${prix(p.prix)} sans le code)</p></div><div class="sans-code">${montant(p.prix)}<p>Livré chez vous par ${marque.nom}</p></div>`
    : `${montant(p.prix)}<p>Livré chez vous par ${marque.nom}</p>`;
  const boutons = !p ? `<div class="choix un"><a href="${esc(r.adresse)}" rel="sponsored noopener" data-offre="${esc(r.id)}">Voir l'offre à ${prix(r.prix)}<small>sur la boutique officielle ${marque.nom}</small></a></div>`
    : code ? boutonsAwin(r, p.url, code, "avec-code") + boutonsAwin(r, p.urlSansCode, p.prix, "sans-code") : boutonsAwin(r, p.url, p.prix, "");
  return `<section class="offre" id="${esc(r.id)}"><div class="tete">${p ? `<img src="${p.photo}" alt="${esc(r.nom)}" width="360" height="360" />` : ""}<div><${titre}>${esc(r.nom)}${r.complement ? `<small>${esc(r.complement)}</small>` : ""}</${titre}>${bloc}</div></div>
${boutons}
<ul>${r.points.map(x => `<li>${esc(x)}</li>`).join("")}</ul>
${r.savoir || r.court ? `<p class="savoir"><b>À savoir.</b> ${[r.court ? COURT : "", r.savoir || ""].filter(Boolean).map(esc).join(" ")}</p>` : ""}
<p class="vendeur">Vendu, livré et garanti par ${marque.nom}, sur sa boutique officielle. 14 jours au moins pour changer d'avis. Prix relevé le ${date(p ? BOUTIQUE.prixLe : prixLe)}.${p ? " Photo de la marque." : ""}</p></section>`;
}

// Choix du cookie déjà fait : un seul bouton par offre, sans reposer la question ; puis mesure
const script = (marque) => `<script>(function(){
${[choixAwin, noterChoixAwin, lienBoutique].join("\n")}
var A=${JSON.stringify(BOUTIQUE.awin)},d=document,c=choixAwin(A);
if(c)[].forEach.call(d.querySelectorAll("[data-awin]"),function(b){var q=b.querySelector(".question"),l=b.querySelectorAll("[data-cookie]"),garde=l[c.ok?0:1];
q.remove();l[c.ok?1:0].remove();garde.querySelector("small").textContent="sur la boutique officielle ${esc(marque.nom)}";b.querySelector(".choix").className="choix un";});
d.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("[data-offre]");if(!a)return;var k=a.getAttribute("data-cookie");if(k)noterChoixAwin(A,k==="true");
if(!mesure.connecte)mesure.noter("partenaire_clic",{boutique:"${esc(marque.nom)}",origine:"offre",produit:a.getAttribute("data-offre"),cookie:k==="true",pays:mesure.lieu().pays,source:mesure.source,campagne:mesure.campagne});});
if(mesure.connecte)return;
mesure.humain(function(){if(mesure.premiere("mg360_offre_${marque.id}"))mesure.noter("offre_vue",{marque:"${esc(marque.nom)}",source:mesure.source,campagne:mesure.campagne});
var visite=mesure.visite(location.pathname,mesure.arrivee());if(visite)mesure.ecrire("site_visits",visite);});})();</script>`;

export const PAGES_OFFRE = marques.map(marque => {
  const cartes = marque.robots.map((r, i) => carte(marque, r, i === 0)).join("\n");
  const titre = `Robots tondeuses ${marque.nom} : prix et offre`;
  return [`/${marque.id}`, () => page({ title: `${titre} — Mongazon360®`, description: `${titre}. Le prix du jour, ce qu'il faut savoir et le lien direct vers la boutique officielle.`, path: `/${marque.id}`,
    ogType: "website", campagne: `offre-${marque.id}`, noindex: true, sobre: true, style: CSS_OFFRE, jsonLd: { "@context": "https://schema.org", "@type": "WebPage", name: titre },
    body: typo(`${horsCode()}<div class="offres"><p class="pubs">Publicité · liens vers la boutique ${marque.nom}</p>${cartes}
<p class="autre">Pas sûr que ce soit le bon ? <a href="${esc(GUIDE)}">Trouvez votre robot en 2 questions</a></p></div>`) + script(marque) })];
});
