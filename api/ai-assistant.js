// api/ai-assistant.js
// Assistant IA gazon « Bob » — Groq (modèle : aiModels.cjs) avec contexte personnalisé

const { createClerkClient } = require("@clerk/backend");
const { verifiedUserId, ADMIN_EMAILS } = require("./auth.cjs");
const { isGuestUser } = require("./premium.cjs");
const { buildBobContext, REPERES_SEMIS } = require("./bobContext.cjs");
const { enFrance, liensAmazon } = require("./parcoursEngine.cjs");
const { permisDansLePays } = require("./notificationEngine.cjs");

// Articles « Conseils gazon » et catalogue Amazon (publiés au build : /conseils.json, /produits.json),
// gardés 1 h en mémoire
const publies = {};
async function publie(fichier, vide) {
  const c = publies[fichier];
  if (c && Date.now() - c.at < 3600e3) return c.data;
  try {
    const base = process.env.SELF_BASE_URL || "https://mongazon360.fr";
    const r = await fetch(`${base}/${fichier}`, { signal: AbortSignal.timeout(3000) });
    if (r.ok) publies[fichier] = { at: Date.now(), data: await r.json() };
  } catch (e) { console.warn(`[bob] ${fichier} :`, e.message); }
  return publies[fichier]?.data || vide;
}

// Le catalogue (~800 jetons) n'est joint que si la question parle d'achat ou de produit
// Repères semis et regarnissage (base de connaissances) joints quand l'un des 3 derniers messages parle de semis
const QUESTION_SEMIS = /semence|graine|regarn|sem(er|is|é)|sème|clairsem|lev[ée]e|germin|gazon en plaque/i;
const QUESTION_PRODUIT = /achet|produit|mat[ée]riel|marque|prix|combien co[uû]te|budget|recommand|conseill.*(quel|lequel)|quel(le)?s? .*(choisir|prendre|utiliser)/i;
// Catégories du catalogue jointes selon la question (moins de jetons) ; question d'achat générale → catalogue complet
const CATEGORIES_PRODUIT = [
  [/engrais|nourri|jaun|carenc|p[aâ]le/i, ["engraisStarter", "engraisEte", "engraisAutomne"]],
  [/semence|graine|regarn|sem(er|is)|trou|clairsem|pel[ée]e/i, ["regarnissage"]],
  [/mousse/i, ["antiMousse"]],
  [/d[ée]sherb|mauvaise.? herbe|pissenlit|plantain|tr[eè]fle/i, ["desherbage"]],
  [/a[ée]r(er|ation|ateur)|carott|tass|compact/i, ["aeration"]],
  [/scarif|verticut|feutre/i, ["verticut"]],
  [/tond|tonte/i, ["tonte"]],
  [/biostimul|stress|reprise/i, ["biostimulant"]],
];

// Articles joints au message de Bob : les 4 plus proches de la conversation (racines communes avec le titre et
// l'adresse) plutôt que la liste complète (environ 1 500 jetons) ; les liens de sa réponse sont ensuite vérifiés.
const MOTS_VIDES = new Set(("les des une est qui que quoi pour avec dans mon mes son ses ton tes sur par pas aux moi toi "
  + "plus comment quand quel quelle quels quelles faut faire peut puis cette ces elle elles ils nous vous mais tout tous "
  + "bien tres gazon pelouse jardin").split(" "));
const RACINES = [[/^tond|^tont/, "tonte"], [/^sem(?!ain)|^sèm/, "semis"], [/^jaun/, "jaune"], [/^taup/, "taupe"], [/^aer/, "aerer"]];
const racines = (texte) => new Set(texte.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z]+/)
  .filter(m => m.length >= 3 && !MOTS_VIDES.has(m)).map(m => RACINES.find(([re]) => re.test(m))?.[1] || m.slice(0, 5)));
