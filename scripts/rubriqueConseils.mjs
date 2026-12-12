// scripts/rubriqueConseils.mjs — page de la rubrique « Conseils gazon » (/conseils), refaite à la demande de Jordan du
// 12/12/2026 : page d'entrée principale dans l'app, visuelle et efficace, avec une recherche. Page statique lisible sans
// JavaScript (tous les articles y sont, pour Google) ; le script de la page ajoute la recherche instantanée (titres,
// résumés, intertitres et questions fréquentes, synonymes des visiteurs : src/lib/themesConseils.json), les filtres par
// thème et par saison (adresse /conseils?q=…&theme=…&saison=…), les articles du moment et le badge « Nouveau ».
// Vignette de chaque article : public/images/conseils/vignettes/<slug>.webp (480 × 300, haut de son épingle Pinterest),
// sinon l'icône de son thème.
import { readFileSync, existsSync } from "node:fs";
import { page, lien, esc, typo, THEMES, THEME, PLAY, SAISONS, SUPABASE_URL, SUPABASE_ANON } from "./conseils-template.mjs";
import { blocQuiz, CSS_QUIZ } from "./quizArticle.mjs";
import { duMoment, moisDe, saisonDe, jourParis } from "../src/lib/conseilSemaine.mjs";

const SITE = "https://mongazon360.fr";
const lire = (chemin) => JSON.parse(readFileSync(new URL(chemin, import.meta.url), "utf8"));
const RUBRIQUE = lire("../src/lib/themesConseils.json");
const DIAG = lire("../src/lib/diagnosticExemple.json");
const LIGUE = lire("../src/lib/ligueHiver.json");
const CAMPAGNE = "rubrique";

// Thèmes d'un article : ceux dont le motif est dans son adresse (au moins un, vérifié par scripts/seo-build.mjs)
export const themesRubrique = (slug) => RUBRIQUE.themes.filter(t => new RegExp(t.motif).test(slug));
const vignette = (slug) => existsSync(new URL(`../public/images/conseils/vignettes/${slug}.webp`, import.meta.url));

// Intertitres d'un article (ancres posées par ancres(), scripts/conseils-template.mjs), sans ceux qui ne disent rien du sujet
const texte = (html) => html.replace(/<[^>]+>/g, "").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&")
  .replace(/ /g, " ").trim();
const intertitres = (html) => [...html.matchAll(/<h([23]) id="([^"]+)">([\s\S]*?)<\/h\1>/g)].map(m => [m[2], texte(m[3])])
  .filter(([, t]) => !/^(questions fréquentes|à lire aussi|en bref)$/i.test(t) && !/mongazon360/i.test(t));

// Mois où un article est « du moment » (même règle que le conseil de la semaine : src/lib/conseilSemaine.mjs)
const MOIS = Array.from({ length: 12 }, (_, i) => i + 1);
const deMois = (m) => `2027-${String(m).padStart(2, "0")}-15`;

