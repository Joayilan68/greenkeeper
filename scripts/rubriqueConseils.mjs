// scripts/rubriqueConseils.mjs — page de la rubrique « Conseils gazon » (/conseils), refaite à la demande de Jordan du
// 12/12/2026 : page d'entrée principale dans l'app, visuelle et efficace, avec une recherche. Page statique lisible sans
// JavaScript (tous les articles y sont, pour Google) ; le script de la page ajoute la recherche instantanée (titres,
// résumés, intertitres et questions fréquentes, synonymes des visiteurs : src/lib/themesConseils.json), les filtres par
// thème et par saison (adresse /conseils?q=…&theme=…&saison=…), les articles du moment et le badge « Nouveau ».
// De décembre à février, bloc « Préparez le printemps » en tête : GUIDES_PRINTEMPS, ci-dessous. Dessous, toute l'année, l'outil
// « Le calendrier de ma pelouse » (scripts/calendrierPelouse.mjs).
// Vignette de chaque article : public/images/conseils/vignettes/<slug>.webp (480 × 300, photo de son sujet et de sa saison),
// sinon l'icône de son thème. Styles communs avec les articles (en-tête, cartes) : CSS_MAGAZINE, scripts/conseils-template.mjs.
// En anglais (/en/guides) et en allemand (/de/ratgeber), même page avec les articles traduits (scripts/langueSite.mjs), sans le quiz
// d'hiver, en français seulement ; mots vides et synonymes de chaque langue : src/lib/themesConseils.json.
import { readFileSync } from "node:fs";
import { page, lien, esc, typo, themesLangue, THEME, SAISONS, nomSaison, SUPABASE_URL, SUPABASE_ANON, RUBRIQUE, PRINTEMPS, themesRubrique, aImage,
  etiquette, iconeTheme, CSS_MAGAZINE } from "./conseils-template.mjs";
import { ARTICLES, enFrancais, langueSite, t, tn } from "./langueSite.mjs";
import { parCommune } from "./calendrierPelouse.mjs";
import { blocQuiz, CSS_QUIZ, SEMAINE_LIGUE } from "./quizArticle.mjs";
import { duMoment, moisDe, saisonDe, jourParis } from "../src/lib/conseilSemaine.mjs";
import { LIEN_PLAY } from "../src/lib/platform.js";

const lire = (chemin) => JSON.parse(readFileSync(new URL(chemin, import.meta.url), "utf8"));
const DIAG = lire("../src/lib/diagnosticExemple.json");
const LIGUE = lire("../src/lib/ligueHiver.json");
const CAMPAGNE = "rubrique";

// Articles du défi et du quiz de chaque semaine de la ligue d'hiver : jamais mis en avant la semaine de leur quiz ni la
// précédente (ils en donneraient les réponses)
const ARTICLES_QUIZ = LIGUE.programme.map(s => [s.defi?.article, ...(s.quiz || []).map(q => q.article)].filter(Boolean));

// Bloc « Préparez le printemps » (go de Jordan du 22/12/2026, analyse de la position Google) : en tête de la page de décembre
// à février, tant que la promesse d'hiver du catalogue est en cours (thème « printemps »). Les premiers guides de cette
// liste, sans ceux du quiz de la semaine ou de la suivante ; en mars, « En ce moment » prend le relais
export const GUIDES_PRINTEMPS = ["preparer-pelouse-printemps", "premiere-tonte-printemps", "engrais-gazon-printemps", "semer-gazon-printemps",
  "scarifier-pelouse", "aerer-pelouse-carottage", "pelouse-en-mars", "pelouse-en-avril", "renover-pelouse"];
const GUIDES_MONTRES = 6;
const semainesCachees = (...slugs) => [...new Set(ARTICLES_QUIZ.flatMap((l, i) => l.some(s => slugs.includes(s)) ? [i, i + 1] : []))].filter(Boolean).join(" ");
// L'outil du calendrier donne les dates de ces guides : caché aux mêmes semaines qu'eux
const DATES_OUTIL = ["premiere-tonte-printemps", "semer-gazon-printemps", "engrais-gazon-printemps"];

// Intertitres d'un article (ancres posées par ancres(), scripts/conseils-template.mjs), sans ceux qui ne disent rien du sujet
const texte = (html) => html.replace(/<[^>]+>/g, "").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&")
  .replace(/ /g, " ").trim();
const intertitres = (html) => [...html.matchAll(/<h([23]) id="([^"]+)">([\s\S]*?)<\/h\1>/g)].map(m => [m[2], texte(m[3])])
  .filter(([, titre]) => ![ARTICLES[langueSite().code].faq, t("À lire aussi")].includes(titre) && !/mongazon360/i.test(titre));

// Mois où un article est « du moment » (même règle que le conseil de la semaine : src/lib/conseilSemaine.mjs)
const MOIS = Array.from({ length: 12 }, (_, i) => i + 1);
const deMois = (m) => `2027-${String(m).padStart(2, "0")}-15`;