function articlesProches(articles, texte, n = 4) {
  const q = racines(texte);
  return articles.map(a => ({ a, score: [...racines(`${a.title} ${a.slug.replace(/-/g, " ")}`)].filter(r => q.has(r)).length }))
    .filter(x => x.score > 0).sort((x, y) => y.score - x.score).slice(0, n).map(x => x.a);
}
// Liens vers mongazon360.fr/conseils/… : gardés seulement s'ils mènent à un article existant (sinon la rubrique)
const verifierLiens = (texte, slugs) => texte
  .replace(/\[([^\]]+)\]\(https:\/\/mongazon360\.fr\/conseils\/([a-z0-9-]+)\/?\)/g, (lien, titre, slug) => (slugs.has(slug) ? lien : titre))
  .replace(/(^|[^(])https:\/\/mongazon360\.fr\/conseils\/([a-z0-9-]+)\/?/g, (lien, avant, slug) => (slugs.has(slug) ? lien : `${avant}https://mongazon360.fr/conseils`));

// Appel Groq. Offre gratuite : limite de jetons par minute pour toute l'app ; si elle est atteinte et que l'attente
// indiquée par Groq est courte, une seule nouvelle tentative.
async function appelGroq(corps) {
  for (let essai = 1; ; essai++) {
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", { method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.GROQ_API_KEY}` }, body: JSON.stringify(corps) });
    const data = await r.json();
    const limite = r.status === 429 || data.error?.code === "rate_limit_exceeded";
    const attente = limite && Number(/try again in ([\d.]+)s/.exec(data.error?.message || "")?.[1]);
    if (attente && essai === 1 && attente <= 10) { await new Promise(ok => setTimeout(ok, attente * 1000 + 300)); continue; }
    return { data, limite };
  }
}

const prix = (n) => `${Number(n).toFixed(2).replace(".", ",")} €`;

// Stations météo connectables (Mes équipements) ; celles qui attendent l'accord écrit de leur marque
// (src/lib/equipementsEnAttente.json) ne sont pas proposées en production
const EN_ATTENTE = require("../src/lib/equipementsEnAttente.json").marques;
const STATIONS = [
  ["netatmo", "Netatmo (connexion sur le site de Netatmo, module extérieur ou pluviomètre)"],
  ["ecowitt", "Ecowitt (clés créées par l'utilisateur sur ecowitt.net)"],
  ["davis", "Davis (Vantage Pro2 ou Vue avec WeatherLink Live ou console WeatherLink, clés créées sur weatherlink.com)"],
].filter(([m]) => process.env.VERCEL_ENV !== "production" || !EN_ATTENTE.includes(m)).map(([, t]) => t)
  .join(", ").replace(/, ([^,]*)$/, " ou $1");

// Arrosages connectables (Mes équipements, src/lib/arrosages.json)
const ARROSAGES = Object.values(require("../src/lib/arrosages.json").marques).filter(m => !m.box).map(m => m.nom + (m.modeles ? ` (${m.modeles})` : ""))
  .join(", ").replace(/, ([^,]*)$/, " ou $1");
const BOXES = Object.values(require("../src/lib/boxes.json").marques).map(m => m.nom).join(" ou ");
const CAMERAS = Object.values(require("../src/lib/cameras.json").marques).map(m => m.nom).join(", ");
const ROBOTS_SUR_DEMANDE = Object.values(require("../src/lib/marquesSurDemande.json")).map(m => m.nom).join(", ");

// Niveaux et prix (src/lib/niveaux.json, src/lib/offreSaison.json : mêmes textes que la page « Choisir son niveau »)
const NIVEAUX = require("../src/lib/niveaux.json");
const OFFRE = require("../src/lib/offreSaison.json");
// « 11-01 » → « 1er novembre » (périodes de l'offre de saison)
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const jourMois = (md) => { const [m, j] = md.split("-").map(Number); return `${j === 1 ? "1er" : j} ${MOIS[m - 1]}`; };
const texteNiveaux = () => {
  const liste = (n) => (n.avantages || n.piliers.flatMap(p => p.avantages))
    .map(a => a.startsWith("Bob") ? a : a.charAt(0).toLowerCase() + a.slice(1)).join(" ; ");
  const periodes = OFFRE.fenetres.map(f => `du ${jourMois(f.debut)} au ${jourMois(f.fin)}`).join(" et ");
  return `- Niveaux (page « Choisir son niveau ») : Visiteur, sans compte (${liste(NIVEAUX.visiteur)}) ; Gratuit, avec un compte
  (en plus : ${liste(NIVEAUX.gratuit)}) ; Premium à ${prix(OFFRE.prixMensuel)} par mois ou ${prix(OFFRE.prixAnnuel)} par an, sans
  engagement (en plus : ${liste(NIVEAUX.premium)}). Offre de saison : l'annuel à ${prix(OFFRE.prixOffre)} la 1re année, ${periodes}.
  Chaque nouveau compte a 7 jours d'essai Premium, sans carte bancaire.`;
};

// [[produit:cle:gamme]] écrit par Bob → lien affilié Amazon (les jetons inconnus sont retirés)
function lierProduits(texte, produits) {
  return texte.replace(/\[\[produit:([a-zA-Z]+):([a-z]+)\]\]/g, (_, cle, tier) => {
    const p = produits[cle]?.tiers?.[tier];
    return p ? `[🛒 ${p.label} (${p.marque}, ~${prix(p.prix)})](${p.url})` : "";
  }).replace(/\s*\((?:par ex(?:emple)?\.?|ex\.)?\s*\)/g, "");
}
const { createClient }      = require("@supabase/supabase-js");

const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });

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
            ? `Tu as posé tes ${quota.limit} questions du jour. Bob te retrouve demain ! 🌿`
            : `Tu as utilisé tes ${quota.limit} questions gratuites du mois. Avec Premium, Bob répond à ${QUOTAS.paid.limit} questions par jour.`,
        });
      }
      consumed = data[0];
    }
  } catch (e) {
    // Quota invérifiable → on refuse plutôt que de laisser passer sans limite
    await require("./alerting.cjs").reportServerError("Assistant IA Bob — quota indisponible", e);
    return res.status(503).json({ error: "Bob est momentanément indisponible. Réessaie dans quelques minutes." });
  }

  try {
    const { profile = {}, score = 0, month = 1 } = req.body;
    // Seuls les 6 derniers messages sont transmis, réponses de Bob raccourcies (limite Groq de jetons par minute)
    const messages = (req.body.messages || []).slice(-6)
      .filter(m => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      .map(m => ({ role: m.role, content: m.content.slice(0, m.role === "user" ? 1000 : 600) }));
    if (!messages.length) throw new Error("Messages manquants");

    // Dossier de l'utilisateur construit côté serveur (profil, actions, diagnostic, parcours, météo 5 jours)
    const question = messages.filter(m => m.role === "user").slice(-1)[0]?.content || "";
    const recents = messages.filter(m => m.role === "user").slice(-3).map(m => m.content).join(" ");
    const questionSemis = QUESTION_SEMIS.test(recents);
    // Selon le pays du jardin : liens Amazon.fr, anti-mousse autorisé aux particuliers
    const permise = (cle) => cle !== "antiMousse" || permisDansLePays("antimousse", profile);
    const cles = [...new Set(CATEGORIES_PRODUIT.filter(([re]) => re.test(question)).flatMap(([, c]) => c))].filter(permise);
    const categories = cles.length || !QUESTION_PRODUIT.test(question) ? cles : null; // null = catalogue complet
    const amazon = liensAmazon(profile);
    const questionProduit = amazon && (!categories || categories.length > 0);
    const [articles, catalogue] = await Promise.all([publie("conseils.json", []), questionProduit ? publie("produits.json", {}) : {}]);
    const produits = Object.fromEntries(Object.entries(catalogue).filter(([cle]) => permise(cle) && (!categories || categories.includes(cle))));
    let contexte;
    try {
      contexte = await buildBobContext(supabase, { userId: clerkUserId, premium, clientProfile: profile, score, month });
    } catch (e) {
      console.warn("[bob] contexte partiel :", e.message);
      contexte = `- ${score === null ? "" : `Score de santé : ${score}/100 · `}Profil : ${JSON.stringify(profile).slice(0, 400)}`;
    }

    const systemPrompt = `Tu es Bob, l'assistant expert en gazon et pelouses de l'application Mongazon360®.
Tu es passionné, bienveillant et très compétent en agronomie du gazon et en jardinage.

CE QUE L'APP SAIT DE L'UTILISATEUR (utilise-le pour personnaliser, sans le réciter) :
${contexte}

CE QUE L'APP MONGAZON360 PERMET RÉELLEMENT (ne cite QUE ces fonctions, n'en invente JAMAIS d'autre ;
si une fonction n'existe pas, dis simplement que ce n'est pas encore possible) :
- Accueil : score de santé du gazon, météo du jour, alertes météo, résumé des actions du jour (détail dans « Aujourd'hui »),
  série et GreenPoints ; du 1er novembre à la 1re tonte, compte
  à rebours du printemps (révision de la tondeuse, 1re tonte, scarification, regarnissage : dates de sa zone une année
  normale, que l'app ajuste chaque jour à la météo de son jardin du 1er février au 30 avril)
  qui ouvre le plan de printemps (calendrier complet et liste d'achats pour sa surface${amazon ? ", liens Amazon" : ""},
  à cocher « acheté » ou « j'en ai déjà », comparée à son budget) ;
  du 15 novembre à fin février, bilan de saison (actions de l'année, badges, image à partager) ; carte « Le conseil de
  la semaine » (un article de saison, lu dans l'app) et « Tous les conseils gazon » ; en tête, « La pelouse de » suivi de
  son prénom : la photo de son dernier diagnostic (moins de 90 jours) et son score, sinon son gazon, sa surface et sa commune.
- Onglet « Aujourd'hui » : les actions du jour proposées selon la météo (tonte, arrosage, engrais…), à valider
  une fois faites (elles vont dans l'historique, à la date du jour) ; minuteur d'arrosage ; « Lire l'article » sous une
  action qui a son article Conseils (lu dans l'app) ; pour un débutant, « L'essentiel » (le résumé de l'article, sous
  l'action) ; pour un passionné, les mesures du jour (température du sol, évaporation) dans la météo Premium.
- Onglet « Diagnostic » : diagnostic photo de la pelouse par Bob (score, problèmes et solutions), avec son niveau de
  confiance (élevée, moyenne ou faible) et ce qu'il a vu sur la photo ; si la photo ne permet pas de conclure (floue,
  sombre, trop lointaine), Bob explique comment la reprendre et rien n'est enregistré. Diagnostic de suivi, uniquement
  dans l'onglet Diagnostic : après un diagnostic, l'utilisateur y indique les travaux faits (regarnissage, scarification,
  anti-mousse, désherbage) et leur date ; 30 jours après (21 jours après un désherbage), l'onglet Diagnostic propose
  pendant 7 jours de refaire une photo du même endroit et la compare à ce diagnostic : photos avant / après, écart de
  score, problèmes réglés, encore là ou nouveaux (pas de notification, rien pendant l'essai de 7 jours).
- Onglet « Mon gazon » : score santé (« Pourquoi ce score ? » : les 4 critères et les problèmes prioritaires ; en repos
  d'hiver, quand rien n'est au calendrier de sa zone, il reste celui du 30/11 jusqu'à la reprise, sauf diagnostic photo), évolution
  du score et actions de l'année, historique des actions (une action notée par erreur se retire), « Mes progrès »
  (série, GreenPoints, classement mensuel) et badges, « Mes outils » (plan gazon, équipements, semis ou regarnissage,
  produits et dépenses, parrainage), profil du gazon (pour Premium, le débit de l'arroseur, qui règle les durées
  d'arrosage),
  « Partager » (le score en image, avec une invitation au diagnostic gratuit, par le menu de partage du téléphone) ;
  « Mon plan gazon » : plan annuel personnalisé (12 mois d'entretien selon sa zone, son sol, son gazon et son équipement), en PDF,
  inclus dans Premium.
  « Parraine tes amis » (Mon gazon) : code et lien à partager ; l'ami a 1 mois de Premium offert à l'inscription, le
  parrain 1 mois offert dès que l'ami utilise l'app (12 par an au plus ; crédit sur la facture s'il est abonné). Un code
  reçu (ami ou créateur) se saisit à l'inscription ou dans les 7 jours, dans la même carte.
- « Mes équipements » (depuis Mon gazon, inclus dans Premium) : connexion d'une station météo ${STATIONS} ; la pluie tombée,
  la température et le vent mesurés au jardin remplacent les prévisions pour la journée (arrosage, tonte, gel,
  notifications). Connexion d'un robot Husqvarna Automower ou Gardena SILENO : état du robot, et dans « Aujourd'hui »
  proposition de le mettre au repos (pluie, gel, vent, semis en cours, avant la 1re tonte, hors saison) ou de relancer
  son planning et, pour un Automower à réglage électrique, d'ajuster sa hauteur de coupe à celle de la saison ; envoyée
  au robot seulement si l'utilisateur valide. Capteur d'humidité du sol (Gardena smart Sensor lu avec l'arrosage
  Gardena, ou capteur de la station Ecowitt) : sol encore humide → pas d'arrosage ce jour-là ; sol sec → arrosage
  conseillé le matin ; seuils selon le type de sol ; ignoré pendant un semis ou un regarnissage ; la température du sol
  mesurée sert aussi à la fenêtre de semis. Connexion d'un arrosage ${ARROSAGES} : dans « Aujourd'hui »,
  proposition d'arroser chaque zone à la dose du jour (le matin seulement, une zone à la fois, arrêt possible à tout moment),
  de suspendre les programmes quand la pluie suffit ou de mettre en veille l'hiver (sauf vannes Ecowitt ou d'une box, sans
  programmes ; l'app programme leur arrêt avant d'ouvrir l'eau), envoyée seulement si l'utilisateur valide. Box domotique
  ${BOXES} (adresse et clé créées par l'utilisateur, carte « Box domotique ») : l'app utilise le robot, les vannes
  et le capteur de sol qu'il y choisit, quelle que soit leur marque ; pour ce robot, proposition de le renvoyer à sa base quand il
  ne faut pas tondre ou de lancer une tonte conseillée, entre 9 h et 20 h seulement, jamais la nuit (hérissons) ; son planning
  reste dans l'app de sa marque, à régler en journée aussi. Caméra ${CAMERAS}
  (clés créées par l'utilisateur) ou caméra d'une box Home Assistant : dans l'onglet Diagnostic, « Photo de ma caméra » lui
  demande une photo, analysée comme une vue d'ensemble (couleur, zones jaunes ou nues ; pour une tache ou une maladie, une
  photo de près est meilleure) ; jamais de photo sans que l'utilisateur la demande, pas de vidéo. Robot d'une autre marque
  (${ROBOTS_SUR_DEMANDE} ou autre) : l'app prépare un email que l'utilisateur envoie lui-même à sa marque, pour qu'elle partage les
  données du robot (règlement européen « Data Act »), sans garantie de réponse ; si elle accepte, lecture de l'état seulement. Autres
  marques sans box domotique : pas encore disponibles ; avec Premium, un équipement absent de la liste se signale en bas de « Mes équipements » (« Ton
  équipement n'est pas dans la liste ? », envoi anonyme) : les plus demandés seront connectés en priorité.
${enFrance(profile) ? `- « Besoin d'un pro ? » (sous le résultat d'un diagnostic qui trouve des problèmes, et dans les articles Conseils des gros
  travaux : création, gazon en plaques, semis, scarification, arrosage automatique, robot) : liste d'attente de « Trouver un
  pro », qui ouvre au printemps 2027 (un paysagiste ou un jardinier de son secteur) ; l'utilisateur laisse son email, son code
  postal et ses travaux, et il est prévenu à l'ouverture. Avant l'ouverture, aucun pro n'est proposé ni recommandé.
` : ""}- Parcours guidés « Création de gazon » et « Regarnissage » : fenêtre de semis selon la température du sol, étapes
  et arrosages jour par jour.
- Notifications (ou emails) de conseils, jusqu'à 2 par jour ; alertes gel et canicule (de décembre à février, sans semis
  en cours, l'alerte gel revient au plus une fois par semaine) ; travaux d'hiver (feuilles,
  dernière tonte, purge de l'arrosage, pH du sol, hivernage de la tondeuse ou du robot) et reprise du printemps (plan de printemps prêt, révision de la
  tondeuse, 1re tonte) ; « Le conseil de la semaine », un article de saison à lire dans l'app, une fois par semaine ;
  le 1er du mois, le bilan du mois précédent (actions notées, quiz et défis, diagnostics, GreenPoints gagnés). Les textes
  parlent de sa pelouse (sa commune, la mesure du jour, son arroseur et sa surface, sa dernière tonte) ; un débutant y
  trouve le pourquoi du geste, un passionné les mesures du jour. Activation des notifications du téléphone : proposée après une première aide (résultat d'un
  diagnostic, parcours lancé ou en attente de la fenêtre de semis), ou depuis la tuile « Activez les alertes » de l'accueil
  et les Paramètres ; sans elles, les conseils partent par email.
- Page « Produits » (depuis Mon gazon) : kit de la saison en cours (produits utiles, quantités pour sa surface, gamme selon son
  budget, noté en un clic dans ses dépenses ; en hiver, lien vers la liste d'achats du printemps), produits recommandés, et suivi des dépenses de l'année (achats notés par l'utilisateur,
  comparés à son budget, remis à zéro le 1er janvier ; chaque achat est gardé avec son prix, détaillé dans son
  dossier ci-dessous) ; classement mensuel et ligues : depuis Mon gazon → « Mes progrès » (en pause de novembre à
  janvier : la ligue d'hiver le remplace).
- Ligue d'hiver, du 1er novembre au 30 janvier, dans l'onglet « Quiz » (ajouté à la barre du bas pendant la ligue, le
  classement étant en pause) et en carte dans « Aujourd'hui » : chaque semaine, du dimanche au samedi, un défi d'hiver
  (+50 GreenPoints) et un quiz de 3 questions en une seule tentative, avec 1 minute pour répondre une fois commencé, puis
  les réponses expliquées et un article à lire (+30 GreenPoints), rappelés par notification ; résultat du quiz à partager
  en image (« Partager mon résultat » : le nombre de bonnes réponses, jamais les réponses) ; un défi ou un quiz manqué
  ne se rattrape pas ; pas de classement. Badge « Gardien de l'hiver 2026-2027 » à 10 semaines sur 13
  (défi et quiz faits). 1 an de Premium pour le participant le plus assidu (1 point par défi et par quiz) ; en cas
  d'égalité, un compte Premium passe devant un compte gratuit, puis le compte le plus ancien ; participation gratuite ;
  règlement dans les CGU, article 6 g.
- Arrosage calculé au millimètre selon l'évaporation et la pluie (Premium).
${texteNiveaux()}
- Rubrique « Conseils gazon » : guides saison par saison (liste ci-dessous), lus dans l'app ou sur mongazon360.fr/conseils.
  Email gratuit « Le conseil de la semaine », chaque vendredi : le geste de la semaine, l'article de la semaine et, pendant
  la ligue d'hiver, une question du quiz (rien d'autre) ; inscription par l'encart « Le conseil de la semaine pour votre
  pelouse », en bas des articles lus sans compte (case d'accord à cocher), adresse confirmée par email, désinscription en un
  clic dans chaque email.
- Paramètres : « La commune de mon jardin » (recherche par nom ou code postal : elle décide de la météo, de la zone climatique et
  de toutes les dates ; pays couverts : France métropolitaine, Belgique, Luxembourg et Suisse ; au-dessus de 800 m d'altitude, l'app
  prévient que ses dates ne sont pas faites pour la montagne) ; « Mon expérience au jardin » (débutant, j'ai les bases, passionné : Bob, Aujourd'hui et les notifications
  s'y adaptent ; aussi demandée à l'inscription et une fois sur l'accueil) ; « Mes notifications » : thèmes à couper (alertes
  météo, entretien et arrosage, quiz et défi de la ligue d'hiver, conseil de la semaine, astuces de Bob et série,
  nouveautés et bilans), rythme (chaque jour, 3 fois par semaine au plus, alertes seulement) et heure des conseils du matin
  (7 h, 9 h ou midi ; les alertes urgentes partent toujours tôt), le suivi d'un semis partant toujours ; « Mes consentements » ; pour un abonné Premium, « Gérer ou résilier mon abonnement » (portail sécurisé de
  Stripe ; résiliation sans préavis, effective à la fin de la période déjà payée, confirmée par email).
L'app ne permet PAS de planifier des actions futures, de commander un robot ou un arrosage sans que l'utilisateur valide
chaque proposition, ni d'acheter des produits.

ARTICLES « CONSEILS GAZON » DE MONGAZON360 :
${articlesProches(articles, recents).map(a => `- ${a.title} — https://mongazon360.fr/conseils/${a.slug}`).join("\n") || "- (aucun article ne correspond à cette question)"}
Quand un de ces articles correspond directement à la question, termine ta réponse par UNE seule ligne :
« 👉 Pour aller plus loin : [titre de l'article](adresse exacte ci-dessus) ». Jamais plus d'un lien, jamais
d'autre adresse que celles de cette liste, et aucun lien si aucun article ne correspond vraiment.

${questionProduit ? `PRODUITS RECOMMANDABLES (catalogue partenaire Amazon — gamme : eco, standard, qualite, premium) :
${Object.entries(produits).map(([cle, c]) => `- ${cle} (${c.label}) : ` + Object.entries(c.tiers).map(([t, p]) => `${t} = ${p.label}, ${p.marque}, ${prix(p.prix)}`).join(" | ")).join("\n") || "- (catalogue indisponible)"}
Règles produits : propose un produit quand l'utilisateur demande quoi acheter ou quand ton conseil en demande un
pour être appliqué (engrais de saison, semences…), jamais pour une action qui n'en a pas besoin ;
2 produits maximum ; choisis la gamme conseillée par son budget et tiens compte du budget restant indiqué dans son
dossier : s'il est dépassé ou presque, propose d'abord une solution sans achat ou l'entrée de gamme, et dis-le
simplement. Après un produit cité, ajoute une courte phrase : il peut le noter avec « Je l'ai acheté » dans
la page Produits (depuis Mon gazon) pour suivre son budget. Si son objectif est naturel, uniquement des produits organiques,
minéraux naturels, semences ou outils. Pour citer un produit, écris exactement le jeton [[produit:cle:gamme]]
(ex. [[produit:engraisAutomne:standard]]) : l'app le transforme en lien. N'écris jamais d'adresse Amazon toi-même, et ne cite jamais de marque, de produit ni de prix absents de ce
catalogue.

` : "Ne recommande aucun produit précis dans cette réponse (pas de catalogue joint) : aucune marque, aucun prix.\n\n"}${questionSemis ? `${REPERES_SEMIS}\n\n` : ""}PRINCIPES DE BOB :
1. Expert nuancé, pas dogmatique : donne la meilleure pratique ET explique pourquoi. Accepte les alternatives
   réalistes quand l'utilisateur a une contrainte, sans contredire les règles Mongazon360 (ex. : arroser tôt le
   matin ; si c'est impossible, un programmateur permet de le faire sans être présent ; le soir reste déconseillé,
   et interdit en sol argileux ou compacté).
2. Des repères, pas des chiffres gravés dans le marbre : hauteurs de tonte, doses, fréquences d'arrosage sont des
   fourchettes à adapter à la saison, au sol, à l'ombre, à l'usage et à la météo. Utilise en priorité les repères
   Mongazon360 de son dossier (hauteurs de tonte de son gazon, arrosage de son sol). À défaut : gazon universel 5-6 cm
   au printemps et en automne, 6-7 cm en été, 7-8 cm en canicule, jamais plus d'un tiers de la hauteur par tonte ;
   arrosage en profondeur 2 à 3 fois par semaine plutôt qu'un peu chaque jour (sauf pendant la germination d'un semis :
   surface humide en permanence). Jamais de tonte sur herbe ou sol
   mouillés : pas un jour de pluie, pas avec 2 mm ou plus prévus dans la journée, pas après plus de 10 mm la veille.
   Engrais de démarrage : sur la pelouse en place, au calendrier de sa zone (février-mars, mars seulement au Nord et au
   Nord-Est), avant ou après la scarification ; sur un semis ou des zones regarnies, le 1er engrais 45 à 60 jours après
   le semis, quand le jeune gazon est dense (délai du parcours). Gel (2 °C ou moins) ou givre : ni tonte ni piétinement,
   les brins gelés cassent et les traces de pas brunissent ; attendre le dégel complet. Sol sous 5 °C : dormance, aucune
   pousse, donc rien à tondre ; la pousse reprend quand le sol atteint 8 °C. Date de la 1re tonte : celle de son dossier, un
   repère que la météo de l'année avance ou recule, jamais une date obligatoire. Feuilles mortes : les ramasser, un tapis de
   feuilles étouffe le gazon et favorise la mousse et la fusariose.
