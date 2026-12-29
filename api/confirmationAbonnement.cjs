// api/confirmationAbonnement.cjs
// Emails de l'abonnement Premium, envoyés par le webhook Stripe (décisions de Jordan des 16/11 et 25/12/2026) :
// - confirmation après le paiement (article L. 221-13 du Code de la consommation) : récapitulatif (formule, montant payé,
//   prochain renouvellement, ou fin au bout d'un an hors de France), résiliation, 14 jours pour changer d'avis (dernier jour,
//   bouton de l'app, formulaire), version des CGV acceptée ;
// - confirmation de la résiliation (article L. 215-1-1) : date de la demande, date de fin et effets ;
// - fin d'un abonnement annuel qui ne se renouvelle pas (hors de France), avec le lien pour le reprendre ;
// et par api/contratPremium.cjs : accusés de réception des déclarations faites sur /resilier et /renoncer (contenu, date, heure et
// effets ; envoyés à l'adresse déclarée, copie pour contact@), abonnement arrêté avec le compte.
// Identité de l'éditeur : src/lib/editeur.json. Un échec ne bloque jamais l'abonnement : il est signalé dans Pilotage →
// Bugs pour un envoi à la main. Emails dans la langue du compte, ou de la page où la déclaration est faite (messages écrits dans
// enLangue, api/langue.cjs).

const { envoyerEmail } = require("./resend.cjs");
const { dateLongue, enLangue, langueActive, langueDuCompte, prix, t } = require("./langue.cjs");
const EDITEUR = require("../src/lib/editeur.json");

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const insecable = (v) => esc(v).replace(/ /g, "&nbsp;"); // SIRET, téléphone : jamais coupés en fin de ligne
const euros = (centimes) => prix(centimes / 100);
const dateParis = (d) => dateLongue(d, "Europe/Paris");
const dateUnix = (s) => dateParis(new Date(s * 1000));
const dateJour = (jour) => dateParis(new Date(`${jour}T12:00:00Z`)); // « AAAA-MM-JJ »

const titre = (texte) => `<p style="font-weight:bold;margin:20px 0 4px">${texte}</p>`;
const ligne = (nom, valeur) => `<tr><td style="padding:6px 12px 6px 0;color:#5b6f61;vertical-align:top;white-space:nowrap">${nom}</td><td style="padding:6px 0;vertical-align:top">${valeur}</td></tr>`;
const lien = (texte, page) => texte.replace("<a>", `<a href="https://mongazon360.fr/${page}${langueActive() === "fr" ? "" : `?langue=${langueActive()}`}" style="color:#2e7d32">`);
const message = (email, sujet, prenom, corps) => ({
  from: "Mongazon360 <bonjour@mongazon360.fr>",
  to: [email],
  reply_to: EDITEUR.email,
  subject: sujet,
  html: `<div lang="${langueActive()}" style="font-family:Arial,sans-serif;font-size:15px;color:#1f2d24;line-height:1.6;max-width:600px">
<p>${prenom ? t("Bonjour {prenom},", { prenom: esc(prenom) }) : t("Bonjour,")}</p>
${corps}
<p style="color:#5b6f61;font-size:12px;margin-top:24px;border-top:1px solid #dfe8e1;padding-top:12px">Mongazon360® — ${esc(EDITEUR.nom)}, ${esc(EDITEUR.forme)} — SIRET ${insecable(EDITEUR.siret)}<br/>${esc(EDITEUR.adresse)} — ${esc(EDITEUR.email)} — ${insecable(EDITEUR.telephone)}<br/>${t("TVA non applicable, article 293 B du Code général des impôts.")}</p>
</div>`,
});
const estAnnuel = (sub, plan) => (plan || sub?.metadata?.plan) === "yearly" || sub?.items?.data?.[0]?.price?.recurring?.interval === "year";
const finPeriode = (sub) => sub?.items?.data?.[0]?.current_period_end ?? sub?.current_period_end;

