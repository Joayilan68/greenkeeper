// scripts/conseils-template.mjs — gabarit HTML statique de la rubrique « Conseils gazon »
// (pages complètes sans JavaScript : lisibles par Google et par les aperçus de partage).
import { readFileSync, existsSync } from "node:fs";
import { marked } from "marked";
import { ROBOT_UA, GESTES_HUMAINS, CLE_HUMAIN, PAQUET_ANDROID, LIEN_PLAY } from "../src/lib/platform.js";
import { sourceVisite, lieuVisiteur } from "../src/lib/origineVisite.mjs";
import { RESEAUX } from "../src/lib/reseaux.js";
import { blocMateriel } from "./materielArticle.mjs";
import { comparateurRobots, CSS_ROBOTS } from "./choixRobot.mjs";
import ouverture from "../api/ouverture.cjs";
import { adresse, ARTICLES, aTraduire, avecApp, ecranApp, enFrancais, enLangue, langueSite, LANGUES_SITE, t } from "./langueSite.mjs";
const SITE = "https://mongazon360.fr";
// Une fois ouvert (planVisiteur), le plan de printemps se voit sans compte : textes et page « sansCompte » du catalogue
const ARGUMENTS = JSON.parse(readFileSync(new URL("../src/lib/argumentsApp.json", import.meta.url), "utf8"));
if (ouverture.ouvert("planVisiteur")) ARGUMENTS.themes = ARGUMENTS.themes.map((th) => ({ ...th, ...th.sansCompte }));
// Règles de l'app (src/lib/origineVisite.json) écrites dans les pages : source d'une visite, pays et langue du visiteur
const { etiquettes, sites, fuseaux } = JSON.parse(readFileSync(new URL("../src/lib/origineVisite.json", import.meta.url), "utf8"));
export const SOURCES = JSON.stringify({ etiquettes, sites });
export const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

// Typographie française du texte affiché : espace insécable avant ? ! : ; » et après «, et entre un nombre et son unité,
// pour qu'un signe ou une unité ne passe jamais seul à la ligne sur téléphone. Les balises (adresses comprises) ne sont
// pas touchées ; à n'appliquer qu'à du texte ou à du contenu sans script.
const INSECABLE = "\u00a0";
export const typo = (html) => String(html).split(/(<[^>]*>)/).map(s => s.startsWith("<") ? s : s
  .replace(/ ([?!:;»])/g, `${INSECABLE}$1`).replace(/« /g, `«${INSECABLE}`)
  .replace(/(\d) (?=\d{3}(?!\d))/g, `$1${INSECABLE}`)
  .replace(/(\d) (°C|%|€|m²|km\/h|mm\/h|mm|cm|km|kg|L|h|g|m)(?![\wÀ-ÿ²/])/g, `$1${INSECABLE}$2`)).join("");

const CSS = `
[hidden]{display:none!important}*{box-sizing:border-box}body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;color:#1f2d24;background:#f6f8f4;line-height:1.7}
a{color:#2e7d32}header{background:#1a4731;color:#fff}.bar{max-width:760px;margin:0 auto;padding:14px 20px;display:flex;align-items:center;justify-content:space-between;gap:12px}
.logo{display:flex;align-items:center;gap:10px;color:#fff;text-decoration:none;font-weight:800;font-size:18px}.logo img{width:32px;height:32px;border-radius:8px}
.logo sup{font-size:10px}.btn{background:#43a047;color:#fff;text-decoration:none;font-weight:700;padding:9px 16px;border-radius:10px;font-size:14px;white-space:nowrap}
main{max-width:760px;margin:0 auto;padding:24px 20px 40px}.crumb{font-size:13px;color:#5b6f61;margin-bottom:8px}.crumb a{color:#5b6f61}
h1{font-size:32px;line-height:1.2;margin:8px 0 12px;color:#1a4731}h2{font-size:23px;line-height:1.3;margin:34px 0 10px;color:#1a4731}h3{font-size:18px;margin:24px 0 8px;color:#1a4731}
.meta{font-size:13px;color:#5b6f61;margin-bottom:24px}article p,article li{font-size:17px}article ul,article ol{padding-left:22px}
article table{border-collapse:collapse;width:100%;margin:16px 0;font-size:15px}article th,article td{border:1px solid #d7e3d9;padding:8px 10px;text-align:left}article th{background:#e8f5e9}
blockquote{margin:18px 0;padding:12px 16px;background:#e8f5e9;border-left:4px solid #43a047;border-radius:6px}blockquote p{margin:0}
.app{display:flex;gap:14px;margin:28px 0;padding:18px;border-radius:16px;background:#fff;border:1px solid #cfe3d3;border-left:5px solid #43a047}
.app .ico{font-size:28px;line-height:1.2}.app strong{display:block;font-size:18px;line-height:1.35;color:#1a4731}.app p{margin:6px 0 12px;font-size:15px;color:#3b4d41}
.app .btn{display:inline-block}
.app.fin{background:#1a4731;border:none;color:#e8f5e9}.app.fin strong{font-size:20px;color:#fff}.app.fin p{color:#d7ead9}
.bandeau{margin:0 0 22px;padding:14px 16px;border-radius:14px;background:#e8f5e9;border:1px solid #c5e1c9}.bandeau p{margin:0 0 10px;font-size:15px;line-height:1.5}
.bandeau div{display:flex;flex-wrap:wrap;gap:8px}.bandeau .play{background:#fff;color:#1a4731;border:1px solid #1a4731}
.grille{margin:36px 0;padding:22px;border-radius:16px;background:#1a4731;color:#e8f5e9}.grille h2{margin:0 0 14px;font-size:21px;color:#fff}
.grille div{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px}.grille .item{display:block;padding:12px;border-radius:12px;background:rgba(255,255,255,.08);color:#e8f5e9;text-decoration:none}
.grille .item b{display:block;margin-top:4px;font-size:15px;color:#fff}.grille .item small{display:block;margin-top:2px;font-size:13px;line-height:1.4;color:#cfe3d3}
.grille>.btn{display:inline-block;margin-top:16px;font-size:16px;padding:12px 22px}.fixe{display:none}.cards{display:grid;gap:12px}
.shop{margin:32px 0 0;padding:18px;scroll-margin-top:90px;border:1px solid #dfe8e1;border-radius:16px;background:#fff}.shop h2{margin:0 0 4px;font-size:19px}
.shop a{display:flex;justify-content:space-between;gap:10px;padding:10px 0;border-top:1px solid #eef3ef;text-decoration:none;color:#1f2d24;font-size:15px}
.shop a i{display:block;margin-top:2px;font-size:13px;font-style:normal;line-height:1.4;color:#5b6f61}.shop a span:last-child{white-space:nowrap;color:#2e7d32;font-weight:700;text-align:right}.shop a b{display:block;margin-top:4px;padding:3px 9px;border-radius:999px;background:#2e7d32;color:#fff;font-size:12px;font-weight:600}.shop .kit{margin:10px 0 0;font-size:14px}.shop .kit a{display:inline;padding:0;border:0;color:#2e7d32;font-size:inherit;font-weight:600;text-decoration:underline}
.shop a span:first-of-type{flex:1}.shop a.photo{align-items:center}.shop a img{flex:none;width:72px;height:72px;object-fit:contain}.shop .code{margin:6px 0 0;padding:9px 12px;border-radius:10px;background:#fff8e1;font-size:14px;line-height:1.5}
@media(max-width:560px){.shop a.photo{flex-wrap:wrap}.shop a.photo span:last-child{display:flex;flex:1 0 100%;align-items:center;gap:8px}.shop a.photo span:last-child i{flex:1;margin:0;text-align:left;white-space:normal;line-height:1.2}.shop a.photo b{flex:none;margin:0 0 0 auto}}
.shop small{display:block;font-size:12px;color:#5b6f61;margin-top:8px;line-height:1.5}
article img{max-width:100%;height:auto;border-radius:12px;display:block}.hero{margin:0 0 22px}figure{margin:22px 0}
.duo{display:grid;grid-template-columns:1fr 1fr;gap:8px}figcaption{grid-column:1/-1;font-size:13px;color:#5b6f61;margin-top:4px}
.card{display:block;background:#fff;border:1px solid #dfe8e1;border-radius:14px;padding:16px;text-decoration:none;color:#1f2d24}.card b{color:#1a4731;font-size:17px}
.card span{display:block;font-size:14px;color:#5b6f61;margin-top:4px}
footer{border-top:1px solid #dfe8e1;background:#fff;overflow:hidden}footer div{max-width:760px;margin:0 auto;padding:18px 20px;font-size:12px;color:#5b6f61}footer a{display:inline-block;color:#5b6f61;margin-right:12px}footer .contrat{font-weight:700}
@media(max-width:520px){h1{font-size:26px}.bar .btn{padding:8px 12px;font-size:13px}.app{flex-direction:column;gap:8px}article table{display:block;overflow-x:auto}
body{padding-bottom:76px}.fixe{display:block;position:fixed;left:12px;right:12px;bottom:12px;z-index:10;padding:14px;border-radius:14px;font-size:16px;text-align:center;box-shadow:0 6px 20px rgba(0,0,0,.25)}}
@media(max-width:380px){.bar{gap:6px;padding:12px}.logo{gap:6px;font-size:15px}.logo img{width:28px;height:28px}.bar .btn{padding:8px 10px;font-size:12px}}`;

// ── L'app dans les pages Conseils (chantier « l'app sur toutes les pages », décision de Jordan du 28/10/2026) ──
// Arguments du catalogue unique src/lib/argumentsApp.json. Chaque lien vers l'app est balisé : « encart » = thème et
// position (enregistré avec la page_view de l'app, src/lib/mesure.js), et l'inscription est attribuée à la source
// « conseils » et à l'article d'origine dans Pilotage → Activité.
const aujourdhui = new Date().toISOString().slice(0, 10);
export const THEMES = ARGUMENTS.themes.filter(t => !t.fin || t.fin >= aujourdhui);
// Promesse d'hiver (levier d'activation, décision de Jordan du 10/12/2026) : de décembre à février, à l'heure de Paris, le
// bandeau des articles et le bouton fixe proposent le plan de printemps du compte gratuit (thème « printemps » du
// catalogue, tant qu'il est en cours) ; les éléments [data-hiver] s'échangent dans la page
export const PRINTEMPS = THEMES.find(t => t.id === "printemps");
const SCRIPT_HIVER = `<script>(function(){var m=+new Date().toLocaleDateString("fr-CA",{timeZone:"Europe/Paris"}).slice(5,7);if(m===12||m<=2)document.querySelectorAll("[data-hiver]").forEach(function(e){e.hidden=!e.hidden;});})();</script>`;
export const THEME = Object.fromEntries(ARGUMENTS.themes.map(t => [t.id, t]));
export const IDS_APP = new Set(Object.keys(THEME));
export const lien = (cible, encart, campagne) =>
  `${ecranApp(cible)}encart=${encart}&amp;utm_source=conseils&amp;utm_medium=article&amp;utm_campaign=${campagne}`;

// Mesure d'audience des pages Conseils (même logique que l'app, sans cookie ni donnée personnelle) :
// 1. origine du visiteur conservée jusqu'à l'inscription : même clé sessionStorage que useUTMCapture
//    (utm_source, sinon site d'origine ; campagne = utm_campaign, sinon l'article) ;
// 2. page lue comptée dans funnel_events (« conseils_vue », 1 par page et par onglet) avec l'identifiant de visite de l'app
//    (sessionStorage « mg360_visite ») : relie la lecture d'un article à l'entrée dans l'app au cours de la même visite ;
// 3. visite comptée dans site_visits (1 par appareil et par jour, clé partagée avec l'app, comptes
//    connectés et robots exclus), avec le pays et la langue, si l'URL et la clé publique Supabase sont fournies au build ;
//    lecture et visite comptées au premier geste d'une personne sur la page (HUMAIN, même règle que l'app :
//    src/lib/gesteHumain.js ; robots non déclarés exclus, décision de Jordan du 7/12/2026) ;
// 4. clic vers Amazon de l'encadré « Le matériel conseillé » compté dans funnel_events (« amazon_clic », avec l'article
//    et la catégorie du catalogue), et clic vers la boutique LawnMaster (« partenaire_clic », avec l'article, le produit et
//    le choix du cookie d'Awin : scripts/materielArticle.mjs), mêmes exclusions ;
// 5. clic sur un article trouvé par la recherche, un filtre ou le bloc « Préparez le printemps » de la rubrique
//    (« conseils_recherche » : article, filtre et nombre de résultats, jamais le texte tapé), mêmes exclusions.
// Valeurs nettoyées : un saut de ligne en fin de variable Vercel (constaté le 3/11/2026 sur les préversions) casserait les
// scripts des pages
export const SUPABASE_URL  = (process.env.VITE_SUPABASE_URL || "").trim();
export const SUPABASE_ANON = (process.env.VITE_SUPABASE_ANON_KEY || "").trim();
if (!SUPABASE_URL || !SUPABASE_ANON) console.warn("[seo] Supabase non configuré : visites des pages Conseils non comptées");

// Mesure envoyée au premier geste d'une personne sur la page, ou tout de suite si l'onglet en a déjà fait un
// (src/lib/gesteHumain.js : mêmes gestes, même clé de sessionStorage)
export const HUMAIN = `function humain(f){var G=${JSON.stringify(GESTES_HUMAINS)},C="${CLE_HUMAIN}",fait=false;
try{if(sessionStorage.getItem(C)==="1")return f();}catch(e){}
function go(){if(fait)return;fait=true;G.forEach(function(g){removeEventListener(g,go,true);});try{sessionStorage.setItem(C,"1");}catch(e){}f();}
G.forEach(function(g){addEventListener(g,go,{capture:true,passive:true});});}`;

