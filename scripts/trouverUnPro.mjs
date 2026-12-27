// scripts/trouverUnPro.mjs — pages de « Trouver un pro » (plan de mars 2027, décisions de Jordan du 25/12/2026) :
//   /trouver-un-pro : le service expliqué aux particuliers et sa demande (api/pros.cjs) ; la partie « Ce qu'il faut savoir » donne
//   les informations dues par une plateforme de mise en relation (articles L. 111-7 et D. 111-8 du code de la consommation) ;
//   /pro : suivi d'une demande ou espace d'un partenaire, ouverts par le jeton de leurs emails, écrit après « # » : le navigateur
//   ne le transmet jamais (script : scripts/espacePro.js) ; ni indexée ni mesurée ;
//   /conditions-partenaires : conditions acceptées en ligne par les professionnels (content/conditions-partenaires.md), sans tarif.
// Règles : src/lib/trouverUnPro.json ; ouvertes en production avec enAttente.json (scripts/seo-build.mjs).
// #travaux=tonte,jardin&cp=67000 remplit le formulaire (emails, app, articles). Mesure : étape « pro_vue » de funnel_events, une fois
// par onglet, au premier geste d'une personne. Photo : notre pelouse (public/images/trouver-un-pro).
import { readFileSync } from "node:fs";
import { marked } from "marked";
import { page, esc, typo, enTete, surCettePage, SOURCES, SUPABASE_URL, SUPABASE_ANON, HUMAIN, ICONES_SERVICES, SCRIPT_LECTURE, CSS_MAGAZINE,
  CSS_LECTURE, CSS_CARTES, CSS_FORMULAIRE } from "./conseils-template.mjs";
import { sourceVisite } from "../src/lib/origineVisite.mjs";
import { ROBOT_UA } from "../src/lib/platform.js";

const SITE = "https://mongazon360.fr";
const lire = (fichier) => JSON.parse(readFileSync(new URL(`../src/lib/${fichier}`, import.meta.url), "utf8"));
const REGLES = lire("trouverUnPro.json"), SERVICES = lire("servicesPartenaires.json"), EDITEUR = lire("editeur.json"), VERSION = lire("textesLegaux.json").partenaires;
const { maxPros: MAX, jours: JOURS, offre: OFFRE } = REGLES;
const jourEcrit = (d, annee = "numeric") => new Date(d).toLocaleDateString("fr-FR", { timeZone: "UTC", day: "numeric", month: "long", year: annee }).replace(/^1 /, "1er ");
const PERIODE = `du ${jourEcrit(OFFRE.debut, undefined)} au ${jourEcrit(OFFRE.fin)}`;
// Offre d'une année de Premium : écrite dans la page jusqu'à sa fin, puis cachée par la page elle-même (data-offre)
const OFFERT = new Date().toISOString().slice(0, 10) <= OFFRE.fin;

const ETAPES = [["Vous décrivez vos travaux", "Type de travaux, commune, délai : deux minutes suffisent."],
  ["Vous confirmez par email", "Un clic, et votre demande part aux paysagistes de votre secteur, sans votre nom ni vos coordonnées."],
  ["Un pro vous appelle", `Celui qui accepte votre demande reçoit votre numéro et vous appelle sous ${JOURS.appel} jours ouvrés.`]];
const SAVOIR = [
  ["Qui répond à votre demande", "Des professionnels seulement : les paysagistes et jardiniers partenaires de Mongazon360."],
  ["Notre rôle", "Nous transmettons votre demande. Le devis, le contrat, les travaux et leur paiement se règlent directement entre l'entreprise et vous."],
  ["Le prix du service", "Gratuit pour vous. L'entreprise nous paie un prix fixe pour chaque demande qu'elle accepte, jamais une part de vos travaux."],
  ["Assurance et garanties", "Ce sont celles de l'entreprise : demandez-lui son attestation avant de signer. Nous n'en proposons pas."],
  ["En cas de désaccord", `Voyez d'abord avec l'entreprise, puis avec le médiateur de la consommation dont elle doit vous donner le nom. Prévenez-nous aussi à ${EDITEUR.email} : nous pouvons suspendre un partenaire.`],
  ["Vos coordonnées", `Seules les entreprises qui acceptent votre demande les reçoivent, ${MAX} au plus. Nous effaçons votre demande au bout de 12 mois.`]];
