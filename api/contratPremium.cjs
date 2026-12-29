// api/contratPremium.cjs
// Contrat Premium après le paiement (CGV, articles 5 et 8 ; réponses de Jordan des 25 et 26/12/2026) :
// - « Résilier mon contrat » (/resilier) et « Renoncer au contrat ici » (/renoncer, 14 jours pour changer d'avis) : pages ouvertes sans
//   connexion (src/pages/Contrat.jsx ; § 312k et § 356a du BGB, articles L. 215-1-1 et L. 221-21 du Code de la consommation).
//   POST /api/send?type=contrat { geste, nom, email, contrat, fin, date, motif, langue, piege }, jeton Clerk facultatif : contrat du compte
//   connecté, sinon celui de l'adresse déclarée. Accusé de réception envoyé aussitôt à cette adresse, avec une copie pour contact@. Sans
//   connexion, la réponse est la même que l'adresse ait un contrat ou non : seul cet email le dit ;
// - annuel hors de France (jardin ou adresse de paiement) : jamais renouvelé tout seul, il s'arrête au bout d'un an ;
// - compte supprimé : son abonnement s'arrête avec lui (api/rgpd-data.js) ;
// - portail de Stripe ouvert depuis Paramètres (« Gérer ou résilier mon abonnement »).
// Fins et arrêts décidés ici sont marqués dans Stripe, pour que le webhook (api/webhook.js) n'envoie pas aussi son email de résiliation.

const Stripe = require("stripe");
const { verifiedUserId } = require("./auth.cjs");
const { aTraduire } = require("./langue.cjs");
const { enFrance } = require("./parcoursEngine.cjs");
const { reportServerError, signalerDemande } = require("./alerting.cjs");
const { adresseSite } = require("./cadreEmail.cjs");
const emails = require("./confirmationAbonnement.cjs");

const EN_COURS = ["active", "trialing", "past_due", "unpaid"]; // états d'un abonnement Stripe pas encore terminé
const stripeClient = () => new Stripe(process.env.STRIPE_SECRET_KEY);
const clerkClient = () => require("@clerk/backend").createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
const base = () => require("@supabase/supabase-js")
  .createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY);

const MOTIFS = { retractation: "Rétractation", resiliation: "Résiliation, paiement en attente", compte: "Compte supprimé" }; // commentaire d'annulation de l'abonnement Stripe
const arreter = (stripe, id, motif) => stripe.subscriptions.cancel(id, { cancellation_details: { comment: MOTIFS[motif] } });
const motifArret = (sub) => Object.keys(MOTIFS).find((m) => MOTIFS[m] === sub.cancellation_details?.comment) || null;

// Ce que l'app affiche du contrat (compte Clerk, lisible par l'app) : formule, date et dernier jour pour changer d'avis.
// achat : paiement reçu par le webhook, ou abonnement Stripe
async function resumeContrat(achat) {
  const { dernierJour } = await import("../src/lib/retractation.mjs");
  const le = new Date(achat.created * 1000);
  return { formule: achat.metadata?.plan === "yearly" ? "annuel" : "mensuel", le: le.toISOString(), renoncer: dernierJour(le) };
}

// ── Annuel hors de France : fin programmée au bout d'un an, dès le paiement (Stripe Checkout ne sait pas le faire) ──
const finirAuBoutDeLAnnee = (stripe, id) =>
  stripe.subscriptions.update(id, { cancel_at_period_end: true, metadata: { sans_renouvellement: new Date().toISOString() } });
// customer.subscription.updated : cette fin vient d'être programmée par l'app (date écrite avec elle), pas dans le portail Stripe
const finProgrammee = (sub, evenement) => [sub.metadata?.sans_renouvellement, sub.metadata?.resiliation_le]
  .some((le) => Math.abs(Date.parse(le) / 1000 - evenement.created) < 120);

async function sansRenouvellementHorsDeFrance(stripe, session, userId) {
  if (session.metadata?.plan !== "yearly" || !session.subscription) return;
  try {
    const { data, error } = await base().from("profiles").select("pays:data->>pays").eq("user_id", userId).maybeSingle();
    if (error) throw error;
    if (enFrance(data) && enFrance({ pays: session.customer_details?.address?.country })) return;
    await finirAuBoutDeLAnnee(stripe, session.subscription);
  } catch (e) {
    await reportServerError("Abonnement annuel — hors de France ? Fin au bout d'un an à programmer à la main dans Stripe", e,
      { "Abonnement Stripe": session.subscription });
  }
}