const suivi = (campagne) => `<script>(function(){try{
${sourceVisite}
${lieuVisiteur}
var p=new URLSearchParams(location.search),ref=document.referrer||"",K="mg360_utm_capture",cap=null;try{cap=JSON.parse(sessionStorage.getItem(K));}catch(e){}
if(!cap){cap={source:sourceVisite(${SOURCES},p.get("utm_source"),ref),medium:p.get("utm_medium")||"conseils",campaign:p.get("utm_campaign")||"${campagne}",referer:ref,landingPath:location.pathname+location.search,capturedAt:new Date().toISOString()};sessionStorage.setItem(K,JSON.stringify(cap));}
var U="${SUPABASE_URL}",A="${SUPABASE_ANON}",d=new Date().toLocaleDateString("fr-CA"),V="mg360_visit_"+d;
if(!U||!A||/__client_uat=[1-9]/.test(document.cookie)||navigator.webdriver||${ROBOT_UA}.test(navigator.userAgent))return;
var H={apikey:A,Authorization:"Bearer "+A,"Content-Type":"application/json",Prefer:"return=minimal"},vis=null,L="mg360_conseils_"+location.pathname;
${HUMAIN}
document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a[data-amazon]");if(a)fetch(U+"/rest/v1/funnel_events",{method:"POST",keepalive:true,headers:H,body:JSON.stringify({step:"amazon_clic",meta:{origine:"article",page:"${campagne}",produit:a.getAttribute("data-amazon"),source:String(cap.source).slice(0,40)},path:location.pathname,visite:vis})}).catch(function(){});});
document.addEventListener("boutique",function(e){fetch(U+"/rest/v1/funnel_events",{method:"POST",keepalive:true,headers:H,body:JSON.stringify({step:"partenaire_clic",meta:{boutique:"LawnMaster",origine:"article",page:"${campagne}",produit:e.target.getAttribute("data-boutique"),cookie:e.detail===true,source:String(cap.source).slice(0,40)},path:location.pathname,visite:vis})}).catch(function(){});});
document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("a[data-recherche]");if(a)fetch(U+"/rest/v1/funnel_events",{method:"POST",keepalive:true,headers:H,body:JSON.stringify({step:"conseils_recherche",meta:{page:"${campagne}",article:a.getAttribute("data-slug"),filtre:a.getAttribute("data-recherche"),resultats:Number(a.getAttribute("data-n"))||0,source:String(cap.source).slice(0,40)},path:location.pathname,visite:vis})}).catch(function(){});});
humain(function(){
try{vis=sessionStorage.getItem("mg360_visite");if(!vis){vis=window.crypto&&crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+"-"+Math.random().toString(36).slice(2);sessionStorage.setItem("mg360_visite",vis);}
if(!sessionStorage.getItem(L)){sessionStorage.setItem(L,"1");
fetch(U+"/rest/v1/funnel_events",{method:"POST",headers:H,body:JSON.stringify({step:"conseils_vue",meta:{page:"${campagne}",source:String(cap.source).slice(0,40)},path:location.pathname,visite:vis})}).catch(function(){});}}catch(e){}
if(localStorage.getItem(V))return;
localStorage.setItem(V,"1");
var ua=navigator.userAgent||"",lieu=lieuVisiteur({fuseaux:${JSON.stringify(fuseaux)}}),ios=/iPhone|iPad|iPod/i.test(ua)||(/Macintosh/i.test(ua)&&navigator.maxTouchPoints>1);
fetch(U+"/rest/v1/site_visits",{method:"POST",headers:H,
body:JSON.stringify({path:location.pathname,os:ios?"ios":/Android/i.test(ua)?"android":"ordinateur",installed:matchMedia("(display-mode: standalone)").matches,pays:lieu.pays,langue:lieu.langue,source:String(cap.source).slice(0,40),campaign:cap.campaign?String(cap.campaign).slice(0,80):null})}).catch(function(){});
});
}catch(e){}})();</script>`;

export const SAISONS = { automne: aTraduire("🍂 Automne"), hiver: aTraduire("❄️ Hiver"), printemps: aTraduire("🌱 Printemps"), ete: aTraduire("☀️ Été") };
export const nomSaison = (cle) => t(SAISONS[cle] || "");
const dateLongue = (d) => new Date(d).toLocaleDateString(langueSite().locale, { day: "numeric", month: "long", year: "numeric" });

// Thèmes de la rubrique (src/lib/themesConseils.json) : puces et étiquettes de la page /conseils, en-tête et « À lire aussi »
// des articles. Un article prend chaque thème dont le motif est dans son adresse (au moins un, vérifié par seo-build.mjs).
export const RUBRIQUE = JSON.parse(readFileSync(new URL("../src/lib/themesConseils.json", import.meta.url), "utf8"));
export const themesRubrique = (slug) => RUBRIQUE.themes.filter(t => new RegExp(t.motif).test(slug));
// Images d'un article, photo de son sujet et de sa saison : vignette 480 × 300 (public/images/conseils/vignettes) et photo
// d'en-tête 1200 × 750 (public/images/conseils/bandeaux)
export const aImage = (dossier, slug) => existsSync(new URL(`../public/images/conseils/${dossier}/${slug}.webp`, import.meta.url));
// Étiquette d'une carte d'article (thème principal, puis la saison s'il n'en est pas une) et icône de son thème
export const etiquette = (ids, saison) => { const theme = RUBRIQUE.themes.find(r => r.id === ids[0]);
  return theme ? `${theme.icone} ${esc(t(theme.label))}${theme.id === saison ? "" : ` · ${nomSaison(saison)}`}` : nomSaison(saison); };
export const iconeTheme = (ids) => RUBRIQUE.themes.find(r => r.id === ids[0])?.icone || "🌱";

// Styles communs à la page de la rubrique (scripts/rubriqueConseils.mjs) et aux articles (demande de Jordan du 12/12/2026 :
// des articles au style de la page Conseils) : en-tête collant avec la loupe, en-tête photo, cartes d'articles
export const CSS_MAGAZINE = `
.hub,.lecture{overflow-x:clip}.hub .bar,.hub footer div,.lecture .bar,.lecture footer div{max-width:1120px}
.hub header,.lecture header{position:sticky;top:0;z-index:30;box-shadow:0 2px 12px rgba(0,0,0,.18)}
@media(max-width:480px){.loupe-on .logo{gap:0;font-size:0}.loupe-on .logo sup{display:none}}
.loupe{margin-left:auto;display:flex;align-items:center;justify-content:center;width:42px;height:40px;border-radius:12px;background:rgba(255,255,255,.14);text-decoration:none;font-size:18px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.ent{position:relative;background:#123524;color:#fff}
.ent .fond{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.6}
.ent::after{content:"";position:absolute;inset:0;background:linear-gradient(100deg,rgba(15,46,31,.95) 0%,rgba(15,46,31,.8) 45%,rgba(15,46,31,.35) 100%)}
.ent .in{position:relative;z-index:2;max-width:1120px;margin:0 auto;padding:40px 20px 34px}
.ent .sur{display:inline-block;margin:0 0 12px;padding:5px 12px;border-radius:999px;background:rgba(255,255,255,.14);font-size:13px;font-weight:700;color:#e8f5e9}
.ent h1{margin:0 0 10px;font-size:48px;line-height:1.05;color:#fff;letter-spacing:-.01em}
.ent .chapo{max-width:600px;margin:0 0 22px;font-size:18px;line-height:1.5;color:#e3f1e6}
.fiche{display:flex;flex-direction:column;overflow:hidden;border-radius:18px;background:#fff;border:1px solid #dfe8e1;color:#1f2d24;text-decoration:none;transition:transform .15s,box-shadow .15s}
.fiche:hover{transform:translateY(-3px);box-shadow:0 10px 24px rgba(26,71,49,.12)}
.fiche img,.vignette{display:block;width:100%;height:auto;aspect-ratio:8/5;object-fit:cover;background:#dfe8e1}
.vignette{display:flex;align-items:center;justify-content:center;font-size:40px;background:linear-gradient(135deg,#e8f5e9,#c8e6c9)}
.fiche .c{display:block;padding:14px 16px 16px}.et{display:block;font-size:12px;font-weight:800;letter-spacing:.03em;color:#2e7d32}
.fiche b{display:block;margin:4px 0;font-size:16px;line-height:1.3;color:#1a4731}
.fiche .d{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;font-size:14px;line-height:1.45;color:#5b6f61}
@media(max-width:640px){.ent .in{padding:26px 16px 22px}.ent h1{font-size:34px}.ent .chapo{font-size:16px;padding-right:0}
.fiche{flex-direction:row}.fiche img,.fiche .vignette{width:108px;min-width:108px;aspect-ratio:auto;height:auto;font-size:30px}
.fiche .c{padding:10px 12px}.fiche .d{-webkit-line-clamp:2;font-size:13px}}`;

// Image de partage : photo de l'article (1200 × 800) si elle existe, sinon l'image générale du site
const IMAGE_SITE = { src: "/og-image.jpg", largeur: 1200, hauteur: 630 };

// Bouton Google Play montré seulement dans le navigateur d'un téléphone Android (pas dans l'app installée)
const SCRIPT_PLAY = `<script>(function(){var u=navigator.userAgent||"";if(/Android/i.test(u)&&!matchMedia("(display-mode: standalone)").matches&&(document.referrer||"").indexOf("android-app://${PAQUET_ANDROID}")!==0)document.querySelectorAll(".play").forEach(function(e){e.hidden=false;});})();</script>`;

// style : CSS propre à la page. bouton ([lien, texte]) : page qui a son propre formulaire (« Devenir partenaire », « Trouver un
// pro ») : son bouton remplace celui du diagnostic dans l'en-tête, sans loupe de la rubrique ni bouton fixe de l'app
// noindex : page hors des moteurs de recherche (sans canonique) et de la mesure de Vercel (page /email : son adresse porte le
// jeton de l'abonné) ; sobre : sans bouton de l'app ni mesure d'audience de l'app (site_visits, conseils_vue) : pages des
// professionnels, de la presse, et celles ouvertes par le jeton d'un email
// hub : page de la rubrique, plus large, avec la loupe de la recherche dans l'en-tête et son en-tête pleine largeur (avant)
// au-dessus du contenu (scripts/rubriqueConseils.mjs) ; lecture : article, au même style (loupe vers la recherche de la
// rubrique, barre de progression de la lecture sous l'en-tête) ; installable : page « Télécharger l'app », que l'iPhone ajoute
// à l'écran d'accueil comme l'app (manifeste et icône), sans le bouton fixe de l'app
// versions : adresse de la page dans chaque langue publiée ({ fr: "/conseils/…", en: "/en/guides/…" }), annoncée aux moteurs de
// recherche (hreflang ; l'anglais pour les autres langues) et proposée au lecteur en bas de page
export function page({ title, description, path, ogType, jsonLd, body, campagne, image = IMAGE_SITE, style = "", bouton = null, noindex = false, sobre = false, hub = false, lecture = false, installable = false, avant = "", versions = {} }) {
  const { code, locale, site, guides, calendrier } = langueSite();
  const url = site + path;
  const langues = LANGUES_SITE.filter(l => versions[l.code]);
  return `<!DOCTYPE html>
<html lang="${code}">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}" />
${noindex ? `<meta name="robots" content="noindex" />` : `<meta name="robots" content="index, follow, max-image-preview:large" />
<link rel="canonical" href="${url}" />`}${langues.length < 2 ? "" : langues.map(l => `
<link rel="alternate" hreflang="${l.code}" href="${l.site}${versions[l.code]}" />${l.code === "en" ? `
<link rel="alternate" hreflang="x-default" href="${l.site}${versions[l.code]}" />` : ""}`).join("")}
<link rel="icon" href="/favicon.ico" sizes="48x48" />
<link rel="icon" type="image/png" sizes="192x192" href="/icon-192x192.png" />${installable ? `
<link rel="manifest" href="/manifest.json" />
<link rel="apple-touch-icon" href="/icon-192.png" />
<meta name="apple-mobile-web-app-capable" content="yes" />
<meta name="apple-mobile-web-app-title" content="Mongazon360" />` : ""}
<meta property="og:type" content="${ogType}" />
<meta property="og:url" content="${url}" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(description)}" />
<meta property="og:image" content="${site}${image.src}" />
<meta property="og:image:width" content="${image.largeur}" />
<meta property="og:image:height" content="${image.hauteur}" />
<meta property="og:locale" content="${locale.replace("-", "_")}" />
<meta property="og:site_name" content="Mongazon360®" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${esc(title)}" />
<meta name="twitter:description" content="${esc(description)}" />
<meta name="twitter:image" content="${site}${image.src}" />
<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>
<style>${CSS}${style}</style>${noindex ? "" : `
<script defer src="/_vercel/insights/script.js"></script>`}
</head>
<body${hub ? ' class="hub"' : lecture ? ` class="lecture${bouton ? "" : " loupe-on"}"` : ""}>
<header><div class="bar"><a class="logo" href="${enFrancais() ? "/" : guides}"><img src="/icon-192.png" alt="" />Mongazon360<sup>®</sup></a>${hub
  ? `<a class="loupe" href="#recherche" aria-label="${t("Rechercher un conseil")}" hidden>🔍</a>` : lecture && !bouton
  ? `<a class="loupe" href="${guides}#recherche" aria-label="${t("Rechercher un conseil")}">🔍</a>` : ""}${bouton
  ? `<a class="btn" href="${bouton[0]}">${bouton[1]}</a>` : sobre ? "" : avecApp() ? `<a class="btn" href="${lien("/essai", "diagnostic-entete", campagne)}">${t("Diagnostic gratuit")}</a>`
  : path === calendrier ? "" : `<a class="btn" href="${calendrier}">${t("Calendrier")}</a>`}</div>${lecture
  ? `<div class="avance" aria-hidden="true"><i></i></div>` : ""}</header>
${avant}<main>${body}</main>
${sobre ? "" : `${installable || bouton || !avecApp() ? "" : `<a class="btn fixe" data-hiver href="${lien("/", "app-bouton", campagne)}">📱 ${t("Ouvrir l'app gratuite")}</a>${PRINTEMPS
  ? `<a class="btn fixe" data-hiver hidden href="${lien(PRINTEMPS.cible, "printemps-bouton", campagne)}">${PRINTEMPS.icone} ${esc(t(PRINTEMPS.bouton))}</a>${SCRIPT_HIVER}` : ""}`}
${(avant + body).includes('class="btn play"') ? SCRIPT_PLAY : ""}${suivi(campagne)}`}
<footer><div>${enFrancais() ? `<a href="/conseils">Conseils gazon</a><a href="/calendrier-pelouse">Calendrier de ma pelouse</a><a href="/telecharger">Télécharger l'app</a>${DEMANDES_OUVERTES ? `<a href="/trouver-un-pro">Trouver un paysagiste</a>` : ""}<a href="/a-propos">Qui sommes-nous</a><a href="/presse">Presse</a><a href="/partenaires">Paysagistes, jardiniers : devenez partenaire</a>${liensLegaux()}<br />Suivez-nous : ${RESEAUX.map(r => `<a href="${esc(r.url)}" rel="me noopener" target="_blank">${r.nom}</a>`).join("")}` : piedTraduit(campagne)}${langues.length < 2 ? "" : `<br />${langues.filter(l => l.code !== code).map(l =>
  `<a href="${adresse(l, versions[l.code])}" hreflang="${l.code}" lang="${l.code}">${l.nom}</a>`).join("")}`}<br />© ${new Date().getFullYear()} Mongazon360® — ${t("marque déposée et enregistrée à l'EUIPO")}</div></footer>
</body>
</html>
`;
}

// Page « introuvable » des adresses en anglais et en allemand (dist/404.html, servie par Vercel ; l'app répond aux autres) : une phrase
// par langue publiée
export function introuvablePage(langues) {
  const bloc = (l) => { const guides = adresse(l, l.guides);
    return enLangue(l.code, () => `<section lang="${l.code}"><h2>${typo(t("Cette page n'existe pas, ou n'existe plus."))}</h2><p><a class="btn" href="${guides}">${t("Tous les guides")}</a></p></section>`); };
  const titre = t("Page introuvable");
  return page({ title: `${titre} — Mongazon360®`, description: titre, path: "/404", ogType: "website", campagne: "introuvable", noindex: true, sobre: true,
    jsonLd: { "@context": "https://schema.org", "@type": "WebPage", name: titre }, body: `<article><h1>${titre}</h1>${langues.map(bloc).join("")}</article>` });
}

