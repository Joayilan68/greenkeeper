// scripts/alerteTonte.mjs — alerte « première tonte » par email, sans compte, sur les pages du site (CLAUDE.md, « Alerte première
// tonte » ; demandes, emails et envois : api/alerteTonte.cjs) :
// - encart de la page « Le calendrier de ma pelouse » (scripts/calendrierPelouse.mjs), sous les dates de la commune du visiteur : son
//   email suffit ; en français, case facultative de l'email du vendredi (src/lib/emailSemaine.json) ;
// - page /alerte de chaque langue (non indexée, sans mesure d'audience) : confirmation et arrêt, depuis nos emails.
// La recherche de commune des articles, qui mène à cet encart : scripts/conseils-template.mjs (ARTICLES_DATES).
import { readFileSync } from "node:fs";
import { page, encart, esc, typo, formulaireEmail, scriptInscription, THEME, PRINTEMPS } from "./conseils-template.mjs";
import { avecApp, ecranApp, enFrancais, langueSite, t } from "./langueSite.mjs";
import { ROBOT_UA } from "../src/lib/platform.js";
import ouverture from "../api/ouverture.cjs";

const { encart: EMAIL_SEMAINE } = JSON.parse(readFileSync(new URL("../src/lib/emailSemaine.json", import.meta.url), "utf8"));
const CHEMIN = () => `${enFrancais() ? "" : `/${langueSite().code}`}/alerte`;

// ── Encart de la page calendrier ────────────────────────────────────────────────────────────────────────────────────────
// Un texte par moment du printemps (élément [data-cas] montré par scriptAlerte) : plus de 3 semaines avant la première tonte d'une année
// normale ; jusqu'à 2 semaines après ; ensuite, tant que la période de semis n'a pas commencé. Région choisie, sans commune : l'encart la
// demande d'abord (29/12/2026 : les deux visiteurs arrêtés la veille avaient choisi leur région et ne l'auraient pas vu)
export const avecRegion = () => avecApp() && ouverture.ouvert("alerteTonte") && ouverture.ouvert("planVisiteur") && langueSite().code !== "en";
export const CSS_ALERTE = `.lecture .resultat .alerte{margin:18px 0 0}.lecture .resultat .alerte p{font-size:16px;line-height:1.55}.lecture .resultat .alerte form{max-width:560px}body:has(#alerte :focus) .fixe{display:none}#alerte-commune{position:relative}#alerte-commune .communes{position:static;margin-top:8px;border:1px solid #b9d3bd;border-radius:10px;box-shadow:none}#alerte-commune .communes button{margin:0;padding:11px 14px;width:100%}#alerte-commune .etat-commune{margin:8px 0 0;font-size:14px;color:#b3261e}`;
export const encartAlerte = () => `<aside class="email alerte" id="alerte" data-page="calendrier-pelouse" aria-labelledby="alerte-titre" hidden><strong id="alerte-titre"></strong>
<p data-cas hidden>${typo(t("Nous suivons la météo de votre commune et nous vous écrivons 3 semaines avant la première tonte, le temps de faire réviser la tondeuse, puis quand votre gazon est prêt, et enfin quand le sol est assez chaud pour semer."))}</p>
<p data-cas hidden>${typo(t("Nous suivons la météo de votre commune et nous vous écrivons quand votre gazon est prêt à tondre, puis quand le sol est assez chaud pour semer."))}</p>
<p data-cas hidden>${typo(t("Nous suivons la météo de votre commune et nous vous écrivons dès que le sol est assez chaud pour semer ou regarnir."))}</p>
${formulaireEmail({ accord: enFrancais() ? EMAIL_SEMAINE.accord : null, facultatif: true, bouton: t("Me prévenir"),
  petit: t("Gratuit et sans compte : 3 emails au plus. Un email de confirmation vous est envoyé : l'alerte ne compte qu'après votre clic. Ces emails présentent aussi notre application, gratuite. Votre adresse et votre commune sont effacées après le dernier."),
  merci: t("Presque fini : confirmez votre alerte avec le lien que nous venons de vous envoyer (pensez à regarder dans les indésirables).") })}
${avecRegion() ? `<form id="alerte-commune" role="search" hidden><input type="search" placeholder="${t("Commune ou code postal")}" aria-label="${t("Votre commune ou votre code postal")}" required minlength="2" maxlength="80" autocomplete="off" enterkeyhint="search" />
<ul class="communes" aria-label="${t("Communes trouvées")}" hidden></ul><p class="etat-commune" role="status" aria-live="polite"></p><button class="btn" type="submit">${t("Continuer")}</button></form>` : ""}</aside>`;