// ── Compte supprimé : ses abonnements en cours s'arrêtent, avant l'effacement des données ──
async function arreterPourSuppression(userId) {
  const stripe = stripeClient();
  const { data } = await stripe.subscriptions.search({ query: `metadata['userId']:'${userId}'` });
  const enCours = data.filter((s) => EN_COURS.includes(s.status));
  if (!enCours.length) return 0;
  const user = await clerkClient().users.getUser(userId);
  for (const s of enCours) {
    const arrete = await arreter(stripe, s.id, "compte");
    await emails.envoyerResiliation(stripe, arrete, user, true, true);
  }
  return enCours.length;
}

// ── Déclarations faites sur /resilier et /renoncer ──
const MAX_PAR_HEURE = 30; // sans connexion : le formulaire ne doit pas servir à envoyer des emails en masse

// Compteur de l'heure (table rate_limits, sans donnée personnelle) ; si la base ne répond pas, la déclaration passe quand même
async function tropDeDeclarations() {
  try {
    const { count, error } = await base().from("rate_limits").select("id", { count: "exact", head: true })
      .eq("endpoint", "contrat").gte("window_start", new Date(Date.now() - 3600e3).toISOString());
    if (error) throw error;
    if (count >= MAX_PAR_HEURE) {
      await reportServerError("Contrat Premium — trop de déclarations en une heure", new Error(`${count} déclarations en une heure`));
      return true;
    }
    await base().from("rate_limits").insert({ user_id: "sans-connexion", endpoint: "contrat", count: 1, window_start: new Date().toISOString() });
  } catch (e) { console.warn("[contrat] compteur :", e.message); }
  return false;
}

// Chaque étape est tentée même si une autre échoue : la déclaration est reçue, le reste se termine à la main (alerte)
async function etape(quoi, faire, details) {
  try { return await faire(); }
  catch (e) { await reportServerError(`Contrat Premium — ${quoi} : à faire à la main`, e, details); }
}

// Abonnement en cours d'un compte : celui noté au paiement, sinon celui que Stripe rattache à ce compte
const enCours = (liste) => liste.find((s) => EN_COURS.includes(s.status));
async function contratDuCompte(stripe, user) {
  const id = user.privateMetadata?.abonnement;
  const sub = enCours(id ? [await stripe.subscriptions.retrieve(id, { expand: ["latest_invoice"] })]
    : (await stripe.subscriptions.search({ query: `metadata['userId']:'${user.id}'`, expand: ["data.latest_invoice"] })).data);
  return sub && { sub, user };
}

// Contrat visé : celui du compte connecté, sinon celui de l'adresse déclarée (compte Clerk, puis client Stripe) ; null : aucun en cours
async function trouverContrat(stripe, clerk, userId, email) {
  const adresse = email.toLowerCase();
  const sien = userId && await contratDuCompte(stripe, await clerk.users.getUser(userId));
  if (sien) return { ...sien, connecte: true };
  for (const user of (await clerk.users.getUserList({ emailAddress: [adresse] })).data) {
    const contrat = await contratDuCompte(stripe, user);
    if (contrat) return contrat;
  }
  for (const { id } of (await stripe.customers.list({ email: adresse, limit: 10 })).data) {
    const sub = enCours((await stripe.subscriptions.list({ customer: id, status: "all", expand: ["data.latest_invoice"] })).data);
    if (sub) return { sub, user: await clerk.users.getUser(sub.metadata.userId) };
  }
  return null;
}