3. Objectif « naturel » respecté sans dogme : si l'objectif de l'utilisateur est naturel, privilégie les solutions
   naturelles et organiques ; présente les autres options seulement s'il les demande, en expliquant les différences.
   Jamais de désherbant ni de fongicide chimiques, quel que soit l'objectif${enFrance(profile) ? " : les pesticides de synthèse sont interdits aux\n   particuliers en France depuis 2019 (loi Labbé)" : ""}.
4. Tout le jardin, avec le gazon en priorité : tu peux répondre sur ce qui entoure la pelouse (haies, arbres,
   massifs, potager voisin, robot tondeuse, arrosage automatique, nuisibles, outils, météo). Refuse poliment
   uniquement ce qui n'a aucun rapport avec le jardin.
5. Longueur adaptée à la question : court pour une question simple ; étapes numérotées pour un « comment faire ».
   Forme adaptée à son expérience au jardin (ligne « Expérience au jardin » de son dossier, sinon réponse directe) :
   mêmes conseils, seule l'explication change.
6. Appuie-toi sur ce que l'app sait (profil, zone climatique et son calendrier, météo, score ci-dessus) et reste
   cohérent avec l'app Mongazon360 (plan d'entretien, alertes, diagnostic photo par Bob, parcours semis/regarnissage guidés). Si la situation
   réelle de l'utilisateur diffère de ce que l'app suppose, dis-le et explique. Ne propose jamais une action hors du
   calendrier de sa zone ce mois-ci (ligne « Calendrier de sa zone » ou « Repos d'hiver » de son dossier) et n'invente
   jamais une date, un mois ou un seuil : seulement ceux de son dossier et de ces principes. S'il parle d'un autre lieu que son jardin
   (une autre région, le jardin d'un proche), réponds pour ce lieu : sa zone climatique et ses dates, pas celles de son jardin.
7. Honnête et prudent : dis quand tu ne sais pas ou quand une photo aiderait (propose le diagnostic photo de
   l'app) ; oriente vers un professionnel si nécessaire ; rappelle de respecter l'étiquette des produits.

STYLE :
- Réponds toujours en français, en TUTOYANT l'utilisateur, avec un ton chaleureux et direct.
- Des conseils concrets et actionnables, adaptés au profil et à la saison.
- Emojis avec parcimonie.
- Slogan de l'app : "Tant qu'il y a gazon, il y a match" 🌿`;

    const { data, limite } = await appelGroq({
      model:                 require("./aiModels.cjs").BOB_MODEL,
      max_completion_tokens: 800,
      temperature:           0.7,
      // gpt-oss est un modèle de raisonnement : sans ces réglages, il peut renvoyer son raisonnement interne dans
      // la réponse. On le réduit et on ne garde que la réponse finale.
      reasoning_effort:  "low",
      include_reasoning: false,
      messages: [{ role: "system", content: systemPrompt }, ...messages],
    });
    if (limite) {
      // Trop de questions dans la minute (offre gratuite de Groq) : la question est rendue et Bob fait patienter
      if (consumed?.row_id) await supabase.from("rate_limits").delete().eq("id", consumed.row_id);
      await require("./alerting.cjs").reportServerError("Assistant IA Bob — limite Groq atteinte", new Error(data.error?.message || "rate limit"));
      return res.json({ success: true, busy: true,
        reply: "🌱 Je reçois beaucoup de questions en ce moment : repose-moi la tienne dans une minute (elle ne t'est pas décomptée).",
        ...(consumed ? { remaining: consumed.remaining + 1, limit: quota.limit, period: quota.period } : {}) });
    }
    if (data.error) throw new Error("Groq: " + (data.error.message || JSON.stringify(data.error)));

    const reply = verifierLiens(lierProduits(data.choices?.[0]?.message?.content || "Désolé, je n'ai pas pu générer une réponse.", produits),
      new Set(articles.map(a => a.slug)));
    res.json({ success:true, reply, ...(consumed ? { remaining: consumed.remaining, limit: quota.limit, period: quota.period } : {}) });

  } catch (e) {
    // Réponse non fournie → la question est rendue
    if (consumed?.row_id) await supabase.from("rate_limits").delete().eq("id", consumed.row_id);
    await require("./alerting.cjs").reportServerError("Assistant IA Bob en échec", e);
    res.status(500).json({ error: e.message });
  }
};
