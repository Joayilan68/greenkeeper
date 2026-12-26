// scripts/telechargerApp.mjs — page « Télécharger l'app » (/telecharger ; demande de Jordan du 24/12/2026 : les emails doivent
// proposer de télécharger l'app) : une seule adresse pour les emails, les publications et le papier. La page montre d'abord
// l'appareil qui l'ouvre : bouton Google Play sur Android, 3 gestes sur iPhone (l'app s'installe depuis le site, sans App
// Store), code à scanner sur ordinateur ; sans JavaScript, tout est visible. Ajoutée à l'écran d'accueil d'un iPhone, elle
// ouvre l'app (manifeste : option « installable » du gabarit).
// Gestes de l'iPhone : aide d'Apple (support.apple.com/guide/iphone, « Ouvrir un site web en tant qu'app web », lue le
// 24/12/2026). Image de l'app : vraie capture, public/images/app/aujourdhui.webp, à refaire si l'écran change.
// Code à scanner : tracé du lien LIEN_QR (paquet npm « qrcode », version 4, correction M, relu avec « jsqr »).
// Mesure : étape « app_telecharger » de funnel_events, au premier geste d'une personne, robots et comptes connectés exclus ;
// meta.action : « vue » (une fois par onglet), « google_play » ou « ouvrir » ; meta.appareil, meta.source et meta.campagne.
import { readFileSync } from "node:fs";
import { page, lien, esc, typo, enTete, SOURCES, SUPABASE_URL, SUPABASE_ANON, HUMAIN, CSS_MAGAZINE, CSS_LECTURE,
  CSS_CARTES } from "./conseils-template.mjs";
import { sourceVisite } from "../src/lib/origineVisite.mjs";
import { LIEN_PLAY, ROBOT_UA, PAQUET_ANDROID } from "../src/lib/platform.js";