const QUESTIONS = [
  ["Qui va m'appeler ?", `Un paysagiste ou un jardinier partenaire qui a accepté votre demande. Son nom, sa commune et son numéro vous arrivent par email avant son appel. ${MAX} entreprises au plus, et personne d'autre.`],
  ["Suis-je engagé ?", "Non. Vous écoutez, vous comparez les devis et vous choisissez librement, ou pas du tout."],
  ["Et s'il n'y a pas de pro disponible près de chez moi ?", `Nous gardons votre demande ${JOURS.ouverte} jours et la proposons à chaque nouveau partenaire de votre secteur. Sans réponse après ${JOURS.sansPro} jours ouvrés, nous vous prévenons.`],
  ["Comment profiter de l'année de Premium ?", `Une fois l'appel confirmé, par vous ou par l'entreprise, Premium s'ouvre sur le compte gratuit qui porte votre adresse email, sans carte bancaire et sans renouvellement. Déjà abonné ? Vos 12 prochains mois sont offerts. L'offre vaut une fois par foyer, pour une demande envoyée ${PERIODE}.`, true],
  ["Puis-je annuler ma demande ?", "Oui, à tout moment, avec le lien reçu par email. Plus aucun professionnel ne peut alors l'accepter."],
].filter(([, , offre]) => !offre || OFFERT);

const CSS = `
.travaux{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.form .travaux label{display:flex;gap:11px;align-items:center;padding:11px 13px;border:1px solid #c9d8cc;border-radius:12px;background:#fff;font-weight:600;font-size:15px;line-height:1.35;color:#1f2d24;cursor:pointer}
.form .travaux input{width:19px;height:19px;flex:none;margin:0;accent-color:#2e7d32}.travaux label:has(:checked){border-color:#2e7d32;background:#f1f8f2}.travaux span{font-size:20px;line-height:1}
.form .accord{display:grid;grid-template-columns:22px minmax(0,1fr);gap:11px;align-items:start;padding:14px;border:1px solid #c5e1c8;border-radius:14px;background:#f1f8f2;font-weight:600;line-height:1.45;color:#1f2d24;cursor:pointer}
.form .accord input{width:20px;height:20px;margin:1px 0 0;accent-color:#2e7d32}.form details{font-size:14.5px;line-height:1.5}.form summary{cursor:pointer;color:#2e7d32;font-weight:600}
.form .entreprises{margin:8px 0 0;padding-left:20px}.form .entreprises li{font-size:14.5px;line-height:1.5}.form .lieu{margin:0;font-size:14px;color:#2e7d32}.form .lieu:empty{display:none}
.cadeau{display:flex;gap:14px;align-items:center;margin:20px 0;padding:16px 18px;border-radius:18px;background:#fff8e1;border:1px solid #ecd9a8;font-size:16.5px;line-height:1.5;color:#5d4300}.cadeau>span:first-child{font-size:28px;line-height:1}
.savoir{display:grid;gap:1px;margin:16px 0;border:1px solid #dfe8e1;border-radius:18px;overflow:hidden;background:#dfe8e1}.savoir div{display:grid;grid-template-columns:200px minmax(0,1fr);gap:18px;padding:14px 18px;background:#fff}
.savoir dt{font-weight:700;color:#1a4731;font-size:15.5px;line-height:1.5}.savoir dd{margin:0;font-size:15.5px;line-height:1.55}
.merci p{margin:0 0 8px}.merci p:last-child{margin:0;font-size:15px;color:#3b4d41}
@media(max-width:640px){.travaux{grid-template-columns:1fr}.savoir div{grid-template-columns:1fr;gap:3px}}`;

