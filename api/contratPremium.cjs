// api/contratPremium.cjs
// Contrat Premium après le paiement (CGV, articles 5 et 8 ; réponses de Jordan du 25/12/2026) :
// - 14 jours pour changer d'avis : « Renoncer au contrat ici » dans Paramètres (POST /api/send?type=retractation, jeton Clerk).
//   Accusé de réception par email, abonnement arrêté tout de suite, paiement remboursé en entier avec un avoir ;
// - annuel hors de France (jardin ou adresse de paiement) : jamais renouvelé tout seul, il s'arrête au bout d'un an ;
// - compte supprimé : son abonnement s'arrête avec lui (api/rgpd-data.js).
// Ces arrêts portent leur motif dans Stripe, pour que le webhook (api/webhook.js) n'envoie pas aussi l'email de résiliation.

const Stripe = require("stripe");
const { verifiedUserId } = require("./auth.cjs");
const { aTraduire } = require("./langue.cjs");
const { enFrance } = require("./parcoursEngine.cjs");
const { reportServerError } = require("./alerting.cjs");

const stripeClient = () => new Stripe(process.env.STRIPE_SECRET_KEY);
const clerkClient = () => require("@clerk/backend").createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
const base = () => require("@supabase/supabase-js")
  .createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY);

const MOTIFS = { retractation: "Rétractation", compte: "Compte supprimé" }; // commentaire d'annulation de l'abonnement Stripe
const arreter = (stripe, id, motif) => stripe.subscriptions.cancel(id, { cancellation_details: { comment: MOTIFS[motif] } });
const motifArret = (sub) => Object.keys(MOTIFS).find((m) => MOTIFS[m] === sub.cancellation_details?.comment) || null;

// Ce que l'app affiche du contrat (compte Clerk, lisible par l'app) : formule, date et dernier jour pour changer d'avis
async function resumeContrat(session) {
  const { dernierJour } = await import("../src/lib/retractation.mjs");
  const le = new Date((session.created || Date.now() / 1000) * 1000);
  return { formule: session.metadata?.plan === "yearly" ? "annuel" : "mensuel", le: le.toISOString(), renoncer: dernierJour(le) };
}

// ── Annuel hors de France : fin programmée au bout d'un an, dès le paiement (Stripe Checkout ne sait pas le faire) ──
const finirAuBoutDeLAnnee = (stripe, id) =>
  stripe.subscriptions.update(id, { cancel_at_period_end: true, metadata: { sans_renouvellement: new Date().toISOString() } });
// customer.subscription.updated : cette fin vient d'être programmée par l'app (date écrite avec elle), pas demandée par le client
const finProgrammee = (sub, evenement) => Math.abs(Date.parse(sub.metadata?.sans_renouvellement) / 1000 - evenement.created) < 120;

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
  const enCours = data.filter((s) => ["active", "trialing", "past_due", "unpaid"].includes(s.status));
  if (!enCours.length) return 0;
  const user = await clerkClient().users.getUser(userId);
  for (const s of enCours) {
    const arrete = await arreter(stripe, s.id, "compte");
    await require("./confirmationAbonnement.cjs").envoyerResiliation(stripe, arrete, user, true, true);
  }
  return enCours.length;
}

// ── « Renoncer au contrat ici » : { nom, email } ──
async function handler(req, res) {
  const userId = await verifiedUserId(req);
  if (!userId) return res.status(401).json({ error: aTraduire("Reconnecte-toi, puis réessaie.") });
  const nom = String(req.body?.nom || "").trim().slice(0, 120), email = String(req.body?.email || "").trim().slice(0, 200);
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) return res.status(400).json({ error: aTraduire("L'adresse email semble incorrecte.") });

  try {
    const clerk = clerkClient(), stripe = stripeClient(), le = new Date();
    const user = await clerk.users.getUser(userId);
    const contrat = user.publicMetadata?.contrat, id = user.privateMetadata?.abonnement;
    const { encorePossible } = await import("../src/lib/retractation.mjs");
    if (!id || !encorePossible(contrat?.renoncer)) {
      return res.status(409).json({ error: aTraduire("Le délai pour renoncer à ce contrat est passé. Tu peux résilier à tout moment avec « Gérer ou résilier mon abonnement ».") });
    }

    // Chaque étape est tentée même si une autre échoue : la déclaration est reçue, le reste se termine à la main (alerte)
    const etape = async (nomEtape, faire) => {
      try { return await faire(); }
      catch (e) { await reportServerError(`Rétractation — ${nomEtape} : à faire à la main`, e, { "Abonnement Stripe": id }); return null; }
    };
    const abonnement = await etape("lecture de l'abonnement", () => stripe.subscriptions.retrieve(id, { expand: ["latest_invoice"] }));
    const facture = abonnement?.latest_invoice, montant = facture?.amount_paid || 0;
    await etape("accusé de réception", () => require("./confirmationAbonnement.cjs").envoyerRetractation({ id, nom, email, le, contrat, montant, user }));
    await etape("arrêt de l'abonnement", () => arreter(stripe, id, "retractation"));
    if (montant) {
      await etape("remboursement", () => stripe.creditNotes.create({ invoice: facture.id, amount: montant, refund_amount: montant,
        reason: "order_change", memo: "Rétractation du contrat (CGV, article 8)" }, { idempotencyKey: `retractation-${id}` }));
    }
    await etape("retour au compte gratuit", () => clerk.users.updateUserMetadata(userId, {
      publicMetadata: { isSubscribed: false, subscriptionStatus: "canceled", contrat: null }, privateMetadata: { abonnement: null } }));
    await etape("mesure", async () => {
      const { error } = await base().from("funnel_events").insert({ step: "premium_retracte", meta: { formule: contrat.formule } });
      if (error) throw error;
    });
    return res.json({ success: true, le: le.toISOString(), montant: montant / 100 });
  } catch (e) {
    await reportServerError("Rétractation — déclaration non enregistrée", e);
    return res.status(500).json({ error: aTraduire("Ta déclaration n'a pas pu être enregistrée. Réessaie, ou écris-nous à {email} : c'est la date de ton message qui compte.",
      { email: require("../src/lib/editeur.json").email }) });
  }
}

module.exports = { arreterPourSuppression, finirAuBoutDeLAnnee, finProgrammee, handler, motifArret, resumeContrat, sansRenouvellementHorsDeFrance };
