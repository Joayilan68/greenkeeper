// api/confirmationAbonnement.cjs
// Emails de l'abonnement Premium, envoyés par le webhook Stripe (décisions de Jordan du 16/11/2026) :
// - confirmation après le paiement : récapitulatif (formule, montant payé, prochain renouvellement), résiliation,
//   confirmation de la demande de fourniture immédiate et de la renonciation au droit de rétractation (article L. 221-13
//   du Code de la consommation), version des CGV acceptée ;
// - confirmation de la résiliation (article L. 215-1-1) : date de la demande, date de fin et effets.
// Identité de l'éditeur : src/lib/editeur.json. Un échec ne bloque jamais l'abonnement : il est signalé dans Pilotage →
// Bugs pour un envoi à la main. Emails dans la langue du compte (messages écrits dans enLangue, api/langue.cjs).

const { envoyerEmail } = require("./resend.cjs");
const { dateLongue, enLangue, langueActive, langueDuCompte, prix, t } = require("./langue.cjs");
const EDITEUR = require("../src/lib/editeur.json");

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const insecable = (v) => esc(v).replace(/ /g, "&nbsp;"); // SIRET, téléphone : jamais coupés en fin de ligne
const euros = (centimes) => prix(centimes / 100);
const dateParis = (d) => dateLongue(d, "Europe/Paris");
const dateUnix = (s) => dateParis(new Date(s * 1000));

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
// Renvoie le message à envoyer par Resend, ou null sans adresse email.
function messageConfirmation(session, abonnement, prenom) {
  const email = session.customer_details?.email || session.customer_email;
  if (!email) return null;
  const annuel = estAnnuel(abonnement, session.metadata?.plan);
  const paye = { montant: euros(session.amount_total ?? 0) }, offre = session.metadata?.offre;
  const fin = finPeriode(abonnement);
  const prixRenouvellement = abonnement?.items?.data?.[0]?.price?.unit_amount;
  const versionCgv = session.metadata?.cgv_version;
  const vars = fin && prixRenouvellement != null && { date: dateUnix(fin), prix: euros(prixRenouvellement) };
  const renouvellement = annuel
    ? vars ? t("le {date}, au prix de {prix} pour un an, sauf résiliation avant cette date", vars) : t("chaque année, sauf résiliation")
    : vars ? t("le {date}, au prix de {prix} pour un mois, sauf résiliation avant cette date", vars) : t("chaque mois, sauf résiliation");
  const conditions = versionCgv
    ? t("Vous avez accepté nos <a>conditions générales de vente</a> dans leur version du {date}", { date: dateParis(new Date(`${versionCgv}T12:00:00Z`)) })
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
${titre(t("Résilier"))}
<p style="margin:0">${t("À tout moment, sans préavis : dans l'app, <em>Paramètres → Gérer ou résilier mon abonnement</em>, ou par email à {email}. La résiliation prend effet à la fin de la période déjà payée : Premium reste actif jusque-là, puis votre compte repasse en compte gratuit, avec toutes vos données. Vos factures sont au même endroit, dans <em>Gérer ou résilier mon abonnement</em>.", { email: esc(EDITEUR.email) })}</p>
${titre(t("Votre droit de rétractation"))}
<p style="margin:0">${t("Lors de votre commande, vous avez demandé que Premium démarre dès le paiement et vous avez reconnu perdre ainsi votre droit de rétractation de 14 jours (article L. 221-28 du Code de la consommation ; CGV, article 8).")}</p>
${titre(t("Vos conditions"))}
<p style="margin:0">${lien(conditions, "cgv")}${lien(t(", avec les <a>conditions générales d'utilisation</a> : garanties légales de conformité (CGV, article 9) et médiateur de la consommation (CGU, article 18)."), "cgu")}</p>
<p style="margin-top:20px">${t("Bonne saison avec votre gazon,<br/>L'équipe Mongazon360")}</p>`);
}

// Résiliation demandée (customer.subscription.updated) : l'abonnement s'arrête à la fin de la période payée. Résiliation
// immédiate (customer.subscription.deleted, à la demande du client) : Premium s'arrête le jour même.
function messageResiliation(sub, email, prenom, immediate) {
  if (!email) return null;
  const demande = sub.canceled_at || Date.now() / 1000;
  const vars = { date: dateUnix(immediate ? (sub.ended_at || demande) : (sub.cancel_at || finPeriode(sub))) }, annuel = estAnnuel(sub);
  const effets = immediate
    ? annuel ? t("Votre abonnement Premium annuel est <strong>résilié depuis le {date}</strong>. Votre compte est repassé en compte gratuit, avec toutes vos données. Aucun autre paiement ne sera prélevé.", vars)
      : t("Votre abonnement Premium mensuel est <strong>résilié depuis le {date}</strong>. Votre compte est repassé en compte gratuit, avec toutes vos données. Aucun autre paiement ne sera prélevé.", vars)
    : annuel ? t("Votre abonnement Premium annuel prendra fin le <strong>{date}</strong>, à la fin de la période déjà payée : Premium reste actif jusque-là. Ensuite, votre compte repassera en compte gratuit, avec toutes vos données. Aucun autre paiement ne sera prélevé.", vars)
      : t("Votre abonnement Premium mensuel prendra fin le <strong>{date}</strong>, à la fin de la période déjà payée : Premium reste actif jusque-là. Ensuite, votre compte repassera en compte gratuit, avec toutes vos données. Aucun autre paiement ne sera prélevé.", vars);
  const contact = { email: esc(EDITEUR.email) };
  return message(email, t("Votre résiliation Mongazon360 Premium est enregistrée"), prenom, `<p>${t("Nous avons bien reçu votre demande de résiliation le {date}.", { date: dateUnix(demande) })}</p>
<p style="margin:0">${effets}</p>
<p>${immediate ? t("Vous pouvez reprendre Premium à tout moment depuis <em>Choisis ton niveau</em> dans l'app. Une question : écrivez-nous à {email}.", contact)
    : t("Après cette date, vous pourrez reprendre Premium à tout moment depuis <em>Choisis ton niveau</em> dans l'app. Une question : écrivez-nous à {email}.", contact)}</p>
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
    await envoyer(enLangue(await langueDe(user), () => messageConfirmation(session, abonnement, user?.firstName)), `confirmation-${session.id}`);
  } catch (e) {
    await require("./alerting.cjs").reportServerError("Abonnement — email de confirmation non envoyé (à envoyer à la main)", e,
      { "Session Stripe": session.id, "Formule": session.metadata?.plan || "?" });
  }
}