// Dans le script de la page calendrier, dont il lit les variables : proposerAlerte(lieu, zone) à chaque calendrier affiché
export const scriptAlerte = (altitudeMax) => `var alerte=q("#alerte");
${scriptInscription()}
inscrire(alerte,"premiere-tonte","alerte_demande",function(f){return {action:"demander",commune:lieuActuel.nom,lat:lieuActuel.lat,lon:lieuActuel.lon,langue:${JSON.stringify(langueSite().code)},hebdo:!!(f.accord&&f.accord.checked)};});
function proposerAlerte(lieu,zone){var s=mois>10?an+1:an,l=q(".dates",res),dans=function(id){return Math.round((date(q("[data-id="+id+"]",l).getAttribute("data-du"),s)-T0)/864e5);},cas=3;
if(zone&&${avecRegion() ? "" : "lieu.lat&&"}!(lieu.alt>=${altitudeMax}))cas=dans("tonte")>21?0:dans("tonte")>=-14?1:dans("printemps")>0?2:3;
alerte.hidden=cas===3;q("#alerte-titre").textContent=${avecRegion() ? `lieu.zone?${JSON.stringify(t("🔔 Soyez prévenu au bon moment"))}:` : ""}${JSON.stringify(typo(t("🔔 {nom} : soyez prévenu au bon moment")))}.replace("{nom}",lieu.nom);
qa("[data-cas]",alerte).forEach(function(e,i){e.hidden=i!==cas;});q("form",alerte).hidden=${avecRegion() ? "!!lieu.zone" : "false"};q(".email-merci",alerte).hidden=true;${avecRegion() ? `q("#alerte-commune").hidden=!lieu.zone;` : ""}}`;