const SITE = "https://mongazon360.fr";
const CHEMIN = "/telecharger";
const CAMPAGNE = "telecharger";
const PRIX = JSON.parse(readFileSync(new URL("../src/lib/offreSaison.json", import.meta.url), "utf8"));
const euros = (n) => `${n.toFixed(2).replace(".", ",")} €`;
export const LIEN_QR = `${SITE}${CHEMIN}?utm_source=qr`;
const QR = { taille: 33, trace: "M0 0h7v1h-7zM9 0h2v1h-2zM13 0h1v1h-1zM16 0h2v1h-2zM19 0h5v1h-5zM26 0h7v1h-7zM0 1h1v1h-1zM6 1h1v1h-1zM9 1h2v1h-2zM13 1h3v1h-3zM17 1h1v1h-1zM21 1h2v1h-2zM26 1h1v1h-1zM32 1h1v1h-1zM0 2h1v1h-1zM2 2h3v1h-3zM6 2h1v1h-1zM8 2h1v1h-1zM13 2h1v1h-1zM15 2h1v1h-1zM17 2h6v1h-6zM24 2h1v1h-1zM26 2h1v1h-1zM28 2h3v1h-3zM32 2h1v1h-1zM0 3h1v1h-1zM2 3h3v1h-3zM6 3h1v1h-1zM8 3h1v1h-1zM11 3h1v1h-1zM14 3h1v1h-1zM16 3h1v1h-1zM20 3h1v1h-1zM24 3h1v1h-1zM26 3h1v1h-1zM28 3h3v1h-3zM32 3h1v1h-1zM0 4h1v1h-1zM2 4h3v1h-3zM6 4h1v1h-1zM8 4h3v1h-3zM15 4h1v1h-1zM18 4h1v1h-1zM22 4h2v1h-2zM26 4h1v1h-1zM28 4h3v1h-3zM32 4h1v1h-1zM0 5h1v1h-1zM6 5h1v1h-1zM8 5h2v1h-2zM12 5h1v1h-1zM15 5h4v1h-4zM20 5h1v1h-1zM26 5h1v1h-1zM32 5h1v1h-1zM0 6h7v1h-7zM8 6h1v1h-1zM10 6h1v1h-1zM12 6h1v1h-1zM14 6h1v1h-1zM16 6h1v1h-1zM18 6h1v1h-1zM20 6h1v1h-1zM22 6h1v1h-1zM24 6h1v1h-1zM26 6h7v1h-7zM8 7h2v1h-2zM11 7h1v1h-1zM14 7h2v1h-2zM18 7h1v1h-1zM21 7h1v1h-1zM23 7h2v1h-2zM0 8h1v1h-1zM2 8h5v1h-5zM9 8h2v1h-2zM12 8h4v1h-4zM17 8h2v1h-2zM22 8h1v1h-1zM24 8h1v1h-1zM26 8h5v1h-5zM0 9h1v1h-1zM3 9h2v1h-2zM8 9h1v1h-1zM10 9h1v1h-1zM14 9h1v1h-1zM16 9h1v1h-1zM18 9h3v1h-3zM23 9h1v1h-1zM26 9h2v1h-2zM29 9h4v1h-4zM0 10h1v1h-1zM2 10h3v1h-3zM6 10h4v1h-4zM12 10h1v1h-1zM15 10h2v1h-2zM18 10h1v1h-1zM21 10h2v1h-2zM25 10h2v1h-2zM28 10h1v1h-1zM30 10h2v1h-2zM0 11h1v1h-1zM3 11h1v1h-1zM5 11h1v1h-1zM8 11h1v1h-1zM12 11h1v1h-1zM14 11h1v1h-1zM19 11h5v1h-5zM25 11h2v1h-2zM28 11h4v1h-4zM1 12h3v1h-3zM5 12h4v1h-4zM10 12h1v1h-1zM12 12h1v1h-1zM15 12h1v1h-1zM18 12h2v1h-2zM22 12h1v1h-1zM24 12h2v1h-2zM29 12h1v1h-1zM31 12h1v1h-1zM1 13h1v1h-1zM3 13h3v1h-3zM8 13h1v1h-1zM10 13h1v1h-1zM12 13h6v1h-6zM20 13h1v1h-1zM22 13h2v1h-2zM25 13h2v1h-2zM30 13h3v1h-3zM1 14h1v1h-1zM4 14h1v1h-1zM6 14h2v1h-2zM9 14h3v1h-3zM13 14h2v1h-2zM17 14h1v1h-1zM19 14h1v1h-1zM22 14h1v1h-1zM24 14h3v1h-3zM31 14h1v1h-1zM3 15h2v1h-2zM7 15h1v1h-1zM10 15h4v1h-4zM16 15h1v1h-1zM19 15h8v1h-8zM28 15h1v1h-1zM30 15h1v1h-1zM2 16h3v1h-3zM6 16h2v1h-2zM9 16h1v1h-1zM11 16h2v1h-2zM14 16h1v1h-1zM17 16h1v1h-1zM19 16h1v1h-1zM22 16h1v1h-1zM24 16h2v1h-2zM27 16h3v1h-3zM32 16h1v1h-1zM0 17h1v1h-1zM2 17h2v1h-2zM8 17h3v1h-3zM12 17h3v1h-3zM16 17h2v1h-2zM19 17h1v1h-1zM21 17h1v1h-1zM23 17h1v1h-1zM26 17h2v1h-2zM29 17h2v1h-2zM32 17h1v1h-1zM0 18h1v1h-1zM3 18h2v1h-2zM6 18h1v1h-1zM8 18h2v1h-2zM12 18h1v1h-1zM14 18h4v1h-4zM21 18h1v1h-1zM24 18h1v1h-1zM27 18h2v1h-2zM30 18h2v1h-2zM0 19h5v1h-5zM7 19h1v1h-1zM9 19h1v1h-1zM11 19h8v1h-8zM21 19h3v1h-3zM25 19h8v1h-8zM1 20h1v1h-1zM4 20h3v1h-3zM9 20h2v1h-2zM12 20h1v1h-1zM15 20h2v1h-2zM20 20h1v1h-1zM22 20h2v1h-2zM25 20h1v1h-1zM27 20h3v1h-3zM31 20h1v1h-1zM0 21h1v1h-1zM2 21h1v1h-1zM5 21h1v1h-1zM10 21h6v1h-6zM18 21h1v1h-1zM22 21h2v1h-2zM26 21h1v1h-1zM29 21h1v1h-1zM32 21h1v1h-1zM0 22h1v1h-1zM3 22h1v1h-1zM5 22h4v1h-4zM10 22h1v1h-1zM13 22h1v1h-1zM15 22h2v1h-2zM20 22h1v1h-1zM22 22h1v1h-1zM25 22h3v1h-3zM29 22h1v1h-1zM31 22h1v1h-1zM0 23h1v1h-1zM2 23h4v1h-4zM12 23h4v1h-4zM18 23h1v1h-1zM21 23h1v1h-1zM25 23h1v1h-1zM29 23h2v1h-2zM0 24h1v1h-1zM3 24h1v1h-1zM6 24h1v1h-1zM8 24h2v1h-2zM11 24h1v1h-1zM13 24h3v1h-3zM17 24h1v1h-1zM20 24h1v1h-1zM24 24h6v1h-6zM8 25h3v1h-3zM12 25h2v1h-2zM16 25h1v1h-1zM18 25h2v1h-2zM21 25h2v1h-2zM24 25h1v1h-1zM28 25h1v1h-1zM30 25h1v1h-1zM32 25h1v1h-1zM0 26h7v1h-7zM10 26h1v1h-1zM13 26h1v1h-1zM15 26h1v1h-1zM18 26h1v1h-1zM23 26h2v1h-2zM26 26h1v1h-1zM28 26h1v1h-1zM30 26h2v1h-2zM0 27h1v1h-1zM6 27h1v1h-1zM8 27h3v1h-3zM14 27h3v1h-3zM19 27h3v1h-3zM23 27h2v1h-2zM28 27h3v1h-3zM32 27h1v1h-1zM0 28h1v1h-1zM2 28h3v1h-3zM6 28h1v1h-1zM8 28h1v1h-1zM10 28h4v1h-4zM18 28h1v1h-1zM21 28h1v1h-1zM24 28h6v1h-6zM0 29h1v1h-1zM2 29h3v1h-3zM6 29h1v1h-1zM8 29h5v1h-5zM14 29h3v1h-3zM20 29h2v1h-2zM23 29h1v1h-1zM25 29h1v1h-1zM28 29h5v1h-5zM0 30h1v1h-1zM2 30h3v1h-3zM6 30h1v1h-1zM8 30h3v1h-3zM13 30h1v1h-1zM19 30h1v1h-1zM23 30h1v1h-1zM26 30h2v1h-2zM29 30h2v1h-2zM0 31h1v1h-1zM6 31h1v1h-1zM10 31h3v1h-3zM16 31h1v1h-1zM19 31h5v1h-5zM25 31h2v1h-2zM28 31h3v1h-3zM0 32h7v1h-7zM8 32h3v1h-3zM12 32h1v1h-1zM14 32h1v1h-1zM17 32h1v1h-1zM19 32h2v1h-2zM23 32h5v1h-5zM29 32h1v1h-1zM31 32h1v1h-1z" };

