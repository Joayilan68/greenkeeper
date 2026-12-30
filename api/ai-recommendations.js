// api/ai-recommendations.js
// Recommandation du jour de Bob (« Aujourd'hui », Premium), rédigée dans la langue de l'app. L'app prépare la demande : profil,
// météo et actions du jour (src/lib/recommandationBob.js). 10 par jour et par compte (l'app en demande une par jour, les
// autres avec ↻) : l'offre gratuite de Groq est partagée par toute l'app (CLAUDE.md, « Bob »).

const { createClerkClient } = require("@clerk/backend");
const { createClient } = require("@supabase/supabase-js");
const { verifiedUserId, ADMIN_EMAILS } = require("./auth.cjs");
const { essaiActif, isGuestUser } = require("./premium.cjs");
const { A_FAIRE, demander } = require("./groq.cjs");
const { aTraduire, langueDe, MOTS_JUSTES, REDACTION } = require("./langue.cjs");

const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
const PAR_JOUR = 10;

// Règles de la base de connaissances rappelées au modèle ; hauteurs de tonte en cm (onglet « Tonte Précise »)
const HAUTEURS = Object.entries(require("../src/lib/tonteGazon.json").types)
  .map(([type, t]) => `${type} ${t.printemps} / ${t.ete} / ${t.canicule} / ${t.automne} (jamais sous ${t.min})`).join(", ");
const DOCTRINE = `Tu es l'assistant agronomique de l'application Mongazon360®.

PRINCIPE DE BASE : couvre l'ensemble des types d'entretien pertinents selon la saison, la météo et le profil (tonte, fertilisation, désherbage, aération, arrosage, traitements...). Ne privilégie AUCUN type d'entretien en particulier : l'arrosage n'est qu'un sujet parmi d'autres et ne doit pas dominer tes recommandations. Choisis les sujets les plus utiles au moment présent.

CONTRAINTES DE COHÉRENCE (à respecter UNIQUEMENT quand le sujet concerné est abordé — ce ne sont PAS des sujets à mettre en avant) :
- SI tu mentionnes l'arrosage : recommande-le tôt le matin (jamais le soir), ~2x/semaine en conditions normales, plus en forte chaleur, jamais par forte pluie (≥8mm).
- SI tu mentionnes la tonte : respecte la hauteur de son type de gazon, en cm au printemps / en été / en canicule / en automne : ${HAUTEURS} ; type inconnu : universel.
- SI l'objectif de l'utilisateur est "naturel" : ne recommande que des produits bio/organiques, jamais de chimique.
- JAMAIS de désherbant ni de fongicide chimiques, quel que soit l'objectif : désherbage à la main, prévention des maladies.
- SI le gazon est de type bermuda : brun de novembre à mars, c'est sa dormance, normale ; aucune intervention de novembre à février.

RÈGLE MAÎTRESSE : tes recommandations doivent toujours être cohérentes avec ce que l'application Mongazon360 préconise. Ne contredis jamais l'app.
`;
const consigneLangue = (langue) => !REDACTION[langue] ? "Réponds toujours en français."
  : `Réponds toujours en ${REDACTION[langue]}, même si ces consignes sont en français. Mots justes : ${MOTS_JUSTES[langue]}. Les noms des actions du jour sont ceux de l'app, dans sa langue : reprends-les tels quels.`;

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).end();

  const userId = await verifiedUserId(req);
  if (!userId) return res.status(401).json({ error: "Token manquant ou invalide" });
  const { prompt } = req.body || {};
  if (typeof prompt !== "string" || !prompt) return res.status(400).json({ error: "Prompt manquant" });

  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY);
  let ligne = null; // demande comptée, rendue si la recommandation n'arrive pas
  const rendre = () => ligne && supabase.from("rate_limits").delete().eq("id", ligne);
  try {
    const { emailAddresses, publicMetadata = {}, createdAt } = await clerk.users.getUser(userId);
    const admin = publicMetadata.role === "admin" || ADMIN_EMAILS.includes(emailAddresses?.[0]?.emailAddress);
    const premium = publicMetadata.isSubscribed === true || ["active", "trialing"].includes(publicMetadata.subscriptionStatus)
      || essaiActif(createdAt) || await isGuestUser(userId, publicMetadata);
    if (!admin && !premium) return res.status(403).json({ error: aTraduire("Fonctionnalité réservée aux membres Premium") });
    if (!admin) {
      const { data, error } = await supabase.rpc("bob_consume", { p_user: userId, p_endpoint: "reco", p_period: "day", p_limit: PAR_JOUR });
      if (error) throw new Error(error.message);
      if (!data?.[0]?.allowed) return res.status(429).json({ error: aTraduire("Tu as déjà demandé {n} recommandations aujourd'hui. Bob t'en prépare une nouvelle demain 🌿", { n: PAR_JOUR }) });
      ligne = data[0].row_id;
    }

    const { brut, data, limite, delai } = await demander({
      model:                 require("./aiModels.cjs").TEXT_MODEL,
      max_completion_tokens: 800,
      temperature:           0.7,
      // modèle de raisonnement : réflexion courte, jamais renvoyée
      reasoning_effort:  "low",
      include_reasoning: false,
      messages: [{ role: "system", content: DOCTRINE + consigneLangue(langueDe(req.body.langue)) }, { role: "user", content: prompt.slice(0, 6000) }],
    }, 12);
    if (limite) {
      await rendre();
      await require("./alerting.cjs").reportServerError("Recommandation du jour — limite Groq atteinte", new Error(data?.error?.message || brut.slice(0, 300)), { "À faire": A_FAIRE });
      return res.status(429).json({ error: aTraduire("Bob reçoit beaucoup de demandes en ce moment : réessaie avec ↻ dans {delai}.", { delai }) });
    }
    if (!data || data.error) throw new Error("Groq: " + (data?.error?.message || brut.slice(0, 300)));
    const text = data.choices?.[0]?.message?.content;
    if (!text) throw new Error("Réponse vide du modèle");
    res.json({ text });
  } catch (e) {
    await rendre();
    await require("./alerting.cjs").reportServerError("Recommandation du jour en échec", e);
    res.status(500).json({ error: aTraduire("Bob est momentanément indisponible. Réessaie dans quelques minutes.") });
  }
};
