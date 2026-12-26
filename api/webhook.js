// api/webhook.js
// ─────────────────────────────────────────────────────────────────────────────
// Stripe webhook — vérification signature, activation/désactivation Premium, comptage des abonnements pris, emails de
// confirmation de l'abonnement et de sa résiliation (api/confirmationAbonnement.cjs), règles du contrat (api/contratPremium.cjs)
// Events : checkout.session.completed · subscription.updated · subscription.deleted
// ─────────────────────────────────────────────────────────────────────────────

const Stripe = require("stripe");
const { createClerkClient } = require("@clerk/backend");
const contrat = require("./contratPremium.cjs");

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const clerk  = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });

// ── Désactiver le body parsing automatique de Vercel ─────────────────────────
// Stripe a besoin du raw body pour vérifier la signature
export const config = { api: { bodyParser: false } };

// ── Lire le raw body ──────────────────────────────────────────────────────────
function getRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", chunk => chunks.push(chunk));
    req.on("end",  ()    => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

// Mesure : un abonnement payant pris (point KPI du lundi), sans identifiant d'utilisateur, dans funnel_events ;
// un échec de la mesure ne bloque jamais l'activation de Premium
async function compterAbonnement(session) {
  try {
    const { createClient } = require("@supabase/supabase-js");
    const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY);
    const { error } = await sb.from("funnel_events").insert({
      step: "premium_souscrit",
      meta: { formule: session.metadata?.plan === "yearly" ? "annuel" : "mensuel", offre: session.metadata?.offre || null,
        pays: session.customer_details?.address?.country || null, langue: session.metadata?.langue || "fr" },
    });
    if (error) throw error;
  } catch (e) {
    await require("./alerting.cjs").recordError({ source: "server", severity: "warning", kind: "Mesure — abonnement Premium non compté", message: e.message });
  }
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();

  const sig     = req.headers["stripe-signature"];
  const secret  = process.env.STRIPE_WEBHOOK_SECRET;
  let event;

  try {
    const rawBody = await getRawBody(req);
    event = stripe.webhooks.constructEvent(rawBody, sig, secret);
  } catch (err) {
    await require("./alerting.cjs").recordError({ source: "server", severity: "warning", kind: "Stripe — signature de webhook invalide", message: err.message });
    return res.status(400).json({ error: `Webhook signature invalide : ${err.message}` });
  }

  // ── Traitement des events ─────────────────────────────────────────────────
  try {
    switch (event.type) {

      // Paiement checkout réussi → activer Premium
      case "checkout.session.completed": {
        const session = event.data.object;
        // Contact payé par un paysagiste partenaire (« Trouver un pro »)
        if (session.metadata?.type === "contact_pro") {
          await require("./pros.cjs").paiementRecu(session, require("./cadreEmail.cjs").adresseSite(req));
          break;
        }
        const userId  = session.metadata?.userId;
        if (!userId) {
          await require("./alerting.cjs").reportServerError("Paiement reçu sans compte : Premium à ouvrir ou à rembourser à la main", new Error(session.id));
          break;
        }

        const user = await clerk.users.updateUserMetadata(userId, {
          publicMetadata: { isSubscribed: true, subscriptionStatus: "active", contrat: await contrat.resumeContrat(session) },
          privateMetadata: { abonnement: session.subscription },
        });
        console.log(`[Webhook] Premium activé — user ${userId}`);
        await compterAbonnement(session);
        await contrat.sansRenouvellementHorsDeFrance(stripe, session, userId);
        await require("./confirmationAbonnement.cjs").envoyerConfirmation(stripe, session, user);
        break;
      }

      // Abonnement mis à jour (renouvellement, changement de plan)
      case "customer.subscription.updated": {
        const sub    = event.data.object;
        const userId = sub.metadata?.userId || await getUserIdFromCustomer(sub.customer);
        if (!userId) break;

        const actif = ["active", "trialing"].includes(sub.status);
        const user = await clerk.users.updateUserMetadata(userId, {
          publicMetadata: { isSubscribed: actif, subscriptionStatus: sub.status },
        });
        console.log(`[Webhook] Subscription updated — user ${userId} — status ${sub.status}`);
        const emails = require("./confirmationAbonnement.cjs");
        const demandee = emails.resiliationDemandee(sub, event.data.previous_attributes) && !contrat.finProgrammee(sub, event);
        if (demandee) await emails.envoyerResiliation(stripe, sub, user, false);
        // Annuel hors de France remis en renouvellement depuis le portail Stripe : il s'arrête quand même au bout d'un an (CGV, 5 c)
        if (sub.metadata?.sans_renouvellement && actif && !sub.cancel_at_period_end && !sub.cancel_at) await contrat.finirAuBoutDeLAnnee(stripe, sub.id);
        break;
      }

      // Abonnement annulé/expiré → désactiver Premium
      case "customer.subscription.deleted": {
        const sub    = event.data.object;
        const userId = sub.metadata?.userId || await getUserIdFromCustomer(sub.customer);
        const motif = contrat.motifArret(sub); // arrêt fait par l'app, avec son propre email
        if (!userId || motif === "compte") break; // compte supprimé : plus rien à mettre à jour

        const user = await clerk.users.updateUserMetadata(userId, {
          publicMetadata: { isSubscribed: false, subscriptionStatus: "canceled", contrat: null }, privateMetadata: { abonnement: null },
        });
        console.log(`[Webhook] Premium désactivé — user ${userId}`);
        const emails = require("./confirmationAbonnement.cjs");
        if (motif) break;
        if (emails.resiliationImmediate(sub)) await emails.envoyerResiliation(stripe, sub, user, true);
        else if (sub.metadata?.sans_renouvellement) await emails.envoyerFinAnnee(stripe, sub, user);
        break;
      }

      default:
        // Event non géré — on ignore silencieusement
        break;
    }
  } catch (err) {
    await require("./alerting.cjs").reportServerError("Stripe — traitement du webhook en échec (abonnement non mis à jour ?)", err, { "Événement": event?.type || "?" });
    return res.status(500).json({ error: err.message });
  }

  res.json({ received: true });
};

// ── Helper : retrouver le userId Clerk depuis un customer Stripe ──────────────
async function getUserIdFromCustomer(customerId) {
  if (!customerId) return null;
  try {
    const customer = await stripe.customers.retrieve(customerId);
    // On stocke le userId Clerk dans les metadata du customer Stripe lors du checkout
    return customer.metadata?.userId || null;
  } catch {
    return null;
  }
}