// Écran de l'app dans la langue de la page
const ecranLangue = (chemin) => enFrancais() ? chemin : `${adresse(LANGUES_SITE[0], chemin)}?langue=${langueSite().code}`;

// En bas de toutes les pages : textes légaux (dans une autre langue, pages écrites par scripts/legalStatique.mjs), puis résiliation et
// rétractation sans connexion (écrans de l'app), là où un contrat peut être conclu
const liensLegaux = () => { const { mentions, confidentialite, cookies } = langueSite().legal;
  return [[mentions, t("Mentions légales")], [confidentialite, t("Confidentialité")], [cookies, t("Cookies")]].map(([chemin, nom]) => `<a href="${chemin}">${nom}</a>`).join("")
    + (avecApp() ? "<br />" + [["/resilier", t("Résilier mon contrat")], ["/renoncer", t("Renoncer au contrat ici")]].map(([chemin, nom]) => `<a class="contrat" href="${ecranLangue(chemin)}">${nom}</a>`).join("") : ""); };

// Pied de page dans une autre langue : guides, calendrier, app
const piedTraduit = (campagne) => `<a href="${langueSite().guides}">${t("Conseils gazon")}</a><a href="${langueSite().calendrier}">${t("Calendrier de ma pelouse")}</a>${avecApp() ? `<a href="${lien("/", "app-pied", campagne)}">${t("Ouvrir l'app")}</a>` : ""}${liensLegaux()}`;

export const encart = (theme, position, campagne, fin = false) => `<aside class="app${fin ? " fin" : ""}"><span class="ico" aria-hidden="true">${theme.icone}</span><div>
<strong>${typo(esc(t(theme.titre)))}</strong><p>${typo(esc(t(theme.texte)))}</p><a class="btn" href="${lien(theme.cible, `${theme.id}-${position}`, campagne)}">${esc(t(theme.bouton))}</a></div></aside>`;

// Articles sur la première tonte et le semis : de novembre à avril, « Les dates de votre commune » prend la place du premier encart
// et ouvre la page « Le calendrier de ma pelouse », où l'alerte par email est proposée (scripts/alerteTonte.mjs), une fois celle-ci
// ouverte. Pas en anglais, dont la page n'a qu'une zone, sans recherche.
export const ARTICLES_DATES = ["premiere-tonte-printemps", "preparer-pelouse-printemps", "semer-gazon-printemps", "regarnir-pelouse-printemps", "quand-semer-gazon", "quand-tondre-pelouse",
  "calendrier-entretien-pelouse", "pelouse-en-janvier", "pelouse-en-fevrier", "pelouse-en-mars", "pelouse-en-avril", "engrais-gazon-printemps", "scarifier-pelouse"];
const avecDates = (slug) => ouverture.ouvert("alerteTonte") && avecApp() && langueSite().code !== "en" && ARTICLES_DATES.includes(slug);
// Langue où l'app n'est pas encore ouverte : le calendrier est le seul encart, en haut de ces articles, en bas des autres, et dans la
// colonne de l'ordinateur
const versCalendrier = (balise) => `<${balise}>${t("Le calendrier de ma pelouse")}</${balise}><p>${typo(t("Première tonte, semis, engrais, scarification : les dates de votre commune."))}</p><a class="btn" href="${langueSite().calendrier}">${t("Voir mes dates")}</a>`;
const encartCalendrier = (fin) => `<aside class="app${fin ? " fin" : ""}"><span class="ico" aria-hidden="true">📅</span><div>${versCalendrier("strong")}</div></aside>`;
const datesCommune = () => `<aside class="app dates-commune" hidden><span class="ico" aria-hidden="true">📅</span><div><strong>${t("Les dates de votre commune")}</strong>
<p>${typo(t("Première tonte, semis, engrais : tapez votre commune ou votre code postal. Vous pourrez aussi demander à être prévenu par email, au bon moment."))}</p>
<form><input type="search" placeholder="${t("Orléans, 45000…")}" aria-label="${t("Votre commune ou votre code postal")}" required minlength="2" maxlength="80" autocomplete="off" enterkeyhint="search" /><button class="btn" type="submit">${t("Voir mes dates")}</button></form></div></aside>`;
const CSS_DATES = `
.dates-commune>div{flex:1}.dates-commune form{display:flex;flex-wrap:wrap;gap:8px}.dates-commune input{flex:1 1 190px;min-width:0;padding:10px 12px;border:1px solid #b9d3bd;border-radius:10px;background:#fff;font:inherit;font-size:16px;color:#1f2d24}.dates-commune .btn{border:0;font:inherit;font-size:15px;font-weight:700;cursor:pointer}`;
const scriptDates = () => `<script>(function(){var e=document.currentScript.previousElementSibling,b=e.previousElementSibling,m=+new Date().toLocaleDateString("fr-CA",{timeZone:"Europe/Paris"}).slice(5,7);
if(m>4&&m<11)return;b.hidden=false;e.hidden=true;b.querySelector("form").addEventListener("submit",function(ev){ev.preventDefault();var v=b.querySelector("input").value.trim();if(v.length>1)location.href=${JSON.stringify(langueSite().calendrier)}+"#commune="+encodeURIComponent(v);});})();</script>`;

// Bandeau sous le titre d'un article, sans cacher le texte (version validée par Jordan le 31/10/2026) ; de décembre à février,
// la promesse d'hiver du plan de printemps (PRINTEMPS, ci-dessus)
const bandeau = (campagne) => {
  if (!avecApp()) return "";
  const promesse = PRINTEMPS && t(PRINTEMPS.texte), suite = promesse && (enFrancais() ? promesse.charAt(0).toLowerCase() + promesse.slice(1) : promesse);
  return `<div class="bandeau"><p data-hiver>📱 ${t("<b>Dans l'app, ces conseils deviennent votre plan</b> : quoi faire chez vous cette semaine, selon la météo de votre commune.")}</p>${PRINTEMPS ? `<p data-hiver hidden>${PRINTEMPS.icone} <b>${typo(esc(t(PRINTEMPS.titre)))}</b>${enFrancais() ? " : " : ". "}${typo(esc(suite))}</p>` : ""}<div><a class="btn" data-hiver href="${lien("/", "app-bandeau", campagne)}">${t("Ouvrir l'app")}</a>${PRINTEMPS ? `<a class="btn" data-hiver hidden href="${lien(PRINTEMPS.cible, "printemps-bandeau", campagne)}">${esc(t(PRINTEMPS.bouton))}</a>` : ""}${enFrancais() ? `<a class="btn play" hidden href="${LIEN_PLAY}&amp;referrer=utm_source%3Dconseils%26utm_medium%3Dbandeau%26utm_campaign%3D${campagne}">Télécharger sur Google Play</a>` : ""}</div></div>`;
};

// Grille « Ce que fait l'app » : rubrique Conseils et Qui sommes-nous
const grille = (campagne) => `<section class="grille"><h2>Ce que fait l'app Mongazon360</h2><div>${THEMES.map(t =>
  `<a class="item" href="${lien(t.cible, `${t.id}-grille`, campagne)}"><span aria-hidden="true">${t.icone}</span><b>${esc(t.court)}</b><small>${esc(t.ligne)}</small></a>`).join("")}</div>
<a class="btn" href="${lien("/", "app-grille", campagne)}">Ouvrir l'app gratuite</a></section>`;

// 3 thèmes par article : ceux de l'en-tête « app », puis 2 au plus trouvés par mots-clés (le sujet, adresse et titre,
// compte triple), puis une rotation propre à l'article pour varier les arguments sur l'ensemble du site
// Article traduit : thèmes de l'article français
export const sansAccent = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss").toLowerCase();
export function themesArticle(article) {
  const a = article.original || article;
  const choisis = (a.app || "").split(",").map(x => THEMES.find(t => t.id === x.trim())).filter(Boolean);
  const sujet = sansAccent(`${a.slug} ${a.title}`), resume = sansAccent(a.description);
  const score = (t) => t.motsCles.reduce((n, m) => n + (sujet.includes(sansAccent(m)) ? 3 : resume.includes(sansAccent(m)) ? 1 : 0), 0);
  const trouves = THEMES.filter(t => !choisis.includes(t) && score(t) > 0).sort((x, y) => score(y) - score(x));
  choisis.push(...trouves.slice(0, Math.max(0, 2 - choisis.length)));
  const reste = THEMES.filter(t => !choisis.includes(t));
  let h = [...a.slug].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
  while (choisis.length < 3 && reste.length) { choisis.push(reste.splice(h % reste.length, 1)[0]); h = Math.floor(h / 7); }
  return choisis.slice(0, 3);
}