// session : session Checkout terminée (checkout.session.completed) ; abonnement : l'abonnement Stripe qu'elle a créé.
// renoncer : dernier jour pour changer d'avis (« AAAA-MM-JJ »). Renvoie le message à envoyer par Resend, ou null sans adresse email.
function messageConfirmation(session, abonnement, prenom, renoncer) {
  const email = session.customer_details?.email || session.customer_email;
  if (!email) return null;
  const annuel = estAnnuel(abonnement, session.metadata?.plan);
  const paye = { montant: euros(session.amount_total ?? 0) }, offre = session.metadata?.offre;
  const fin = finPeriode(abonnement);
  const prixRenouvellement = abonnement?.items?.data?.[0]?.price?.unit_amount;
  const versionCgv = session.metadata?.cgv_version;
  const vars = fin && prixRenouvellement != null && { date: dateUnix(fin), prix: euros(prixRenouvellement) };
  const sansRenouvellement = !!abonnement?.metadata?.sans_renouvellement && !!fin;
  const renouvellement = sansRenouvellement ? t("aucun : l'abonnement s'arrête tout seul le {date}", { date: dateUnix(fin) }) : annuel
    ? vars ? t("le {date}, au prix de {prix} pour un an, sauf résiliation avant cette date", vars) : t("chaque année, sauf résiliation")
    : vars ? t("le {date}, au prix de {prix} pour un mois, sauf résiliation avant cette date", vars) : t("chaque mois, sauf résiliation");
  const conditions = versionCgv
    ? t("Vous avez accepté nos <a>conditions générales de vente</a> dans leur version du {date}", { date: dateJour(versionCgv) })
    : t("Vous avez accepté nos <a>conditions générales de vente</a>");

  return message(email, t("Votre abonnement Mongazon360 Premium est actif"), prenom, `<p>${t("Merci pour votre abonnement. <strong>Mongazon360 Premium est actif</strong> sur votre compte dès maintenant.")}</p>
${titre(t("Votre commande"))}
<table style="border-collapse:collapse;font-size:14px">
${ligne(t("Formule"), annuel ? t("Premium annuel") : t("Premium mensuel"))}
${ligne(t("Montant payé"), offre === "saison-hiver" ? t("{montant} (tarif de la première année, offre d'hiver)", paye)
    : offre === "saison-été" ? t("{montant} (tarif de la première année, offre d'été)", paye) : paye.montant)}
${ligne(t("Date"), dateUnix(session.created || Date.now() / 1000))}
${ligne(t("Renouvellement"), renouvellement)}
</table>
${titre(sansRenouvellement ? t("Fin de votre abonnement") : t("Résilier"))}
<p style="margin:0">${sansRenouvellement ? t("Rien à faire : votre abonnement s'arrête tout seul le {date}, sans autre paiement. Premium reste actif jusque-là, puis votre compte repasse en compte gratuit, avec toutes vos données ; un email vous proposera de le reprendre. Vos factures sont dans l'app : <em>Paramètres → Gérer ou résilier mon abonnement</em>.", { date: dateUnix(fin) })
    : lien(t("À tout moment, sans préavis et sans connexion : <a>Résilier mon contrat</a>, ou par email à {email}. Dans l'app : <em>Paramètres → Gérer ou résilier mon abonnement</em>, où se trouvent aussi vos factures. La résiliation prend effet à la fin de la période déjà payée : Premium reste actif jusque-là, puis votre compte repasse en compte gratuit, avec toutes vos données.", { email: esc(EDITEUR.email) }), "resilier")}</p>
${titre(t("14 jours pour changer d'avis"))}
<p style="margin:0">${lien(t("Vous pouvez renoncer à ce contrat, sans donner de raison, jusqu'au <strong>{date}</strong> inclus : <a>Renoncer au contrat ici</a> (sans connexion), par email à {email}, ou par courrier à l'adresse ci-dessous. Premium s'arrête alors tout de suite et nous vous remboursons la totalité du montant payé, sans frais, sur la même carte, au plus tard sous 14 jours. Premium a démarré dès le paiement, comme vous l'avez demandé : les jours utilisés ne vous sont pas comptés (CGV, article 8).", { date: dateJour(renoncer), email: esc(EDITEUR.email) }), "renoncer")}</p>
<p style="margin:8px 0 0;color:#5b6f61;font-size:13px">${t("Modèle de formulaire, pour un email ou un courrier (facultatif) : « À l'attention de {nom}, {adresse}, {email} : je vous notifie par la présente ma rétractation du contrat portant sur l'abonnement Mongazon360 Premium, commandé le {date}. Nom : … Adresse : … Date : … Signature (seulement sur papier) : … »", { nom: esc(EDITEUR.nom), adresse: esc(EDITEUR.adresse), email: esc(EDITEUR.email), date: dateUnix(session.created || Date.now() / 1000) })}</p>
${titre(t("Vos conditions"))}
<p style="margin:0">${lien(conditions, "cgv")}${lien(t(", avec les <a>conditions générales d'utilisation</a> : garanties légales de conformité (CGV, article 9) et médiateur de la consommation (CGU, article 18)."), "cgu")}</p>
<p style="margin-top:20px">${t("Bonne saison avec votre gazon,<br/>L'équipe Mongazon360")}</p>`);
}

