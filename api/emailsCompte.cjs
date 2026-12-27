// api/emailsCompte.cjs
// Emails aux comptes, dans la langue de leur profil (api/langue.cjs) : conseils par email, alertes, relances, fin d'essai ou de
// Premium offert, offre de saison, questions à Bob épuisées, bienvenue (api/send.js), parrainage (api/parrainage.cjs). Chaque
// fonction rend le message à donner à envoyerEmail (api/resend.cjs). Un texte peut contenir <b>…</b> et un lien <a>…</a> (avecLien).
// Ailleurs : emails des abonnés sans compte (api/cadreEmail.cjs) et de l'abonnement payant (api/confirmationAbonnement.cjs).

const { dateLongue, enLangue, jourMois, langueActive, prix, t } = require("./langue.cjs");
const { SITE, DE, esc } = require("./cadreEmail.cjs");
const { avecMesure } = require("./notifOpen.cjs");
const { OFFRE, finOffre } = require("./offreSaison.cjs");

const PARAMETRES = `${SITE}/parametres`;
const deBob = () => `${t("Bob de Mongazon360")} <bonjour@mongazon360.fr>`;
const lien = (href, texte) => `<a href="${href}" style="color:#52b788;">${texte}</a>`;
const avecLien = (texte, href, style = "color:#2e7d32;") => texte.replace("<a>", `<a href="${href}" style="${style}">`);
// L'app sur son téléphone : page « Télécharger l'app » (demande de Jordan du 24/12/2026) ; dans une autre langue, l'accueil de
// l'app, qui propose son installation, tant que cette page n'est qu'en français
const adresseApp = (campagne) => `${SITE}${langueActive() === "fr" ? "/telecharger" : "/"}?utm_source=email&utm_medium=compte&utm_campaign=${campagne}`;

const paragraphe = (texte) => `<div style="font-size:14px;color:#555;line-height:1.7;margin-bottom:8px;">${texte}</div>`;
const bouton = (href, texte) => `<div style="text-align:center;margin:24px 0;">
      <a href="${esc(href)}" style="background:#43a047;color:#fff;text-decoration:none;padding:15px 34px;border-radius:12px;font-size:15px;font-weight:800;display:inline-block;">${texte} →</a>
    </div>`;
const cadre = (contenu, pied) => `<!DOCTYPE html><html lang="${langueActive()}"><head><meta charset="utf-8"/></head>
<body style="font-family:Arial,sans-serif;background:#f5f5f5;margin:0;padding:20px;">
<div style="max-width:600px;margin:0 auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 2px 20px rgba(0,0,0,0.1);">
  <div style="background:#1a4731;padding:24px 28px;">
    <div style="color:#a5d6a7;font-size:18px;font-weight:800;">Mongazon360<sup style="font-size:10px;">®</sup></div>
    <div style="color:#4a7c5c;font-size:11px;font-style:italic;">Tant qu'il y a gazon, il y a match</div>
  </div>
  <div style="padding:24px 28px;">
    ${contenu}
  </div>
  <div style="background:#f9fbe7;padding:14px 28px;border-top:1px solid #e8f5e9;text-align:center;">
    <div style="color:#4a7c5c;font-size:10px;">${pied}</div>
    <div style="color:#81c784;font-size:9px;margin-top:4px;">© ${new Date().getFullYear()} Mongazon360<sup style="font-size:7px;">®</sup> — ${t("Marque déposée et enregistrée à l'EUIPO")} · ${lien(`${SITE}/mentions-legales`, t("Mentions légales"))} · ${lien(`${SITE}/confidentialite`, t("Confidentialité"))}</div>
  </div>
</div></body></html>`;