// Ancre de chaque intertitre d'un article (h2, h3 : « Peut-on marcher sur une pelouse gelée ? » → #peut-on-marcher-sur-une-
// pelouse-gelee) : la recherche de la rubrique ouvre l'article à la question qui répond
const ancre = (titre) => sansAccent(titre).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70).replace(/-+$/, "");
export function ancres(html) {
  const vus = new Map();
  return html.replace(/<h([23])>([\s\S]*?)<\/h\1>/g, (balise, n, contenu) => {
    let id = ancre(contenu.replace(/<[^>]+>/g, "").replace(/&[a-z]+;|&#\d+;/g, " "));
    if (!id) return balise;
    const k = vus.get(id) || 0;
    vus.set(id, k + 1);
    if (k) id += `-${k + 1}`;
    return `<h${n} id="${id}">${contenu}</h${n}>`;
  });
}

// Places des encarts dans un article (pages web et lecture dans l'app) : après le bloc « En bref », puis avant
// l'intertitre du milieu s'il y a au moins 2 intertitres ; le 3e encart suit l'article
export function decouper(html) {
  const bref = html.search(new RegExp(`<blockquote>\\s*<p><strong>${ARTICLES[langueSite().code].bref}</strong>`));
  const apresBref = bref >= 0 ? html.indexOf("</blockquote>", bref) + "</blockquote>".length : html.indexOf("</p>") + 4;
  const h2 = [...html.matchAll(/<h2[ >]/g)].map(m => m.index).filter(i => i > apresBref);
  const centre = h2.length >= 2 ? h2[Math.floor(h2.length / 2)] : -1;
  return centre > 0 ? [html.slice(0, apresBref), html.slice(apresBref, centre), html.slice(centre)]
    : [html.slice(0, apresBref), html.slice(apresBref)];
}

// apresBref : bloc placé juste après « En bref », avant le 1er encart (choix du robot, sommaire de l'article sur téléphone)
function avecEncarts(article, [haut, milieu], apresBref) {
  const [debut, suite, fin] = decouper(article.html), campagne = article.slug, slug = cle(article);
  if (!avecApp()) return debut + apresBref + (ARTICLES_DATES.includes(slug) ? encartCalendrier() : "") + suite + (fin || "");
  const premier = avecDates(slug) ? datesCommune() + encart(haut, "haut", campagne) + scriptDates() : encart(haut, "haut", campagne);
  return debut + apresBref + premier + suite + (fin === undefined ? "" : encart(milieu, "milieu", campagne) + fin);
}

// Mise en forme des articles au style de la rubrique : « En bref » en carte, tableaux dans un cadre qui défile sur téléphone,
// questions fréquentes en cartes (texte inchangé : les données structurées FAQPage reprennent le même texte)
function enCartes(html) {
  const { bref, faq } = ARTICLES[langueSite().code];
  return html.replace(new RegExp(`<blockquote>(\\s*<p><strong>${bref}</strong>)`), '<blockquote class="bref">$1')
    .replace(/<table>/g, '<div class="tableau"><table>').replace(/<\/table>/g, "</table></div>")
    .replace(new RegExp(`(<h2 id="${ancre(faq)}[^"]*">[\\s\\S]*?</h2>)([\\s\\S]*?)(?=<h2[ >]|$)`), (_, titre, suite) => `${titre}<div class="faq">${suite
      .split(/(?=<h3[ >])/).map(b => b.trim()).filter(Boolean).map(b => b.startsWith("<h3") ? `<div class="qr">${b}</div>` : b).join("")}</div>`);
}

// Questions fréquentes d'un article (« ### question » puis sa réponse, dans la section « ## Questions fréquentes »), en
// texte brut pour les données structurées FAQPage, lues par Google, Bing et les assistants IA (décision de Jordan du
// 8/12/2026) ; le texte affiché reste celui de la page.
export function faqArticle(md) {
  const section = String(md).split(new RegExp(`^## ${ARTICLES[langueSite().code].faq}.*$`, "m"))[1];
  if (!section) return [];
  const brut = (t) => t.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/\*\*|__|`/g, "").replace(/^\s*[-*]\s+/gm, "")
    .replace(/\s+/g, " ").trim();
  return section.split(/^## /m)[0].split(/^### /m).slice(1).map(bloc => {
    const [question, ...reponse] = bloc.split("\n");
    return { question: brut(question), reponse: brut(reponse.join("\n")) };
  }).filter(q => q.question && q.reponse);
}

// ── Article (gabarit refait le 12/12/2026, demande de Jordan : des articles au style de la page Conseils) ──────────────
// En-tête photo (photo d'en-tête du sujet et de la saison, fil d'Ariane, saison et thèmes cliquables vers la rubrique
// filtrée, titre, résumé, date et temps de lecture, bandeau de l'app), puis le texte et, sur ordinateur, une colonne
// collante : sommaire (intertitres de l'article, partie en cours surlignée) et l'app ; sur téléphone, le sommaire suit
// « En bref ». Encarts, encadrés et mesures inchangés (mêmes places, mêmes liens balisés).
export const CSS_LECTURE = `
.lecture main{max-width:1120px;padding:30px 20px 48px}
.avance{height:3px;background:rgba(255,255,255,.1)}.avance i{display:block;width:100%;height:100%;background:#a5d6a7;transform:scaleX(0);transform-origin:0 50%}
.lec .in{padding:28px 20px 32px}.lec .crumb{margin:0 0 14px;font-size:13px;color:#cfe3d3}.lec .crumb a{color:#cfe3d3}
.puces-art{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px}
.puces-art a{padding:5px 12px;border-radius:999px;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.2);font-size:13px;font-weight:700;color:#fff;text-decoration:none}
.puces-art a:hover{background:rgba(255,255,255,.24)}
.lec h1{max-width:820px;font-size:44px;line-height:1.1}.lec .chapo{max-width:700px}
.lec .meta{margin:0 0 20px;font-size:14px;color:#cfe3d3}.lec .meta a{color:#a5d6a7}
.lec .bandeau{max-width:700px;margin:0;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.22);color:#e8f5e9}
.lec .bandeau p{color:#e8f5e9}.lec .bandeau .play{background:#fff;color:#1a4731;border-color:#fff}
.colonnes{display:grid;grid-template-columns:minmax(0,720px) 270px;gap:56px;justify-content:center;align-items:start}
.cote{position:sticky;top:88px;display:grid;gap:14px}.cote .sommaire{max-height:calc(100vh - 340px);overflow-y:auto;overscroll-behavior:contain}
.sommaire{padding:16px;border-radius:18px;background:#fff;border:1px solid #dfe8e1}
.sommaire>p,.sommaire summary{margin:0 0 8px;font-size:12px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#2e7d32}
.sommaire ol{margin:0;padding:0;list-style:none;counter-reset:partie}.sommaire li{counter-increment:partie}
.sommaire a{display:flex;gap:10px;padding:7px 8px;border-radius:10px;color:#1f2d24;text-decoration:none;font-size:14px;line-height:1.4}
.sommaire a::before{content:counter(partie);flex:none;display:flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:7px;background:#eef3ef;color:#3b4d41;font-size:12px;font-weight:800}
.sommaire a:hover,.sommaire a[aria-current=true]{background:#e8f5e9;color:#1a4731;font-weight:700}.sommaire a[aria-current=true]::before{background:#43a047;color:#fff}
.sommaire-tel{display:none;margin:22px 0}.sommaire-tel summary{margin:0;cursor:pointer;list-style:none;display:flex;justify-content:space-between;align-items:center}
.sommaire-tel summary::-webkit-details-marker{display:none}.sommaire-tel summary::after{content:"▾";font-size:16px}.sommaire-tel[open] summary{margin-bottom:8px}.sommaire-tel[open] summary::after{content:"▴"}
.appcote{padding:18px;border-radius:18px;background:linear-gradient(135deg,#1a4731 0%,#0f2e1f 100%);color:#e8f5e9}
.appcote span{font-size:26px}.appcote b{display:block;margin:6px 0 4px;font-size:17px;line-height:1.3;color:#fff}.appcote p{margin:0 0 14px;font-size:14px;line-height:1.45;color:#cfe3d3}
.appcote .btn{display:block;text-align:center}
.lecture article p,.lecture article li{font-size:17.5px;line-height:1.75}
.lecture article h2{margin:46px 0 12px;font-size:27px;scroll-margin-top:90px}
.lecture article h2::before{content:"";display:block;width:44px;height:4px;margin-bottom:14px;border-radius:4px;background:#43a047}
.lecture article h3{scroll-margin-top:90px}
.lecture blockquote{border-radius:14px}
blockquote.bref{margin:26px 0;padding:20px 22px 14px;border:1px solid #cfe3d3;border-radius:20px;background:#fff;box-shadow:0 10px 28px rgba(26,71,49,.08)}
blockquote.bref>p:first-child{margin:0}blockquote.bref>p:first-child strong{display:inline-block;padding:4px 12px;border-radius:999px;background:#1a4731;color:#fff;font-size:12px;letter-spacing:.06em;text-transform:uppercase}
blockquote.bref ul{margin:12px 0 0;padding:0;list-style:none}blockquote.bref li{position:relative;margin:9px 0;padding-left:32px;font-size:16.5px;line-height:1.6}
blockquote.bref li::before{content:"✓";position:absolute;left:0;top:2px;display:flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:50%;background:#e8f5e9;color:#2e7d32;font-size:13px;font-weight:800}
.tableau{margin:20px 0;overflow-x:auto;border:1px solid #dfe8e1;border-radius:16px;background:#fff;box-shadow:0 6px 18px rgba(26,71,49,.06)}
.lecture .tableau table{display:table;margin:0;border:none}.lecture .tableau th{background:#1a4731;color:#fff;border:none}
.lecture .tableau td{border:none;border-top:1px solid #eef3ef}.lecture .tableau tr:nth-child(even) td{background:#f8fbf8}
@media(max-width:620px){.lecture .tableau table{font-size:14px;line-height:1.45}.lecture .tableau th,.lecture .tableau td{padding:8px 6px;hyphens:auto;hyphenate-limit-chars:8 3 3}
.lecture .tableau th:first-child,.lecture .tableau td:first-child{padding-left:10px}}
.faq{display:grid;gap:12px;margin:16px 0}.qr{padding:16px 18px;border:1px solid #dfe8e1;border-radius:16px;background:#fff}
.lecture .qr h3{display:flex;gap:10px;margin:0 0 6px;font-size:17px;line-height:1.4}
.qr h3::before{content:"?";flex:none;display:flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:8px;background:#e8f5e9;color:#2e7d32;font-size:15px;font-weight:800}
.lecture .qr p,.lecture .qr li{font-size:16px}.qr p:last-child{margin-bottom:0}
.lecture .app{gap:16px;padding:20px;border:1px solid #dfe8e1;border-radius:20px;box-shadow:0 8px 24px rgba(26,71,49,.07)}
.lecture .app .ico{flex:none;display:flex;align-items:center;justify-content:center;width:52px;height:52px;border-radius:14px;background:#e8f5e9;font-size:26px}
.lecture .app.fin{border:none;background:linear-gradient(135deg,#1a4731 0%,#0f2e1f 100%)}.lecture .app.fin .ico{background:rgba(255,255,255,.1)}
.lecture .shop,.lecture .email,.lecture .pro{border-radius:20px}
.lies{margin:44px 0 0}.lies h2{margin:0 0 14px;font-size:24px}.cartes-lies{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}
.cartes-lies .fiche b{font-size:15px}
@media(max-width:999px){.colonnes{grid-template-columns:minmax(0,720px)}.cote{display:none}.sommaire-tel{display:block}}
@media(max-width:640px){.lecture main{padding:22px 16px 40px}
.lec .fond{height:240px;opacity:1}.lec::after{background:linear-gradient(180deg,rgba(18,53,36,.05) 0,rgba(18,53,36,.35) 120px,#123524 240px)}
.lec .in{padding:158px 16px 24px}.lec h1{font-size:30px}.lec .meta{font-size:13px}
.lecture article h2{font-size:23px}.lecture article p,.lecture article li{font-size:17px}
.cartes-lies{grid-template-columns:1fr;gap:10px}.lecture .app .ico{width:44px;height:44px;font-size:22px}}`;

// Barre de progression de la lecture et partie en cours dans le sommaire (sans JavaScript : sommaire simple, sans barre)
export const SCRIPT_LECTURE = `<script>(function(){var art=document.querySelector("article"),barre=document.querySelector(".avance i");if(!art||!barre)return;
var liens={};[].forEach.call(document.querySelectorAll(".cote .sommaire a"),function(a){liens[a.getAttribute("href").slice(1)]=a;});
var titres=[].filter.call(art.querySelectorAll("h2[id]"),function(h){return liens[h.id];}),attente=false;
function maj(){attente=false;var r=art.getBoundingClientRect(),reste=r.height-innerHeight;barre.style.transform="scaleX("+(reste>0?Math.min(1,Math.max(0,-r.top/reste)):1)+")";
var c=null;for(var i=0;i<titres.length;i++){if(titres[i].getBoundingClientRect().top<140)c=titres[i].id;else break;}
for(var k in liens)liens[k].setAttribute("aria-current",String(k===c));}
function demande(){if(!attente){attente=true;requestAnimationFrame(maj);}}
addEventListener("scroll",demande,{passive:true});addEventListener("resize",demande);maj();})();</script>`;

// Photo d'article (en-tête « image » et « image_alt ») : public/images/conseils, 1200 × 800 px, sans métadonnées
// Article traduit : « original » = l'article français, dont il garde les thèmes, les images (à son nom) et les encarts ; sans
// ce qui n'existe qu'en France ou en français (« Besoin d'un pro ? », matériel, email du vendredi, page de l'équipe).
// versions : adresse de l'article dans chaque langue publiée
const cle = (a) => a.original?.slug || a.slug;
// Partie d'un article sur l'app (« ## Avec Mongazon360 »), retirée d'une langue où l'app n'est pas ouverte
const sansPartieApp = (html) => html.split(/(?=<h2[ >])/).filter(p => !/^<h2[ >]/.test(p) || !/mongazon360/i.test(p.slice(0, p.indexOf("</h2>")))).join("");
export function articlePage(a, autres, versions) {
  if (!avecApp()) a = { ...a, html: sansPartieApp(a.html) };
  const { code, site, guides } = langueSite();
  const path = `${guides}/${a.slug}`;
  const image = a.image ? { src: a.image, largeur: 1200, hauteur: 800 } : IMAGE_SITE;
  const jsonLd = { "@context": "https://schema.org", "@graph": [
    { "@type": "Article", headline: a.title, description: a.description, image: `${site}${image.src}`,
      datePublished: a.date, dateModified: a.maj || a.date, inLanguage: code,
      author: { "@type": "Organization", name: "Mongazon360", url: `${SITE}/a-propos` },
      publisher: { "@type": "Organization", name: "Mongazon360", logo: { "@type": "ImageObject", url: `${SITE}/icon-512x512.png` } },
      mainEntityOfPage: `${site}${path}` },
    { "@type": "BreadcrumbList", itemListElement: [
      ...(enFrancais() ? [{ name: "Accueil", item: `${SITE}/` }] : []), { name: t("Conseils gazon"), item: `${site}${guides}` },
      { name: a.title, item: `${site}${path}` } ].map((x, i) => ({ "@type": "ListItem", position: i + 1, ...x })) },
    ...(a.faq?.length ? [{ "@type": "FAQPage", mainEntity: a.faq.map(q => ({ "@type": "Question", name: q.question,
      acceptedAnswer: { "@type": "Answer", text: q.reponse } })) }] : []) ] };
  const themes = themesArticle(a);
  const rubriques = themesRubrique(cle(a));
  // Sommaire : les intertitres de l'article, sans la partie sur l'app
  const parties = [...a.html.matchAll(/<h2 id="([^"]+)">([\s\S]*?)<\/h2>/g)].filter(m => !/mongazon360/i.test(m[2]));
  const liste = `<ol>${parties.map(m => `<li><a href="#${m[1]}">${m[2]}</a></li>`).join("")}</ol>`;
  const sommaire = parties.length < 3 ? "" : `<nav class="sommaire" aria-label="${t("Sommaire de l'article")}"><p>${t("Dans ce guide")}</p>${liste}</nav>`;
  const sommaireTel = parties.length < 3 ? "" : `<details class="sommaire sommaire-tel"><summary>📑 ${t("Dans ce guide · {n} parties", { n: parties.length })}</summary>${liste}</details>`;
  const minutes = Math.max(2, Math.round(a.html.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length / 230));
  const fond = aImage("bandeaux", cle(a))
    ? `<img class="fond" src="/images/conseils/bandeaux/${cle(a)}.webp" alt="" width="1200" height="750" fetchpriority="high" />` : "";
  const avant = `<section class="ent lec" aria-labelledby="titre-article">${fond}<div class="in">
<nav class="crumb" aria-label="${t("Fil d'Ariane")}">${enFrancais() ? `<a href="/">Accueil</a> › ` : ""}<a href="${guides}">${t("Conseils gazon")}</a>${rubriques[0]
  ? ` › <a href="${guides}?theme=${rubriques[0].id}">${esc(t(rubriques[0].label))}</a>` : ""}</nav>
<p class="puces-art">${SAISONS[a.saison] ? `<a href="${guides}?saison=${a.saison}">${nomSaison(a.saison)}</a>` : ""}${rubriques
  .filter(r => r.id !== a.saison).map(r => `<a href="${guides}?theme=${r.id}">${r.icone} ${esc(t(r.label))}</a>`).join("")}</p>
<h1 id="titre-article">${typo(esc(a.title))}</h1><p class="chapo">${typo(esc(a.description))}</p>
<p class="meta">${t("Mis à jour le {date} · {minutes} min de lecture · Par {auteur}", { date: dateLongue(a.maj || a.date), minutes,
  auteur: enFrancais() ? `<a href="/a-propos">l'équipe Mongazon360</a>` : t("l'équipe Mongazon360") })}</p>
${bandeau(a.slug)}</div></section>`;
  // Colonne de l'ordinateur : l'app (plan jour par jour, plan de printemps de décembre à février), ou le calendrier
  const carteApp = (theme, nom, hiver) => `<div class="appcote" data-hiver${hiver ? " hidden" : ""}><span aria-hidden="true">${theme.icone}</span><b>${esc(t(theme.court))}</b><p>${typo(esc(t(theme.ligne)))}</p><a class="btn" href="${lien(theme.cible, `${nom}-sommaire`, a.slug)}">${esc(t(theme.bouton))}</a></div>`;
  const cote = `<aside class="cote">${sommaire}${avecApp() ? carteApp(THEME.plan, "plan", false) + (PRINTEMPS ? carteApp(PRINTEMPS, "printemps", true) : "")
    : `<div class="appcote"><span aria-hidden="true">📅</span>${versCalendrier("b")}</div>`}</aside>`;
  const encartFin = avecApp() ? encart(themes[2], "fin", a.slug, true) : ARTICLES_DATES.includes(cle(a)) ? "" : encartCalendrier(true);
  const lies = autres.length ? `<section class="lies"><h2>${t("À lire aussi")}</h2><div class="cartes-lies">${autres.map(o => {
    const ids = themesRubrique(cle(o)).map(r => r.id);
    const img = aImage("vignettes", cle(o)) ? `<img src="/images/conseils/vignettes/${cle(o)}.webp" alt="" loading="lazy" width="480" height="300" />`
      : `<span class="vignette" aria-hidden="true">${iconeTheme(ids)}</span>`;
    return `<a class="fiche" href="${guides}/${o.slug}">${img}<span class="c"><span class="et">${etiquette(ids, o.saison)}</span><b>${typo(esc(o.title))}</b><span class="d">${typo(esc(o.description))}</span></span></a>`;
  }).join("")}</div></section>` : "";
  const robots = a.tondeuses === "comparateur"; // choix du robot en 2 questions, à la place de l'encadré du matériel
  const body = `<div class="colonnes"><div class="col">
<article>${a.image ? `<img class="hero" src="${esc(a.image)}" alt="${esc(a.image_alt)}" width="1200" height="800" />` : ""}
${enCartes(avecEncarts(a, themes, (robots ? comparateurRobots() : "") + sommaireTel))}</article>${enFrancais()
  ? encartPro(a.slug) + (robots ? "" : blocMateriel(a, lien(THEME.achats.cible, "achats-produits", a.slug))) + encartEmail(`conseils/${a.slug}`) : ""}${encartFin}${lies}</div>
${cote}</div>${SCRIPT_LECTURE}`;
  return page({ title: `${a.title} — Mongazon360®`, description: a.description, path, ogType: "article", jsonLd, body, campagne: a.slug, image,
    lecture: true, avant, versions, style: CSS_MAGAZINE + CSS_LECTURE + (avecDates(cle(a)) ? CSS_DATES : "") + (robots ? CSS_ROBOTS : "") + (enFrancais() ? CSS_EMAIL + (TROUVER_UN_PRO.articles[a.slug] ? CSS_PRO : "") : "") });
}

// ── Pages « Qui sommes-nous », « Devenir partenaire » et « Presse », au style des articles ────────────────────────────
// En-tête photo, texte en cartes et, sur ordinateur, colonne collante avec le sommaire (partie en cours surlignée)
export const CSS_CARTES = `
.lec h1{text-wrap:balance}.lec .actions{display:flex;flex-wrap:wrap;gap:10px;margin:0}
.lec .actions a{padding:12px 18px;border:1px solid #43a047;border-radius:12px;color:#fff;font-size:16px;font-weight:700;line-height:1.5;text-align:center;text-decoration:none;white-space:normal}.lec .actions .sec{border-color:rgba(255,255,255,.45)}
.fonctions{display:grid;gap:10px;margin:14px 0;padding:0;list-style:none}
.lecture article .fonctions li{display:flex;gap:12px;align-items:flex-start;padding:14px 16px;border:1px solid #dfe8e1;border-radius:16px;background:#fff;font-size:16.5px;line-height:1.5}
.fonctions li span{flex:none;font-size:22px;line-height:1.2}
.duo{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin:14px 0}.carte{padding:18px;border:1px solid #dfe8e1;border-radius:18px;background:#fff}
.lecture article .carte h3{margin:0 0 8px;font-size:20px}.lecture article .carte p{font-size:16px;line-height:1.6}.carte .lien{color:#2e7d32;font-weight:800}
.lecture article .contact p{margin:0 0 4px;font-size:17px}
.cote .contact-cote{padding:16px;border-radius:18px;background:#fff;border:1px solid #dfe8e1;font-size:14px;line-height:1.6}.contact-cote b{display:block;color:#1a4731}
@media(max-width:640px){.duo{grid-template-columns:1fr}}`;
const CSS_A_PROPOS = `
.lecture article .frise{margin:20px 0;padding:0 0 0 6px;list-style:none}
.lecture article .frise li{position:relative;padding:0 0 20px 28px;border-left:3px solid #cfe3d3;line-height:1.6}.lecture article .frise li:last-child{border-color:transparent;padding-bottom:0}
.frise li::before{content:"";position:absolute;left:-10px;top:5px;width:17px;height:17px;border-radius:50%;background:#43a047;border:4px solid #f6f8f4;box-sizing:border-box}
.frise b{display:block;font-size:13px;line-height:1.9;letter-spacing:.04em;text-transform:uppercase;color:#2e7d32}
.lecture figure img{width:100%;border-radius:18px}.lecture figcaption{margin-top:8px;font-size:14px}
.lecture article .ecran{margin:20px 0}.ecran>div{display:grid;gap:12px;align-items:center;padding:14px;border-radius:24px;background:linear-gradient(135deg,#1a4731,#0d2b1a);box-shadow:0 14px 34px rgba(26,71,49,.2)}
.lecture .ecran img{display:block;height:auto;border-radius:20px}.lecture .ecran figcaption{text-align:center}
.bientot{display:inline-block;padding:1px 10px;border-radius:99px;background:#fff3cd;color:#6b4e00;font-size:13px;font-style:normal;font-weight:700}
.lecture article .actions a{display:inline-block;padding:13px 24px;border-radius:12px;color:#fff;font-size:16px;line-height:1.4}
@media(min-width:640px){.ecran>div{grid-template-columns:1fr 1fr}.fonctions.auto{grid-template-columns:1fr 1fr}.auto li:nth-child(3){grid-column:1/-1}}`;
export const enTete = ({ id, photo, page, puces, titre, chapo, actions }) => typo(`<section class="ent lec" aria-labelledby="${id}"><img class="fond" src="${photo}" alt="" width="1200" height="750" fetchpriority="high" /><div class="in">
<nav class="crumb" aria-label="Fil d'Ariane"><a href="/">Accueil</a> › ${page}</nav>
<p class="puces-art">${puces.map(([ancre, texte]) => `<a href="#${ancre}">${texte}</a>`).join("")}</p>
<h1 id="${id}">${titre}</h1>
<p class="chapo">${chapo}</p>
<p class="actions">${actions}</p></div></section>`);
export const surCettePage = (parties) => `<nav class="sommaire" aria-label="Sur cette page"><p>Sur cette page</p><ol>${parties.map(([id, t]) => `<li><a href="#${id}">${typo(t)}</a></li>`).join("")}</ol></nav>`;

// « Qui sommes-nous » (content/a-propos.md) : qui édite Mongazon360, son année, d'où viennent ses conseils
export function aProposPage(contenu) {
  const html = enCartes(ancres(contenu));
  const jsonLd = { "@context": "https://schema.org", "@graph": [
    { "@type": "AboutPage", name: "Qui sommes-nous", url: `${SITE}/a-propos`, inLanguage: "fr",
      about: { "@type": "Organization", name: "Mongazon360", url: SITE, email: "contact@mongazon360.fr",
        logo: `${SITE}/icon-512x512.png`, founder: { "@type": "Person", name: "Jordan" }, sameAs: RESEAUX.map(r => r.url) } },
    { "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Accueil", item: `${SITE}/` },
      { "@type": "ListItem", position: 2, name: "Qui sommes-nous", item: `${SITE}/a-propos` } ] } ] };
  const parties = [...html.matchAll(/<h2 id="([^"]+)">([\s\S]*?)<\/h2>/g)].map(m => [m[1], m[2]]);
  const partie = (motif) => { const p = parties.find(([, t]) => motif.test(t)); if (!p) throw new Error(`[seo] Qui sommes-nous : partie ${motif} introuvable`); return p[0]; };
  const avant = enTete({ id: "titre-a-propos", photo: "/images/presse/bandeau.webp", page: "Qui sommes-nous",
    puces: [[partie(/travail/), "🤖 Vos équipements connectés"], [partie(/année/), "📅 Notre année 2026"], [partie(/conseils/), "🔬 Notre méthode"]], titre: "Qui sommes-nous ?",
    chapo: "Le bon geste, au bon moment, pour votre pelouse : c'est la promesse de Mongazon360, une application française. Jour après jour, quoi faire et quand, selon la météo de votre commune, votre type de gazon et votre sol. Et vos équipements connectés font le travail à votre place.",
    actions: `<a class="btn" href="${lien("/", "app-bandeau", "a-propos")}">Ouvrir l'app gratuite</a><a class="sec" href="/conseils">Lire les conseils</a>` });
  const cote = `<aside class="cote">${surCettePage(parties)}<div class="appcote"><span aria-hidden="true">📱</span><b>${esc(THEME.plan.court)}</b><p>${typo(esc(THEME.plan.ligne))}</p><a class="btn" href="${lien(THEME.plan.cible, "plan-sommaire", "a-propos")}">${esc(THEME.plan.bouton)}</a></div></aside>`;
  const body = `<div class="colonnes"><div class="col"><article>${html}</article>${grille("a-propos")}</div>${cote}</div>${SCRIPT_LECTURE}`;
  return page({ title: "Qui sommes-nous ? — Mongazon360®",
    description: "Mongazon360, application française d'entretien du gazon : qui l'édite, vos robots et arrosages connectés, la base agronomique de ses conseils, nous contacter.",
    path: "/a-propos", ogType: "website", jsonLd, body, campagne: "a-propos", lecture: true, avant, style: CSS_MAGAZINE + CSS_LECTURE + CSS_CARTES + CSS_A_PROPOS });
}

// ── Page « Devenir partenaire » (paysagistes, jardiniers ; décision de Jordan du 31/10/2026), au style des articles ───
// Photo de l'en-tête : public/images/partenaires (gazon en rouleaux, docs/suivi/photos-libres.md). Jamais de tarif ici.
// Formulaire envoyé à /api/send?type=partenaire (api/partenaires.cjs : email à contact@, accusé de réception) ; origine
// = utm_source et utm_campaign de l'adresse (sinon origine notée par une page Conseils lue avant, sinon site d'origine) ;
// vue de la page comptée dans funnel_events (« partenaires_vue », 1 par onglet, robots exclus).
const SERVICES_PARTENAIRES = JSON.parse(readFileSync(new URL("../src/lib/servicesPartenaires.json", import.meta.url), "utf8"));
export const ICONES_SERVICES = { tonte: "✂️", scarification: "🧹", regarnissage: "🌱", creation: "🟩", arrosage: "💧", robot: "🤖", traitements: "🍄", jardin: "🌳" };
export const CSS_FORMULAIRE = `
.etapes{counter-reset:e;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:16px 0;padding:0;list-style:none}
.lecture article .etapes li{counter-increment:e;padding:16px;border:1px solid #dfe8e1;border-radius:18px;background:#fff;font-size:15.5px;line-height:1.5}
.etapes li::before{content:counter(e);flex:none;display:flex;align-items:center;justify-content:center;width:34px;height:34px;margin:0 0 10px;border-radius:50%;background:#43a047;color:#fff;font-weight:800}
.etapes b{display:block;margin:0 0 4px;font-size:17px;line-height:1.3;color:#1a4731}
.services{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:14px 0}
.services a{display:flex;gap:12px;align-items:center;padding:12px 14px;border:1px solid #dfe8e1;border-radius:14px;background:#fff;color:#1f2d24;font-size:16px;font-weight:600;line-height:1.35;text-decoration:none}
.services a:hover{border-color:#43a047;background:#f1f8f2}.services span{flex:none;font-size:22px;line-height:1}
.form{display:grid;gap:14px;margin:16px 0;background:#fff;border:1px solid #dfe8e1;border-radius:20px;padding:22px;box-shadow:0 10px 28px rgba(26,71,49,.08)}.form label{display:grid;gap:4px;font-size:15px;font-weight:600;color:#1a4731}
.form small{font-weight:400;color:#5b6f61}.form input,.form select,.form textarea{font:inherit;font-size:16px;font-weight:400;padding:10px 12px;border:1px solid #c9d8cc;border-radius:10px;background:#fff;color:#1f2d24;width:100%}
.form .duo2{display:grid;grid-template-columns:1fr 1fr;gap:14px}.form fieldset{border:1px solid #dfe8e1;border-radius:12px;padding:10px 14px;margin:0}
.form legend{font-size:15px;font-weight:600;color:#1a4731;padding:0 4px}.form .case{display:flex;align-items:center;gap:10px;font-weight:400;color:#1f2d24;padding:3px 0}
.form .case input{width:20px;height:20px;flex:none;margin:0}.form .piege{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
.lecture article .rgpd{font-size:13px;line-height:1.5;color:#5b6f61;margin:0}.form button{border:0;cursor:pointer;font-size:16px;padding:13px 22px;justify-self:start}.form button:disabled{opacity:.6}
.lecture article .etat{margin:0;font-size:15px;color:#b3261e}.lecture article .etat:empty{display:none}.merci{margin:16px 0;padding:20px;border-radius:16px;background:#e8f5e9;border:1px solid #a5d6a7;font-size:17px}
@media(max-width:640px){.etapes,.services{grid-template-columns:1fr}.lecture article .etapes li{display:flex;gap:14px}}
@media(max-width:520px){.form{padding:18px 16px}.form .duo2{grid-template-columns:1fr}.form button{justify-self:stretch}}`;

const scriptPartenaires = () => `<script>(function(){
var f=document.getElementById("demande-form"),etat=f.querySelector(".etat"),bouton=f.querySelector("button"),ouvert=Date.now();
var p=new URLSearchParams(location.search),ref=document.referrer||"",cap=null;
try{cap=JSON.parse(sessionStorage.getItem("mg360_utm_capture"));}catch(e){}
${sourceVisite}
var source=(!p.get("utm_source")&&cap&&cap.source||sourceVisite(${SOURCES},p.get("utm_source"),ref)).slice(0,40);
var campagne=String(p.get("utm_campaign")||(cap&&cap.campaign)||"").slice(0,80)||null;
var U="${SUPABASE_URL}",A="${SUPABASE_ANON}";
${HUMAIN}
try{if(U&&A&&!navigator.webdriver&&!${ROBOT_UA}.test(navigator.userAgent))humain(function(){try{if(sessionStorage.getItem("mg360_partenaires_vue"))return;sessionStorage.setItem("mg360_partenaires_vue","1");
fetch(U+"/rest/v1/funnel_events",{method:"POST",headers:{apikey:A,Authorization:"Bearer "+A,"Content-Type":"application/json",Prefer:"return=minimal"},
body:JSON.stringify({step:"partenaires_vue",meta:{source:source,campagne:campagne},path:location.pathname})}).catch(function(){});}catch(e){}});}catch(e){}
[].forEach.call(document.querySelectorAll("[data-service]"),function(a){a.addEventListener("click",function(){var c=f.querySelector('[name=services][value="'+a.getAttribute("data-service")+'"]');if(c)c.checked=true;});});
f.addEventListener("submit",function(ev){ev.preventDefault();
var d=new FormData(f),corps={services:d.getAll("services"),source:source,campagne:campagne,duree:Date.now()-ouvert};
["entreprise","siret","contact","email","telephone","code_postal","rayon_km","message","piege"].forEach(function(k){corps[k]=String(d.get(k)||"").trim();});
if(!corps.services.length){etat.textContent="Cochez au moins un service.";return;}
bouton.disabled=true;etat.textContent="Envoi en cours…";
fetch("/api/send?type=partenaire",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(corps)})
.then(function(r){return r.json().catch(function(){return {};}).then(function(j){if(!r.ok||!j.ok)throw new Error(j.error||"");});})
.then(function(){var m=document.getElementById("merci");f.hidden=true;m.hidden=false;m.scrollIntoView({block:"center"});})
.catch(function(e){bouton.disabled=false;etat.textContent=e.message||"L'envoi n'a pas abouti. Réessayez dans un instant ou écrivez-nous à contact@mongazon360.fr.";});
});})();</script>`;

// « Trouver un pro » ouvert aux particuliers (en production : enAttente.json) : textes des pros, encarts des articles, liens
const DEMANDES_OUVERTES = ouverture.ouvert("trouverUnPro", "demandes");
// Textes communs à la page « Devenir partenaire » et au prospectus A5 (scripts/prospectus.mjs), où le formulaire est sur le site
export const PARTENAIRES = {
  titre: ["Paysagistes, jardiniers", "recevez des demandes de travaux près de chez vous"],
  chapo: DEMANDES_OUVERTES ? "Avec « Trouver un pro », les particuliers de votre secteur décrivent leurs travaux sur Mongazon360. Vous recevez leur demande, et vous choisissez celles qui vous conviennent."
    : "Au printemps 2027, l'application Mongazon360 ouvre « Trouver un pro ». Nous choisissons dès maintenant les entreprises qui recevront les demandes de leur secteur.",
  bref: ["Mongazon360 aide les particuliers à entretenir leur pelouse : diagnostic photo, conseils selon la météo de leur commune, plan d'entretien saison par saison.",
    "Avec « Trouver un pro », ils demandent un professionnel de leur secteur quand un chantier dépasse ce qu'ils peuvent faire eux-mêmes.",
    "Vous payez seulement les contacts que vous acceptez, sans abonnement ni commission.",
    "Vous offrez un an de Mongazon360 Premium à vos clients, par un lien à leur envoyer après le chantier.",
    "Nous répondons à chaque entreprise sous 2 jours ouvrés, avec nos conditions et nos tarifs."],
  etapes: (formulaire) => [["Vous présentez votre entreprise", `${formulaire} : vos services, votre zone d'intervention, vos coordonnées.`],
    ["Nous vous répondons", "sous 2 jours ouvrés, avec nos conditions et nos tarifs."],
    ["Vous recevez les demandes", "de votre secteur, avec le besoin du client et sa commune, et vous acceptez celles qui vous conviennent."]],
  conditions: [["📩", "Vous payez les contacts acceptés", "seulement, sans abonnement ni commission."],
    ["↩️", "Un contact injoignable", "vous est remboursé."],
    ["🎁", "Un an de Premium à offrir à vos clients", "par un lien à leur envoyer après le chantier."],
    ["📋", "Nos tarifs", "vous sont envoyés en détail avec notre réponse."]],
  questions: [
    ["Quand arriveront les premières demandes ?", DEMANDES_OUVERTES ? "Dès que votre espace est ouvert et qu'un particulier de votre secteur demande l'un de vos services. Nous ne promettons pas un nombre de demandes : il dépend de votre secteur."
      : "À l'ouverture de « Trouver un pro », au printemps 2027. D'ici là, nous étudions votre demande et vous recevez nos conditions."],
    ["Quelles demandes vais-je recevoir ?", "Celles de votre secteur, selon votre rayon d'intervention, qui correspondent à vos services. Chaque demande précise le besoin du client et sa commune, et 3 entreprises au plus peuvent l'accepter."],
    ["Qui fait ces demandes ?", "Des particuliers qui décrivent leurs travaux sur Mongazon360 et confirment leur demande par email. Vous recevez leurs coordonnées quand vous l'acceptez."],
    ["Combien ça coûte ?", "Vous payez chaque contact que vous acceptez, et un contact injoignable vous est remboursé. Ni abonnement, ni commission sur vos chantiers. Nos tarifs vous sont envoyés avec notre réponse."],
    ["Suis-je engagé en envoyant ma demande ?", "Non. Vous recevez d'abord nos conditions et nos tarifs, puis vous décidez."],
    ["Comment choisissez-vous les entreprises prévenues ?", "Parmi celles qui couvrent la commune du client, d'abord celles qui font le plus de travaux demandés, puis celles qui ont reçu le moins de demandes ces 30 derniers jours, puis les plus proches. Personne ne peut payer pour passer devant."],
  ],
};

export function partenairesPage() {
  const description = "Paysagistes, jardiniers : recevez les demandes de travaux des particuliers de votre secteur avec Mongazon360. Vous payez seulement les contacts acceptés, sans commission.";
  const jsonLd = { "@context": "https://schema.org", "@graph": [
    { "@type": "WebPage", name: "Devenir partenaire Mongazon360", url: `${SITE}/partenaires`, inLanguage: "fr", description,
      publisher: { "@type": "Organization", name: "Mongazon360", url: SITE, email: "contact@mongazon360.fr", logo: `${SITE}/icon-512x512.png` } },
    { "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Accueil", item: `${SITE}/` },
      { "@type": "ListItem", position: 2, name: "Professionnels", item: `${SITE}/partenaires` } ] },
    { "@type": "FAQPage", mainEntity: PARTENAIRES.questions.map(([q, r]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: r } })) } ] };
  const avant = enTete({ id: "titre-partenaires", photo: "/images/partenaires/bandeau.webp", page: "Professionnels",
    puces: [["etapes", "🤝 Comment ça marche"], ["questions", "💬 Vos questions"]],
    titre: PARTENAIRES.titre.join(" : "), chapo: PARTENAIRES.chapo,
    actions: `<a class="btn" href="#demande">Présenter mon entreprise</a>` });
  const champ = (nom, libelle, attributs = "") => `<label><span>${libelle}</span><input name="${nom}" ${attributs} /></label>`;
  const services = Object.entries(SERVICES_PARTENAIRES);
  const parties = [["etapes", "Comment ça marche"], ["travaux", "Les travaux concernés"], ["conditions", "Nos conditions"], ["demande", "Devenir partenaire"], ["questions", "Questions fréquentes"]];
  const article = typo(`<article>
<blockquote class="bref"><p><strong>En bref</strong></p><ul>
${PARTENAIRES.bref.map(t => `<li>${t}</li>`).join("\n")}</ul></blockquote>
<h2 id="etapes">Comment ça marche</h2>
<ol class="etapes">${PARTENAIRES.etapes("avec le formulaire de cette page").map(([titre, texte]) => `<li><div><b>${titre}</b>${texte}</div></li>`).join("\n")}</ol>
<h2 id="travaux">Les travaux concernés</h2>
<p>Choisissez les vôtres : ils seront cochés dans le formulaire.</p>
<div class="services">${services.map(([cle, libelle]) => `<a href="#demande" data-service="${cle}"><span aria-hidden="true">${ICONES_SERVICES[cle] || "🌿"}</span>${esc(libelle)}</a>`).join("")}</div>
<h2 id="conditions">Nos conditions</h2>
<ul class="fonctions">${PARTENAIRES.conditions.map(([icone, fort, texte]) => `<li><span aria-hidden="true">${icone}</span><div><b>${fort}</b> ${texte}</div></li>`).join("\n")}</ul>
${ouverture.ouvert("trouverUnPro", "partenaires") ? '<p><a href="/conditions-partenaires">Lire les conditions des partenaires</a></p>' : ""}
<h2 id="demande">Devenir partenaire</h2>
<form id="demande-form" class="form">
${champ("entreprise", "Entreprise *", 'required maxlength="120" autocomplete="organization"')}
${champ("siret", "SIRET <small>(facultatif)</small>", 'inputmode="numeric" maxlength="17" pattern="[0-9 ]{14,17}"')}
${champ("contact", "Nom de la personne à contacter *", 'required maxlength="80" autocomplete="name"')}
<div class="duo2">${champ("email", "Email *", 'type="email" required maxlength="120" autocomplete="email"')}
${champ("telephone", "Téléphone *", 'type="tel" required minlength="10" maxlength="20" autocomplete="tel"')}</div>
<div class="duo2">${champ("code_postal", "Code postal de l'entreprise *", 'required inputmode="numeric" maxlength="5" pattern="[0-9]{5}" autocomplete="postal-code"')}
<label><span>Rayon d'intervention</span><select name="rayon_km"><option value="">Choisir</option>${[10, 20, 30, 50, 80, 100].map(km => `<option value="${km}">${km} km</option>`).join("")}</select></label></div>
<fieldset><legend>Services proposés *</legend>${services.map(([cle, libelle]) =>
    `<label class="case"><input type="checkbox" name="services" value="${cle}" />${esc(libelle)}</label>`).join("")}</fieldset>
<label><span>Votre message <small>(facultatif)</small></span><textarea name="message" rows="4" maxlength="1500" placeholder="Votre activité, votre équipe, vos disponibilités…"></textarea></label>
<label class="piege" aria-hidden="true">Ne pas remplir<input name="piege" tabindex="-1" autocomplete="off" /></label>
<p class="rgpd">Vos informations servent à étudier votre demande et à vous répondre, puis à notre partenariat s'il se conclut. Sans suite, elles sont effacées au bout de 3 ans. <a href="/confidentialite">Politique de confidentialité</a></p>
<button class="btn" type="submit">Envoyer ma demande</button><p class="etat" role="status" aria-live="polite"></p></form>
<div id="merci" class="merci" hidden>✅ <b>Demande envoyée, merci !</b> Nous revenons vers vous sous 2 jours ouvrés avec nos conditions et nos tarifs. Une confirmation part aussi par email.</div>
<h2 id="questions">Questions fréquentes</h2>
<div class="faq">${PARTENAIRES.questions.map(([q, r]) => `<div class="qr"><h3>${esc(q)}</h3><p>${esc(r)}</p></div>`).join("")}</div>
<p>Une autre question ? Écrivez-nous à <a href="mailto:contact@mongazon360.fr">contact@mongazon360.fr</a>.</p></article>`);
  const cote = `<aside class="cote"><div class="appcote"><span aria-hidden="true">🌿</span><b>Devenir partenaire</b><p>${typo("Présentez votre entreprise en quelques lignes : réponse sous 2 jours ouvrés.")}</p><a class="btn" href="#demande">Présenter mon entreprise</a></div>
${surCettePage(parties)}</aside>`;
  const body = `<div class="colonnes"><div class="col">${article}</div>${cote}</div>${SCRIPT_LECTURE}${scriptPartenaires()}`;
  return page({ title: "Paysagistes, jardiniers : recevez des demandes de travaux — Mongazon360®", description,
    path: "/partenaires", ogType: "website", jsonLd, body, sobre: true, bouton: ["#demande", "Devenir partenaire"], lecture: true, avant, style: CSS_MAGAZINE + CSS_LECTURE + CSS_CARTES + CSS_FORMULAIRE });
}

// ── Page « Presse » (décision de Jordan du 13/12/2026) : journalistes et marques d'équipements, au style des articles ───
// Kit et visuels dans public/presse (sans métadonnées), vignettes de la page (480 px, carré montré) dans
// public/images/presse/vignettes ; paysagistes renvoyés vers /partenaires. Sans bouton ni mesure
// d'audience de l'app (sobre) : vue de la page (« presse_vue ») et téléchargements (« presse_kit ») comptés dans
// funnel_events au premier geste d'une personne, robots exclus. Marques citées : seulement celles qui le permettent.
// Email et téléphone : src/lib/editeur.json ; prix : src/lib/offreSaison.json (sources uniques).
const EDITEUR = JSON.parse(readFileSync(new URL("../src/lib/editeur.json", import.meta.url), "utf8"));
const PRIX = JSON.parse(readFileSync(new URL("../src/lib/offreSaison.json", import.meta.url), "utf8"));
const euros = n => `${n.toFixed(2).replace(".", ",")} €`;
const CSS_PRESSE = `
.chiffres{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:22px 0 6px}
.chiffres div{padding:16px;border-radius:18px;background:#fff;border:1px solid #dfe8e1}.chiffres b{display:block;font-size:26px;line-height:1.1;color:#1a4731}
.chiffres span{display:block;margin-top:4px;font-size:14px;line-height:1.4;color:#5b6f61}
.visuels{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin:14px 0}
.visuels .fiche img{aspect-ratio:1/1;object-fit:contain;background:#eef3ef}
.lecture article .note{font-size:14px;color:#5b6f61}
.lecture article .communique{padding:24px 26px 12px}.lecture article .communique .note{margin:0}.lecture article .communique h3{margin:6px 0 14px;font-size:22px;line-height:1.25;color:#1a4731}
.communique blockquote{margin:18px 0;padding:14px 18px;border-left:4px solid #2e7d32;font-style:italic}.communique blockquote p:last-child{font-style:normal;font-size:15px;color:#5b6f61}
@media(max-width:640px){.lecture article .communique{padding:18px 18px 8px}.chiffres{grid-template-columns:repeat(2,minmax(0,1fr))}.visuels{grid-template-columns:repeat(2,minmax(0,1fr))}
.visuels .fiche{flex-direction:column}.visuels .fiche img{width:100%;min-width:0;height:auto;aspect-ratio:1/1}}`;

const VISUELS_PRESSE = [
  { fichier: "pelouse-avant-mongazon360.jpg", nom: "Notre pelouse, avant", detail: "Septembre 2025, 2016 × 908" },
  { fichier: "pelouse-mongazon360.jpg", nom: "Notre pelouse, après", detail: "Avril 2026, 2016 × 908" },
  { fichier: "logo-mongazon360.png", nom: "Logo", detail: "PNG, 512 × 512" },
  { fichier: "bob-mongazon360.png", nom: "Bob, l'assistant", detail: "PNG, fond transparent" },
  { fichier: "capture-accueil.jpg", nom: "L'application", detail: "Capture sur téléphone" },
  { fichier: "capture-conseils.jpg", nom: "La page Conseils", detail: "Capture sur téléphone" },
  { fichier: "capture-article.jpg", nom: "Un article", detail: "Capture sur téléphone" },
];
const KIT_PRESSE = "/presse/kit-presse-mongazon360.zip";
// Communiqué (demande de Jordan du 25/12/2026) : texte dans content/communique.md, prix et nombre de guides écrits au build
const communique = nbArticles => {
  const [, tete, texte] = readFileSync(new URL("../content/communique.md", import.meta.url), "utf8").match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  const [titre, date] = ["title", "date"].map(c => tete.match(new RegExp(`^${c}: (.+)$`, "m"))[1]);
  const valeurs = { guides: nbArticles, prixMensuel: euros(PRIX.prixMensuel), prixAnnuel: euros(PRIX.prixAnnuel) };
  return { titre, date, html: marked.parse(texte.replace(/\{(\w+)\}/g, (_, c) => { if (!(c in valeurs)) throw new Error(`[seo] communiqué : {${c}} inconnu`); return valeurs[c]; })) };
};
// Sujets proposés aux rédactions : mois des travaux et guides qui les traitent
export const SUJETS_PRESSE = [
  ["🌱", "Mars : la première tonte", "la date région par région, la hauteur à garder, l'herbe mouillée", "premiere-tonte-printemps"],
  ["🍀", "Mars et avril : la mousse", "pourquoi elle revient, ce qui la fait vraiment reculer", "mousse-pelouse"],
  ["🧹", "Avril : la scarification", "quand la faire, à quelle profondeur, et quand s'en passer", "scarifier-pelouse"],
  ["💧", "De juin à août : arroser moins, arroser mieux", "la bonne dose selon le sol, et les heures à éviter", "combien-arroser-pelouse"],
  ["🍂", "De fin août à octobre : regarnir", "une pelouse clairsemée redevient dense, étape par étape", "regarnir-gazon-automne"],
];
const vignettePresse = f => `/images/presse/vignettes/${f.replace(/\.\w+$/, ".webp")}`;

const scriptPresse = () => `<script>(function(){
var p=new URLSearchParams(location.search),ref=document.referrer||"",cap=null;
try{cap=JSON.parse(sessionStorage.getItem("mg360_utm_capture"));}catch(e){}
${sourceVisite}
var source=(!p.get("utm_source")&&cap&&cap.source||sourceVisite(${SOURCES},p.get("utm_source"),ref)).slice(0,40);
var campagne=String(p.get("utm_campaign")||(cap&&cap.campaign)||"").slice(0,80)||null;
var U="${SUPABASE_URL}",A="${SUPABASE_ANON}";
${HUMAIN}
function note(step,meta){try{fetch(U+"/rest/v1/funnel_events",{method:"POST",keepalive:true,headers:{apikey:A,Authorization:"Bearer "+A,"Content-Type":"application/json",Prefer:"return=minimal"},
body:JSON.stringify({step:step,meta:meta,path:location.pathname})}).catch(function(){});}catch(e){}}
if(!U||!A||navigator.webdriver||${ROBOT_UA}.test(navigator.userAgent))return;
humain(function(){try{if(sessionStorage.getItem("mg360_presse_vue"))return;sessionStorage.setItem("mg360_presse_vue","1");}catch(e){}note("presse_vue",{source:source,campagne:campagne});});
document.addEventListener("click",function(e){var a=e.target.closest&&e.target.closest("[data-kit]");if(a)note("presse_kit",{fichier:a.getAttribute("data-kit"),source:source});},true);
})();</script>`;

export function pressePage(nbArticles, tailleKitMo) {
  const description = "Mongazon360 pour la presse : présentation, chiffres clés, visuels et kit presse à télécharger, contacts. Marques d'équipements et professionnels : travaillons ensemble.";
  const jsonLd = { "@context": "https://schema.org", "@type": "WebPage", name: "Presse", url: `${SITE}/presse`, inLanguage: "fr", description,
    about: { "@type": "Organization", name: "Mongazon360", url: SITE, email: EDITEUR.email, logo: `${SITE}/icon-512x512.png`,
      founder: { "@type": "Person", name: "Jordan" }, sameAs: RESEAUX.map(r => r.url) } };
  const kit = `Télécharger le kit presse${tailleKitMo ? ` (ZIP, ${String(tailleKitMo).replace(".", ",")} Mo)` : ""}`;
  const avant = enTete({ id: "titre-presse", photo: "/images/presse/bandeau.webp", page: "Presse",
    puces: [["communique", "📰 Le communiqué"], ["sujets", "🌱 Des sujets de saison"], ["partenaires", "🤝 Marques et pros"]], titre: "Mongazon360 pour la presse",
    chapo: "Communiqué, sujets de saison, chiffres clés, visuels à télécharger et contact : tout pour parler de Mongazon360, l'application qui donne le bon geste, au bon moment, pour chaque pelouse.",
    actions: `<a class="btn" href="${KIT_PRESSE}" download data-kit="kit">📦 ${kit}</a><a class="sec" href="#contact">Contact presse</a>` });
  for (const v of VISUELS_PRESSE) for (const f of [`public/presse/${v.fichier}`, `public${vignettePresse(v.fichier)}`]) {
    if (!existsSync(f)) throw new Error(`[seo] page Presse : ${f} introuvable`);
  }
  const visuels = VISUELS_PRESSE.map(v => `<a class="fiche" href="/presse/${v.fichier}" download data-kit="${v.fichier}"><img src="${vignettePresse(v.fichier)}" alt="${esc(v.nom)}" loading="lazy" width="480" height="480" /><span class="c"><span class="et">Télécharger</span><b>${esc(v.nom)}</b><span class="d">${esc(v.detail)}</span></span></a>`).join("");
  const { titre: titreCommunique, date: dateCommunique, html: texteCommunique } = communique(nbArticles);
  const parties = [["communique", "Le communiqué"], ["sujets", "Des sujets de saison"], ["application", "Ce que fait l'application"], ["visuels", "Visuels à télécharger"], ["partenaires", "Marques et professionnels"],
    ["questions", "Questions fréquentes"], ["contact", "Contact presse"]];
  const article = typo(`<article>
<blockquote class="bref"><p><strong>En bref</strong></p><ul>
<li>Une application française d'entretien du gazon : jour après jour, quoi faire et quand, selon la météo de la commune, le type de gazon et le sol.</li>
<li>Un site de ${nbArticles} guides gratuits, écrits à partir de la même base agronomique que l'application.</li>
<li>Bob, l'assistant, analyse une photo de la pelouse et répond aux questions.</li>
<li>Créée en Alsace par Jordan, son fondateur.</li></ul></blockquote>
<div class="chiffres"><div><b>${nbArticles}</b><span>guides de conseils gratuits</span></div><div><b>7</b><span>zones climatiques de France</span></div>
<div><b>Gratuit</b><span>Premium dès ${euros(PRIX.prixMensuel)} par mois</span></div><div><b>Android</b><span>sur Google Play, et sur le web</span></div></div>
<h2 id="communique">Le communiqué</h2>
<div class="carte communique"><p class="note">${esc(dateCommunique)}</p><h3>${esc(titreCommunique)}</h3>
${texteCommunique}</div>
<h2 id="sujets">Des sujets de saison pour vos pages</h2>
<p>Nos guides sont écrits à partir d'une base agronomique, avec des dates par région. Vous pouvez en reprendre les conseils en citant « Mongazon360 ». Un chiffre, une date pour votre région, une question d'auditeur ou de lecteur : <a href="#contact">écrivez-nous</a>.</p>
<ul class="fonctions">${SUJETS_PRESSE.map(([icone, titre, detail, slug]) => `<li><span aria-hidden="true">${icone}</span><div><b>${esc(titre)}</b> : ${esc(detail)}. <a href="/conseils/${slug}">Le guide</a></div></li>`).join("\n")}</ul>
<h2 id="application">Ce que fait l'application</h2>
<ul class="fonctions"><li><span aria-hidden="true">📅</span>Un plan d'entretien personnalisé et les actions du jour, selon la météo</li>
<li><span aria-hidden="true">📸</span>Le diagnostic photo de la pelouse par Bob, l'assistant</li>
<li><span aria-hidden="true">🌱</span>Des parcours guidés pour semer ou regarnir, jour par jour</li>
<li><span aria-hidden="true">🔔</span>Des alertes gel, canicule et maladies, et des rappels au bon moment</li>
<li><span aria-hidden="true">🤖</span>Avec Premium : robots tondeuses, arrosage et capteurs connectés</li></ul>
<h2 id="visuels">Visuels à télécharger</h2>
<p>Tous les visuels sont aussi dans le <a href="${KIT_PRESSE}" download data-kit="kit">kit presse</a>, avec un texte de présentation.</p>
<div class="visuels">${visuels}</div>
<p class="note">Libres d'utilisation pour parler de Mongazon360, avec la mention « Mongazon360 ».</p>
<h2 id="partenaires">Marques et professionnels</h2>
<div class="duo"><section class="carte"><h3>Marques d'équipements</h3><p>Mongazon360 se connecte aux robots tondeuses et à l'arrosage Husqvarna et Gardena, et aux stations météo Ecowitt (offre Premium). Votre marque veut être compatible ?</p>
<p><a class="lien" href="mailto:${EDITEUR.email}?subject=Partenariat%20marque">Écrivez-nous ›</a></p></section>
<section class="carte"><h3>Paysagistes et jardiniers</h3><p>Recevez des demandes de clients près de chez vous avec « Trouver un pro »${DEMANDES_OUVERTES ? "" : ", qui ouvre au printemps 2027"}.</p>
<p><a class="lien" href="/partenaires">Devenir partenaire ›</a></p></section></div>
<h2 id="questions">Questions fréquentes</h2>
<div class="faq"><div class="qr"><h3>L'application est-elle gratuite ?</h3><p>Oui. Sans compte : la météo du jour de sa commune, le conseil de Bob du jour, un diagnostic photo d'essai et tous les articles. Le compte gratuit ajoute le plan d'entretien jour par jour, les conseils et alertes, et les parcours semis et regarnissage. Premium (${euros(PRIX.prixMensuel)} par mois ou ${euros(PRIX.prixAnnuel)} par an) ajoute le diagnostic photo, le plan annuel complet, la météo complète et les équipements connectés.</p></div>
<div class="qr"><h3>Sur quels appareils ?</h3><p>Sur le web, à l'adresse mongazon360.fr, sur téléphone comme sur ordinateur, et sur Android avec l'application de Google Play.</p></div>
<div class="qr"><h3>D'où viennent les conseils ?</h3><p>D'une même base agronomique, construite et tenue à jour par l'équipe : les gestes de l'année pour 7 zones climatiques de France, les règles de chaque type de gazon, les maladies et les ravageurs. Les articles et l'application ne la contredisent jamais.</p></div>
<div class="qr"><h3>Qui est derrière Mongazon360 ?</h3><p>Jordan, son fondateur. Son histoire et sa méthode : <a href="/a-propos">Qui sommes-nous</a> ; l'éditeur est présenté dans les <a href="/mentions-legales">mentions légales</a>.</p></div></div>
<h2 id="contact">Contact presse</h2>
<div class="carte contact"><p><b>Jordan</b>, fondateur de Mongazon360</p><p><a href="mailto:${EDITEUR.email}?subject=Presse">${EDITEUR.email}</a></p><p><a href="tel:${EDITEUR.telephone.replace(/\s/g, "")}">${EDITEUR.telephone}</a></p></div>
</article>`);
  const cote = `<aside class="cote"><div class="appcote"><span aria-hidden="true">📦</span><b>Le kit presse</b><p>Logo, Bob, captures de l'application et photos de notre pelouse, avant et après, dans un seul fichier.</p><a class="btn" href="${KIT_PRESSE}" download data-kit="kit">Télécharger</a></div>
${surCettePage(parties)}
<div class="contact-cote"><b>Contact presse</b>${EDITEUR.email}<br />${EDITEUR.telephone}</div></aside>`;
  const body = `<div class="colonnes"><div class="col">${article}</div>${cote}</div>${SCRIPT_LECTURE}${scriptPresse()}`;
  return page({ title: "Presse — Mongazon360®", description, path: "/presse", ogType: "website", jsonLd, body, campagne: "presse",
    lecture: true, sobre: true, avant, style: CSS_MAGAZINE + CSS_LECTURE + CSS_CARTES + CSS_PRESSE });
}

// ── « Besoin d'un pro ? », dans les articles listés dans src/lib/trouverUnPro.json ─────────────────────────────────────
// Service ouvert : bouton vers la page « Trouver un pro », travaux de l'article cochés. Fermé (production, enAttente.json) : liste
// d'attente (go de Jordan du 31/10/2026), email, code postal et travaux → /api/send?type=pro-attente (api/trouverUnPro.cjs) ;
// source = origine de la visite, campagne = utm_campaign.
const TROUVER_UN_PRO = JSON.parse(readFileSync(new URL("../src/lib/trouverUnPro.json", import.meta.url), "utf8"));
const CSS_PRO = `
.pro{margin:28px 0;padding:18px;border-radius:16px;background:#fffdf5;border:1px solid #ecd9a8;border-left:5px solid #f9a825}
.pro strong{display:block;font-size:18px;line-height:1.35;color:#5d4300}.pro p{margin:6px 0 12px;font-size:15px;color:#4a4636}
.pro-champs{display:grid;grid-template-columns:2fr 1fr;gap:10px}.pro-champs input{font:inherit;font-size:16px;padding:10px 12px;border:1px solid #d9cfa8;border-radius:10px;width:100%;background:#fff;color:#1f2d24}
.pro-travaux{display:flex;flex-wrap:wrap;gap:6px 18px;margin:10px 0 12px}.pro-travaux label{display:flex;align-items:center;gap:7px;font-size:14px;color:#3b3a2e}
.pro-travaux input{width:18px;height:18px;margin:0}.pro .piege{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
.pro button{border:0;cursor:pointer;font-size:15px;padding:11px 18px}.pro button:disabled{opacity:.6}.pro .pro-etat{margin:8px 0 0;font-size:14px;color:#b3261e}
.pro .pro-etat:empty{display:none}.pro small{display:block;margin-top:10px;font-size:12px;line-height:1.5;color:#6b6754}.pro small a{color:#6b6754}
.pro .pro-merci{margin:8px 0 0;font-weight:700;color:#2e7d32}@media(max-width:520px){.pro-champs{grid-template-columns:1fr}}`;

function encartPro(slug) {
  const travaux = TROUVER_UN_PRO.articles[slug];
  if (!travaux) return "";
  if (DEMANDES_OUVERTES) return `<aside class="pro"><strong>🧑‍🌾 Pas le temps ou pas l'envie de le faire vous-même ?</strong>
<p>Décrivez vos travaux en deux minutes : ${TROUVER_UN_PRO.maxPros} paysagistes au plus de votre secteur vous appellent. C'est gratuit et sans engagement.</p>
<a class="btn" href="/trouver-un-pro?page=${slug}#travaux=${travaux.join(",")}">Décrire mes travaux</a></aside>`;
  return `<aside class="pro" data-page="conseils/${slug}"><strong>🧑‍🌾 Pas le temps ou pas l'envie de le faire vous-même ?</strong>
<p>« Trouver un pro » ouvre ${TROUVER_UN_PRO.ouverture} dans Mongazon360 : un paysagiste ou un jardinier de votre secteur pour ces travaux. Laissez votre email, on vous prévient à l'ouverture.</p>
<form><div class="pro-champs"><input type="email" name="email" placeholder="Votre email" aria-label="Votre email" required maxlength="120" autocomplete="email" />
<input name="code_postal" placeholder="Code postal" aria-label="Code postal" required inputmode="numeric" maxlength="5" pattern="[0-9]{5}" autocomplete="postal-code" /></div>
<div class="pro-travaux">${travaux.map(t => `<label><input type="checkbox" name="travaux" value="${t}" checked />${esc(SERVICES_PARTENAIRES[t])}</label>`).join("")}</div>
<label class="piege" aria-hidden="true">Ne pas remplir<input name="piege" tabindex="-1" autocomplete="off" /></label>
<button class="btn" type="submit">Être prévenu</button><p class="pro-etat" role="status" aria-live="polite"></p>
<small>Une confirmation maintenant, puis un email à l'ouverture, rien d'autre. Vos coordonnées ne sont jamais transmises à un pro sans votre demande. <a href="/confidentialite">Confidentialité</a></small></form>
<p class="pro-merci" hidden>✅ C'est noté : on vous prévient dès l'ouverture de « Trouver un pro ».</p></aside>
<script>(function(){
var a=document.querySelector(".pro"),f=a.querySelector("form"),etat=a.querySelector(".pro-etat"),b=f.querySelector("button"),ouvert=Date.now();
var p=new URLSearchParams(location.search),cap=null;try{cap=JSON.parse(sessionStorage.getItem("mg360_utm_capture"));}catch(e){}
f.addEventListener("submit",function(ev){ev.preventDefault();var d=new FormData(f);
var corps={email:String(d.get("email")||"").trim(),code_postal:String(d.get("code_postal")||"").trim(),travaux:d.getAll("travaux"),piege:String(d.get("piege")||""),
duree:Date.now()-ouvert,source:String((cap&&cap.source)||p.get("utm_source")||"direct").slice(0,40),page:a.getAttribute("data-page"),campagne:p.get("utm_campaign")||null};
if(!corps.travaux.length){etat.textContent="Cochez au moins un type de travaux.";return;}
b.disabled=true;etat.textContent="Envoi en cours…";
fetch("/api/send?type=pro-attente",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(corps)})
.then(function(r){return r.json().catch(function(){return {};}).then(function(j){if(!r.ok||!j.ok)throw new Error(j.error||"");});})
.then(function(){f.hidden=true;a.querySelector(".pro-merci").hidden=false;})
.catch(function(e){b.disabled=false;etat.textContent=e.message||"L'inscription n'a pas abouti. Réessayez dans un instant.";});
});})();</script>`;
}

// ── Email du vendredi « Le conseil de la semaine » (décision de Jordan du 1/12/2026) ─────────────────────────────────────
// Encart de chaque article (textes : src/lib/emailSemaine.json, aussi utilisés par l'app et le serveur) : email et case
// d'accord non cochée → /api/send?type=email (api/emailSemaine.cjs), puis confirmation par email ; page /email (non
// indexée) : confirmation, désinscription en un clic, réinscription. Pas de mesure d'audience sur la page /email.
// En cadeau, le calendrier de la pelouse à imprimer (scripts/calendrierImprimer.mjs), tant que son année n'est pas finie :
// encart propre à la page « Le calendrier de ma pelouse », qui y note la région trouvée (data-region), envoyée avec
// l'inscription et reprise dans le lien de confirmation ; sans région, la page /email et l'email proposent les 7.
const { encart: EMAIL_SEMAINE, calendrier: CALENDRIER } = JSON.parse(readFileSync(new URL("../src/lib/emailSemaine.json", import.meta.url), "utf8"));
const ZONES_GAZON = JSON.parse(readFileSync(new URL("../src/lib/zonesGazon.json", import.meta.url), "utf8"));
const annee = (t) => t.replace("{annee}", CALENDRIER.annee);
export const CALENDRIER_OFFERT = CALENDRIER.annee >= +aujourdhui.slice(0, 4) ? CALENDRIER.annee : null;
export const CSS_EMAIL = `
.email{margin:28px 0;padding:18px;border-radius:16px;background:#f1f8f2;border:1px solid #c5e1c8;border-left:5px solid #43a047}
.email strong{display:block;font-size:18px;line-height:1.35;color:#1a4731}.email p{margin:6px 0 12px;font-size:15px;color:#2f4a38}
.email form>input{font:inherit;font-size:16px;padding:10px 12px;border:1px solid #b9d3bd;border-radius:10px;width:100%;background:#fff;color:#1f2d24}
.email button{border:0;cursor:pointer;font-size:15px;padding:11px 18px;margin-top:12px}.email button:disabled{opacity:.6}
.email-accord{display:flex;align-items:flex-start;gap:9px;margin:12px 0 0;font-size:14px;line-height:1.45;color:#2f4a38;cursor:pointer}
.email-accord input{width:19px;height:19px;flex:none;margin:1px 0 0}.email .piege{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden}
.email .email-etat{margin:8px 0 0;font-size:14px;color:#b3261e}.email .email-etat:empty{display:none}
.email small{display:block;margin-top:10px;font-size:12px;line-height:1.5;color:#5b6f61}.email small a{color:#5b6f61}
.email .email-merci{margin:8px 0 0;font-weight:700;color:#2e7d32}
.email.cadeau{display:grid;grid-template-columns:minmax(0,1fr) 150px;column-gap:24px;align-items:start;scroll-margin-top:84px}.email.cadeau>*{grid-column:1}.email p.offre{margin:0 0 14px;font-weight:600;color:#1a4731}
.email.cadeau img{grid-column:2;grid-row:1/4;align-self:center;width:150px;height:auto;margin:0 6px 0 0;border-radius:6px;box-shadow:0 8px 22px rgba(26,71,49,.24);transform:rotate(2deg)}
@media(max-width:620px){.email button{width:100%}.email.cadeau{display:block}.email.cadeau img{float:right;width:96px;margin:4px 0 10px 16px}.email.cadeau form{clear:both}}`;

// Formulaire d'un encart « .email » (email du vendredi, alerte « première tonte » : scripts/alerteTonte.mjs), puis son envoi à
// /api/send?type=<type>. propre(formulaire) : ce que l'encart ajoute à la demande, ou le message qui l'arrête. Demande acceptée comptée
// à part (étape de funnel_events, avec la visite) : l'adresse email n'accompagne jamais la mesure. Email de confirmation qui part plus
// tard (api/confirmations.cjs) : la réponse porte le message à montrer à la place de « merci »
export const formulaireEmail = ({ accord, facultatif, bouton, petit, merci }) => `<form><input type="email" name="email" placeholder="${t("Votre email")}" aria-label="${t("Votre email")}" required maxlength="120" autocomplete="email" />
${accord ? `<label class="email-accord"><input type="checkbox" name="accord" /><span>${facultatif ? "<b>Facultatif :</b> " : ""}${typo(esc(accord))}</span></label>
` : ""}<label class="piege" aria-hidden="true">${t("Ne pas remplir")}<input name="piege" tabindex="-1" autocomplete="off" /></label>
<button class="btn" type="submit">${esc(bouton)}</button>
<p class="email-etat" role="status" aria-live="polite"></p>
<small>${typo(esc(petit))} <a href="${langueSite().legal.confidentialite}">${t("Confidentialité")}</a></small></form>
<p class="email-merci" hidden>📬 ${typo(esc(merci))}</p>`;
export const scriptInscription = () => `function inscrire(a,type,etape,propre){var f=a.querySelector("form"),etat=a.querySelector(".email-etat"),merci=a.querySelector(".email-merci"),envoye=merci.textContent,b=f.querySelector("button"),ouvert=Date.now(),U="${SUPABASE_URL}",A="${SUPABASE_ANON}";
f.addEventListener("submit",function(ev){ev.preventDefault();var p=new URLSearchParams(location.search),cap=null,vis=null,ajout=propre(f);
if(typeof ajout==="string"){etat.textContent=ajout;return;}
try{cap=JSON.parse(sessionStorage.getItem("mg360_utm_capture"));vis=sessionStorage.getItem("mg360_visite");}catch(e){}
var d={email:f.email.value.trim(),piege:f.piege.value,duree:Date.now()-ouvert,source:String((cap&&cap.source)||p.get("utm_source")||"direct").slice(0,40),page:a.getAttribute("data-page"),campagne:p.get("utm_campaign")||null};
b.disabled=true;etat.textContent=${JSON.stringify(t("Envoi en cours…"))};
fetch("/api/send?type="+type,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(Object.assign(d,ajout))})
.then(function(r){return r.json().catch(function(){return {};}).then(function(j){if(!r.ok||!j.ok)throw {refus:j.error};return j.message;});})
.then(function(plusTard){b.disabled=false;etat.textContent="";f.hidden=true;merci.textContent=plusTard?"📬 "+plusTard:envoye;merci.hidden=false;
if(U&&A&&!navigator.webdriver&&!${ROBOT_UA}.test(navigator.userAgent))fetch(U+"/rest/v1/funnel_events",{method:"POST",keepalive:true,headers:{apikey:A,Authorization:"Bearer "+A,"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({step:etape,meta:{page:d.page,source:d.source},path:location.pathname,visite:vis})}).catch(function(){});})
.catch(function(e){b.disabled=false;etat.textContent=e.refus||${JSON.stringify(t("L'inscription n'a pas abouti. Réessayez dans un instant."))};});});}`;

export function encartEmail(page, calendrier = false) {
  const e = EMAIL_SEMAINE, c = CALENDRIER_OFFERT && CALENDRIER, x = calendrier && c ? c.page : e;
  const tete = `<strong>${x === e ? "📬" : "🖨️"} ${typo(esc(x.titre))}</strong><p>${typo(esc(annee(x.texte)))}</p>${
    !c ? "" : x === e ? `<p class="offre">🎁 ${typo(esc(annee(c.cadeau)))}</p>` : `<p class="offre" hidden>📍 Votre région : <span></span></p>`}`;
  return `<aside class="email${c ? " cadeau" : ""}"${x === e ? "" : ` id="recevoir"`} data-page="${esc(page)}">${
    c ? `<img src="${annee(c.apercu)}" alt="${typo(`Aperçu du calendrier ${c.annee} de la pelouse à imprimer`)}" loading="lazy" width="420" height="594" />` : ""}<div>${tete}</div>
${formulaireEmail({ accord: e.accord, bouton: x.bouton, petit: (c || e).petit, merci: (c || e).merci })}</aside>
<script>(function(){var a=document.currentScript.previousElementSibling;
${scriptInscription()}
inscrire(a,"email","email_demande",function(f){return f.accord.checked?{action:"inscription",accord:true,region:a.getAttribute("data-region")||undefined}:${JSON.stringify(typo(e.sansAccord))};});})();</script>`;
}

// Page /email : le lien de confirmation ou de désinscription de nos emails (?confirmer=<jeton> ou ?desinscrire=<jeton>)
// lance l'action à l'ouverture ; un navigateur automatique (analyse des liens par une messagerie) n'a qu'un bouton, pour
// qu'aucune inscription ne soit confirmée ni annulée sans la personne.
const MESSAGES_EMAIL = Object.fromEntries(Object.entries({
  accueil: "Chaque vendredi, le bon geste du moment et l'article de la semaine pour votre pelouse, par email. Pour vous inscrire : l'encart en bas de chaque article Conseils, ou la page « Le calendrier de ma pelouse ».",
  abonne: "✅ C'est confirmé : vous recevrez le conseil de la semaine chaque vendredi matin.",
  reinscrit: "✅ C'est noté : vous recevez de nouveau le conseil de la semaine chaque vendredi.",
  desinscrit: "C'est fait : vous ne recevrez plus ni le conseil de la semaine, ni nos nouveautés, ni nos offres. Une erreur ? Vous pouvez vous réinscrire.",
  dejaDesinscrit: "Vous êtes désinscrit de nos emails. Vous pouvez vous réinscrire.",
  a_confirmer: "Votre inscription n'est pas encore confirmée : utilisez le lien de l'email de confirmation.",
  expire: "Ce lien a expiré (il vaut 30 jours). Inscrivez-vous de nouveau depuis un article Conseils.",
  inconnu: "Ce lien n'est plus valable. Inscrivez-vous de nouveau depuis un article Conseils.",
  apercu: "Aperçu : dans l'email d'un abonné, ce lien le désinscrit en un clic.",
  erreur: "L'opération n'a pas abouti. Réessayez dans un instant.",
  attente: "Un instant…",
}).map(([k, v]) => [k, typo(v)]));

export function emailPage() {
  const description = "Le conseil de la semaine de Mongazon360 : confirmation de l'inscription et désinscription.";
  const jsonLd = { "@context": "https://schema.org", "@type": "WebPage", name: "Le conseil de la semaine", url: `${SITE}/email`, inLanguage: "fr", description };
  const suivi = "utm_source=email&amp;utm_medium=hebdo&amp;utm_campaign=email-page";
  // Calendrier à imprimer, montré après la confirmation : celui de la région du lien d'abord, sinon les 7 au choix
  const calendriers = !CALENDRIER_OFFERT ? "" : `<section id="email-calendrier" class="email-cal" hidden><h2>🖨️ Votre calendrier ${CALENDRIER_OFFERT} à imprimer</h2>
<p class="mien" hidden><a class="btn" href="/calendrier-pelouse">Mon calendrier</a></p><p class="choix-region">${typo("Choisissez votre région :")}</p>
<ul>${Object.entries(ZONES_GAZON).filter(([, z]) => !z.horsFrance).map(([cle, z]) => { const region = cle.replace("_", "-"); return `<li data-region="${region}"><a href="${annee(CALENDRIER.fichier).replace("{region}", region)}"><b>${esc(z.label)}</b><span>${esc([z.regions, z.voisins].filter(Boolean).join(", ") || "Toute l'île")}</span></a></li>`; }).join("")}</ul>
<p>${typo(esc(CALENDRIER.imprimer))}<span class="envoye" hidden> Nous vous l'envoyons aussi par email.</span></p></section>`;
  const body = `<article><h1>📬 Le conseil de la semaine</h1>
<p id="email-etat" class="email-page-etat" role="status" aria-live="polite">${esc(MESSAGES_EMAIL.accueil)}</p>
<p id="email-action" hidden><button class="btn" type="button">Me réinscrire</button></p>${calendriers}
<p class="email-page-suite"><a class="btn" href="/telecharger?${suivi}">📲 Télécharger l'app, gratuite</a> <a href="/conseils?${suivi}">Lire les conseils du moment</a></p></article>
<script>(function(){
var M=${JSON.stringify(MESSAGES_EMAIL)};
var p=new URLSearchParams(location.search),etat=document.getElementById("email-etat"),bloc=document.getElementById("email-action"),b=bloc.querySelector("button");
var action=p.get("confirmer")?"confirmer":p.get("desinscrire")?"desinscrire":"",jeton=p.get("confirmer")||p.get("desinscrire")||"",suivante="reinscrire",region=p.get("region")||undefined,cal=document.getElementById("email-calendrier");
function calendrier(envoye){if(!cal)return;[].forEach.call(cal.querySelectorAll("li"),function(l){if(l.getAttribute("data-region")!==region)return;var m=cal.querySelector(".mien");
m.firstChild.href=l.firstChild.href;m.firstChild.textContent="Ouvrir mon calendrier, région "+l.querySelector("b").textContent;m.hidden=false;l.hidden=true;cal.querySelector(".choix-region").textContent="Un autre jardin, une autre région\u00a0?";});
cal.querySelector(".envoye").hidden=!envoye;cal.hidden=false;}
function envoyer(a){etat.textContent=M.attente;bloc.hidden=true;
fetch("/api/send?type=email",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:a,jeton:jeton,region:region})})
.then(function(r){return r.json();}).then(function(j){
etat.textContent=j.etat==="abonne"?(a==="reinscrire"?M.reinscrit:M.abonne):j.etat==="desinscrit"?(a==="desinscrire"?M.desinscrit:M.dejaDesinscrit):(M[j.etat]||M.erreur);
if(a==="confirmer"&&j.etat==="abonne")calendrier(j.calendrier);
suivante="reinscrire";b.textContent="Me réinscrire";bloc.hidden=j.etat!=="desinscrit";})
.catch(function(){etat.textContent=M.erreur;});}
b.addEventListener("click",function(){envoyer(suivante);});
if(!action)return;
if(jeton==="apercu"){etat.textContent=M.apercu;return;}
if(navigator.webdriver||${ROBOT_UA}.test(navigator.userAgent)){suivante=action;b.textContent=action==="confirmer"?"Confirmer mon inscription":"Me désinscrire";bloc.hidden=false;return;}
envoyer(action);
})();</script>`;
  return page({ title: "Le conseil de la semaine — Mongazon360®", description, path: "/email", ogType: "website", jsonLd, body,
    campagne: "email-page", noindex: true, sobre: true,
    style: `.email-page-etat{font-size:18px;line-height:1.6}.email-page-suite{display:flex;flex-wrap:wrap;align-items:center;gap:16px;margin-top:24px}
.email-cal{margin:26px 0;padding:20px 22px;border-radius:18px;background:#f1f8f2;border:1px solid #c5e1c8}.email-cal h2{margin:0 0 12px}.email-cal p{margin:0 0 12px}.email-cal p:last-child{margin:12px 0 0;font-size:15px;color:#3b4d41}
.email-cal ul{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px;margin:0;padding:0;list-style:none}.email-cal li{margin:0}.email-cal li a{display:block;height:100%;padding:11px 14px;border-radius:12px;background:#fff;border:1px solid #cfe3d3;text-decoration:none}.email-cal li a:hover{border-color:#2e7d32}
.email-cal li b{display:block;color:#1a4731}.email-cal li span{display:block;font-size:13.5px;line-height:1.4;color:#5b6f61}` });
}