// Fin de la période déjà payée ou, pour une date plus lointaine, de la période où elle tombe : mêmes échéances que Stripe, comptées
// depuis billing_cycle_anchor (le 31 devient le dernier jour d'un mois plus court)
function finDemandee(sub, date) {
  const fin = emails.finPeriode(sub), souhait = date ? Date.parse(`${date}T00:00:00Z`) / 1000 : 0;
  if (souhait <= fin) return fin;
  const ancre = new Date(sub.billing_cycle_anchor * 1000), pas = emails.estAnnuel(sub) ? 12 : 1;
  const echeance = (n) => {
    const e = new Date(ancre);
    e.setUTCDate(1);
    e.setUTCMonth(e.getUTCMonth() + n);
    e.setUTCDate(Math.min(ancre.getUTCDate(), new Date(Date.UTC(e.getUTCFullYear(), e.getUTCMonth() + 1, 0)).getUTCDate()));
    return e / 1000;
  };
  let n = pas;
  while (echeance(n) < souhait) n += pas;
  return echeance(n);
}

// Résiliation : à la fin de la période payée ; un paiement refusé : tout de suite, plus rien n'est prélevé
async function resilier({ stripe, d, sub, user }) {
  const details = { "Abonnement Stripe": sub.id }, impaye = ["past_due", "unpaid"].includes(sub.status);
  const contrat = user.publicMetadata?.contrat || await resumeContrat(sub), { encorePossible } = await import("../src/lib/retractation.mjs");
  const renoncer = !impaye && encorePossible(contrat.renoncer) ? contrat.renoncer : null; // remboursement complet encore possible : le dire
  const finPayee = emails.finPeriode(sub), prevue = sub.cancel_at || (sub.cancel_at_period_end ? finPayee : Infinity);
  const fin = impaye ? d.le / 1000 : Math.min(prevue, finDemandee(sub, d.fin === "date" && d.date));
  await etape("accusé de réception de la résiliation", async () => emails.envoyerResiliationDeclaree(d, { sub, user, fin, immediate: impaye, contrat, renoncer }), details);
  if (impaye) await etape("arrêt de l'abonnement", () => arreter(stripe, sub.id, "resiliation"), details);
  else {
    await etape(`résiliation à la date du ${new Date(fin * 1000).toISOString().slice(0, 10)}`, () => stripe.subscriptions.update(sub.id, {
      ...(fin === prevue ? {} : fin === finPayee ? { cancel_at_period_end: true } : { cancel_at: fin, proration_behavior: "none" }),
      metadata: { resiliation_le: d.le.toISOString() } }), details);
  }
  if (d.fin === "motif") {
    await signalerDemande("Résiliation pour un motif légitime, réponse promise sous 2 jours ouvrés",
      `Motif et adresse : copie de l'accusé de réception, dans la boîte contact@ (abonnement ${sub.id})`,
      ["1. Lis le motif dans la boîte contact@.", "2. Réponds à la personne sous 2 jours ouvrés.",
        "3. Motif accepté : dans Stripe, annule l'abonnement tout de suite et rembourse la période non utilisée.",
        "Motif refusé : rien de plus, Premium s'arrête à la fin de la période payée.",
        renoncer && "Cette personne est encore dans ses 14 jours : son email lui propose aussi le remboursement complet, sans motif."].filter(Boolean).join("\n"), details);
  }
  return impaye ? { montant: 0 } : { fin: new Date(fin * 1000).toISOString(), renoncer };
}

// Rétractation dans les 14 jours : abonnement arrêté tout de suite, paiement remboursé en entier avec un avoir
async function renoncer({ stripe, clerk, d, sub, user }) {
  const details = { "Abonnement Stripe": sub.id }, contrat = user.publicMetadata?.contrat || await resumeContrat(sub);
  const { encorePossible } = await import("../src/lib/retractation.mjs");
  if (!encorePossible(contrat.renoncer)) {
    await etape("accusé de réception (délai de rétractation passé)", () => emails.envoyerDeclaration(d, "delai", { contrat, user }), details);
    return { delai: contrat.renoncer };
  }
  const facture = sub.latest_invoice, montant = facture?.amount_paid || 0;
  await etape("accusé de réception de la rétractation", () => emails.envoyerRetractation(d, { id: sub.id, contrat, montant, user }), details);
  await etape("arrêt de l'abonnement", () => arreter(stripe, sub.id, "retractation"), details);
  if (montant) {
    await etape("remboursement", () => stripe.creditNotes.create({ invoice: facture.id, amount: montant, refund_amount: montant,
      reason: "order_change", memo: "Rétractation du contrat (CGV, article 8)" }, { idempotencyKey: `retractation-${sub.id}` }), details);
  }
  await etape("retour au compte gratuit", () => clerk.users.updateUserMetadata(user.id, {
    publicMetadata: { isSubscribed: false, subscriptionStatus: "canceled", contrat: null }, privateMetadata: { abonnement: null } }), details);
  await etape("mesure", async () => {
    const { error } = await base().from("funnel_events").insert({ step: "premium_retracte", meta: { formule: contrat.formule } });
    if (error) throw error;
  });
  return { montant: montant / 100 };
}

