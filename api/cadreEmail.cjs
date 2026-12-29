// api/cadreEmail.cjs — cadre des emails aux personnes sans compte. Page commune (bandeau, contenu, pied) : conseil de la semaine et
// calendrier à imprimer (api/emailSemaine.cjs), bienvenue et emails de saison (api/emailsProgramme.cjs), « Trouver un pro »
// (api/prosEmails.cjs), alerte « première tonte » (api/alerteTonte.cjs). Aux abonnés, en plus : bloc « Télécharger l'app » (demande
// de Jordan du 24/12/2026 : chaque email propose de la télécharger) et désinscription en un clic, par le lien et par le bouton des
// messageries (RFC 8058). Écrits en français, sauf dans enLangue (api/langue.cjs).
const EDITEUR = require("../src/lib/editeur.json");
const { langueActive, t } = require("./langue.cjs");

const SITE = "https://mongazon360.fr";
const DE = "Mongazon360 <bonjour@mongazon360.fr>";
const REPONSE = "contact@mongazon360.fr";

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
// Typographie française (comme les pages Conseils) : espace insécable avant ? ! : ; » et après «, entre un nombre et son unité
const typo = (s) => String(s).replace(/ ([?!:;»])/g, "\u00a0$1").replace(/« /g, "«\u00a0")
  .replace(/(\d) (°C|%|€|m²|km\/h|mm\/h|mm|cm|km|kg|L|h|g|m)(?![\wÀ-ÿ²/])/g, "$1\u00a0$2");

// Adresse du site dans les liens des emails : la PROD, ou le déploiement qui reçoit la demande (STA, préversions), pour que
// la confirmation et la désinscription arrivent dans la bonne base
const adresseSite = (req) => process.env.VERCEL_ENV === "production" || !req?.headers ? SITE
  : `https://${req.headers["x-forwarded-host"] || req.headers.host}`;

// Lien suivi : visites comptées par email dans Pilotage (campagne), entrées dans l'app par lien (encart ; un lien qui porte déjà le sien,
// <thème>-<position>, le garde : la page d'inscription rappelle ce thème), dans la langue de l'email
const langueDuLien = () => (langueActive() === "fr" ? "" : `langue=${langueActive()}`);
const lienSuivi = (base, chemin, campagne, encart) => `${base}${chemin}${chemin.includes("?") ? "&" : "?"}${
  [encart && !chemin.includes("encart=") && `encart=email-${encart}`, langueDuLien(), `utm_source=email&utm_medium=hebdo&utm_campaign=${campagne}`].filter(Boolean).join("&")}`;

const bouton = (href, libelle, discret = false) => `<a href="${esc(href)}" style="display:inline-block;${discret
  ? "background:#ffffff;color:#2e7d32;border:2px solid #2e7d32;padding:10px 21px" : "background:#2e7d32;color:#ffffff;padding:13px 24px"
};text-decoration:none;font-weight:bold;font-size:16px;border-radius:999px">${libelle}</a>`;
const titre2 = (t) => `<h2 style="font-size:17px;line-height:1.4;color:#1a4731;margin:0 0 6px">${t}</h2>`;
const para = (t, marge = 22) => `<p style="font-size:15px;line-height:1.6;margin:0 0 ${marge}px">${t}</p>`;

// Une seule adresse, qui montre la bonne méthode selon le téléphone (page /telecharger, scripts/telechargerApp.mjs) ; elle n'est
// qu'en français : dans une autre langue, l'accueil de l'app
function blocApp(base, campagne, discret) {
  const francais = langueActive() === "fr", ouvrir = lienSuivi(base, "/", campagne, "app");
  const bloc = (texte, action) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f8f2;border-radius:14px;margin:6px 0 18px"><tr>
<td width="60" style="padding:16px 0 12px 16px"><img src="${SITE}/apple-touch-icon.png" width="56" height="56" alt="" style="display:block;border-radius:13px"></td>
<td style="padding:16px 16px 12px 14px;font-size:14px;line-height:1.5;color:#2f4a38"><strong style="font-size:16px;color:#1a4731">${t("Le bon geste, au bon moment, pour votre pelouse")}</strong><br/>${texte}</td></tr>
<tr><td colspan="2" align="center" style="padding:0 16px 16px">${action}</td></tr></table>`;
  if (!francais) {
    const gratuite = t("L'app gratuite de votre pelouse, sur votre téléphone ou votre ordinateur."), libelle = t("Ouvrir l'app");
    return { html: bloc(gratuite, bouton(ouvrir, `📲 ${libelle}`, discret)), texte: [gratuite, `${libelle} : ${ouvrir}`] };
  }
  const telecharger = lienSuivi(base, "/telecharger", campagne);
  return {
    html: bloc(`L'app gratuite${typo(" :")} sur Google Play pour Android, en 3 gestes sur iPhone.`, `${bouton(telecharger, "📲 Télécharger l'app", discret)}
<div style="margin-top:10px;font-size:13px;color:#64776a">Déjà installée${typo(" ?")} <a href="${esc(ouvrir)}" style="color:#2e7d32">Ouvrir l'app</a></div>`),
    texte: [`Télécharger l'app, gratuite (Google Play pour Android, 3 gestes sur iPhone) : ${telecharger}`, `Déjà installée ? Ouvrir l'app : ${ouvrir}`],
  };
}

