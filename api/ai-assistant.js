// api/ai-assistant.js
// Assistant IA gazon « Bob » — Groq (modèle : aiModels.cjs) avec contexte personnalisé, dans la langue de l'app (bobConsignes.cjs)

const { createClient } = require("@supabase/supabase-js");
const { createClerkClient } = require("@clerk/backend");
const { verifiedUserId, ADMIN_EMAILS } = require("./auth.cjs");
const { isGuestUser } = require("./premium.cjs");
const { buildBobContext } = require("./bobContext.cjs");
const { choixProduits, consignes, miseEnForme } = require("./bobConsignes.cjs");
const { A_FAIRE, demander } = require("./groq.cjs");
const { aTraduire, langueDe } = require("./langue.cjs");

const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });

// Articles « Conseils gazon » et catalogue Amazon (publiés au build : /conseils.json, articles traduits
// /conseils-app/<langue>/index.json, /produits.json), gardés 1 h en mémoire ; sur la STA, lus sur son propre site, où sont les
// articles traduits pas encore ouverts en production
const SITE = process.env.VERCEL_ENV === "preview" && process.env.VERCEL_BRANCH_URL ? `https://${process.env.VERCEL_BRANCH_URL}` : process.env.SELF_BASE_URL || "https://mongazon360.fr";
const publies = {};
async function publie(fichier, vide) {
  const c = publies[fichier];
  if (c && Date.now() - c.at < 3600e3) return c.data;
  try {
    const r = await fetch(`${SITE}/${fichier}`, { signal: AbortSignal.timeout(3000) });
    if (r.ok) publies[fichier] = { at: Date.now(), data: await r.json() };
  } catch (e) { console.warn(`[bob] ${fichier} :`, e.message); }
  return publies[fichier]?.data || vide;
}

// Articles joints au message de Bob : les 4 plus proches de la conversation (racines communes avec le titre et
// l'adresse) plutôt que la liste complète (environ 1 500 jetons) ; les liens de sa réponse sont ensuite vérifiés. Dans une autre
// langue : mots vides et synonymes de la recherche des guides (src/lib/themesConseils.json), sur le titre (qui compte double) et le
// résumé ; à égalité, le titre le plus court, donc le plus précis, d'abord.
const RECHERCHE = require("../src/lib/themesConseils.json").recherche;
const MOTS_VIDES = new Set(("les des une est qui que quoi pour avec dans mon mes son ses ton tes sur par pas aux moi toi "
  + "plus comment quand quel quelle quels quelles faut faire peut puis cette ces elle elles ils nous vous mais tout tous "
  + "bien tres gazon pelouse jardin").split(" "));
