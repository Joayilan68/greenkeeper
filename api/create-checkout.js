const Stripe = require("stripe");
const { verifiedUserId } = require("./auth.cjs");
const { OFFRE, offreEnCours, couponSaison } = require("./offreSaison.cjs");
const { reportServerError } = require("./alerting.cjs");
const { aTraduire } = require("./langue.cjs");
const { adresseSite } = require("./cadreEmail.cjs");

const PRODUIT = "Mongazon360 Premium"; // nom vu par le client sur la page de paiement et ses factures

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).end();

  try {
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    const { plan, email, langue, cgv_accepted_at, demarrage_immediat_at } = req.body;

    // Preuve du consentement (CGV, articles 5 et 8) : les deux cases de « Choisir son niveau » (CGV acceptées ; démarrage de
    // Premium dès le paiement demandé, sans perdre les 14 jours pour changer d'avis) sont cochées avant le paiement. Sans elles,
    // pas de paiement ; leur date (heure du serveur) et la version des CGV acceptées sont gardées avec l'abonnement dans Stripe.
    if (!cgv_accepted_at || !demarrage_immediat_at) {
      return res.status(400).json({ error: aTraduire("Les CGV et le démarrage immédiat de Premium doivent être acceptés avant le paiement.") });
    }
    const maintenant = new Date().toISOString();
    const preuve = {
      cgv_acceptees_le: maintenant,
      cgv_version: require("../src/lib/textesLegaux.json").cgv,
      demarrage_immediat_le: maintenant,
    };

    // ── Extraire userId depuis le token Clerk ─────────────────────────────
    const userId = await verifiedUserId(req);
    // Sans compte reconnu, le client paierait sans que Premium puisse s'ouvrir
    if (!userId) return res.status(401).json({ error: aTraduire("Votre connexion a expiré. Rechargez la page, puis réessayez.") });

    const PRICES = {
      monthly: process.env.STRIPE_PRICE_MONTHLY,
      yearly:  process.env.STRIPE_PRICE_YEARLY,
    };
    const priceId = PRICES[plan] || PRICES.monthly;
    if (!priceId) throw new Error("Price ID manquant");

    // Le montant facturé doit être celui affiché dans l'app (src/lib/offreSaison.json) : un identifiant de prix resté
    // sur un ancien tarif dans Vercel bloque l'abonnement au lieu de facturer un autre montant
    const attendu = Math.round((plan === "yearly" ? OFFRE.prixAnnuel : OFFRE.prixMensuel) * 100);
    const { unit_amount, product } = await stripe.prices.retrieve(priceId, { expand: ["product"] });
    if (unit_amount !== attendu) {
      await reportServerError("Paiement — prix Stripe différent du prix affiché",
        new Error(`${unit_amount} centimes au lieu de ${attendu}`), { "Formule": plan });
      return res.status(503).json({ error: aTraduire("L'abonnement est momentanément indisponible. Merci de réessayer dans quelques minutes.") });
    }
    // Produit créé sous un autre nom dans Stripe : renommé une fois ; un échec n'empêche pas de s'abonner
    if (product.name !== PRODUIT) {
      await stripe.products.update(product.id, { name: PRODUIT }).catch((e) => reportServerError("Paiement — produit Stripe pas renommé", e));
    }

    // Offre saisonnière : annuel à prix réduit la 1re année pendant les périodes creuses
    const offre = plan === "yearly" && offreEnCours();
    const discounts = offre ? [{ coupon: await couponSaison(stripe) }] : undefined;

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      payment_method_types: ["card"],
      adaptive_pricing: { enabled: false }, // prix payé = prix affiché, en euros, même depuis un pays qui a une autre monnaie
      line_items: [{ price: priceId, quantity: 1 }],
      ...(discounts ? { discounts } : {}),
      customer_email: email,
      // ✅ userId Clerk dans les metadata — utilisé par le webhook pour activer Premium ; langue de l'app pour la mesure
      metadata: {
        userId,
        plan,
        langue: /^[a-z]{2}$/.test(langue) ? langue : "fr",
        ...(offre ? { offre: `saison-${offre.nom}` } : {}),
        ...preuve,
      },
      subscription_data: {
        metadata: {
          userId,
          plan,
          ...(offre ? { offre: `saison-${offre.nom}` } : {}),
          ...preuve,
        },
      },
      success_url: `${adresseSite(req)}/subscribe/success`,
      cancel_url:  `${adresseSite(req)}/subscribe`,
    });

    res.json({ url: session.url });
  } catch (e) {
    await reportServerError("Paiement — création de session Stripe en échec", e);
    res.status(500).json({ error: aTraduire("Le paiement n'a pas pu s'ouvrir : rien n'a été débité. Réessayez dans quelques minutes, ou écrivez-nous à contact@mongazon360.fr.") });
  }
};