const CSS_RUBRIQUE = `
.hub{overflow-x:clip}.hub .bar,.hub main,.hub footer div{max-width:1120px}.hub main{padding-top:8px}
.hub header{position:sticky;top:0;z-index:30;box-shadow:0 2px 12px rgba(0,0,0,.18)}
@media(max-width:480px){.hub.loupe-on .logo{gap:0;font-size:0}.hub.loupe-on .logo sup{display:none}}
.loupe{margin-left:auto;display:flex;align-items:center;justify-content:center;width:42px;height:40px;border-radius:12px;background:rgba(255,255,255,.14);text-decoration:none;font-size:18px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.ent{position:relative;background:#123524;color:#fff}
.ent .fond{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:62% 75%;opacity:.6}
.ent::after{content:"";position:absolute;inset:0;background:linear-gradient(100deg,rgba(15,46,31,.95) 0%,rgba(15,46,31,.8) 45%,rgba(15,46,31,.35) 100%)}
.ent .in{position:relative;z-index:2;max-width:1120px;margin:0 auto;padding:40px 20px 34px}
.ent .sur{display:inline-block;margin:0 0 12px;padding:5px 12px;border-radius:999px;background:rgba(255,255,255,.14);font-size:13px;font-weight:700;color:#e8f5e9}
.ent h1{margin:0 0 10px;font-size:48px;line-height:1.05;color:#fff;letter-spacing:-.01em}
.ent .chapo{max-width:600px;margin:0 0 22px;font-size:18px;line-height:1.5;color:#e3f1e6}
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
.grande,.fiche{display:flex;flex-direction:column;overflow:hidden;border-radius:18px;background:#fff;border:1px solid #dfe8e1;color:#1f2d24;text-decoration:none;transition:transform .15s,box-shadow .15s}
.grande:hover,.fiche:hover{transform:translateY(-3px);box-shadow:0 10px 24px rgba(26,71,49,.12)}
.grande img,.fiche img,.vignette{display:block;width:100%;height:auto;aspect-ratio:8/5;object-fit:cover;background:#dfe8e1}
.vignette{display:flex;align-items:center;justify-content:center;font-size:40px;background:linear-gradient(135deg,#e8f5e9,#c8e6c9)}
.grande .c,.fiche .c{display:block;padding:14px 16px 16px}.et{display:block;font-size:12px;font-weight:800;letter-spacing:.03em;color:#2e7d32}
.grande b{display:block;margin:6px 0;font-size:19px;line-height:1.3;color:#1a4731}.fiche b{display:block;margin:4px 0;font-size:16px;line-height:1.3;color:#1a4731}
.grande .d,.fiche .d{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;font-size:14px;line-height:1.45;color:#5b6f61}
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
@media(max-width:900px){.appli .haut{grid-template-columns:1fr}.tel{width:240px}.une .cartes,.liste{grid-template-columns:repeat(2,1fr)}.ent .bob{width:150px}}
@media(max-width:640px){
.ent .in{padding:26px 16px 22px}.ent h1{font-size:34px}.ent .chapo{font-size:16px;padding-right:0}
.ent .bob{display:none}
.puces{flex-wrap:nowrap;overflow-x:auto;margin-right:-16px;padding-right:16px;scrollbar-width:none}.puces::-webkit-scrollbar{display:none}
.appli{border-radius:20px}.appli .haut{padding:22px 18px 12px;gap:20px}.appli h2{font-size:24px}.tuiles{grid-template-columns:none;grid-auto-flow:column;grid-auto-columns:44%;overflow-x:auto;scroll-snap-type:x mandatory;padding:6px 18px 22px;gap:8px;scrollbar-width:none}.tuiles::-webkit-scrollbar{display:none}.tuile{scroll-snap-align:start}
.tuile{padding:12px}.tuile small{font-size:12px}.ctas .btn{flex:1 1 auto;text-align:center}
.hub main h2.titre{font-size:23px;margin-top:32px}
.une .cartes{grid-template-columns:none;grid-auto-flow:column;grid-auto-columns:84%;overflow-x:auto;scroll-snap-type:x mandatory;margin-right:-20px;padding:2px 20px 8px 0}
.grande{scroll-snap-align:start}
.liste{grid-template-columns:1fr;gap:10px}.fiche{flex-direction:row}.fiche img,.fiche .vignette{width:108px;min-width:108px;aspect-ratio:auto;height:auto;font-size:30px}
.fiche .c{padding:10px 12px}.fiche .d{-webkit-line-clamp:2;font-size:13px}
.bobfin{flex-direction:column;text-align:center;padding:22px 18px}.bobfin img{width:92px}}`;

const icone = (ids) => RUBRIQUE.themes.find(t => t.id === ids[0])?.icone || "🌱";