const RACINES = [[/^tond|^tont/, "tonte"], [/^sem(?!ain)|^sèm/, "semis"], [/^jaun/, "jaune"], [/^taup/, "taupe"], [/^aer/, "aerer"]];
const mots = (texte) => texte.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-zß]+/).filter(m => m.length >= 3);
const racines = (texte) => new Set(mots(texte).filter(m => !MOTS_VIDES.has(m)).map(m => RACINES.find(([re]) => re.test(m))?.[1] || m.slice(0, 5)));
function racinesTraduites(texte, langue, synonymes = {}) {
  const vides = new Set(mots(RECHERCHE[langue].vides));
  const proches = Object.fromEntries(Object.entries(synonymes).map(([m, liste]) => [mots(m)[0], liste.flatMap(mots)]));
  return new Set(mots(texte).filter(m => !vides.has(m)).flatMap(m => [m, ...(proches[m] || proches[m.replace(/s$/, "")] || [])]).map(m => m.slice(0, 5)));
}
function articlesProches(articles, texte, langue, n = 4) {
  const francais = langue === "fr", q = francais ? racines(texte) : racinesTraduites(texte, langue, RECHERCHE[langue].synonymes);
  const communs = (sujet) => [...sujet].filter(r => q.has(r)).length;
  return articles.map(a => {
    if (francais) return { a, score: communs(racines(`${a.title} ${a.slug.replace(/-/g, " ")}`)), longueur: 0 };
    const titre = racinesTraduites(a.title, langue);
    return { a, score: 2 * communs(titre) + communs(racinesTraduites(a.description, langue)), longueur: titre.size };
  }).filter(x => x.score > 0).sort((x, y) => y.score - x.score || x.longueur - y.longueur).slice(0, n).map(x => x.a);
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).end();

  // ✅ AUTH — token Clerk obligatoire
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Token manquant" });
  }

  const clerkUserId = await verifiedUserId(req);
  if (!clerkUserId) {
    return res.status(401).json({ error: "Token invalide" });
  }

  // ✅ QUOTA — compté en base (fonction bob_consume : verrou par compte, périodes à l'heure de Paris)
  //   Premium / essai / Premium offert : 20 questions par jour · Gratuit : 3 par mois · Admin : illimité
  const QUOTAS = {
    paid: { endpoint: "bob",      period: "day",   limit: 20 },
    free: { endpoint: "bob_free", period: "month", limit: 3 },
  };
  const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY);
  let quota, consumed = null, premium = false;
  try {
    const clerkUser  = await clerk.users.getUser(clerkUserId);
    const userEmail  = clerkUser.emailAddresses?.[0]?.emailAddress || "";
    const isAdmin    = ADMIN_EMAILS.includes(userEmail) || clerkUser.publicMetadata?.role === "admin";
    // Essai gratuit 7 jours à partir de la création du compte (règle unique api/premium.cjs)
    const isTrial    = require("./premium.cjs").essaiActif(clerkUser.createdAt);
    const isPremium  = clerkUser.publicMetadata?.isSubscribed === true ||
                       clerkUser.publicMetadata?.subscriptionStatus === "active" ||
                       clerkUser.publicMetadata?.subscriptionStatus === "trialing" ||
                       isTrial || await isGuestUser(clerkUserId, clerkUser.publicMetadata);
    premium = isAdmin || isPremium;
    quota = isAdmin ? null : isPremium ? QUOTAS.paid : QUOTAS.free;

    // Consultation du solde (affichage dans l'app), sans consommer
    if (req.body?.action === "quota") {
      if (!quota) return res.json({ unlimited: true });
      const { data: used, error } = await supabase.rpc("bob_usage",
        { p_user: clerkUserId, p_endpoint: quota.endpoint, p_period: quota.period });
      if (error) throw new Error(error.message);
      return res.json({ remaining: Math.max(0, quota.limit - used), limit: quota.limit, period: quota.period });
    }

    if (quota) {
      const { data, error } = await supabase.rpc("bob_consume",
        { p_user: clerkUserId, p_endpoint: quota.endpoint, p_period: quota.period, p_limit: quota.limit });
      if (error) throw new Error(error.message);
      if (!data?.[0]?.allowed) {
        return res.status(429).json({
          remaining: 0, limit: quota.limit, period: quota.period,
          error: quota.period === "day"
            ? aTraduire("Tu as posé tes {limit} questions du jour. Bob te retrouve demain ! 🌿", { limit: quota.limit })
            : aTraduire("Tu as utilisé tes {limit} questions gratuites du mois. Avec Premium, Bob répond à {premium} questions par jour.",
              { limit: quota.limit, premium: QUOTAS.paid.limit }),
        });
      }
      consumed = data[0];
    }
  } catch (e) {
    // Quota invérifiable → on refuse plutôt que de laisser passer sans limite
    await require("./alerting.cjs").reportServerError("Assistant IA Bob — quota indisponible", e);
    return res.status(503).json({ error: aTraduire("Bob est momentanément indisponible. Réessaie dans quelques minutes.") });
  }

  try {
    const { profile = {}, score = 0, month = 1 } = req.body;
    const langue = langueDe(req.body.langue);
    // Seuls les 6 derniers messages sont transmis, réponses de Bob raccourcies (limite Groq de jetons par minute)
    const messages = (req.body.messages || []).slice(-6)
      .filter(m => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      .map(m => ({ role: m.role, content: m.content.slice(0, m.role === "user" ? 1000 : 600) }));
    if (!messages.length) throw new Error("Messages manquants");

    // Dossier de l'utilisateur construit côté serveur (profil, actions, diagnostic, parcours, météo 5 jours)
    const question = messages.filter(m => m.role === "user").slice(-1)[0]?.content || "";
    const recents = messages.filter(m => m.role === "user").slice(-3).map(m => m.content).join(" ");
    const choisir = choixProduits(question, profile);
    const [articles, catalogue] = await Promise.all([publie(langue === "fr" ? "conseils.json" : `conseils-app/${langue}/index.json`, []), choisir ? publie("produits.json", {}) : {}]);
    const produits = choisir && choisir(catalogue);
    let dossier;
    try {
      dossier = await buildBobContext(supabase, { userId: clerkUserId, premium, clientProfile: profile, score, month });
    } catch (e) {
      console.warn("[bob] contexte partiel :", e.message);
      dossier = `- ${score === null ? "" : `Score de santé : ${score}/100 · `}Profil : ${JSON.stringify(profile).slice(0, 400)}`;
    }

    const systeme = consignes({ langue, recents, dossier, produits, articles: articlesProches(articles, recents, langue) });

    // Au plus 12 s d'attente quand la limite de la minute est atteinte
    const poser = (suite) => demander({
      model:                 require("./aiModels.cjs").BOB_MODEL,
      max_completion_tokens: 800,
      temperature:           0.7,
      // gpt-oss est un modèle de raisonnement : sans ces réglages, il peut renvoyer son raisonnement interne dans
      // la réponse. On le réduit et on ne garde que la réponse finale.
      reasoning_effort:  "low",
      include_reasoning: false,
      messages: [{ role: "system", content: systeme }, ...suite],
    }, 12);
    let { statut, brut, data, limite } = await poser(messages);
    // Conversation trop longue à elle seule pour cette limite (413) : la dernière question, sans les précédentes
    if (statut === 413 && messages.length > 1) ({ brut, data, limite } = await poser(messages.slice(-1)));
    if (limite) {
      // Trop de questions dans la minute (offre gratuite de Groq) : la question est rendue et Bob fait patienter
      if (consumed?.row_id) await supabase.from("rate_limits").delete().eq("id", consumed.row_id);
      await require("./alerting.cjs").reportServerError("Assistant IA Bob — limite Groq atteinte", new Error(data?.error?.message || brut.slice(0, 300)), { "À faire": A_FAIRE });
      return res.json({ success: true, busy: true,
        reply: aTraduire("🌱 Je reçois beaucoup de questions en ce moment : repose-moi la tienne dans une minute (elle ne t'est pas décomptée)."),
        ...(consumed ? { remaining: consumed.remaining + 1, limit: quota.limit, period: quota.period } : {}) });
    }
    if (!data || data.error) throw new Error("Groq: " + (data?.error?.message || brut.slice(0, 300)));

    const texte = data.choices?.[0]?.message?.content;
    if (!texte) throw new Error("Réponse vide du modèle");

    res.json({ success:true, reply: miseEnForme(texte, { langue, produits, articles }), ...(consumed ? { remaining: consumed.remaining, limit: quota.limit, period: quota.period } : {}) });

  } catch (e) {
    // Réponse non fournie → la question est rendue
    if (consumed?.row_id) await supabase.from("rate_limits").delete().eq("id", consumed.row_id);
    await require("./alerting.cjs").reportServerError("Assistant IA Bob en échec", e);
    res.status(500).json({ error: e.message });
  }
};