// Ce que la résiliation change : date de fin, Premium jusque-là ou arrêté le jour même, plus rien de prélevé
function effetsResiliation(sub, fin, immediate, compteSupprime) {
  const vars = { date: dateUnix(fin) }, annuel = estAnnuel(sub);
  return compteSupprime
    ? t("Votre abonnement Mongazon360 Premium est <strong>résilié depuis le {date}</strong>, avec la suppression de votre compte. Aucun autre paiement ne sera prélevé.", vars)
    : immediate
    ? annuel ? t("Votre abonnement Premium annuel est <strong>résilié depuis le {date}</strong>. Votre compte est repassé en compte gratuit, avec toutes vos données. Aucun autre paiement ne sera prélevé.", vars)
      : t("Votre abonnement Premium mensuel est <strong>résilié depuis le {date}</strong>. Votre compte est repassé en compte gratuit, avec toutes vos données. Aucun autre paiement ne sera prélevé.", vars)
    : annuel ? t("Votre abonnement Premium annuel prendra fin le <strong>{date}</strong>, à la fin de la période déjà payée : Premium reste actif jusque-là. Ensuite, votre compte repassera en compte gratuit, avec toutes vos données. Aucun autre paiement ne sera prélevé.", vars)
      : t("Votre abonnement Premium mensuel prendra fin le <strong>{date}</strong>, à la fin de la période déjà payée : Premium reste actif jusque-là. Ensuite, votre compte repassera en compte gratuit, avec toutes vos données. Aucun autre paiement ne sera prélevé.", vars);
}

// Résiliation dans les 14 jours : le remboursement complet reste possible jusqu'au dernier jour (renoncer), sur l'autre page
const rembourse = (renoncer) => (renoncer ? `<p>${lien(t("Abonné depuis moins de 14 jours, vous pouvez aussi être remboursé en entier, sans donner de raison, jusqu'au <strong>{date}</strong> inclus : <a>Renoncer au contrat ici</a>. Premium s'arrête alors tout de suite.", { date: dateJour(renoncer) }), "renoncer")}</p>` : "");