// Email court : un titre et un texte. « conseil » : relais d'une notification pour un compte sans notification autorisée ;
// « alerte » : météo urgente, à un compte qui accepte les emails de Mongazon360 ; « vanne » et « robot » : messages de service
function messageCourt({ email, prenom, titre, texte, chemin = "/today", genre = "conseil" }) {
  const nom = esc(prenom || t("jardinier"));
  const equipement = (raison) => ({ bonjour: t("Bonjour {prenom},", { prenom: nom }),
    astuce: t("📲 Astuce : <a>installe l'app sur ton téléphone</a> et autorise ses notifications pour recevoir ces alertes en direct."), raison });
  const { bonjour, astuce, raison } = {
    conseil: () => ({ bonjour: t("Bonjour {prenom}, voici le conseil de Bob :", { prenom: nom }),
      astuce: t("📲 Astuce : <a>installe l'app sur ton téléphone</a> et autorise ses notifications pour recevoir ces conseils en direct plutôt que par email."),
      raison: t("Tu reçois cet email car tu as activé les conseils quotidiens (2 maximum par jour). <a>Ne plus les recevoir</a>") }),
    alerte: () => ({ bonjour: t("Bonjour {prenom}, voici l'alerte du jour :", { prenom: nom }),
      astuce: t("📲 Astuce : <a>installe l'app sur ton téléphone</a> et autorise ses notifications pour recevoir ces alertes en direct."),
      raison: t("Tu reçois cet email car tu as accepté les emails de Mongazon360. <a>Ne plus les recevoir</a>") }),
    vanne: () => equipement(t("Tu reçois cet email car tu as lancé un arrosage depuis Mongazon360.")),
    robot: () => equipement(t("Tu reçois cet email car tu as mis ton robot au repos depuis Mongazon360.")),
  }[genre]();
  return {
    from: genre === "alerte" ? DE : deBob(), to: [email], subject: genre === "alerte" ? `🌿 [Mongazon360®] ${titre}` : titre,
    ...(["vanne", "robot"].includes(genre) ? {} : { headers: { "List-Unsubscribe": `<${PARAMETRES}>` } }),
    html: cadre(`<div style="font-size:13px;color:#888;margin-bottom:8px;">${bonjour}</div>
    <div style="padding:16px;background:#f9fbe7;border-radius:12px;border-left:4px solid #43a047;margin-bottom:24px;">
      <div style="font-size:17px;font-weight:800;color:#1a4731;margin-bottom:6px;">${esc(titre)}</div>
      <div style="font-size:14px;color:#555;line-height:1.6;">${esc(texte)}</div>
    </div>
    <div style="text-align:center;margin-bottom:20px;">
      <a href="${SITE}${esc(chemin)}" style="background:#1a4731;color:#fff;text-decoration:none;padding:14px 32px;border-radius:12px;font-size:14px;font-weight:800;display:inline-block;">🌿 ${t("Ouvrir Mongazon360")} →</a>
    </div>
    <div style="font-size:12px;color:#888;line-height:1.6;">${avecLien(astuce, adresseApp("conseil-du-jour"))}</div>`,
    avecLien(raison, PARAMETRES, "color:#52b788;")),
  };
}

// Email plus long : titre, paragraphes (HTML), un bouton, une note facultative
function messageLong({ email, prenom, de = DE, objet, titre, paragraphes, bouton: [libelle, href], note, campagne = "offre", service = false }) {
  return {
    from: de, to: [email], subject: objet, ...(service ? {} : { headers: { "List-Unsubscribe": `<${PARAMETRES}>` } }),
    html: cadre(`<div style="font-size:20px;font-weight:800;color:#1a4731;margin-bottom:12px;">${esc(titre)}</div>
    ${[t("Bonjour {prenom},", { prenom: esc(prenom || t("jardinier")) }), ...paragraphes].map(paragraphe).join("")}
    ${bouton(href, libelle)}${note ? `
    <div style="font-size:12px;color:#888;line-height:1.6;">${note}</div>` : ""}`,
    [lien(adresseApp(campagne), t("📲 L'app sur ton téléphone")), ...(service ? [] : [lien(PARAMETRES, t("Gérer mes préférences d'emails"))])].join(" · ")),
  };
}

// Relance d'un compte qui ne vient plus, ou message de démarrage (textes : api/relances.cjs)
const relance = ({ email, prenom, message, profilComplet, jeton }) => messageLong({ email, prenom, de: deBob(), objet: message.title, titre: message.title,
  paragraphes: [esc(message.body)], bouton: [message.bouton || (profilComplet ? t("Ouvrir Mongazon360") : t("Créer mon plan")), `${SITE}${avecMesure(message.url, jeton)}`] });

// Fin de l'essai Premium, 2 jours avant, la veille et le jour même : service en cours, sans condition de consentement
const quandFinit = (jours) => jours === 2 ? t("dans 2 jours") : jours === 1 ? t("demain") : t("aujourd'hui");
const notificationFinEssai = ({ jours }) => ({ title: t("⭐ Ton essai Premium se termine {quand}", { quand: quandFinit(jours) }),
  body: t("Garde le diagnostic de Bob et l'arrosage précis — passe Premium en un clic.") });