// attribut : « data-pour » (montré sur cet appareil seulement) ou « data-sans » (caché sur cet appareil)
const ouvrir = (texte, classe, attribut = "") => `<a class="${classe}"${attribut && ` ${attribut}`} href="${lien("/", "app-telecharger", CAMPAGNE)}" data-app="ouvrir">${texte}</a>`;
const googlePlay = (attribut = "") => `<a class="btn"${attribut && ` ${attribut}`} href="${LIEN_PLAY}&amp;referrer=utm_source%3Dsite%26utm_medium%3Dtelecharger" data-app="google_play">Télécharger sur Google Play</a>`;
// Le bouton de l'appareil qui lit la page (les 4 sont dans la page, un seul est montré)
const BOUTONS = `${googlePlay('data-pour="android"')}<a class="btn" data-pour="iphone" href="#iphone">Installer sur mon iPhone, en 3 gestes</a><a class="btn" data-pour="ordinateur" href="#ordinateur">L'avoir sur mon téléphone</a>${ouvrir("Ouvrir l'accueil", "btn", 'data-pour="app"')}`;

// Ce que voit chaque appareil : éléments [data-pour], selon l'attribut posé tout en haut de la page par APPAREIL
const APPAREILS = ["android", "iphone", "ordinateur", "app"];
const APPAREIL = `<script>(function(){var u=navigator.userAgent||"",d=document.documentElement,ios=/iPhone|iPad|iPod/.test(u)||(/Macintosh/.test(u)&&navigator.maxTouchPoints>1);
var app=matchMedia("(display-mode: standalone)").matches||navigator.standalone===true||(document.referrer||"").indexOf("android-app://${PAQUET_ANDROID}")===0;
d.setAttribute("data-appareil",app?"app":ios||location.hash==="#iphone"?"iphone":/Android/i.test(u)?"android":"ordinateur");})();</script>`;
const CSS = `
html:not([data-appareil]) [data-pour=ordinateur],html:not([data-appareil]) [data-pour=app]{display:none}
${APPAREILS.map(a => `html[data-appareil=${a}] [data-pour]:not([data-pour=${a}])`).join(",")},html[data-appareil=app] [data-sans=app]{display:none}
.appareils{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
.appareil{padding:22px;border:1px solid #dfe8e1;border-radius:22px;background:#fff;box-shadow:0 8px 24px rgba(26,71,49,.06);scroll-margin-top:90px}
.lecture article .appareil h2{margin:0 0 8px;font-size:23px}.lecture article .appareil h2::before{display:none}.lecture article .appareil p{margin:0 0 14px;font-size:16px;line-height:1.6}
.appareil .btn{display:inline-block;padding:14px 24px;border-radius:14px;font-size:17px;line-height:1.35;white-space:normal;text-align:center}.lecture article .appareil .petit{margin:12px 0 0;font-size:14px;line-height:1.5;color:#5b6f61}
#ordinateur{grid-column:1/-1;order:3}#ordinateur .scan{display:grid;grid-template-columns:172px minmax(0,1fr);gap:24px;align-items:center}
.qr-code{display:block;width:172px;height:172px;padding:10px;border:1px solid #dfe8e1;border-radius:18px;background:#fff;box-sizing:border-box}
${["android", "iphone", "ordinateur"].map(a => `html[data-appareil=${a}] #${a}`).join(",")}{order:-1;grid-column:1/-1;border:2px solid #43a047}
${["android", "iphone"].map(a => `html[data-appareil=${a}] #ordinateur .scan`).join(",")}{display:block}${["android", "iphone"].map(a => `html[data-appareil=${a}] .qr-code,html[data-appareil=${a}] .pour-scan`).join(",")}{display:none}
.gestes{display:grid;gap:12px;margin:0;padding:0;list-style:none;counter-reset:g}
.lecture article .gestes li{counter-increment:g;display:grid;grid-template-columns:38px minmax(0,1fr);gap:14px;margin:0;font-size:16.5px;line-height:1.45}
.gestes li::before{content:counter(g);display:flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:50%;background:#43a047;color:#fff;font-weight:800}
.gestes small{display:block;margin-top:3px;font-size:14px;line-height:1.45;color:#5b6f61}.gestes svg{width:20px;height:20px;margin:0 3px;vertical-align:-3px}
.poche{display:grid;grid-template-columns:270px minmax(0,1fr);gap:34px;align-items:center;margin:18px 0}
.telephone{margin:0}.telephone img{display:block;width:100%;height:auto;border:9px solid #10261a;border-radius:38px;box-sizing:border-box;box-shadow:0 20px 44px rgba(26,71,49,.25)}
.telephone figcaption{margin-top:10px;text-align:center;font-size:13px;color:#5b6f61}
.lecture .colonne{max-width:900px;margin:0 auto}
.magasin{display:flex;gap:14px;align-items:center}.magasin img{flex:none;width:64px;height:64px;border-radius:15px;box-shadow:0 4px 12px rgba(26,71,49,.2)}.magasin b{display:block;font-size:18px;line-height:1.3;color:#1a4731}
.pret{margin:44px 0 0;padding:28px 24px;border-radius:22px;background:linear-gradient(135deg,#1a4731,#0f2e1f);text-align:center}.lecture article .pret h2{margin:0 0 6px;font-size:24px;color:#fff}.lecture article .pret h2::before{display:none}
.lecture article .pret p{margin:0 0 18px;color:#cfe3d3;font-size:16px}.pret .btn{display:inline-block;padding:14px 24px;border-radius:14px;font-size:17px;line-height:1.35;white-space:normal}
@media(max-width:760px){.appareils{grid-template-columns:minmax(0,1fr)}.appareil{padding:18px}.poche{grid-template-columns:minmax(0,1fr);gap:20px}.telephone{width:240px;margin:0 auto}
.appareil .btn{display:block}#ordinateur .scan{grid-template-columns:minmax(0,1fr);justify-items:center;text-align:center}}`;

const PARTAGER = `<svg viewBox="0 0 24 24" fill="none" stroke="#1565c0" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="icône Partager"><path d="M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2"/></svg>`;

const QUESTIONS = [
  ["L'app est-elle gratuite ?", `Oui, sans carte bancaire. Le compte gratuit donne votre plan d'entretien jour par jour, les conseils et les alertes. Premium (${euros(PRIX.prixMensuel)} par mois ou ${euros(PRIX.prixAnnuel)} par an) ajoute le diagnostic photo de Bob, l'arrosage calculé et vos équipements connectés, avec 7 jours offerts pour essayer.`],
  ["Pourquoi n'est-elle pas dans l'App Store ?", "Sur iPhone, elle s'installe directement depuis ce site, en 3 gestes : mêmes écrans, même compte, et toujours la dernière version sans mise à jour à faire."],
  ["Faut-il créer un compte ?", "Pas pour commencer : la météo du jour, le conseil de Bob, un diagnostic photo d'essai et tous les guides sont en accès libre. Le compte garde votre jardin et vos réglages, sur le téléphone comme sur l'ordinateur."],
  ["Comment recevoir les alertes sur mon téléphone ?", "À la première ouverture, acceptez les notifications quand l'app vous le propose. Sur iPhone, ouvrez-la depuis son icône : les notifications demandent iOS 16.4 ou plus récent."],
];

const script = () => `<script>(function(){
var p=new URLSearchParams(location.search),cap=null,d=document,a=d.documentElement.getAttribute("data-appareil");
try{cap=JSON.parse(sessionStorage.getItem("mg360_utm_capture"));}catch(e){}
${sourceVisite}
var source=(!p.get("utm_source")&&cap&&cap.source||sourceVisite(${SOURCES},p.get("utm_source"),document.referrer||"")).slice(0,40);
var campagne=String(p.get("utm_campaign")||(cap&&cap.campaign)||"").slice(0,80)||null;
/* Google Play reçoit l'origine du visiteur : installations par origine dans la Play Console */
[].forEach.call(d.querySelectorAll('[data-app="google_play"]'),function(l){l.href=l.href.split("&referrer=")[0]+"&referrer="+encodeURIComponent("utm_source="+source+"&utm_medium=telecharger"+(campagne?"&utm_campaign="+campagne:""));});
var U="${SUPABASE_URL}",A="${SUPABASE_ANON}";
if(!U||!A||/__client_uat=[1-9]/.test(d.cookie)||navigator.webdriver||${ROBOT_UA}.test(navigator.userAgent))return;
${HUMAIN}
function note(action){setTimeout(function(){var vis=null;try{vis=sessionStorage.getItem("mg360_visite");}catch(e){}
fetch(U+"/rest/v1/funnel_events",{method:"POST",keepalive:true,headers:{apikey:A,Authorization:"Bearer "+A,"Content-Type":"application/json",Prefer:"return=minimal"},
body:JSON.stringify({step:"app_telecharger",meta:{action:action,appareil:a,source:source,campagne:campagne},path:location.pathname,visite:vis})}).catch(function(){});},0);}
humain(function(){try{if(sessionStorage.getItem("mg360_telecharger"))return;sessionStorage.setItem("mg360_telecharger","1");}catch(e){}note("vue");});
d.addEventListener("click",function(e){var l=e.target.closest&&e.target.closest("[data-app]");if(l)note(l.getAttribute("data-app"));},true);
})();</script>`;

export function telechargerPage() {
  const titre = "Télécharger l'app Mongazon360";
  const description = "Installez l'app Mongazon360, gratuite : sur Android avec Google Play, sur iPhone en 3 gestes. Chaque jour, quoi faire dans votre pelouse selon votre météo.";
  const jsonLd = { "@context": "https://schema.org", "@graph": [
    { "@type": "MobileApplication", name: "Mongazon360", url: `${SITE}${CHEMIN}`, installUrl: LIEN_PLAY, operatingSystem: "Android, iOS",
      applicationCategory: "LifestyleApplication", inLanguage: "fr", image: `${SITE}/icon-512x512.png`, description,
      offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" } },
    { "@type": "FAQPage", mainEntity: QUESTIONS.map(([q, r]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: r } })) },
    { "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Accueil", item: `${SITE}/` },
      { "@type": "ListItem", position: 2, name: "Télécharger l'app", item: `${SITE}${CHEMIN}` }] }] };
  const avant = APPAREIL + enTete({ id: "titre-telecharger", photo: "/images/presse/bandeau.webp", page: "Télécharger l'app",
    puces: [["android", "🤖 Android"], ["iphone", "🍏 iPhone"], ["ordinateur", "💻 Ordinateur"]], titre: "Le bon geste, au\u00a0bon\u00a0moment, pour\u00a0votre\u00a0pelouse",
    chapo: "Chaque jour, l'app vous dit quoi faire et quand, selon la météo de votre commune. Elle vous prévient avant le gel, la canicule et la pluie. Gratuite, sans carte bancaire.",
    actions: BOUTONS + ouvrir("Essayer sans installer", "sec", 'data-sans="app"') });
  const article = typo(`<article>
<div class="appareils">
<section class="appareil" id="android"><h2>🤖 Sur Android</h2><p class="magasin"><img src="/icon-192x192.png" alt="" width="64" height="64" /><span><b>Mongazon360</b>Gratuite, sur Google Play</span></p>
<p>Touchez « Installer » : elle arrive sur votre écran d'accueil, à côté de vos autres apps.</p>${googlePlay()}</section>
<section class="appareil" id="iphone"><h2>🍏 Sur iPhone et iPad</h2>
<ol class="gestes"><li><div>Ouvrez cette page dans <b>Safari</b><small>Vous venez d'un email ou de Facebook ? Touchez la boussole, ou « Ouvrir dans Safari ».</small></div></li>
<li><div>Touchez <b>Partager</b> ${PARTAGER}<small>En bas ou en haut de l'écran. Pas de bouton Partager ? Touchez d'abord « ••• ».</small></div></li>
<li><div>Choisissez <b>« Sur l'écran d'accueil »</b>, puis <b>« Ajouter »</b><small>Faites défiler la liste si vous ne le voyez pas.</small></div></li></ol>
<p class="petit">C'est prêt : ouvrez l'app depuis son icône.</p></section>
<section class="appareil" id="ordinateur"><h2>💻 Sur ordinateur</h2>
<div class="scan"><svg class="qr-code" viewBox="0 0 ${QR.taille} ${QR.taille}" role="img" aria-label="Code à scanner : ${esc(LIEN_QR.replace("https://", "").split("?")[0])}" shape-rendering="crispEdges"><path d="${QR.trace}" fill="#10261a"/></svg>
<div><p class="pour-scan"><b>Scannez ce code</b> avec l'appareil photo de votre téléphone : la page s'ouvre au bon endroit, Android ou iPhone. Vous pouvez aussi taper <b>mongazon360.fr/telecharger</b> sur le téléphone.</p>
<p>Sur l'ordinateur, il n'y a rien à installer : l'app s'ouvre dans le navigateur, avec le même compte que sur le téléphone.</p>
${ouvrir("Ouvrir l'app ici", "btn")}</div></div></section></div>
<h2 id="chaque-jour">Ce qu'elle fait pour vous, chaque jour</h2>
<div class="poche"><figure class="telephone"><img src="/images/app/aujourdhui.webp" alt="L'écran Aujourd'hui de l'app : météo du jour, arrosage recommandé, tonte à 5-6 cm" width="600" height="954" loading="lazy" /><figcaption>Un jour de mai, avec Premium</figcaption></figure>
<ul class="fonctions"><li><span aria-hidden="true">📅</span><div><b>Le bon geste, au bon moment.</b> Tonte, engrais, semis : l'app attend la bonne météo avant de vous le proposer.</div></li>
<li><span aria-hidden="true">🔔</span><div><b>Prévenu avant qu'il soit trop tard.</b> Gel, canicule, forte pluie : l'alerte arrive sur votre téléphone, même app fermée.</div></li>
<li><span aria-hidden="true">📸</span><div><b>Une tache suspecte ?</b> Une photo, et Bob vous dit ce que c'est et quoi faire. Le premier diagnostic est offert, sans compte.</div></li>
<li><span aria-hidden="true">🤖</span><div><b>Vos équipements travaillent pour vous.</b> Robot et arrosage connectés suivent la météo de votre jardin, avec Premium.</div></li></ul></div>
<h2 id="questions">Questions fréquentes</h2>
<div class="faq">${QUESTIONS.map(([q, r]) => `<div class="qr"><h3>${esc(q)}</h3><p>${esc(r)}</p></div>`).join("")}</div>
<section class="pret"><h2>Votre pelouse vous attend</h2><p>Gratuite, sans carte bancaire, installée en quelques gestes.</p>${BOUTONS}</section>
</article>`);
  return page({ title: `${titre} — Android et iPhone`, description, path: CHEMIN, ogType: "website", jsonLd,
    body: `<div class="colonne">${article}</div>${script()}`, campagne: CAMPAGNE, lecture: true, installable: true, avant,
    style: CSS_MAGAZINE + CSS_LECTURE + CSS_CARTES + CSS });
}