const CSS_RUBRIQUE = `
.hub main{max-width:1120px;padding-top:8px}
.ent .fond{object-position:62% 75%}
.ent .bob{position:absolute;z-index:2;right:max(24px,calc(50% - 540px));bottom:0;width:210px;height:auto;filter:drop-shadow(0 12px 24px rgba(0,0,0,.35))}
.cherche{position:relative;max-width:640px;scroll-margin-top:78px}
.cherche form{display:flex;align-items:center;gap:10px;margin:0;padding:6px 6px 6px 16px;border-radius:16px;background:#fff;box-shadow:0 12px 32px rgba(0,0,0,.3)}
.cherche form>span{font-size:19px}.cherche input{flex:1;min-width:0;border:none;outline:none;background:transparent;font:inherit;font-size:17px;padding:11px 0;color:#1f2d24}
.cherche input::-webkit-search-cancel-button{display:none}
.cherche .effacer{flex:none;width:38px;height:38px;border:none;border-radius:12px;background:#eef3ef;color:#3b4d41;font-size:15px;cursor:pointer}
.sugg{position:absolute;left:0;right:0;top:calc(100% + 8px);z-index:25;overflow:hidden;border-radius:16px;background:#fff;box-shadow:0 18px 44px rgba(0,0,0,.32)}
.sugg a{display:flex;align-items:center;gap:12px;padding:10px 14px;border-top:1px solid #eef3ef;color:#1f2d24;text-decoration:none}
.sugg a:first-child{border-top:none}.sugg a.actif,.sugg a:hover{background:#f1f8f2}
.sugg img,.sugg .vignette{flex:none;width:60px;height:42px;border-radius:8px;object-fit:cover;font-size:20px}
.sugg b{display:block;font-size:15px;line-height:1.3;color:#1a4731}.sugg small{display:block;margin-top:2px;font-size:13px;line-height:1.35;color:#5b6f61}
.sugg mark{padding:0 1px;border-radius:3px;background:#fff1a8;color:inherit}
.sugg .tout{justify-content:center;font-weight:800;color:#2e7d32;background:#f6f8f4}.sugg .rien{margin:0;padding:14px 16px;font-size:15px;color:#3b4d41}
.puces{display:flex;flex-wrap:wrap;gap:8px;max-width:760px;margin-top:16px}
.puces button{font:inherit;font-size:14px;font-weight:700;padding:8px 13px;border-radius:999px;border:1px solid rgba(255,255,255,.35);background:rgba(255,255,255,.1);color:#fff;cursor:pointer;white-space:nowrap}
.puces button[aria-pressed=true]{background:#fff;color:#1a4731;border-color:#fff}
.reprise{margin:26px 0 0;padding:26px 28px 28px;border-radius:24px;background:linear-gradient(135deg,#f3fbe8 0%,#d9f0d6 100%);border:1px solid #c5e1c9}
.reprise .tete{display:flex;align-items:center;justify-content:space-between;gap:28px;margin-bottom:20px}
.reprise h2{margin:0 0 6px;font-size:28px;line-height:1.2}.reprise .tete p{max-width:620px;margin:0;font-size:16px;line-height:1.55;color:#3b4d41}
.reprise .plan{flex:none;max-width:290px;text-align:center}.reprise .plan small{display:block;margin-top:14px;font-size:13px;line-height:1.4;color:#3b4d41}
.guides{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
.guide{display:flex;align-items:center;gap:12px;padding:8px 12px 8px 8px;border-radius:16px;background:#fff;border:1px solid #d3e6d5;color:#1a4731;text-decoration:none;transition:transform .15s,box-shadow .15s}
.guide:hover{transform:translateY(-2px);box-shadow:0 8px 20px rgba(26,71,49,.12)}
.guide img,.guide .vignette{flex:none;width:112px;height:76px;border-radius:11px;object-fit:cover;font-size:28px}.guide b{font-size:15px;line-height:1.35}
.outil{display:flex;align-items:center;justify-content:space-between;gap:16px 28px;margin:18px 0 0;padding:20px 28px;border-radius:24px;background:#fff;border:1px solid #c5e1c9}
.outil h2{margin:0 0 4px;font-size:22px;line-height:1.25}.outil p{margin:0;font-size:16px;line-height:1.5;color:#3b4d41}
.outil form{flex:none;display:flex;gap:6px;margin:0;padding:5px 5px 5px 14px;border-radius:14px;background:#f6f8f4;border:1px solid #b9d3bd}.outil form:focus-within{border-color:#2e7d32;outline:2px solid #a5d6a7}
.outil input{width:170px;min-width:0;border:none;outline:none;background:transparent;font:inherit;font-size:16px;color:#1f2d24}.outil .btn{border:none;cursor:pointer;font:inherit;font-size:15px;font-weight:700;padding:11px 15px;border-radius:10px;white-space:nowrap;text-align:center}
.appli{margin:26px 0 8px;border-radius:24px;overflow:hidden;background:linear-gradient(135deg,#1a4731 0%,#0f2e1f 100%);color:#e8f5e9}
.appli .haut{display:grid;grid-template-columns:1.15fr .85fr;gap:28px;align-items:center;padding:30px 30px 18px}
.appli .sur{margin:0 0 8px;font-size:13px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#a5d6a7}
.appli h2{margin:0 0 10px;font-size:30px;line-height:1.2;color:#fff}.appli .haut p{margin:0;font-size:16px;line-height:1.55;color:#cfe3d3}
.ctas{display:flex;flex-wrap:wrap;gap:10px;margin-top:18px}.btn.grand{padding:13px 20px;border-radius:12px;font-size:16px}
.btn.clair{background:#fff;color:#1a4731}.appli .petit{margin-top:10px;font-size:13px;color:#a5d6a7}
.tel{justify-self:center;width:250px;margin:0;padding:10px;border-radius:32px;background:#0a1d13;border:1px solid rgba(255,255,255,.14);box-shadow:0 22px 50px rgba(0,0,0,.45)}
.tel .ecran{overflow:hidden;border-radius:24px;background:#163223}.tel img{display:block;width:100%;height:150px;object-fit:cover}
.tel .res{padding:12px 14px 14px}.tel .titre{margin:0;font-size:12px;font-weight:800;color:#a5d6a7}
.tel .score{display:flex;align-items:baseline;gap:6px;margin:2px 0 6px}.tel .score b{font-size:34px;line-height:1;color:#ffcc80}.tel .score span{font-size:13px;color:#cfe3d3}
.tel ul{margin:0;padding:0;list-style:none}.tel li{margin-top:5px;padding:6px 8px;border-radius:8px;background:rgba(255,255,255,.07);font-size:12px;line-height:1.35;color:#e8f5e9}
.tel figcaption{margin-top:8px;text-align:center;font-size:12px;color:#a5d6a7}
.tuiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px;padding:8px 30px 30px}
.tuile{display:block;padding:14px;border-radius:14px;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.08);color:#e8f5e9;text-decoration:none;transition:background .15s}
.tuile:hover{background:rgba(255,255,255,.13)}.tuile span{font-size:22px}.tuile b{display:block;margin-top:6px;font-size:15px;color:#fff}
.tuile small{display:block;margin-top:2px;font-size:13px;line-height:1.4;color:#cfe3d3}
.hub main h2.titre{margin:40px 0 14px;font-size:27px}
.une .cartes{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
.grande{display:flex;flex-direction:column;overflow:hidden;border-radius:18px;background:#fff;border:1px solid #dfe8e1;color:#1f2d24;text-decoration:none;transition:transform .15s,box-shadow .15s}
.grande:hover{transform:translateY(-3px);box-shadow:0 10px 24px rgba(26,71,49,.12)}
.grande img{display:block;width:100%;height:auto;aspect-ratio:8/5;object-fit:cover;background:#dfe8e1}
.grande .c{display:block;padding:14px 16px 16px}
.grande b{display:block;margin:6px 0;font-size:19px;line-height:1.3;color:#1a4731}
.grande .d{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;font-size:14px;line-height:1.45;color:#5b6f61}
.nouveau{display:inline-block;margin-left:6px;padding:1px 8px;border-radius:999px;background:#ffcc80;color:#5d3a00;font-size:11px;font-style:normal;font-weight:800;letter-spacing:0}
.tous .tete{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:10px 16px}.tous .tete h2.titre{margin-bottom:0}
.saisons{display:flex;flex-wrap:wrap;gap:6px}
.saisons button{font:inherit;font-size:14px;font-weight:700;padding:7px 12px;border-radius:999px;border:1px solid #cfe3d3;background:#fff;color:#1a4731;cursor:pointer}
.saisons button[aria-pressed=true]{background:#1a4731;border-color:#1a4731;color:#fff}
.etat{min-height:24px;margin:12px 0;font-size:15px;color:#3b4d41}
.etat button{margin-left:6px;padding:0;border:none;background:none;font:inherit;font-weight:700;color:#2e7d32;text-decoration:underline;cursor:pointer}
.liste{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}
.vide{margin:6px 0 0;padding:18px;border-radius:16px;background:#fff;border:1px dashed #b9d3bd;font-size:16px}.vide p{margin:0 0 12px}
.bobfin{display:flex;align-items:center;gap:22px;margin:44px 0 8px;padding:24px 26px;border-radius:22px;background:#e8f5e9;border:1px solid #c5e1c9}
.bobfin img{flex:none;width:118px;height:auto}.bobfin h2{margin:0 0 6px;font-size:23px}.bobfin p{margin:0 0 14px;font-size:16px;color:#3b4d41}
@media(max-width:900px){.outil{flex-direction:column;align-items:stretch}.outil input{flex:1}.reprise .tete{flex-direction:column;align-items:flex-start;gap:14px}.guides{grid-template-columns:repeat(2,1fr)}.appli .haut{grid-template-columns:1fr}.tel{width:240px}.une .cartes,.liste{grid-template-columns:repeat(2,1fr)}.ent .bob{width:150px}}
@media(max-width:640px){
.ent .bob{display:none}
.puces{flex-wrap:nowrap;overflow-x:auto;margin-right:-16px;padding-right:16px;scrollbar-width:none}.puces::-webkit-scrollbar{display:none}
.outil{padding:18px 16px;border-radius:20px}.reprise{padding:20px 0 16px 16px;border-radius:20px}.reprise .tete{margin-bottom:14px;padding-right:16px}.reprise h2{font-size:24px}
.guides{grid-template-columns:none;grid-template-rows:repeat(3,auto);grid-auto-flow:column;grid-auto-columns:88%;gap:8px;overflow-x:auto;scroll-snap-type:x mandatory;padding-right:16px;scrollbar-width:none}.guides::-webkit-scrollbar{display:none}
.guide{scroll-snap-align:start}.guide img,.guide .vignette{width:92px;height:64px}
.appli{border-radius:20px}.appli .haut{padding:22px 18px 12px;gap:20px}.appli h2{font-size:24px}.tuiles{grid-template-columns:none;grid-auto-flow:column;grid-auto-columns:44%;overflow-x:auto;scroll-snap-type:x mandatory;padding:6px 18px 22px;gap:8px;scrollbar-width:none}.tuiles::-webkit-scrollbar{display:none}.tuile{scroll-snap-align:start}
.tuile{padding:12px}.tuile small{font-size:12px}.ctas .btn{flex:1 1 auto;text-align:center}
.hub main h2.titre{font-size:23px;margin-top:32px}
.une .cartes{grid-template-columns:none;grid-auto-flow:column;grid-auto-columns:84%;overflow-x:auto;scroll-snap-type:x mandatory;margin-right:-20px;padding:2px 20px 8px 0}
.grande{scroll-snap-align:start}
.liste{grid-template-columns:1fr;gap:10px}
.bobfin{flex-direction:column;text-align:center;padding:22px 18px}.bobfin img{width:92px}}
@media(max-width:520px){.reprise .plan{display:none}}`; // le bouton fixe du téléphone mène déjà au plan de printemps