const pageLegale = (page) => `${SITE}/${page}${langueDuLien() && `?${langueDuLien()}`}`;

// Page d'un email : bandeau, contenu, pied (pourquoi la personne le reçoit) et identité de l'éditeur
const pageEmail = ({ objet, accroche, titre, sousTitre, corps, pied }) => `<!DOCTYPE html><html lang="${langueActive()}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(objet)}</title></head>
<body style="margin:0;padding:0;background:#eef4ee">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${typo(esc(accroche))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef4ee"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:16px;font-family:Arial,sans-serif;color:#1f2d24">
<tr><td style="background:#1a4731;border-radius:16px 16px 0 0;padding:18px 24px;color:#ffffff;font-size:19px;font-weight:bold">${titre}
<div style="font-size:13px;font-weight:normal;color:#a5d6a7;margin-top:2px">${sousTitre}</div></td></tr>
<tr><td style="padding:24px 24px 8px">
${corps}</td></tr>
<tr><td style="padding:16px 24px 22px;font-size:12px;line-height:1.6;color:#64776a;border-top:1px solid #e3ece4">
${pied}<br/>
Mongazon360® · ${esc(EDITEUR.nom)} · <a href="${pageLegale("mentions-legales")}" style="color:#64776a">${t("Mentions légales")}</a> · <a href="${pageLegale("confidentialite")}" style="color:#64776a">${t("Confidentialité")}</a>
</td></tr></table></td></tr></table></body></html>`;

// abonne : { email, jeton } ; base : adresse du site pour les liens ; campagne : nom suivi dans Pilotage ; bouton de l'app en
// contour quand l'email a déjà le sien (boutonPrincipal)
function emailAbonne(abonne, base, { objet, accroche, titre, sousTitre, corps, texte, campagne, boutonPrincipal = false }) {
  const desinscription = `${base}/email?desinscrire=${abonne.jeton}`;
  const unClic = `${base}/api/send?type=email&action=desinscrire&jeton=${abonne.jeton}`;
  const app = blocApp(base, campagne, boutonPrincipal);
  const html = pageEmail({ objet, accroche, titre, sousTitre, corps: `${corps}${app.html}`,
    pied: `Vous recevez cet email car vous avez accepté les emails de Mongazon360 sur mongazon360.fr. <a href="${esc(desinscription)}" style="color:#64776a">Se désinscrire en un clic</a>` });
  return {
    from: DE, to: [abonne.email], reply_to: REPONSE, subject: objet, html,
    text: [...texte, "", ...app.texte, "", "—", "Vous recevez cet email car vous avez accepté les emails de Mongazon360 sur mongazon360.fr.",
      `Se désinscrire en un clic : ${desinscription}`, `Mongazon360® · ${EDITEUR.nom} · ${SITE}/mentions-legales`].join("\n"),
    headers: { "List-Unsubscribe": `<${unClic}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}

// Email d'un message du programme (bienvenue, email de saison) : { objet, accroche, titre, paragraphes[], bouton: { texte, lien } }
function rendreMessage(m, abonne, base, campagne, encart) {
  const lien = lienSuivi(base, m.bouton.lien, campagne, encart), t = (s) => typo(esc(s));
  return emailAbonne(abonne, base, {
    objet: m.objet, accroche: m.accroche, titre: t(m.titre), sousTitre: "Mongazon360 · Votre expert gazon", campagne, boutonPrincipal: true,
    corps: `${m.paragraphes.map((p) => para(t(p), 16)).join("")}<p style="text-align:center;margin:24px 0 28px">${bouton(lien, t(m.bouton.texte))}</p>`,
    texte: [m.titre, "", ...m.paragraphes.flatMap((p) => [p, ""]), `${m.bouton.texte} : ${lien}`],
  });
}

module.exports = { SITE, DE, REPONSE, esc, typo, adresseSite, lienSuivi, bouton, titre2, para, blocApp, pageEmail, pageLegale, emailAbonne, rendreMessage };