export function indexPage(articles) {
  const jour = jourParis();
  const mois = Number(jour.slice(5, 7));
  const fiches = articles.map(a => ({ a, h: themesRubrique(a.slug).map(t => t.id), v: vignette(a.slug) }));
  // Index de la recherche, écrit dans la page : textes publics des articles seulement
  const index = fiches.map(({ a, h, v }) => ({ u: a.slug, t: a.title, d: a.description, s: a.saison, h, k: intertitres(a.html),
    n: a.date, m: a.maj || a.date, mm: MOIS.filter(m => duMoment(a, deMois(m))), mo: moisDe(a.slug) || 0, v: v ? 1 : 0 }));
  const parSlug = Object.fromEntries(index.map(x => [x.u, x]));
  const saison = saisonDe(jour);
  const moment = (x) => x.mm.includes(mois);
  const defaut = (x, y) => (y.s === saison) - (x.s === saison) || moment(y) - moment(x) || y.m.localeCompare(x.m);
  const enUne = index.filter(moment).sort((x, y) => (y.mo === mois) - (x.mo === mois) || y.m.localeCompare(x.m)).slice(0, 3);

  const etiquette = (x) => { const t = RUBRIQUE.themes.find(r => r.id === x.h[0]);
    return `${t.icone} ${esc(t.label)}${t.id === x.s ? "" : ` · ${SAISONS[x.s] || ""}`}`; };
  const image = (x) => x.v ? `<img src="/images/conseils/vignettes/${x.u}.webp" alt="" loading="lazy" width="480" height="300" />`
    : `<span class="vignette" aria-hidden="true">${icone(x.h)}</span>`;
  const carte = (x, classe) => `<a class="${classe}" href="/conseils/${x.u}" data-slug="${x.u}">${image(x)}<span class="c"><span class="et">${etiquette(x)}</span><b>${typo(esc(x.t))}</b><span class="d">${typo(esc(x.d))}</span></span></a>`;

  const bob = lien(THEME.bob.cible, "bob-rubrique", CAMPAGNE);
  const probleme = (p) => `<li>⚠️ ${esc(p.nom)}</li>`;
  const avant = `<section class="ent" aria-labelledby="titre-rubrique">
<img class="fond" src="/images/conseils/pelouse-en-tete-800.webp" srcset="/images/conseils/pelouse-en-tete-800.webp 800w, /images/conseils/pelouse-en-tete-1600.webp 1600w" sizes="100vw" alt="" fetchpriority="high" />
<img class="bob" src="/images/conseils/bob.webp" alt="Bob, l'assistant gazon de Mongazon360" width="387" height="440" />
<div class="in"><p class="sur">🌿 ${articles.length} guides gratuits, de nouveaux chaque semaine</p>
<h1 id="titre-rubrique">Conseils gazon</h1>
<p class="chapo">${typo("Tonte, arrosage, semis, mousse, engrais : le bon geste au bon moment, expliqué simplement. Et dans l'app Mongazon360, ces conseils deviennent le plan de votre pelouse.")}</p>
<div class="cherche" id="recherche"><form role="search" action="/conseils" method="get"><span aria-hidden="true">🔍</span><label class="sr" for="q">Rechercher parmi les conseils gazon</label>
<input id="q" name="q" type="search" placeholder="Mousse, tonte, taupes, semis…" autocomplete="off" enterkeyhint="search" aria-controls="sugg" aria-autocomplete="list" />
<button type="button" class="effacer" aria-label="Effacer la recherche" hidden>✕</button></form>
<div class="sugg" id="sugg" role="listbox" aria-label="Articles trouvés" hidden></div></div>
<div class="puces" role="group" aria-label="Thèmes">${RUBRIQUE.themes.map(t => `<button type="button" data-theme="${t.id}" aria-pressed="false">${t.icone} ${esc(t.label)}</button>`).join("")}</div>
</div></section>`;

  const appli = `<section class="appli" aria-labelledby="titre-appli"><div class="haut"><div>
<p class="sur">📱 L'app gratuite</p><h2 id="titre-appli">Ce que fait l'app Mongazon360</h2>
<p>${typo("Les conseils de cette page, appliqués à votre pelouse : votre région, la météo de votre commune, votre sol. Chaque jour, l'app vous dit quoi faire, et Bob répond à vos questions.")}</p>
<div class="ctas"><a class="btn grand" href="${lien(THEME.diagnostic.cible, "diagnostic-rubrique", CAMPAGNE)}">📸 Diagnostic photo gratuit</a><a class="btn grand clair" href="${lien(THEME.plan.cible, "plan-rubrique", CAMPAGNE)}">Créer mon compte gratuit</a><a class="btn play" hidden href="${PLAY}&amp;referrer=utm_source%3Dconseils%26utm_medium%3Drubrique%26utm_campaign%3D${CAMPAGNE}">Télécharger sur Google Play</a></div>
<p class="petit">${typo("Le premier diagnostic est offert, sans créer de compte.")}</p></div>
<figure class="tel"><div class="ecran"><img src="${esc(DIAG.photo)}" alt="Notre pelouse clairsemée, avant le regarnissage" loading="lazy" width="1200" height="800" />
<div class="res"><p class="titre">📸 Diagnostic de Bob</p><div class="score"><b>${DIAG.analysis.score_visuel}</b><span>/100 · ${esc(DIAG.analysis.etat_general)} ${DIAG.analysis.emoji}</span></div>
<ul>${DIAG.analysis.problemes.slice(0, 2).map(probleme).join("")}<li>✅ ${esc(DIAG.analysis.points_positifs[1] || DIAG.analysis.points_positifs[0])}</li></ul></div></div>
<figcaption>Le vrai diagnostic de Bob sur notre pelouse</figcaption></figure></div>
<div class="tuiles">${THEMES.map(t => `<a class="tuile" href="${lien(t.cible, `${t.id}-grille`, CAMPAGNE)}"><span aria-hidden="true">${t.icone}</span><b>${esc(t.court)}</b><small>${typo(esc(t.ligne))}</small></a>`).join("")}</div></section>`;

  const une = `<section class="une" aria-labelledby="titre-une"><h2 class="titre" id="titre-une">${SAISONS[saison]} · En ce moment</h2>
<div class="cartes">${enUne.map(x => carte(x, "grande")).join("")}</div></section>`;
  const quiz = blocQuiz({ lienJouer: lien("/signup", "quiz-question", CAMPAGNE), url: SUPABASE_URL, anon: SUPABASE_ANON, page: CAMPAGNE });
  const tous = `<section class="tous" id="guides" aria-labelledby="titre-tous"><div class="tete"><h2 class="titre" id="titre-tous">Tous les guides</h2>
<div class="saisons" role="group" aria-label="Saison">${[["", "Toutes"], ...["printemps", "ete", "automne", "hiver"].map(k => [k, SAISONS[k]])].map(([k, l]) => `<button type="button" data-saison="${k}" aria-pressed="${k === ""}">${l}</button>`).join("")}</div></div>
<p class="etat" aria-live="polite">${articles.length} guides, ceux de la saison en premier</p>
<div class="liste">${[...index].sort(defaut).map(x => carte(x, "fiche")).join("")}</div>
<div class="vide" hidden><p>${typo("Aucun guide ne répond encore à cette recherche. Bob, l'assistant de l'app, peut vous répondre.")}</p><a class="btn" href="${lien(THEME.bob.cible, "bob-recherche", CAMPAGNE)}">${esc(THEME.bob.bouton)}</a></div></section>`;
  const bobFin = `<section class="bobfin"><img src="/images/conseils/bob.webp" alt="" width="387" height="440" loading="lazy" /><div>
<h2>${typo(esc(THEME.bob.titre))}</h2><p>${typo(esc(THEME.bob.texte))}</p><a class="btn grand" href="${bob}">${esc(THEME.bob.bouton)}</a></div></section>`;

  // Données du script : thèmes, synonymes, saison de chaque mois, articles du défi et du quiz de chaque semaine de la ligue
  // (jamais mis en avant la semaine de leur quiz ni la précédente : ils en donneraient les réponses)
  const donnees = {
    A: index, T: Object.fromEntries(RUBRIQUE.themes.map(t => [t.id, { i: t.icone, l: t.label }])), SYN: RUBRIQUE.synonymes,
    SM: Object.fromEntries(MOIS.map(m => [m, saisonDe(deMois(m))])), SN: SAISONS, BOB: lien(THEME.bob.cible, "bob-recherche", CAMPAGNE).replace(/&amp;/g, "&"),
    L: { debut: LIGUE.debut, debutTest: LIGUE.debutTest, semaines: LIGUE.semaines,
      art: LIGUE.programme.map(s => [s.defi?.article, ...(s.quiz || []).map(q => q.article)].filter(Boolean)) },
  };
  const script = `<script>(function(){var D=${JSON.stringify(donnees).replace(/</g, "\\u003c")};
var A=D.A,T=D.T,jour=new Date().toLocaleDateString("fr-CA",{timeZone:"Europe/Paris"}),mois=+jour.slice(5,7),saison=D.SM[mois];
function norm(s){return String(s).toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").replace(/œ/g,"oe").replace(/[^a-z0-9]+/g," ").trim();}
function esc(s){return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/"/g,"&quot;");}
var VIDES=" le la les de des du un une et ou en au aux ma mon mes ta ton tes sa son ses sur pour par que qui quoi quel quelle quels quelles quand comment pourquoi faut faire il elle est on je ce cette avec dans pas plus ne nos vos mais pelouse pelouses gazon gazons ";
var CARTE={};[].forEach.call(document.querySelectorAll(".liste .fiche"),function(c){CARTE[c.getAttribute("data-slug")]=c;});
A.forEach(function(a){a.nt=norm(a.t);a.nd=norm(a.d);a.nh=a.h.map(function(id){return norm(T[id].l);}).join(" ");a.nk=a.k.map(function(k){return norm(k[1]);});});
function moment(a){return a.mm.indexOf(mois)>=0;}
function recent(x,y){return y.m>x.m?1:y.m<x.m?-1:0;}
function defaut(x,y){return (y.s===saison)-(x.s===saison)||moment(y)-moment(x)||recent(x,y);}
function nouveau(a){var d=(Date.parse(jour)-Date.parse(a.n))/864e5;return d>=0&&d<=7;}
function racine(w){return w.length>=6?w.slice(0,-2):w.replace(/s$/,"");}
function mots(q){return norm(q).split(" ").filter(function(w){return w.length>1&&VIDES.indexOf(" "+w+" ")<0;}).map(function(w){var s=w.replace(/s$/,"");return [racine(w)].concat((D.SYN[w]||D.SYN[s]||[]).map(racine));});}
function dans(t,alt){for(var i=0;i<alt.length;i++)if(new RegExp("(^| )"+alt[i]).test(t))return true;return false;}
function note(a,ms){var s=0,k=-1;for(var i=0;i<ms.length;i++){var m=ms[i],b=0;
if(dans(a.nt,m))b=6;else if(dans(a.nd,m))b=4;else if(dans(a.nh,m))b=3;else for(var j=0;j<a.nk.length;j++)if(dans(a.nk[j],m)){b=2;if(k<0)k=j;break;}
if(!b)return null;s+=b;}return {s:s,k:k};}
function chercher(q){var ms=mots(q),l=[];if(!ms.length)return {ms:ms,l:null};
A.forEach(function(a){var r=note(a,ms);if(r)l.push({a:a,s:r.s,k:r.k});});l.sort(function(x,y){return y.s-x.s||defaut(x.a,y.a);});return {ms:ms,l:l};}
function surligne(t,ms){return t.split(/(\\s+)/).map(function(w){var n=norm(w);for(var i=0;i<ms.length;i++)for(var j=0;j<ms[i].length;j++)if(n&&(" "+n).indexOf(" "+ms[i][j])>=0)return "<mark>"+esc(w)+"</mark>";return esc(w);}).join("");}
function image(a){return a.v?'<img src="/images/conseils/vignettes/'+a.u+'.webp" alt="" loading="lazy" width="480" height="300">':'<span class="vignette" aria-hidden="true">'+T[a.h[0]].i+'</span>';}
function badge(c,a){if(nouveau(a)&&!c.querySelector(".nouveau")){var e=c.querySelector(".et");if(e)e.insertAdjacentHTML("beforeend",'<i class="nouveau">Nouveau</i>');}}
var BY={};A.forEach(function(a){BY[a.u]=a;});
// À la une : les articles du moment, ceux du mois en tête, sans ceux du quiz d'hiver de cette semaine et de la suivante
var EX=[];(function(){var L=D.L,deb=/^(www\\.)?mongazon360\\.fr$/.test(location.hostname)?L.debut:L.debutTest,num=function(j){return Date.parse(j+"T00:00:00Z")/864e5;},n=Math.floor((num(jour)-num(deb))/7)+1;
if(num(jour)>=num(deb)&&n<=L.semaines)EX=(L.art[n-1]||[]).concat(L.art[n]||[]);})();
var une=document.querySelector(".une .cartes");
if(une){var l=A.filter(function(a){return moment(a)&&EX.indexOf(a.u)<0;}).sort(function(x,y){return (y.mo===mois)-(x.mo===mois)||nouveau(y)-nouveau(x)||recent(x,y);});
if(l.length<3)l=l.concat(A.filter(function(a){return a.s===saison&&l.indexOf(a)<0&&EX.indexOf(a.u)<0;}).sort(defaut));
l=l.slice(0,3);if(l.map(function(a){return a.u;}).join()!==[].map.call(une.children,function(c){return c.getAttribute("data-slug");}).join()){
une.innerHTML=l.map(function(a){var c=CARTE[a.u].cloneNode(true);c.className="grande";return c.outerHTML;}).join("");}
var t=document.getElementById("titre-une");if(t)t.textContent=D.SN[saison]+" · En ce moment";
[].forEach.call(une.children,function(c){badge(c,BY[c.getAttribute("data-slug")]);});}
[].forEach.call(document.querySelectorAll(".liste .fiche"),function(c){badge(c,BY[c.getAttribute("data-slug")]);});
// Liste : filtres (recherche, thème, saison), dans l'adresse de la page pour la partager
var liste=document.querySelector(".liste"),etat=document.querySelector(".etat"),vide=document.querySelector(".vide"),F={q:"",theme:"",saison:""};
function appliquer(defiler){var r=F.q?chercher(F.q):null,garde=function(a){return (!F.theme||a.h.indexOf(F.theme)>=0)&&(!F.saison||a.s===F.saison);};
var ordre=r&&r.l?r.l.map(function(x){return x.a;}).filter(garde):A.filter(garde).sort(defaut),vu={},f=F.q?"recherche":F.theme?"theme:"+F.theme:F.saison?"saison:"+F.saison:"";
ordre.forEach(function(a){vu[a.u]=1;liste.appendChild(CARTE[a.u]);});
A.forEach(function(a){var c=CARTE[a.u];c.hidden=!vu[a.u];if(!vu[a.u])liste.appendChild(c);if(f){c.setAttribute("data-recherche",f);c.setAttribute("data-n",ordre.length);}else{c.removeAttribute("data-recherche");c.removeAttribute("data-n");}});
vide.hidden=ordre.length>0;
etat.innerHTML=f?ordre.length+" guide"+(ordre.length>1?"s":"")+(F.q?" pour « "+esc(F.q)+" »":"")+(F.theme?" · "+T[F.theme].i+" "+esc(T[F.theme].l):"")+(F.saison?" · "+D.SN[F.saison]:"")+' <button type="button" data-raz>✕ Tout afficher</button>':A.length+" guides, ceux de la saison en premier";
[].forEach.call(document.querySelectorAll(".puces button"),function(b){b.setAttribute("aria-pressed",String(b.getAttribute("data-theme")===F.theme));});
[].forEach.call(document.querySelectorAll(".saisons button"),function(b){b.setAttribute("aria-pressed",String(b.getAttribute("data-saison")===F.saison));});
try{var p=new URLSearchParams(location.search);["q","theme","saison"].forEach(function(k){if(F[k])p.set(k,F[k]);else p.delete(k);});var s=p.toString();history.replaceState(null,"",location.pathname+(s?"?"+s:""));}catch(e){}
if(defiler)document.getElementById("guides").scrollIntoView({behavior:"smooth",block:"start"});}
// Recherche instantanée sous le champ
var champ=document.getElementById("q"),zone=document.getElementById("recherche"),sugg=document.getElementById("sugg"),eff=zone.querySelector(".effacer"),actif=-1,minuterie;
function liens(){return sugg.querySelectorAll("a");}
function fermer(){sugg.hidden=true;actif=-1;champ.removeAttribute("aria-activedescendant");}
function proposer(){var v=champ.value.trim();eff.hidden=!v;if(!v)return fermer();var r=chercher(v);if(!r.ms.length)return fermer();var l=r.l;
var h=l.slice(0,6).map(function(x,i){var a=x.a,k=x.k>=0?a.k[x.k]:null;return '<a role="option" id="s'+i+'" href="/conseils/'+a.u+(k?"#"+k[0]:"")+'" data-recherche="recherche" data-slug="'+a.u+'" data-n="'+l.length+'">'+image(a)+'<span><b>'+surligne(a.t,r.ms)+'</b><small>'+(k?"↳ "+surligne(k[1],r.ms):esc(a.d))+'</small></span></a>';}).join("");
if(l.length>6)h+='<a class="tout" href="#guides" data-tout>Voir les '+l.length+' guides</a>';
if(!l.length)h='<p class="rien">Aucun guide ne parle encore de « '+esc(v)+' ». <a href="'+esc(D.BOB)+'">Posez la question à Bob ›</a></p>';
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
appliquer(!!(F.q||F.theme||F.saison));})();</script>`;

  const jsonLd = { "@context": "https://schema.org", "@type": "CollectionPage", name: "Conseils gazon", url: `${SITE}/conseils`, inLanguage: "fr",
    mainEntity: { "@type": "ItemList", numberOfItems: articles.length, itemListElement: [...index].sort(defaut).map((x, i) => (
      { "@type": "ListItem", position: i + 1, url: `${SITE}/conseils/${x.u}`, name: parSlug[x.u].t })) } };
  return page({ title: "Conseils gazon : entretien de la pelouse saison par saison — Mongazon360®",
    description: "Guides pratiques pour une belle pelouse toute l'année : regarnissage, scarification, mousse, engrais, tonte et arrosage, saison par saison.",
    path: "/conseils", ogType: "website", jsonLd, campagne: CAMPAGNE, hub: true, avant,
    body: `${appli}${une}${quiz}${tous}${bobFin}${script}`, style: CSS_RUBRIQUE + CSS_QUIZ });
}