// versions : adresse de la rubrique dans chaque langue publiée. Article traduit : « original » = l'article français, dont il garde les
// thèmes, le mois et la vignette
export function indexPage(articles, versions) {
  const { code, site, guides: rubrique } = langueSite();
  const jour = jourParis();
  const mois = Number(jour.slice(5, 7));
  const fiches = articles.map(a => { const o = a.original || a; return { a, o, h: themesRubrique(o.slug).map(t => t.id), v: aImage("vignettes", o.slug) }; });
  // Index de la recherche, écrit dans la page : textes publics des articles seulement
  const index = fiches.map(({ a, o, h, v }) => ({ u: a.slug, ...(o === a ? {} : { c: o.slug }), t: a.title, d: a.description, s: a.saison, h, k: intertitres(a.html),
    n: a.date, m: a.maj || a.date, mm: MOIS.filter(m => duMoment(o, deMois(m))), mo: moisDe(o.slug) || 0, v: v ? 1 : 0 }));
  const parSlug = Object.fromEntries(index.map(x => [x.c || x.u, x]));
  const saison = saisonDe(jour);
  const moment = (x) => x.mm.includes(mois);
  const defaut = (x, y) => (y.s === saison) - (x.s === saison) || moment(y) - moment(x) || y.m.localeCompare(x.m);
  const enUne = index.filter(moment).sort((x, y) => (y.mo === mois) - (x.mo === mois) || y.m.localeCompare(x.m)).slice(0, 3);

  const image = (x) => x.v ? `<img src="/images/conseils/vignettes/${x.c || x.u}.webp" alt="" loading="lazy" width="480" height="300" />`
    : `<span class="vignette" aria-hidden="true">${iconeTheme(x.h)}</span>`;
  const carte = (x, classe) => `<a class="${classe}" href="${rubrique}/${x.u}" data-slug="${x.u}">${image(x)}<span class="c"><span class="et">${etiquette(x.h, x.s)}</span><b>${typo(esc(x.t))}</b><span class="d">${typo(esc(x.d))}</span></span></a>`;

  // Préparez le printemps : guides et saison choisis par le script qui suit l'outil, avant leur affichage (rien ne bouge) ;
  // clics comptés comme ceux de la recherche (filtre « bloc-printemps »)
  const guides = GUIDES_PRINTEMPS.map(s => parSlug[s]).filter(Boolean);
  const guide = (x, i) => `<a class="guide"${i < GUIDES_MONTRES ? "" : " hidden"} href="${rubrique}/${x.u}" data-slug="${x.u}" data-quiz="${enFrancais() ? semainesCachees(x.u) : ""}" data-recherche="bloc-printemps" data-n="${GUIDES_MONTRES}">${image(x)}<b>${typo(esc(x.t))}</b></a>`;
  const reprise = PRINTEMPS ? `<section class="reprise"${saison === "hiver" ? "" : " hidden"} aria-labelledby="titre-reprise"><div class="tete"><div>
<h2 id="titre-reprise">🌱 ${t("Préparez le printemps")}</h2><p>${typo(t("Tonte, engrais, semis, scarification : les guides à lire maintenant pour bien préparer votre pelouse au printemps."))}</p></div>
<div class="plan"><a class="btn grand" href="${lien(PRINTEMPS.cible, "printemps-rubrique", CAMPAGNE)}">${esc(t(PRINTEMPS.bouton))}</a><small>${typo(PRINTEMPS.cible === "/signup" ? t("{ligne}, avec un compte gratuit", { ligne: esc(t(PRINTEMPS.ligne)) }) : t("{ligne}, sans compte", { ligne: esc(t(PRINTEMPS.ligne)) }))}</small></div></div>
<div class="guides">${guides.map(guide).join("")}</div></section>` : "";
  // Outil « Le calendrier de ma pelouse » : la commune passe dans le fragment de l'adresse, jamais envoyé au serveur ; en anglais,
  // une seule zone : un lien
  const { calendrier } = langueSite();
  const outil = `<section class="outil" data-quiz="${enFrancais() ? semainesCachees(...DATES_OUTIL) : ""}" aria-labelledby="titre-outil"><div><h2 id="titre-outil">📅 ${t("Le calendrier de ma pelouse")}</h2>
<p>${typo(t("Première tonte, semis, engrais, scarification : les dates de votre commune."))}</p></div>
${parCommune() ? `<form action="${calendrier}#regions" method="get"><label class="sr" for="ville">${t("Votre commune ou votre code postal")}</label><input id="ville" type="search" placeholder="${t("Votre commune")}" autocomplete="off" enterkeyhint="go" required minlength="2" maxlength="80" /><button class="btn" type="submit">${t("Voir mes dates")}</button></form>`
    : `<a class="btn" href="${calendrier}">${t("Voir mes dates")}</a>`}</section>
`;
  const tri = `<script>(function(){${SEMAINE_LIGUE}
var s=document.querySelector(".reprise"),o=document.querySelector(".outil"),m=+jourParis().slice(5,7),n=String(semaineLigue()),k=0;
function quiz(e){return e.getAttribute("data-quiz").split(" ").indexOf(n)>=0;}
if(s){[].forEach.call(s.querySelectorAll(".guide"),function(g){g.hidden=k>=${GUIDES_MONTRES}||quiz(g);if(!g.hidden)k++;});s.hidden=!k||(m>2&&m<12);}
if(o){o.hidden=quiz(o);var f=o.querySelector("form");if(f)f.addEventListener("submit",function(e){e.preventDefault();location.href="${calendrier}#commune="+encodeURIComponent(this.querySelector("input").value.trim());});}})();</script>`;

  const bob = lien(THEME.bob.cible, "bob-rubrique", CAMPAGNE);
  const probleme = (p) => `<li>⚠️ ${esc(t(p.nom))}</li>`;
  const avant = `<section class="ent" aria-labelledby="titre-rubrique">
<img class="fond" src="/images/conseils/pelouse-en-tete-800.webp" srcset="/images/conseils/pelouse-en-tete-800.webp 800w, /images/conseils/pelouse-en-tete-1600.webp 1600w" sizes="100vw" alt="" fetchpriority="high" />
<img class="bob" src="/images/conseils/bob.webp" alt="${t("Bob, l'assistant gazon de Mongazon360")}" width="387" height="440" />
<div class="in"><p class="sur">🌿 ${t("{n} guides gratuits, de nouveaux chaque semaine", { n: articles.length })}</p>
<h1 id="titre-rubrique">${t("Conseils gazon")}</h1>
<p class="chapo">${typo(t("Tonte, arrosage, semis, mousse, engrais : le bon geste au bon moment, expliqué simplement. Et dans l'app Mongazon360, ces conseils deviennent le plan de votre pelouse."))}</p>
<div class="cherche" id="recherche"><form role="search" action="${rubrique}" method="get"><span aria-hidden="true">🔍</span><label class="sr" for="q">${t("Rechercher parmi les conseils gazon")}</label>
<input id="q" name="q" type="search" placeholder="${t("Mousse, tonte, taupes, semis…")}" autocomplete="off" enterkeyhint="search" aria-controls="sugg" aria-autocomplete="list" />
<button type="button" class="effacer" aria-label="${t("Effacer la recherche")}" hidden>✕</button></form>
<div class="sugg" id="sugg" role="listbox" aria-label="${t("Articles trouvés")}" hidden></div></div>
<div class="puces" role="group" aria-label="${t("Thèmes")}">${RUBRIQUE.themes.filter(theme => index.some(x => x.h.includes(theme.id))).map(theme => `<button type="button" data-theme="${theme.id}" aria-pressed="false">${theme.icone} ${esc(t(theme.label))}</button>`).join("")}</div>
</div></section>`;

  const appli = `<section class="appli" aria-labelledby="titre-appli"><div class="haut"><div>
<p class="sur">📱 ${t("L'app gratuite")}</p><h2 id="titre-appli">${t("Ce que fait l'app Mongazon360")}</h2>
<p>${typo(t("Les conseils de cette page, appliqués à votre pelouse : votre région, la météo de votre commune, votre sol. Chaque jour, l'app vous dit quoi faire, et Bob répond à vos questions."))}</p>
<div class="ctas"><a class="btn grand" href="${lien(THEME.diagnostic.cible, "diagnostic-rubrique", CAMPAGNE)}">📸 ${t("Diagnostic photo gratuit")}</a><a class="btn grand clair" href="${lien(THEME.plan.cible, "plan-rubrique", CAMPAGNE)}">${t("Créer mon compte gratuit")}</a>${enFrancais() ? `<a class="btn play" hidden href="${LIEN_PLAY}&amp;referrer=utm_source%3Dconseils%26utm_medium%3Drubrique%26utm_campaign%3D${CAMPAGNE}">Télécharger sur Google Play</a>` : ""}</div>
<p class="petit">${typo(t("Le premier diagnostic est offert, sans créer de compte."))}</p></div>
<figure class="tel"><div class="ecran"><img src="${esc(DIAG.photo)}" alt="${t("Notre pelouse clairsemée, avant le regarnissage")}" loading="lazy" width="1200" height="800" />
<div class="res"><p class="titre">📸 ${t("Diagnostic de Bob")}</p><div class="score"><b>${DIAG.analysis.score_visuel}</b><span>/100 · ${esc(t(DIAG.analysis.etat_general))} ${DIAG.analysis.emoji}</span></div>
<ul>${DIAG.analysis.problemes.slice(0, 2).map(probleme).join("")}<li>✅ ${esc(t(DIAG.analysis.points_positifs[1] || DIAG.analysis.points_positifs[0]))}</li></ul></div></div>
<figcaption>${t("Le vrai diagnostic de Bob sur notre pelouse")}</figcaption></figure></div>
<div class="tuiles">${themesLangue().map(theme => `<a class="tuile" href="${lien(theme.cible, `${theme.id}-grille`, CAMPAGNE)}"><span aria-hidden="true">${theme.icone}</span><b>${esc(t(theme.court))}</b><small>${typo(esc(t(theme.ligne)))}</small></a>`).join("")}</div></section>`;

  const une = `<section class="une" aria-labelledby="titre-une"><h2 class="titre" id="titre-une">${nomSaison(saison)} · ${t("En ce moment")}</h2>
<div class="cartes">${enUne.map(x => carte(x, "grande")).join("")}</div></section>`;
  const quiz = !enFrancais() ? "" : blocQuiz({ lienJouer: lien("/signup", "quiz-question", CAMPAGNE), url: SUPABASE_URL, anon: SUPABASE_ANON, page: CAMPAGNE });
  const tous = `<section class="tous" id="guides" aria-labelledby="titre-tous"><div class="tete"><h2 class="titre" id="titre-tous">${t("Tous les guides")}</h2>
<div class="saisons" role="group" aria-label="${t("Saison")}">${[["", t("Toutes¦saisons")], ...["printemps", "ete", "automne", "hiver"].map(k => [k, nomSaison(k)])].map(([k, l]) => `<button type="button" data-saison="${k}" aria-pressed="${k === ""}">${l}</button>`).join("")}</div></div>
<p class="etat" aria-live="polite">${t("{n} guides, ceux de la saison en premier", { n: articles.length })}</p>
<div class="liste">${[...index].sort(defaut).map(x => carte(x, "fiche")).join("")}</div>
<div class="vide" hidden><p>${typo(t("Aucun guide ne répond encore à cette recherche. Bob, l'assistant de l'app, peut vous répondre."))}</p><a class="btn" href="${lien(THEME.bob.cible, "bob-recherche", CAMPAGNE)}">${esc(t(THEME.bob.bouton))}</a></div></section>`;
  const bobFin = `<section class="bobfin"><img src="/images/conseils/bob.webp" alt="" width="387" height="440" loading="lazy" /><div>
<h2>${typo(esc(t(THEME.bob.titre)))}</h2><p>${typo(esc(t(THEME.bob.texte)))}</p><a class="btn grand" href="${bob}">${esc(t(THEME.bob.bouton))}</a></div></section>`;

  // Données du script : textes de la page, thèmes, mots vides et synonymes de la langue, saison de chaque mois, articles du défi et du
  // quiz de chaque semaine de la ligue
  const { vides, synonymes } = RUBRIQUE.recherche[code];
  const compte = (n) => tn("{n} guide", "{n} guides", n, { n: "{n}" });
  const donnees = {
    L: { un: compte(1), plus: compte(2), pour: t(" pour « {q} »"), tous: t("{n} guides, ceux de la saison en premier"), raz: t("✕ Tout afficher"), nouveau: t("Nouveau"),
      moment: t("En ce moment"), voir: t("Voir les {n} guides"), rien: t("Aucun guide ne parle encore de « {q} »."), bob: t("Posez la question à Bob ›") },
    A: index, T: Object.fromEntries(RUBRIQUE.themes.map(theme => [theme.id, { i: theme.icone, l: t(theme.label) }])), VIDES: vides, SYN: synonymes,
    SM: Object.fromEntries(MOIS.map(m => [m, saisonDe(deMois(m))])), SN: Object.fromEntries(Object.keys(SAISONS).map(k => [k, nomSaison(k)])),
    BOB: lien(THEME.bob.cible, "bob-recherche", CAMPAGNE).replace(/&amp;/g, "&"), Q: enFrancais() ? ARTICLES_QUIZ : [],
  };
  const script = `<script>(function(){${SEMAINE_LIGUE}
var D=${JSON.stringify(donnees).replace(/</g, "\\u003c")};
var A=D.A,T=D.T,jour=jourParis(),mois=+jour.slice(5,7),saison=D.SM[mois];
function L(k,v){return D.L[k].replace(/\\{(\\w)\\}/g,function(_,x){return v[x];});}
function norm(s){return String(s).toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").replace(/œ/g,"oe").replace(/ß/g,"ss")${code === "de" ? '.replace(/([aou])e/g,"$1")' : ""}.replace(/[^a-z0-9]+/g," ").trim();}
function esc(s){return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/"/g,"&quot;");}
var VIDES=" "+norm(D.VIDES)+" ",SYN={};for(var s in D.SYN)SYN[norm(s)]=D.SYN[s].map(norm);
var CARTE={};[].forEach.call(document.querySelectorAll(".liste .fiche"),function(c){CARTE[c.getAttribute("data-slug")]=c;});
A.forEach(function(a){a.nt=norm(a.t);a.nd=norm(a.d);a.nh=a.h.map(function(id){return norm(T[id].l);}).join(" ");a.nk=a.k.map(function(k){return norm(k[1]);});});
function moment(a){return a.mm.indexOf(mois)>=0;}
function recent(x,y){return y.m>x.m?1:y.m<x.m?-1:0;}
function defaut(x,y){return (y.s===saison)-(x.s===saison)||moment(y)-moment(x)||recent(x,y);}
function nouveau(a){var d=(Date.parse(jour)-Date.parse(a.n))/864e5;return d>=0&&d<=7;}
function racine(w){${code === "de" ? 'w=w.replace(/^rasen(?=.{4})/,"");' : ""}return w.length>=6?w.slice(0,-2):w.replace(/s$/,"");}
function mots(q){return norm(q).split(" ").filter(function(w){return w.length>1&&VIDES.indexOf(" "+w+" ")<0;}).map(function(w){var s=w.replace(/s$/,"");return [racine(w)].concat((SYN[w]||SYN[s]||[]).map(racine));});}
function dans(t,alt){for(var i=0;i<alt.length;i++)if(new RegExp(${code === "de" ? '(alt[i].length>3?"":"(^| )")' : '"(^| )"'}+alt[i]).test(t))return true;return false;}
function note(a,ms){var s=0,k=-1;for(var i=0;i<ms.length;i++){var m=ms[i],b=0;
if(dans(a.nt,m))b=6;else if(dans(a.nd,m))b=4;else if(dans(a.nh,m))b=3;else for(var j=0;j<a.nk.length;j++)if(dans(a.nk[j],m)){b=2;if(k<0)k=j;break;}
if(!b)return null;s+=b;}return {s:s,k:k};}
function chercher(q){var ms=mots(q),l=[];if(!ms.length)return {ms:ms,l:null};
A.forEach(function(a){var r=note(a,ms);if(r)l.push({a:a,s:r.s,k:r.k});});l.sort(function(x,y){return y.s-x.s||defaut(x.a,y.a);});return {ms:ms,l:l};}
function surligne(t,ms){return t.split(/(\\s+)/).map(function(w){var n=norm(w);for(var i=0;i<ms.length;i++)for(var j=0;j<ms[i].length;j++)if(n&&dans(n,[ms[i][j]]))return "<mark>"+esc(w)+"</mark>";return esc(w);}).join("");}
function image(a){return a.v?'<img src="/images/conseils/vignettes/'+(a.c||a.u)+'.webp" alt="" loading="lazy" width="480" height="300">':'<span class="vignette" aria-hidden="true">'+T[a.h[0]].i+'</span>';}
function badge(c,a){if(nouveau(a)&&!c.querySelector(".nouveau")){var e=c.querySelector(".et");if(e)e.insertAdjacentHTML("beforeend",'<i class="nouveau">'+D.L.nouveau+'</i>');}}
var BY={};A.forEach(function(a){BY[a.u]=a;});
// À la une : les articles du moment, ceux du mois en tête, sans ceux du quiz d'hiver de cette semaine et de la suivante
var sem=semaineLigue(),EX=sem&&D.Q[sem-1]?D.Q[sem-1].concat(D.Q[sem]||[]):[];
var une=document.querySelector(".une .cartes");
if(une){var l=A.filter(function(a){return moment(a)&&EX.indexOf(a.u)<0;}).sort(function(x,y){return (y.mo===mois)-(x.mo===mois)||nouveau(y)-nouveau(x)||recent(x,y);});
if(l.length<3)l=l.concat(A.filter(function(a){return a.s===saison&&l.indexOf(a)<0&&EX.indexOf(a.u)<0;}).sort(defaut));
l=l.slice(0,3);if(l.map(function(a){return a.u;}).join()!==[].map.call(une.children,function(c){return c.getAttribute("data-slug");}).join()){
une.innerHTML=l.map(function(a){var c=CARTE[a.u].cloneNode(true);c.className="grande";return c.outerHTML;}).join("");}
var t=document.getElementById("titre-une");if(t)t.textContent=D.SN[saison]+" · "+D.L.moment;
[].forEach.call(une.children,function(c){badge(c,BY[c.getAttribute("data-slug")]);});}
[].forEach.call(document.querySelectorAll(".liste .fiche"),function(c){badge(c,BY[c.getAttribute("data-slug")]);});
// Liste : filtres (recherche, thème, saison), dans l'adresse de la page pour la partager
var liste=document.querySelector(".liste"),etat=document.querySelector(".etat"),vide=document.querySelector(".vide"),F={q:"",theme:"",saison:""};
function appliquer(defiler){var r=F.q?chercher(F.q):null,garde=function(a){return (!F.theme||a.h.indexOf(F.theme)>=0)&&(!F.saison||a.s===F.saison);};
var ordre=r&&r.l?r.l.map(function(x){return x.a;}).filter(garde):A.filter(garde).sort(defaut),vu={},f=F.q?"recherche":F.theme?"theme:"+F.theme:F.saison?"saison:"+F.saison:"";
ordre.forEach(function(a){vu[a.u]=1;liste.appendChild(CARTE[a.u]);});
A.forEach(function(a){var c=CARTE[a.u];c.hidden=!vu[a.u];if(!vu[a.u])liste.appendChild(c);if(f){c.setAttribute("data-recherche",f);c.setAttribute("data-n",ordre.length);}else{c.removeAttribute("data-recherche");c.removeAttribute("data-n");}});
vide.hidden=ordre.length>0;
etat.innerHTML=f?L(new Intl.PluralRules("${code}").select(ordre.length)==="one"?"un":"plus",{n:ordre.length})+(F.q?L("pour",{q:esc(F.q)}):"")+(F.theme?" · "+T[F.theme].i+" "+esc(T[F.theme].l):"")+(F.saison?" · "+D.SN[F.saison]:"")+' <button type="button" data-raz>'+D.L.raz+'</button>':L("tous",{n:A.length});
[].forEach.call(document.querySelectorAll(".puces button"),function(b){b.setAttribute("aria-pressed",String(b.getAttribute("data-theme")===F.theme));});
[].forEach.call(document.querySelectorAll(".saisons button"),function(b){b.setAttribute("aria-pressed",String(b.getAttribute("data-saison")===F.saison));});
try{var p=new URLSearchParams(location.search);["q","theme","saison"].forEach(function(k){if(F[k])p.set(k,F[k]);else p.delete(k);});var s=p.toString();history.replaceState(null,"",location.pathname+(s?"?"+s:"")+location.hash);}catch(e){}
if(defiler)document.getElementById("guides").scrollIntoView({behavior:"smooth",block:"start"});}
// Recherche instantanée sous le champ
var champ=document.getElementById("q"),zone=document.getElementById("recherche"),sugg=document.getElementById("sugg"),eff=zone.querySelector(".effacer"),actif=-1,minuterie;
function liens(){return sugg.querySelectorAll("a");}
function fermer(){sugg.hidden=true;actif=-1;champ.removeAttribute("aria-activedescendant");}
function proposer(){var v=champ.value.trim();eff.hidden=!v;if(!v)return fermer();var r=chercher(v);if(!r.ms.length)return fermer();var l=r.l;
var h=l.slice(0,6).map(function(x,i){var a=x.a,k=x.k>=0?a.k[x.k]:null;return '<a role="option" id="s'+i+'" href="${rubrique}/'+a.u+(k?"#"+k[0]:"")+'" data-recherche="recherche" data-slug="'+a.u+'" data-n="'+l.length+'">'+image(a)+'<span><b>'+surligne(a.t,r.ms)+'</b><small>'+(k?"↳ "+surligne(k[1],r.ms):esc(a.d))+'</small></span></a>';}).join("");
if(l.length>6)h+='<a class="tout" href="#guides" data-tout>'+L("voir",{n:l.length})+'</a>';
if(!l.length)h='<p class="rien">'+L("rien",{q:esc(v)})+' <a href="'+esc(D.BOB)+'">'+D.L.bob+'</a></p>';
sugg.innerHTML=h;sugg.hidden=false;actif=-1;}
function tout(){F.q=champ.value.trim();F.theme="";fermer();appliquer(true);}
champ.addEventListener("input",function(){clearTimeout(minuterie);minuterie=setTimeout(proposer,100);});
champ.addEventListener("focus",function(){if(champ.value.trim())proposer();if(innerWidth<640)setTimeout(function(){zone.scrollIntoView({behavior:"smooth",block:"start"});},250);});
champ.addEventListener("keydown",function(e){var l=liens();
if(e.key==="ArrowDown"||e.key==="ArrowUp"){if(sugg.hidden||!l.length)return;e.preventDefault();if(actif>=0)l[actif].classList.remove("actif");actif=(actif+(e.key==="ArrowDown"?1:l.length-1))%l.length;l[actif].classList.add("actif");if(l[actif].id)champ.setAttribute("aria-activedescendant",l[actif].id);}
else if(e.key==="Enter"){e.preventDefault();if(actif>=0&&l[actif]&&!l[actif].hasAttribute("data-tout"))l[actif].click();else if(champ.value.trim()){tout();champ.blur();}}
else if(e.key==="Escape")fermer();});
zone.querySelector("form").addEventListener("submit",function(e){e.preventDefault();if(champ.value.trim())tout();});
eff.addEventListener("click",function(){champ.value="";eff.hidden=true;fermer();if(F.q){F.q="";appliquer(false);}champ.focus();});
sugg.addEventListener("click",function(e){if(e.target.closest("[data-tout]")){e.preventDefault();tout();}});
document.addEventListener("click",function(e){if(!zone.contains(e.target))fermer();var b=e.target.closest&&e.target.closest("[data-raz]");if(b){F={q:"",theme:"",saison:""};champ.value="";eff.hidden=true;appliquer(false);}});
[].forEach.call(document.querySelectorAll(".puces button"),function(b){b.addEventListener("click",function(){var id=b.getAttribute("data-theme");F.theme=F.theme===id?"":id;F.q="";champ.value="";eff.hidden=true;fermer();appliquer(!!F.theme);});});
[].forEach.call(document.querySelectorAll(".saisons button"),function(b){b.addEventListener("click",function(){F.saison=b.getAttribute("data-saison");appliquer(false);});});
// Loupe de l'en-tête quand le champ n'est plus visible
var loupe=document.querySelector(".loupe");
if(loupe&&"IntersectionObserver" in window){new IntersectionObserver(function(e){loupe.hidden=e[0].isIntersecting;document.body.classList.toggle("loupe-on",!e[0].isIntersecting);}).observe(zone);
loupe.addEventListener("click",function(e){e.preventDefault();zone.scrollIntoView({behavior:"smooth",block:"center"});setTimeout(function(){champ.focus();},350);});}
// Adresse partagée : /conseils?q=taupes, ?theme=tonte, ?saison=hiver
var p=new URLSearchParams(location.search);F.q=(p.get("q")||"").slice(0,80);F.theme=T[p.get("theme")]?p.get("theme"):"";F.saison=D.SN[p.get("saison")]?p.get("saison"):"";
if(F.q){champ.value=F.q;eff.hidden=false;}
appliquer(!!(F.q||F.theme||F.saison));
if(location.hash==="#recherche")setTimeout(function(){champ.focus();},200);})();</script>`;

  const jsonLd = { "@context": "https://schema.org", "@type": "CollectionPage", name: t("Conseils gazon"), url: site + rubrique, inLanguage: code,
    mainEntity: { "@type": "ItemList", numberOfItems: articles.length, itemListElement: [...index].sort(defaut).map((x, i) => (
      { "@type": "ListItem", position: i + 1, url: `${site}${rubrique}/${x.u}`, name: x.t })) } };
  return page({ title: t("Conseils gazon : entretien de la pelouse saison par saison — Mongazon360®"),
    description: t("Guides pratiques pour une belle pelouse toute l'année : regarnissage, scarification, mousse, engrais, tonte et arrosage, saison par saison."),
    path: rubrique, ogType: "website", jsonLd, campagne: CAMPAGNE, hub: true, avant, versions,
    body: `${reprise}${outil}${tri}${appli}${une}${quiz}${tous}${bobFin}${script}`, style: CSS_MAGAZINE + CSS_RUBRIQUE + (enFrancais() ? CSS_QUIZ : "") });
}