const script = () => `<script>(function(){
var f=document.getElementById("demande-form"),etat=f.querySelector(".etat"),b=f.querySelector("button"),ouvert=Date.now(),p=new URLSearchParams(location.search),h=new URLSearchParams(location.hash.slice(1)),cap=null;
try{cap=JSON.parse(sessionStorage.getItem("mg360_utm_capture"));}catch(e){}
${sourceVisite}
var source=(!p.get("utm_source")&&cap&&cap.source||sourceVisite(${SOURCES},p.get("utm_source"),document.referrer||"")).slice(0,40),campagne=String(p.get("utm_campaign")||(cap&&cap.campaign)||"").slice(0,80)||null;
if(new Date().toLocaleDateString("fr-CA",{timeZone:"Europe/Paris"})>"${OFFRE.fin}")[].forEach.call(document.querySelectorAll("[data-offre]"),function(e){e.hidden=true;});
function post(corps){return fetch("/api/send?type=pro",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(corps)}).then(function(r){return r.json().catch(function(){return {};}).then(function(j){if(!r.ok)throw new Error(j.error||"");return j;});});}
/* Commune du code postal : celle du code, ou au choix quand plusieurs le partagent */
var cp=f.elements.code_postal,choix=document.getElementById("choix-commune"),liste=f.elements.commune,lieu=f.querySelector(".lieu"),vu="";
function chercher(){var v=cp.value.trim();if(v===vu)return;vu=v;choix.hidden=true;liste.innerHTML="";lieu.textContent="";if(!/^\\d{5}$/.test(v))return;
fetch("/api/weather?commune="+v+"&langue=fr").then(function(r){return r.json();}).then(function(l){if(v!==vu||!Array.isArray(l))return;
var noms=l.filter(function(c){return c.pays==="FR";}).map(function(c){return c.nom;}).filter(function(n,i,t){return t.indexOf(n)===i;});
if(!noms.length){lieu.textContent="Ce code postal est introuvable en France métropolitaine.";return;}
noms.forEach(function(n){var o=document.createElement("option");o.value=o.textContent=n;liste.appendChild(o);});
if(noms.length>1)choix.hidden=false;else lieu.textContent="📍 "+noms[0];}).catch(function(){});}
cp.addEventListener("input",chercher);
/* Travaux et code postal déjà connus (email, article, app) */
(h.get("travaux")||"").split(",").forEach(function(t){[].forEach.call(f.querySelectorAll("[name=travaux]"),function(c){if(c.value===t)c.checked=true;});});
if(/^\\d{5}$/.test(h.get("cp")||""))cp.value=h.get("cp");
if(location.hash.indexOf("=")>0){history.replaceState(null,"",location.pathname+location.search);if(h.get("travaux"))document.getElementById("demande").scrollIntoView();}
chercher();
/* Entreprises qui peuvent recevoir la demande : lues à l'ouverture de la liste */
var d=f.querySelector("details"),ul=d.querySelector("ul");
d.addEventListener("toggle",function(){if(!d.open||ul.children.length)return;post({action:"partenaires"}).then(function(j){
(j.partenaires.length?j.partenaires.map(function(x){return x.entreprise+", "+x.commune+" ("+x.departement+")";}):["Les premières entreprises arrivent : votre demande sera gardée."]).forEach(function(t){var li=document.createElement("li");li.textContent=t;ul.appendChild(li);});}).catch(function(){});});
f.addEventListener("submit",function(ev){ev.preventDefault();var v=new FormData(f),corps={action:"demander",travaux:v.getAll("travaux"),accord:f.elements.accord.checked,duree:Date.now()-ouvert,source:source,campagne:campagne,page:p.get("page")};
["code_postal","commune","surface","delai","message","prenom","telephone","email","piege"].forEach(function(k){corps[k]=String(v.get(k)||"").trim();});
if(!corps.travaux.length){etat.textContent="Cochez au moins un type de travaux.";return;}
if(!corps.accord){etat.textContent="Cochez la case qui autorise l'appel\\u00a0: sans votre accord, aucun professionnel ne peut vous téléphoner.";return;}
b.disabled=true;etat.textContent="Envoi en cours…";
post(corps).then(function(){var m=document.getElementById("merci");m.querySelector("b").textContent=corps.email;f.hidden=true;m.hidden=false;m.scrollIntoView({block:"center"});})
.catch(function(e){b.disabled=false;etat.textContent=e.message||"L'envoi n'a pas abouti. Réessayez dans un instant.";});});
var U="${SUPABASE_URL}",A="${SUPABASE_ANON}";if(!U||!A||navigator.webdriver||${ROBOT_UA}.test(navigator.userAgent))return;
${HUMAIN}
humain(function(){try{if(sessionStorage.getItem("mg360_pro_vue"))return;sessionStorage.setItem("mg360_pro_vue","1");}catch(e){}
fetch(U+"/rest/v1/funnel_events",{method:"POST",headers:{apikey:A,Authorization:"Bearer "+A,"Content-Type":"application/json",Prefer:"return=minimal"},
body:JSON.stringify({step:"pro_vue",meta:{source:source,campagne:campagne,page:p.get("page")},path:location.pathname})}).catch(function(){});});
})();</script>`;