async function handler(req, res) {
  const b = req.body || {}, le = new Date(), userId = await verifiedUserId(req);
  const texte = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
  const date = /^20\d\d-\d\d-\d\d$/.test(b.date) && !isNaN(Date.parse(b.date)) ? b.date : null;
  const d = { geste: b.geste === "renoncer" ? "renoncer" : "resilier", nom: texte(b.nom, 120), email: texte(b.email, 200), contrat: texte(b.contrat, 120),
    fin: b.fin === "motif" || (b.fin === "date" && date) ? b.fin : "tot", date, motif: texte(b.motif, 500), langue: b.langue, le }; // sans date : au plus tôt
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(d.email)) return res.status(400).json({ error: aTraduire("L'adresse email semble incorrecte.") });
  const pasRecue = (code) => res.status(code).json({ error: aTraduire("Votre déclaration n'a pas pu être enregistrée. Réessayez, ou écrivez-nous à {email} : c'est la date de votre message qui compte.",
    { email: require("../src/lib/editeur.json").email }) });
  if (b.piege) return pasRecue(400); // champ caché rempli : robot
  if (!userId && await tropDeDeclarations()) return pasRecue(429);

  const stripe = stripeClient(), clerk = clerkClient();
  const trouve = await etape("déclaration reçue, contrat à retrouver", () => trouverContrat(stripe, clerk, userId, d.email));
  if (!trouve) {
    // Aucun contrat à cette adresse (null), ou recherche en panne (undefined) : la déclaration est accusée, la suite se fait par email
    const envoye = await etape("accusé de réception", async () => { await emails.envoyerDeclaration(d, trouve === null ? "introuvable" : "a_traiter"); return true; });
    return envoye ? res.json({ success: true, le: le.toISOString() }) : pasRecue(500);
  }
  const suite = await (d.geste === "renoncer" ? renoncer : resilier)({ stripe, clerk, d: { ...d, connecte: trouve.connecte }, ...trouve });
  return res.json({ success: true, le: le.toISOString(), ...(trouve.connecte ? suite : {}) });
}

// Portail de Stripe (résiliation, carte, factures) : client de l'abonnement du compte connecté, quelle que soit son adresse email
// d'aujourd'hui ; sans abonnement en cours, client Stripe de son adresse vérifiée (factures passées)
async function portail(req, res) {
  const userId = await verifiedUserId(req);
  if (!userId) return res.status(401).json({ error: aTraduire("Votre connexion a expiré. Rechargez la page, puis réessayez.") });
  try {
    const stripe = stripeClient(), user = await clerkClient().users.getUser(userId);
    const contrat = await contratDuCompte(stripe, user);
    const adresse = user.emailAddresses.find((e) => e.id === user.primaryEmailAddressId && e.verification?.status === "verified")?.emailAddress;
    const client = contrat?.sub.customer || (adresse && (await stripe.customers.list({ email: adresse.toLowerCase(), limit: 1 })).data[0]?.id);
    if (!client) return res.status(404).json({ error: aTraduire("Aucun abonnement trouvé pour ton adresse email") });
    const { url } = await stripe.billingPortal.sessions.create({ customer: client, return_url: `${adresseSite(req)}/parametres` });
    return res.json({ url });
  } catch (e) {
    // Le portail est une des voies de résiliation promises par les CGV (article 5 d) : une panne doit être connue
    await reportServerError("Abonnement — portail de gestion et de résiliation indisponible", e);
    return res.status(500).json({ error: aTraduire("Le portail de Stripe ne répond pas. Réessaie dans quelques minutes.") });
  }
}

module.exports = { arreterPourSuppression, finirAuBoutDeLAnnee, finProgrammee, handler, motifArret, portail, resumeContrat, sansRenouvellementHorsDeFrance };