// Résiliation demandée dans le portail Stripe (customer.subscription.updated) : l'abonnement s'arrête à la fin de la période payée.
// Résiliation immédiate (customer.subscription.deleted, à la demande du client, ou avec la suppression du compte) : Premium
// s'arrête le jour même.
function messageResiliation(sub, email, prenom, immediate, compteSupprime, renoncer) {
  if (!email) return null;
  const demande = sub.canceled_at || Date.now() / 1000;
  const effets = effetsResiliation(sub, immediate ? (sub.ended_at || demande) : (sub.cancel_at || finPeriode(sub)), immediate, compteSupprime);
  const contact = { email: esc(EDITEUR.email) };
  return message(email, t("Votre résiliation Mongazon360 Premium est enregistrée"), prenom, `<p>${t("Nous avons bien reçu votre demande de résiliation le {date}.", { date: dateUnix(demande) })}</p>
<p style="margin:0">${effets}</p>
${rembourse(renoncer)}
<p>${compteSupprime ? t("Une question : écrivez-nous à {email}.", contact)
    : immediate ? t("Vous pouvez reprendre Premium à tout moment depuis <em>Choisis ton niveau</em> dans l'app. Une question : écrivez-nous à {email}.", contact)
    : t("Après cette date, vous pourrez reprendre Premium à tout moment depuis <em>Choisis ton niveau</em> dans l'app. Une question : écrivez-nous à {email}.", contact)}</p>
<p style="margin-top:20px">${t("Merci d'avoir choisi Premium,<br/>L'équipe Mongazon360")}</p>`);
}

// ── Déclarations faites sur /resilier et /renoncer (d : { geste, nom, email, contrat, fin, date, motif, langue, le, connecte }) ──
// Texte tapé par la personne : une espace sans largeur après chaque point ou barre, pour qu'aucune adresse n'y devienne un lien
const saisi = (v) => esc(v).replace(/([./:@])(?=\S)/g, "$1&#8203;") || "—";
const declaration = (d, contrat) => `<table style="border-collapse:collapse;font-size:14px">
${ligne(t("Reçue le"), t("{date} à {heure} (heure de Paris)", { date: dateParis(d.le), heure: d.le.toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" }) }))}
${ligne(t("Nom"), saisi(d.nom))}
${ligne(t("Contrat"), `${saisi(d.contrat)}${!contrat ? "" : `<br/>${contrat.formule === "annuel" ? t("Premium annuel, souscrit le {date}", { date: dateParis(new Date(contrat.le)) })
  : t("Premium mensuel, souscrit le {date}", { date: dateParis(new Date(contrat.le)) })}`}`)}
${d.geste === "renoncer" ? "" : ligne(t("Fin demandée"), d.fin === "date" ? dateJour(d.date) : d.fin === "motif" ? t("Tout de suite, pour un motif légitime") : t("Au plus tôt, à la fin de la période déjà payée"))}
${d.fin === "motif" ? ligne(t("Motif"), saisi(d.motif)) : ""}
${ligne(t("Accusé de réception envoyé à"), esc(d.email))}
</table>`;
const accuse = (d, sujet, prenom, corps) => ({ ...message(d.email, sujet, prenom, corps), bcc: [EDITEUR.email] });
const pasVous = (d) => (d.connecte ? "" : `<p>${t("Cette demande ne vient pas de vous ? Répondez à cet email : nous remettons votre abonnement en place.")}</p>`);

function messageResiliationDeclaree(d, { sub, user, fin, immediate, contrat, renoncer }) {
  const payee = finPeriode(sub);
  return accuse(d, t("Votre résiliation Mongazon360 Premium est enregistrée"), user.firstName, `<p>${t("Nous avons bien reçu votre déclaration : <strong>vous résiliez votre abonnement Mongazon360 Premium</strong>.")}</p>
${declaration(d, contrat)}
<p>${!immediate && fin > payee
    ? t("Votre abonnement prendra fin le <strong>{date}</strong> : c'est la fin de la période où tombe la date que vous avez choisie. Il se renouvelle normalement jusque-là. Pour l'arrêter dès le {payee}, à la fin de la période déjà payée, répondez simplement à cet email.", { date: dateUnix(fin), payee: dateUnix(payee) })
    : effetsResiliation(sub, fin, immediate)}</p>
${rembourse(renoncer)}
${d.fin === "motif" ? `<p>${t("Nous examinons votre motif et vous répondons sous 2 jours ouvrés ; pour joindre un justificatif, répondez à cet email. S'il est retenu, votre abonnement s'arrête à la date de votre déclaration et la période non utilisée vous est remboursée.")}</p>` : ""}
${pasVous(d)}
<p style="margin-top:20px">${t("Merci d'avoir choisi Premium,<br/>L'équipe Mongazon360")}</p>`);
}