const finEssai = ({ email, prenom, jours }) => messageLong({ email, prenom, campagne: "fin-essai", service: true,
  objet: t("⭐ Ton essai Premium Mongazon360 se termine {quand}", { quand: quandFinit(jours) }), titre: t("⭐ Ton essai Premium se termine {quand}", { quand: quandFinit(jours) }),
  paragraphes: [
    t("Ces 7 jours t'ont donné accès au <b>diagnostic photo de Bob</b>, à l'<b>arrosage précis</b> et à tous les conseils personnalisés pour ton gazon."),
    t("Pour garder ton gazon sur la bonne voie sans interruption, passe Premium : <b>{prix} par mois</b>, sans engagement, résiliable à tout moment.", { prix: prix(OFFRE.prixMensuel) }),
  ],
  bouton: [t("Garder mon Premium"), `${SITE}/subscribe`],
  note: t("Sans action de ta part, ton compte repasse simplement en version gratuite — tu gardes ton profil et ton score. 🌿") });

// Bouton et phrase de l'offre de saison, ou de Premium hors offre
const boutonPremium = (offre) => [offre ? t("Premium 1 an à {prix}", { prix: prix(OFFRE.prixOffre) }) : t("Passer Premium"), `${SITE}/subscribe`];
const prixOffre = (offre) => ({ prix: prix(OFFRE.prixOffre), prixNormal: prix(OFFRE.prixAnnuel), fin: finOffre(offre) });

// Fin d'un Premium offert à date (bêta), à 7 jours et à la veille ; offre : celle du lendemain
function finPremiumOffert({ email, prenom, jours, fin, offre }) {
  const date = dateLongue(new Date(fin));
  return messageLong({ email, prenom,
    objet: jours === 1 ? t("🌿 Ton accès Premium bêta se termine demain") : t("🌿 Ton accès Premium bêta se termine le {date}", { date }),
    titre: t("Merci d'avoir testé Mongazon360 Premium 🙏"),
    paragraphes: [
      t("Ton accès Premium de bêta-testeur se termine le <b>{date}</b>. Tes retours ont beaucoup aidé à faire grandir l'app.", { date }),
      offre ? t("Pour continuer avec Bob, le diagnostic photo et l'arrosage précis : <b>Premium 1 an à {prix}</b> au lieu de {prixNormal}, du lendemain jusqu'au {fin}.", prixOffre(offre))
        : t("Pour continuer avec Bob, le diagnostic photo et l'arrosage précis, passe Premium en un clic."),
      t("Sans action de ta part, ton compte repasse simplement en version gratuite : tu gardes ton profil, ton historique et ton score."),
    ], bouton: boutonPremium(offre) });
}

// Lancement de l'offre de saison, aux comptes gratuits qui acceptent les offres
function offreSaison({ email, prenom, offre }) {
  const hiver = offre.nom === "hiver", vars = prixOffre(offre);
  return messageLong({ email, prenom, objet: `${hiver ? "❄️" : "☀️"} ${t("Premium 1 an à {prix} — jusqu'au {fin}", vars)}`,
    titre: hiver ? t("Offre d'hiver : Premium 1 an à {prix}", vars) : t("Offre d'été : Premium 1 an à {prix}", vars),
    paragraphes: [
      t("Jusqu'au <b>{fin}</b>, l'abonnement Premium annuel est à <b>{prix} la première année</b> au lieu de {prixNormal}.", vars),
      hiver ? t("Le bon moment pour préparer le printemps : diagnostic photo par Bob, plan d'entretien personnalisé, arrosage précis dès les premières chaleurs.")
        : t("Le bon moment pour sauver ton gazon de l'été : arrosage calculé au millimètre, alertes canicule, diagnostic photo par Bob."),
      t("Offre valable sur l'abonnement annuel souscrit sur le site, renouvelé ensuite à {prixNormal}/an, résiliable à tout moment.", vars),
    ], bouton: [t("J'en profite"), `${SITE}/subscribe`] });
}