export function trouverUnProPage() {
  const chemin = "/trouver-un-pro", titre = "Un paysagiste près de chez vous, qui vous appelle";
  const description = `Tonte, haies, regarnissage, création de pelouse : décrivez vos travaux, ${MAX} paysagistes au plus de votre secteur vous appellent. Gratuit et sans engagement.`;
  const jsonLd = { "@context": "https://schema.org", "@graph": [
    { "@type": "Service", name: "Trouver un pro", serviceType: "Mise en relation avec un paysagiste ou un jardinier", areaServed: "FR", url: `${SITE}${chemin}`, description,
      provider: { "@type": "Organization", name: "Mongazon360", url: SITE, email: EDITEUR.email, logo: `${SITE}/icon-512x512.png` } },
    { "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Accueil", item: `${SITE}/` }, { "@type": "ListItem", position: 2, name: "Trouver un pro", item: `${SITE}${chemin}` }] },
    { "@type": "FAQPage", mainEntity: QUESTIONS.map(([q, r]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: r } })) }] };
  const avant = enTete({ id: "titre-pro", photo: "/images/trouver-un-pro/bandeau.webp", page: "Trouver un pro", puces: [["etapes", "🤝 Comment ça marche"], ["questions", "💬 Vos questions"]], titre,
    chapo: `Tonte, haies, regarnissage, création de pelouse : décrivez vos travaux en deux minutes, ${MAX} paysagistes au plus de votre secteur vous appellent. C'est gratuit et sans engagement.`,
    actions: `<a class="btn" href="#demande">Décrire mes travaux</a>` });
  const parties = [["etapes", "Comment ça marche"], ["demande", "Votre demande"], ["choix", "Comment nous choisissons les pros"], ["credit", "Le crédit d'impôt"], ["informations", "Ce qu'il faut savoir"], ["questions", "Questions fréquentes"]];
  const champ = (nom, libelle, attributs) => `<label><span>${libelle}</span><input name="${nom}" ${attributs} /></label>`;
  const article = typo(`<article>
<blockquote class="bref"><p><strong>En bref</strong></p><ul>
<li>Gratuit pour vous : les pros partenaires paient pour recevoir votre demande.</li>
<li>${MAX} professionnels au plus vous appellent, et vous choisissez librement.</li>
<li>Des entreprises en activité et assurées, que nous avons vérifiées.</li></ul></blockquote>
${OFFERT ? `<p class="cadeau" data-offre><span aria-hidden="true">🎁</span><span><b>Un an de Mongazon360 Premium offert</b> dès qu'un paysagiste vous a appelé, pour une demande envoyée ${PERIODE}.</span></p>` : ""}
<h2 id="etapes">Comment ça marche</h2>
<ol class="etapes">${ETAPES.map(([t, x]) => `<li><div><b>${t}</b>${x}</div></li>`).join("\n")}</ol>
<h2 id="demande">Votre demande</h2>
<form id="demande-form" class="form">
<fieldset><legend>Vos travaux *</legend><div class="travaux">${Object.entries(SERVICES).map(([cle, nom]) => `<label><input type="checkbox" name="travaux" value="${cle}" /><span aria-hidden="true">${ICONES_SERVICES[cle]}</span>${esc(nom)}</label>`).join("")}</div></fieldset>
<div class="duo2">${champ("code_postal", "Code postal du jardin *", 'required inputmode="numeric" maxlength="5" pattern="[0-9]{5}" autocomplete="postal-code"')}
<label id="choix-commune" hidden><span>Commune</span><select name="commune"></select></label></div>
<p class="lieu" role="status"></p>
<div class="duo2">${champ("surface", "Surface en m² <small>(facultatif)</small>", 'type="number" min="1" max="100000" inputmode="numeric"')}
<label><span>Quand ?</span><select name="delai">${Object.entries(REGLES.delais).map(([cle, nom]) => `<option value="${cle}">${esc(nom)}</option>`).join("")}</select></label></div>
<label><span>Vos précisions <small>(facultatif ; ni nom, ni adresse, ni numéro)</small></span><textarea name="message" rows="3" maxlength="800" placeholder="Accès au jardin, état de la pelouse, ce que vous attendez…"></textarea></label>
<div class="duo2">${champ("prenom", "Votre prénom *", 'required minlength="2" maxlength="60" autocomplete="given-name"')}
${champ("telephone", "Votre téléphone *", 'type="tel" required minlength="10" maxlength="20" autocomplete="tel"')}</div>
${champ("email", "Votre email *", 'type="email" required maxlength="120" autocomplete="email"')}
<label class="accord"><input type="checkbox" name="accord" /><span>${esc(REGLES.accord)}</span></label>
<details><summary>Voir les entreprises partenaires</summary><ul class="entreprises"></ul></details>
<label class="piege" aria-hidden="true">Ne pas remplir<input name="piege" tabindex="-1" autocomplete="off" /></label>
<p class="rgpd">Gratuit pour vous : les pros partenaires paient pour recevoir votre demande. Vos coordonnées servent à cette demande seulement et sont effacées au bout de 12 mois. <a href="#choix">Comment nous choisissons les pros</a> · <a href="/confidentialite">Confidentialité</a></p>
<button class="btn" type="submit">Envoyer ma demande</button><p class="etat" role="status" aria-live="polite"></p></form>
<div id="merci" class="merci" hidden><p>📬 <strong>Plus qu'un clic.</strong> Nous venons d'écrire à <b></b>. Ouvrez cet email et confirmez : votre demande part alors aux paysagistes de votre secteur.</p>
<p>Rien reçu au bout de 5 minutes ? Regardez dans les courriers indésirables.</p></div>
<h2 id="choix">Comment nous choisissons les pros</h2>
<p>Votre demande est proposée à ${MAX} partenaires dont le secteur couvre votre commune. D'abord ceux qui font le plus de vos travaux, puis ceux qui ont reçu le moins de demandes ces 30 derniers jours, puis les plus proches. Aucun ne peut payer pour passer devant. Sans réponse sous ${JOURS.reponse} jours ouvrés, elle est proposée au suivant.</p>
<p>Avant d'accepter un partenaire, nous vérifions que son entreprise est en activité dans l'annuaire officiel et qu'elle est assurée. Pour les traitements (mousse, maladies, ravageurs), nous demandons aussi son agrément.</p>
<h2 id="credit">Tonte et haies : la moitié en crédit d'impôt</h2>
<p>Les petits travaux de jardinage (tonte, taille des haies, débroussaillage) ouvrent droit à un crédit d'impôt de 50 %, jusqu'à 5 000 € de dépenses par an et par foyer. L'entreprise doit être déclarée « services à la personne » : nous vous le disons quand elle accepte votre demande. La création d'une pelouse n'y donne pas droit. <a href="https://www.service-public.gouv.fr/particuliers/vosdroits/F12" rel="noopener">La règle sur service-public.gouv.fr</a></p>
<h2 id="informations">Ce qu'il faut savoir</h2>
<dl class="savoir">${SAVOIR.map(([t, x]) => `<div><dt>${esc(t)}</dt><dd>${esc(x)}</dd></div>`).join("\n")}</dl>
<h2 id="questions">Questions fréquentes</h2>
<div class="faq">${QUESTIONS.map(([q, r, offre]) => `<div class="qr"${offre ? " data-offre" : ""}><h3>${esc(q)}</h3><p>${esc(r)}</p></div>`).join("")}</div>
<p>Vous êtes paysagiste ou jardinier ? <a href="/partenaires">Devenez partenaire</a>.</p></article>`);
  const cote = `<aside class="cote"><div class="appcote"><span aria-hidden="true">🧑‍🌾</span><b>Trouver un pro</b><p>${typo("Deux minutes pour décrire vos travaux, gratuit et sans engagement.")}</p><a class="btn" href="#demande">Décrire mes travaux</a></div>
${surCettePage(parties)}</aside>`;
  return page({ title: "Trouver un paysagiste ou un jardinier près de chez vous — Mongazon360®", description, path: chemin, ogType: "website", jsonLd, avant, lecture: true, campagne: "trouver-un-pro", bouton: ["#demande", "Décrire mes travaux"],
    body: `<div class="colonnes"><div class="col">${article}</div>${cote}</div>${SCRIPT_LECTURE}${script()}`, style: CSS_MAGAZINE + CSS_LECTURE + CSS_CARTES + CSS_FORMULAIRE + CSS });
}

// ── /pro : suivi d'une demande, espace d'un partenaire ──────────────────────────────────────────────────────────────────
const CSS_ESPACE = `
#espace{max-width:720px;margin:0 auto}#espace h2{margin:30px 0 10px}#espace p{margin:0 0 12px}#espace .petit{font-size:14.5px;line-height:1.5;color:#5b6f61}
.carte{margin:16px 0;padding:20px;border:1px solid #dfe8e1;border-radius:20px;background:#fff;box-shadow:0 8px 24px rgba(26,71,49,.06);scroll-margin-top:20px}#espace .carte h2,#espace .carte h3{margin:0 0 10px;font-size:20px;line-height:1.3}
.carte.visee{border:2px solid #43a047}.carte.alerte{background:#fff8e1;border-color:#ecd9a8}
.infos{margin:0 0 16px;border-radius:14px;background:#f1f8f2;overflow:hidden}.infos div{display:grid;grid-template-columns:130px minmax(0,1fr);gap:12px;padding:9px 16px;font-size:15.5px;line-height:1.5}.infos div+div{border-top:1px solid #e0ece2}
.infos dt{color:#5b6f61}.infos dd{margin:0;white-space:pre-line;overflow-wrap:anywhere}.tel{font-weight:800;color:#1a4731}.appel .tel{display:inline-block;padding:12px 20px;border-radius:14px;background:#e8f5e9;font-size:22px;text-decoration:none}
#espace .question{margin-top:4px;font-weight:700;color:#1a4731}.choix{display:flex;flex-wrap:wrap;gap:10px}.action{margin:0 0 6px}.action button{border:0;cursor:pointer;font:inherit;font-weight:700;font-size:16px;line-height:1.35;padding:12px 20px;border-radius:12px;white-space:normal}
.action button:disabled{opacity:.6}.action .clair{background:#fff;color:#1a4731;border:1px solid #b9d3bd}.action .discret{padding:6px 0;background:none;color:#2e7d32;font-weight:600;font-size:15px;text-decoration:underline}
#espace .etat{margin:8px 0 0;font-size:14.5px;color:#b3261e}#espace .etat:empty{display:none}
#espace details{margin:12px 0;padding:12px 16px;border:1px solid #dfe8e1;border-radius:14px;background:#fff}#espace summary{cursor:pointer;font-weight:700;color:#1a4731}#espace details>:nth-child(2){margin-top:14px}
#espace label{display:grid;gap:4px;margin:0 0 12px;font-size:15px;font-weight:600;color:#1a4731}#espace .message{margin:0 0 12px;padding:14px 16px;border-radius:14px;background:#f1f8f2;font-size:16px;overflow-wrap:anywhere}#espace input[type=tel],#espace textarea{font:inherit;font-size:16px;font-weight:400;padding:10px 12px;border:1px solid #c9d8cc;border-radius:10px;width:100%;max-width:340px;background:#fff}#espace textarea{max-width:none}
#espace .case{display:flex;gap:10px;align-items:flex-start;font-weight:600;line-height:1.45}.case input{width:20px;height:20px;flex:none;margin:1px 0 0;accent-color:#2e7d32}
.notes{display:flex;gap:8px;margin:0 0 14px}#espace .notes label{position:relative;margin:0;cursor:pointer}.notes input{position:absolute;opacity:0;inset:0}.notes span{display:flex;align-items:center;justify-content:center;width:46px;height:46px;border:1px solid #b9d3bd;border-radius:12px;font-size:18px;font-weight:700}
.notes input:checked+span{background:#2e7d32;border-color:#2e7d32;color:#fff}.notes input:focus-visible+span{outline:3px solid #a5d6a7}
#espace .cadeau{margin:18px 0;padding:14px 16px;border-radius:16px;background:#fff8e1;border:1px solid #ecd9a8;color:#5d4300}.fini{margin:0;padding:0;list-style:none}.fini li{padding:10px 0;font-size:15.5px}.fini li+li{border-top:1px solid #eef3ef}
.carte .pied{margin-top:10px;padding-top:10px;border-top:1px solid #eef3ef}#espace .btn{display:inline-block}
@media(max-width:520px){.infos div{grid-template-columns:1fr;gap:0}.choix{display:grid}.action button:not(.discret){width:100%}.appel .tel{display:block;text-align:center}}`;

export function espacePage() {
  const description = "Suivre votre demande de travaux, ou ouvrir votre espace partenaire, avec le lien reçu par email.";
  const autres = Object.keys(SERVICES).filter((s) => !REGLES.projet.includes(s));
  const modele = { services: SERVICES, delais: REGLES.delais, jours: JOURS, maxPros: MAX, projet: REGLES.projet, entretien: autres, email: EDITEUR.email };
  const body = `<div id="espace" aria-live="polite">${typo(`<h1>Trouver un pro</h1>
<p>Cette page s'ouvre avec le lien de nos emails : il montre votre demande, ou votre espace partenaire.</p>
<p>Vous l'avez perdu ? Écrivez-nous à <a href="mailto:${EDITEUR.email}">${EDITEUR.email}</a> depuis l'adresse utilisée.</p>`)}</div>
<script type="application/json" id="modele">${JSON.stringify(modele).replace(/</g, "\\u003c")}</script>
<script>${readFileSync(new URL("./espacePro.js", import.meta.url), "utf8")}</script>`;
  return page({ title: "Trouver un pro : votre demande, votre espace — Mongazon360®", description, path: "/pro", ogType: "website", noindex: true, sobre: true, body, style: CSS_ESPACE,
    jsonLd: { "@context": "https://schema.org", "@type": "WebPage", name: "Trouver un pro", url: `${SITE}/pro`, inLanguage: "fr", description } });
}

// ── /conditions-partenaires ─────────────────────────────────────────────────────────────────────────────────────────────
export function conditionsPage() {
  const [, tete, texte] = readFileSync(new URL("../content/conditions-partenaires.md", import.meta.url), "utf8").match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  const [titre, description] = ["title", "description"].map((c) => tete.match(new RegExp(`^${c}: (.+)$`, "m"))[1]);
  const valeurs = { ...EDITEUR, ...JOURS, ...REGLES.remboursement, maxPros: MAX, parAn: REGLES.cadeau.parAn };
  const html = marked.parse(texte.replace(/\{(\w+)\}/g, (_, c) => { if (!(c in valeurs)) throw new Error(`[seo] conditions des partenaires : {${c}} inconnu`); return valeurs[c]; }));
  const jsonLd = { "@context": "https://schema.org", "@type": "WebPage", name: titre, url: `${SITE}/conditions-partenaires`, inLanguage: "fr", description };
  return page({ title: `${titre} — Mongazon360®`, description, path: "/conditions-partenaires", ogType: "website", noindex: true, sobre: true, jsonLd,
    body: typo(`<article><nav class="crumb"><a href="/">Accueil</a> › <a href="/partenaires">Professionnels</a> › ${titre}</nav><h1>${titre}</h1><p class="meta">Version du ${jourEcrit(VERSION)}</p>
${html}</article>`) });
}