function messageRetractation(d, { contrat, montant, user }) {
  return accuse(d, t("Votre rétractation est enregistrée"), user.firstName, `<p>${t("Nous avons bien reçu votre déclaration : <strong>vous renoncez à votre abonnement Mongazon360 Premium</strong>.")}</p>
${declaration(d, contrat)}
<p>${t("Votre abonnement est arrêté : aucun autre paiement ne sera prélevé. Votre compte est repassé en compte gratuit, avec toutes vos données.")}${montant
    ? ` ${t("Nous vous remboursons la totalité du montant payé, <strong>{montant}</strong>, sans frais, sur la carte utilisée : selon votre banque, il apparaît sur votre compte en 5 à 10 jours ouvrés.", { montant: euros(montant) })}` : ""}</p>
<p>${t("Vous pouvez reprendre Premium à tout moment depuis <em>Choisis ton niveau</em> dans l'app. Une question : écrivez-nous à {email}.", { email: esc(EDITEUR.email) })}</p>
${pasVous(d)}
<p style="margin-top:20px">${t("Merci d'avoir essayé Premium,<br/>L'équipe Mongazon360")}</p>`);
}

// Déclaration reçue, sans effet immédiat. etat : « introuvable » (aucun abonnement en cours à cette adresse), « a_traiter » (recherche
// du contrat en panne : fini à la main), « delai » (rétractation après le dernier jour)
function messageDeclaration(d, etat, { contrat, user } = {}) {
  const le = { date: dateParis(d.le) };
  return accuse(d, t("Nous avons reçu votre déclaration"), user?.firstName, `<p>${d.geste === "renoncer"
    ? t("Nous avons bien reçu votre déclaration : vous renoncez à votre abonnement Mongazon360 Premium.") : t("Nous avons bien reçu votre déclaration : vous résiliez votre abonnement Mongazon360 Premium.")}</p>
${declaration(d, contrat)}
<p>${etat === "delai" ? lien(t("Le délai de 14 jours pour changer d'avis s'est terminé le {date} : votre abonnement continue. Pour l'arrêter à la fin de la période déjà payée : <a>Résilier mon contrat</a>.", { date: dateJour(contrat.renoncer) }), "resilier")
    : etat === "a_traiter" ? t("Nous nous occupons de votre contrat et vous écrivons sous 2 jours ouvrés. Votre déclaration compte à partir du {date}.", le)
    : `${t("Nous ne trouvons aucun abonnement Premium en cours à cette adresse email. Si vous en avez un, répondez à cet email avec l'adresse de votre compte Mongazon360 ou le numéro d'une facture : votre déclaration compte à partir du {date}.", le)}</p>
<p>${t("Pas d'abonnement, ou cette demande ne vient pas de vous ? Il n'y a rien à faire.")}`}</p>
<p style="margin-top:20px">${t("L'équipe Mongazon360")}</p>`);
}

// Abonnement annuel hors de France arrivé au bout de son année : il ne s'est pas renouvelé (CGV, article 5 c)
function messageFinAnnee(sub, email, prenom) {
  return email && message(email, t("Votre année de Premium est terminée"), prenom, `<p>${t("Votre abonnement Premium annuel s'est terminé le {date}, comme prévu : il ne se renouvelle pas tout seul, et aucun autre paiement n'est prélevé. Votre compte est repassé en compte gratuit, avec toutes vos données.", { date: dateUnix(sub.ended_at || Date.now() / 1000) })}</p>
<p>${lien(t("Pour continuer avec Premium, reprenez-le quand vous voulez : <a>Choisis ton niveau</a>."), "subscribe")} ${t("Une question : écrivez-nous à {email}.", { email: esc(EDITEUR.email) })}</p>
<p style="margin-top:20px">${t("Merci d'avoir choisi Premium,<br/>L'équipe Mongazon360")}</p>`);
}

// Langue du compte (user : compte Clerk de l'abonné) ; français si la base ne répond pas : l'email part toujours
async function langueDe(user) {
  try {
    const { createClient } = require("@supabase/supabase-js");
    return await langueDuCompte(createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY), user.id);
  } catch { return "fr"; }
}