// 3 questions gratuites à Bob utilisées dans le mois (« AAAA-MM »)
function questionsBob({ email, prenom, offre, mois }) {
  const suivant = new Date(Date.UTC(Number(mois.slice(0, 4)), Number(mois.slice(5, 7)), 1));
  return messageLong({ email, prenom, de: deBob(), objet: t("🤖 Tu as posé tes 3 questions à Bob ce mois-ci"), titre: t("Bob a encore plein de conseils pour toi 🌿"),
    paragraphes: [
      t("Tu as utilisé tes 3 questions gratuites à Bob ce mois-ci. Elles reviennent le {date}.", { date: jourMois(suivant) }),
      t("Avec <b>Premium</b>, Bob répond à <b>20 questions par jour</b>, analyse tes photos de pelouse (diagnostic photo) et calcule l'arrosage au millimètre selon la météo de ta commune."),
      offre ? t("Jusqu'au <b>{fin}</b> : <b>Premium 1 an à {prix}</b> au lieu de {prixNormal}, sur le site.", prixOffre(offre))
        : t("Premium : {prixMensuel} par mois sans engagement, ou {prixAnnuel} par an.", { prixMensuel: prix(OFFRE.prixMensuel), prixAnnuel: prix(OFFRE.prixAnnuel) }),
      t("🎁 Autre possibilité : <b>parraine un ami</b> depuis Mon Gazon → « Parraine tes amis ». Il a 1 mois de Premium offert, et toi aussi dès qu'il utilise l'app."),
    ], bouton: boutonPremium(offre) });
}

// Bienvenue, une seule fois, après l'inscription ; jeton : mesure des clics
function bienvenue({ email, prenom, jeton }) {
  const vers = (texte, chemin) => avecLien(texte, `${SITE}${avecMesure(chemin, jeton)}`, "color:#2e7d32;font-weight:700;");
  return messageLong({ email, prenom, de: deBob(), service: true, campagne: "bienvenue-compte",
    objet: t("Bienvenue sur Mongazon360 🌿 voici comment bien démarrer"), titre: t("Bienvenue sur Mongazon360 !"),
    paragraphes: [
      t("Je suis Bob, ton coach gazon. Voici ce que tu peux faire dès maintenant :"),
      vers(t("📅 <a>Aujourd'hui</a> : chaque jour, ce qu'il faut faire (ou ne pas faire) pour ton gazon, selon la météo chez toi."), "/today"),
      vers(t("🔬 <a>Diagnostic</a> : une photo de ton gazon, et je te dis ce qui ne va pas et comment le soigner."), "/diagnostic"),
      vers(t("🌿 <a>Mon Gazon</a> : complète ton profil (sol, type de gazon, matériel). Plus il est précis, plus mes conseils le sont."), "/my-lawn"),
      t("🤖 Une question ? Appuie sur le petit robot en bas à droite de l'écran, je te réponds."),
      avecLien(t("📲 Sur ton téléphone, <a>installe l'app</a> : sur Google Play pour Android, en 3 gestes sur iPhone."), adresseApp("bienvenue-compte"), "color:#2e7d32;font-weight:700;"),
      vers(t("🔔 Pour être prévenu au bon moment (tonte, arrosage, gel), autorise les notifications : bouton « Activer » sur l'<a>accueil</a>."), "/"),
      t("À très vite au jardin,<br/>Bob"),
    ], bouton: [t("Voir ce que je fais aujourd'hui"), `${SITE}${avecMesure("/today", jeton)}`] });
}

// Parrain récompensé : crédit sur sa prochaine facture (credit, en euros) ou Premium offert (jusque : « AAAA-MM-JJ »)
const parrainRecompense = ({ email, prenom, credit, jusque }) => messageLong({ email, prenom, de: deBob(), service: true, campagne: "parrainage",
  objet: t("🎁 Ton parrainage t'a fait gagner 1 mois"), titre: t("🎁 Ton parrainage t'a fait gagner 1 mois"),
  paragraphes: [
    credit ? t("Un ami que tu as parrainé utilise maintenant Mongazon360 : un crédit de <b>{montant}</b> est déduit de ta prochaine facture Premium.", { montant: prix(credit) })
      : t("Un ami que tu as parrainé utilise maintenant Mongazon360 : ton Premium est offert jusqu'au <b>{date}</b>.", { date: dateLongue(new Date(jusque)) }),
    t("Continue de partager ton lien depuis Mon Gazon → « Parraine tes amis » (12 mois offerts par an au plus)."),
  ], bouton: [t("Ouvrir Mongazon360"), `${SITE}/my-lawn`] });

// Chaque message est écrit dans la langue du compte (langue)
module.exports = Object.fromEntries(Object.entries({ bienvenue, finEssai, finPremiumOffert, messageCourt, notificationFinEssai, offreSaison,
  parrainRecompense, questionsBob, relance }).map(([nom, ecrire]) => [nom, ({ langue, ...infos }) => enLangue(langue, () => ecrire(infos))]));