async function envoyerResiliation(stripe, sub, user, immediate) {
  try {
    const client = sub.customer ? await stripe.customers.retrieve(sub.customer) : null;
    await envoyer(enLangue(await langueDe(user), () => messageResiliation(sub, client?.email, user?.firstName, immediate)),
      `resiliation-${sub.id}-${sub.canceled_at || "immediate"}`);
  } catch (e) {
    await require("./alerting.cjs").reportServerError("Abonnement — email de confirmation de résiliation non envoyé (à envoyer à la main)", e,
      { "Abonnement Stripe": sub.id, "Formule": estAnnuel(sub) ? "annuel" : "mensuel" });
  }
}

// La résiliation vient d'être demandée : fin de période programmée (cancel_at_period_end, ou cancel_at selon la version de
// l'API Stripe), absente avant l'événement
const resiliationDemandee = (sub, avant = {}) =>
  (sub.cancel_at_period_end === true && avant.cancel_at_period_end === false) || (!!sub.cancel_at && "cancel_at" in avant && !avant.cancel_at);
// Abonnement arrêté tout de suite à la demande du client (et non à la fin d'une période déjà annoncée, ni après un impayé)
const resiliationImmediate = (sub) =>
  sub.cancellation_details?.reason === "cancellation_requested" && !!sub.canceled_at && Math.abs((sub.ended_at || 0) - sub.canceled_at) < 600;

module.exports = { messageConfirmation, messageResiliation, envoyerConfirmation, envoyerResiliation, resiliationDemandee, resiliationImmediate };