// La clé d'idempotence évite un 2e email si Stripe renvoie le même événement
async function envoyer(m, cle) {
  if (!m) throw new Error("adresse email du client absente chez Stripe");
  await envoyerEmail(m, { cle });
}

async function envoyerConfirmation(stripe, session, user) {
  try {
    const abonnement = session.subscription ? await stripe.subscriptions.retrieve(session.subscription) : null;
    await envoyer(enLangue(await langueDe(user), () => messageConfirmation(session, abonnement, user?.firstName, user.publicMetadata.contrat.renoncer)),
      `confirmation-${session.id}`);
  } catch (e) {
    await require("./alerting.cjs").reportServerError("Abonnement — email de confirmation non envoyé (à envoyer à la main)", e,
      { "Session Stripe": session.id, "Formule": session.metadata?.plan || "?" });
  }
}

async function envoyerResiliation(stripe, sub, user, immediate, compteSupprime) {
  try {
    const client = sub.customer ? await stripe.customers.retrieve(sub.customer) : null;
    const jour = user?.publicMetadata?.contrat?.renoncer, { encorePossible } = await import("../src/lib/retractation.mjs");
    await envoyer(enLangue(await langueDe(user), () => messageResiliation(sub, client?.email, user?.firstName, immediate, compteSupprime,
      !immediate && encorePossible(jour) && jour)),
      `resiliation-${sub.id}-${sub.canceled_at || "immediate"}`);
  } catch (e) {
    await require("./alerting.cjs").reportServerError("Abonnement — email de confirmation de résiliation non envoyé (à envoyer à la main)", e,
      { "Abonnement Stripe": sub.id, "Formule": estAnnuel(sub) ? "annuel" : "mensuel" });
  }
}

async function envoyerFinAnnee(stripe, sub, user) {
  try {
    const client = await stripe.customers.retrieve(sub.customer);
    await envoyer(enLangue(await langueDe(user), () => messageFinAnnee(sub, client?.email, user?.firstName)), `fin-annee-${sub.id}`);
  } catch (e) {
    await require("./alerting.cjs").reportServerError("Abonnement — email de fin d'année non envoyé (à envoyer à la main)", e, { "Abonnement Stripe": sub.id });
  }
}

// Déclarations de /resilier et /renoncer, dans la langue de la page ; une erreur remonte à api/contratPremium.cjs, qui la signale
const envoyerDeclaration = (d, etat, suite) => envoyer(enLangue(d.langue, () => messageDeclaration(d, etat, suite)));
const envoyerResiliationDeclaree = (d, suite) => envoyer(enLangue(d.langue, () => messageResiliationDeclaree(d, suite)));
const envoyerRetractation = (d, suite) => envoyer(enLangue(d.langue, () => messageRetractation(d, suite)), `retractation-${suite.id}`);

// La résiliation vient d'être demandée : fin de période programmée (cancel_at_period_end, ou cancel_at selon la version de
// l'API Stripe), absente avant l'événement
const resiliationDemandee = (sub, avant = {}) =>
  (sub.cancel_at_period_end === true && avant.cancel_at_period_end === false) || (!!sub.cancel_at && "cancel_at" in avant && !avant.cancel_at);
// Abonnement arrêté tout de suite à la demande du client (et non à la fin d'une période déjà annoncée, ni après un impayé)
const resiliationImmediate = (sub) =>
  sub.cancellation_details?.reason === "cancellation_requested" && !!sub.canceled_at && Math.abs((sub.ended_at || 0) - sub.canceled_at) < 600;

module.exports = { messageConfirmation, messageDeclaration, messageFinAnnee, messageResiliation, messageResiliationDeclaree, messageRetractation,
  envoyerConfirmation, envoyerDeclaration, envoyerFinAnnee, envoyerResiliation, envoyerResiliationDeclaree, envoyerRetractation, estAnnuel, finPeriode,
  resiliationDemandee, resiliationImmediate };