// ── Page /alerte ──────────────────────────────────────────────────────────────────────────────────────────────────────
// Le lien de l'email (?confirmer=<jeton> ou ?arreter=<jeton>) lance l'action à l'ouverture ; un navigateur automatique (analyse des
// liens par une messagerie) n'a qu'un bouton. calendrier : la page « Le calendrier de ma pelouse » de cette langue propose l'alerte
// (pas en anglais, sans recherche de commune) ; sinon, l'accueil de l'app.
export function alertePage(calendrier) {
  const nom = t("Votre alerte « première tonte »"), description = t("Alerte « première tonte » de Mongazon360 : confirmation et arrêt.");
  const messages = Object.fromEntries(Object.entries({
    accueil: t("Nous suivons la météo de votre commune et nous vous écrivons 3 semaines avant la première tonte, quand votre gazon est prêt, puis quand le sol est assez chaud pour semer. Pour demander l'alerte, indiquez votre commune sur la page ci-dessous."),
    active: t("✅ C'est confirmé pour {commune}. Nous suivons la météo et nous vous écrirons au bon moment."),
    date: t("Une année normale, la première tonte s'y fait vers le {date} : un hiver doux l'avance, un printemps froid la retarde."),
    hebdo: "Et chaque vendredi, vous recevrez le conseil de la semaine.",
    arretee: t("C'est fait : l'alerte est arrêtée, votre adresse et votre commune sont effacées. Une erreur ? Vous pouvez la redemander."),
    terminee: t("Cette alerte est terminée : votre adresse et votre commune sont effacées. Vous pourrez la redemander à partir de novembre, pour le printemps suivant."),
    expire: t("Ce lien n'est plus valable. Vous pouvez redemander l'alerte."),
    apercu: t("Aperçu : dans l'email d'un abonné, ce lien confirme ou arrête son alerte."),
    erreur: t("L'opération n'a pas abouti. Réessayez dans un instant."),
    attente: t("Un instant…"), confirmer: t("Confirmer mon alerte"), arreter: t("Arrêter mon alerte"),
  }).map(([cle, texte]) => [cle, typo(texte)]));
  const suite = calendrier ? [langueSite().calendrier, t("Voir le calendrier de ma pelouse")] : [`${ecranApp("/")}utm_source=email&amp;utm_medium=alerte&amp;utm_campaign=alerte-page`, t("Ouvrir l'app")];
  const body = `<article><h1>🔔 ${typo(nom)}</h1>
<p id="alerte-etat" class="alerte-etat" role="status" aria-live="polite">${esc(messages.accueil)}</p>
<p id="alerte-action" hidden><button class="btn" type="button"></button></p>
<p><a class="btn" href="${suite[0]}">${suite[1]}</a></p>
<div id="alerte-app" hidden>${encart(THEME.plan, "alerte", "alerte-page", true)}</div>${PRINTEMPS ? `<div id="alerte-hiver" hidden>${encart(PRINTEMPS, "alerte", "alerte-page", true)}</div>` : ""}</article>
<script>(function(){var M=${JSON.stringify(messages)},p=new URLSearchParams(location.search),etat=document.getElementById("alerte-etat"),bloc=document.getElementById("alerte-action"),b=bloc.querySelector("button");
var action=p.get("confirmer")?"confirmer":p.get("arreter")?"arreter":"",jeton=p.get(action);
function dire(j){var x=M[j.etat]||M.expire;if(j.etat==="active"){x=x.replace("{commune}",j.commune);var d=new Date(j.date+"T12:00:00Z");
if(d>new Date())x+=" "+M.date.replace("{date}",d.toLocaleDateString(${JSON.stringify(langueSite().locale)},{day:"numeric",month:"long",timeZone:"UTC"})${enFrancais() ? `.replace(/^1 /,"1er ")` : ""});
if(j.hebdo)x+=" "+M.hebdo;var m=+new Date().toLocaleDateString("fr-CA",{timeZone:"Europe/Paris"}).slice(5,7),h=document.getElementById("alerte-hiver");(h&&(m===12||m<=2)?h:document.getElementById("alerte-app")).hidden=false;}
etat.textContent=x;}
function envoyer(){etat.textContent=M.attente;bloc.hidden=true;
fetch("/api/send?type=premiere-tonte",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:action,jeton:jeton,langue:${JSON.stringify(langueSite().code)}})})
.then(function(r){if(!r.ok)throw 0;return r.json();}).then(dire).catch(function(){etat.textContent=M.erreur;b.textContent=M[action];bloc.hidden=false;});}
b.addEventListener("click",envoyer);
if(!action)return;
if(jeton==="apercu"){etat.textContent=M.apercu;return;}
if(navigator.webdriver||${ROBOT_UA}.test(navigator.userAgent)){b.textContent=M[action];bloc.hidden=false;return;}
envoyer();
})();</script>`;
  return page({ title: `${nom} — Mongazon360®`, description, path: CHEMIN(), ogType: "website", body, campagne: "alerte-page", noindex: true, sobre: true,
    jsonLd: { "@context": "https://schema.org", "@type": "WebPage", name: nom, url: `${langueSite().site}${CHEMIN()}`, inLanguage: langueSite().code, description },
    style: ".alerte-etat{font-size:18px;line-height:1.6}" });
}
