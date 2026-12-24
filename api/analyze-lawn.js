// api/analyze-lawn.js
// Diagnostic photo : photo déposée sur Cloudinary, puis analysée par le modèle de vision de Groq, dans la langue de l'app.
// Compte connecté : profil, météo et score joints, 3 par jour. Visiteur : un essai par appareil, rattaché ensuite au compte créé
// (action=claim-anon). Purge manuelle des anciennes photos (action=purge, admin) ; purge automatique : tâche du matin (send.js).

const crypto = require("crypto");
const { createClerkClient } = require("@clerk/backend");
const { createClient } = require("@supabase/supabase-js");
const { verifiedUserId, ADMIN_EMAILS } = require("./auth.cjs");
const { isGuestUser } = require("./premium.cjs");
const { permisDansLePays } = require("./notificationEngine.cjs");
const { aTraduire, langueDe, MOTS_JUSTES } = require("./langue.cjs");
const { noms: PROBLEMES } = require("../src/lib/problemesDiagnostic.json");
const { alias: TYPES_BASE } = require("../src/lib/tonteGazon.json");

const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });

// Niveau de confiance, éléments observés et photo inexploitable : demandés aux trois analyses (gazon, synthétique, sans compte)
const CONSEIL_PHOTO = aTraduire("Reprends la photo en plein jour, sans ombre portée, à 50 cm - 1 m du sol, la zone concernée au centre et bien nette.");
const CHAMPS_CONFIANCE = `"confiance":"elevee|moyenne|faible","observations":["..."],"photo_exploitable":true,"conseil_photo":""`;
const CONSIGNE_CONFIANCE = `CONFIANCE : "confiance" = "elevee" si la photo est nette et les signes caractéristiques bien visibles, "moyenne" s'il reste un doute entre deux causes ou qu'un détail est peu visible, "faible" si la photo est floue, sombre, lointaine ou les signes peu caractéristiques. "observations" : 2 à 4 éléments réellement visibles sur la photo qui fondent ton diagnostic (couleur, densité, taches et leur taille, mousse, feuilles, terre nue…).
Si la photo ne permet pas de diagnostiquer (pas de gazon, trop floue, trop sombre, trop lointaine, zone trop petite) : "photo_exploitable": false, explique pourquoi dans resume et, dans "conseil_photo", comment la reprendre en une phrase (en plein jour sans ombre portée, à 50 cm - 1 m du sol, zone concernée au centre, photo nette). Sinon "photo_exploitable": true ; "conseil_photo" seulement si la confiance est faible.`;

// Photo d'une caméra connectée (« Mes équipements ») : vue d'ensemble, jugée sur ce qui se voit de loin
const CONSIGNE_CAMERA = `PHOTO D'UNE CAMÉRA FIXE, vue d'ensemble prise de loin : la distance seule ne la rend pas inexploitable, il suffit que la pelouse se voie nettement et en couleurs. Juge seulement ce qui se voit de loin (couleur, homogénéité, zones jaunes, nues ou clairsemées, feuilles, neige, eau qui stagne), sans nommer de maladie, de carence ni de ravageur : pour une zone qui pose question, la solution commence par une photo de près. "confiance" : "moyenne" au plus.`;
const { observation: VUE_CAMERA } = require("../src/lib/cameras.json");

// Autre langue que le français : consignes gardées en français, comme la base de connaissances ; le modèle rédige dans la langue de
// l'app et garde en français les mots fixes, que l'app traduit (src/lib/diagnosticPhoto.js) et qui servent au suivi et aux travaux
const REDACTION = { en: "ANGLAIS britannique (« you », ton simple et direct, « 3.5 cm »)", de: "ALLEMAND (tutoiement « du », ton simple et direct, « 3,5 cm »)" };
const consigneLangue = (langue) => !REDACTION[langue] ? "" : `
LANGUE : rédige en ${REDACTION[langue]} les textes de resume, nom, description, solution, points_positifs, actions_urgentes, actions_prochaines, observations et conseil_photo, même si ces consignes sont en français. Mots justes : ${MOTS_JUSTES[langue]}.
Restent en français, exactement comme ci-dessus : les noms des champs et les valeurs de etat_general, severite et confiance. "id" : le mot français de cette liste qui correspond au problème : ${Object.keys(PROBLEMES).join(", ")}.`;

// Mots fixes, confiance et observations normalisés ; photo inexploitable → aucun score (ni affiché, ni enregistré, ni comparé)
const sansAccent = (v) => String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const parmi = (valeur, mots, sinon) => { const v = sansAccent(valeur); return mots.includes(v) ? v : sinon; };
const etatDuScore = (s) => s >= 75 ? "excellent" : s >= 60 ? "bon" : s >= 45 ? "moyen" : s >= 30 ? "mauvais" : "critique"; // barème des consignes
function normaliserAnalyse(a, langue) {
  const conseil   = typeof a.conseil_photo === "string" ? a.conseil_photo.trim() : "";
  const problemes = (Array.isArray(a.problemes) ? a.problemes : []).filter(Boolean);
  const analyse = {
    ...a,
    etat_general:      parmi(a.etat_general, ["excellent", "bon", "moyen", "mauvais", "critique"], etatDuScore(Number(a.score_visuel))),
    problemes:         problemes.map(p => ({ ...p, severite: parmi(p.severite, ["faible", "moyenne", "elevee", "critique"], "moyenne"),
      ...(REDACTION[langue] && { langue, id: parmi(String(p.id).replace(/[_\s]+/g, "-"), Object.keys(PROBLEMES), "autre") }) })),
    confiance:         parmi(a.confiance, ["elevee", "moyenne", "faible"], "moyenne"),
    observations:      (Array.isArray(a.observations) ? a.observations : []).filter(o => typeof o === "string" && o.trim()).slice(0, 4),
    // un score nul sans aucun problème relevé = photo sans gazon, même si le modèle ne l'a pas signalée
    photo_exploitable: a.photo_exploitable !== false && !(Number(a.score_visuel) === 0 && !problemes.length),
    conseil_photo:     conseil,
  };
  if (analyse.photo_exploitable) return analyse;
  return { ...analyse, etat_general: null, score_visuel: null, emoji: "📷", problemes: [], points_positifs: [],
    actions_urgentes: [], actions_prochaines: [], observations: [], conseil_photo: conseil || CONSEIL_PHOTO };
}

// Réponse du modèle sans JSON exploitable : le diagnostic est à relancer, sans score inventé
const ANALYSE_ILLISIBLE = { photo_exploitable: false, resume: aTraduire("Bob n'a pas réussi à analyser cette photo.") };

// Messages montrés à l'utilisateur ; le détail (texte brut de Groq ou de Cloudinary) part seulement dans l'alerte
const INDISPONIBLE = aTraduire("Bob est momentanément indisponible. Réessaie dans quelques secondes.");
const SOLLICITES   = aTraduire("Nos serveurs d'analyse sont très sollicités en ce moment 😅 Patiente quelques secondes et relance — ce n'est pas lié à toi.");

const sb = () => createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY);
const alerter = (...details) => require("./alerting.cjs").reportServerError(...details);

async function deposerPhoto(imageBase64, mimeType, etiquette) {
  const champs = { folder: "mg360-diagnostics", tags: `${etiquette},diag-${new Date().toISOString().split("T")[0]}`, timestamp: Math.floor(Date.now() / 1000) };
  const signature = crypto.createHash("sha1").update(Object.entries(champs).map(([k, v]) => `${k}=${v}`).join("&") + process.env.CLOUDINARY_API_SECRET).digest("hex");
  const corps = new URLSearchParams({ file: `data:${mimeType};base64,${imageBase64}`, api_key: process.env.CLOUDINARY_API_KEY, signature, ...champs });
  const r = await fetch(`https://api.cloudinary.com/v1_1/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload`, { method: "POST", body: corps });
  const d = await r.json();
  if (d.error) throw new Error("Cloudinary: " + d.error.message);
  return { imageUrl: d.secure_url, publicId: d.public_id };
}

// Analyse d'une photo déposée. L'offre gratuite de Groq compte les jetons de toute l'app (8 000 par minute) : image réduite pour
// lui (l'originale reste affichée et gardée), réponse courte, et 3 essais au rythme qu'il indique quand la limite est atteinte,
// dans la durée maximale de la fonction (30 s).
async function analyserPhoto({ imageUrl, consignes, langue, titre }) {
  const corps = JSON.stringify({
    model:       require("./aiModels.cjs").VISION_MODEL,
    max_tokens:  1000,
    temperature: 0.2,
    // modèle « thinking » : sans ces réglages, il enrobe sa réponse de raisonnement et le JSON est illisible
    reasoning_effort: "none",
    reasoning_format: "hidden",
    response_format:  { type: "json_object" },
    messages: [{ role: "user", content: [
      { type: "image_url", image_url: { url: imageUrl.replace("/image/upload/", "/image/upload/w_768,c_limit,q_auto/") } },
      { type: "text", text: consignes + consigneLangue(langue) },
    ] }],
  });
  let r, brut;
  for (let essai = 1; ; essai++) {
    r = await fetch("https://api.groq.com/openai/v1/chat/completions", { method: "POST", body: corps,
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${process.env.GROQ_API_KEY}` } });
    brut = await r.text(); // lu avant JSON.parse : une erreur HTTP de Groq peut arriver en texte
    if (r.status !== 429 || essai === 3) break;
    const secondes = parseFloat(brut.match(/try again in ([\d.]+)s/i)?.[1] || 3);
    console.warn(`[MG360] Groq 429 — tentative ${essai}/3, nouvel essai dans ${secondes} s`);
    await new Promise(suite => setTimeout(suite, Math.min(6000, Math.round(secondes * 1000) + 400)));
  }

  const refuser = async (raison, detail, code, message) => {
    await alerter(`${titre} — ${raison}`, new Error(detail), { "Statut HTTP": r.status, "Code": code || "—" });
    throw Object.assign(new Error(message), { affichable: true });
  };
  let data;
  try { data = JSON.parse(brut); } catch { return refuser("réponse Groq illisible", brut.slice(0, 300), null, INDISPONIBLE); }
  if (data.error) {
    const limite = r.status === 429 || data.error.code === "rate_limit_exceeded" || /rate.?limit/i.test(data.error.message || "");
    return refuser(limite ? "limite Groq atteinte" : "erreur Groq", data.error.message || JSON.stringify(data.error), data.error.code, limite ? SOLLICITES : INDISPONIBLE);
  }

  const texte = data.choices?.[0]?.message?.content || "";
  try {
    const debut = texte.indexOf("{"), fin = texte.lastIndexOf("}"); // sans les balises qui l'entourent parfois
    if (debut === -1 || fin === -1) throw new Error("Pas de JSON trouvé");
    return normaliserAnalyse(JSON.parse(texte.slice(debut, fin + 1)), langue);
  } catch (e) {
    await alerter(`${titre} — analyse illisible`, e, { "Réponse": texte.slice(0, 300) });
    return normaliserAnalyse(ANALYSE_ILLISIBLE, langue);
  }
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).end();

  // ── Route purge : POST avec { action: "purge" } ────────────────────────────
  if (req.body?.action === "purge") {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith("Bearer ")) {
      return res.status(401).json({ error: "Token manquant" });
    }
    try {
      const uid = await verifiedUserId(req);
      if (!uid) throw new Error("Jeton invalide");
      const u     = await clerk.users.getUser(uid);
      const email = u.emailAddresses?.[0]?.emailAddress || "";
      if (!ADMIN_EMAILS.includes(email) && u.publicMetadata?.role !== "admin") {
        return res.status(403).json({ error: "Accès admin uniquement" });
      }
    } catch {
      return res.status(401).json({ error: "Token invalide" });
    }

    try {
      const { purgeOldDiagnosticPhotos, RETENTION_DAYS } = require("./photoRetention.cjs");
      const { deleted } = await purgeOldDiagnosticPhotos();
      return res.json({
        deleted,
        message: deleted
          ? `${deleted} photo(s) supprimée(s) avec succès`
          : `Aucune photo à supprimer (toutes < ${RETENTION_DAYS} jours)`,
      });
    } catch (e) {
      return res.status(500).json({ error: e.message });
    }
  }

  // ── Diagnostic ANONYME (sans compte) — parcours « valeur d'abord » ──────────
  // Un visiteur non connecté fait UN diagnostic gratuit, voit son score + un
  // aperçu, puis s'inscrit pour débloquer l'analyse complète. Pas de JWT requis,
  // mais plafonné (1/appareil, 2/jour/IP). Voir bas de fichier.
  if (req.body?.anon === true) return handleAnonymousDiagnostic(req, res);

  // ── Rattachement d'un diagnostic anonyme au compte fraîchement créé ─────────
  if (req.body?.action === "claim-anon") return handleClaimAnon(req, res);

  // ── Route principale : diagnostic photo ────────────────────────────────────

  // ✅ AUTH + PREMIUM CHECK — obligatoire avant tout appel Groq/Cloudinary
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Token manquant — authentification requise" });
  }

  let clerkUserId;
  let clerkUser;
  try {
    clerkUserId = await verifiedUserId(req);
    if (!clerkUserId) throw new Error("Jeton invalide");
    clerkUser = await clerk.users.getUser(clerkUserId);
  } catch {
    return res.status(401).json({ error: "Token invalide" });
  }

  // Vérification Premium (isSubscribed) ou Admin
  const userEmail    = clerkUser.emailAddresses?.[0]?.emailAddress || "";
  const isAdmin      = ADMIN_EMAILS.includes(userEmail) || clerkUser.publicMetadata?.role === "admin";
  const isPremium    = clerkUser.publicMetadata?.isSubscribed === true ||
                       clerkUser.publicMetadata?.subscriptionStatus === "active" ||
                       clerkUser.publicMetadata?.subscriptionStatus === "trialing";

  // Essai gratuit 7 jours à partir de la création du compte (règle unique api/premium.cjs) : un nouvel
  // inscrit fait son 1er diagnostic sans recevoir « réservé aux membres Premium »
  const isTrial    = require("./premium.cjs").essaiActif(clerkUser.createdAt);

  // Premium offert (famille, bêta…) encore valide — règle commune api/premium.cjs
  const isGuest = !isAdmin && !isPremium && await isGuestUser(clerkUserId, clerkUser.publicMetadata);

  if (!isAdmin && !isPremium && !isGuest && !isTrial) {
    return res.status(403).json({ error: aTraduire("Fonctionnalité réservée aux membres Premium") });
  }

  const { imageBase64, mimeType = "image/jpeg", profile = {}, weather = {}, score = 0, camera = false } = req.body;
  if (!imageBase64) return res.status(400).json({ error: "Image manquante" });
  const langue = langueDe(req.body.langue);

  // 3 diagnostics par jour et par compte (table rate_limits : une ligne par diagnostic demandé)
  try {
    const debutJour = new Date(); debutJour.setUTCHours(0, 0, 0, 0);
    const { count } = await sb().from("rate_limits").select("id", { count: "exact", head: true })
      .eq("user_id", clerkUserId).eq("endpoint", "diag").gte("window_start", debutJour.toISOString());
    if (!isAdmin && (count || 0) >= 3) {
      return res.status(429).json({ error: aTraduire("Limite atteinte : 3 diagnostics par jour au maximum. Reviens demain !") });
    }
    await sb().from("rate_limits").insert({ user_id: clerkUserId, endpoint: "diag", count: 1, window_start: new Date().toISOString() });
  } catch (e) {
    console.warn("[MG360] rate_limit check failed (non bloquant):", e.message);
  }

  try {
    const { imageUrl, publicId } = await deposerPhoto(imageBase64, mimeType, "mg360");

    // Consignes selon le gazon et la saison (base de connaissances)
    // (types du profil → types de la base : « Gazon chaud » suit les règles du bermuda, « Sec » celles du rustique)
    const types     = [profile?.pelouse, ...(Array.isArray(profile?.gazons) ? profile.gazons : [])].map(g => TYPES_BASE[g] || g);
    const isSynth   = profile?.isSynthetique || types.includes("synthetique");
    const isBermuda = types.includes("bermuda");
    const isOmbre   = types.includes("ombre");
    const isRustiq  = types.includes("rustique");
    const isSport   = types.includes("sport");
    const isNaturel = profile?.objectif === "naturel";
    const antiMousse = permisDansLePays("antimousse", profile); // produit autorisé aux particuliers dans le pays du jardin

    const typeGazon  = profile?.gazons?.join("+") || profile?.pelouse || "universel";
    const moisActuel = new Date().getMonth() + 1;

    const reglesProfil = [
      isSynth   ? "GAZON SYNTHÉTIQUE : solutions uniquement mécaniques (nettoyage, brossage, granulats). Ne jamais recommander tonte, engrais, arrosage, désherbant, scarification, aération, semences." : null,
      isBermuda && [11,12,1,2,3].includes(moisActuel) ? "BERMUDA DORMANT (hiver) : brun normal, aucune intervention. Ne pas recommander de traitement." : null,
      isOmbre   ? "GAZON OMBRE : hauteur tonte minimum 6-8cm. Pas de scarification. Surveiller oïdium et mousse." : null,
      isRustiq  ? "GAZON RUSTIQUE : tonte haute 7-10cm minimum. Pas de désherbant (trèfle protégé). Engrais organique uniquement." : null,
      isSport   ? "GAZON SPORT : sensible helminthosporiose par chaleur. Hauteur tonte 3-4cm, jamais <2.5cm. Besoin eau élevé." : null,
      isNaturel ? "OBJECTIF NATUREL : recommander uniquement produits bio (engrais organique, désherbage manuel). Pas de chimique." : null,
      isNaturel && antiMousse ? "Contre la mousse, le sulfate de fer convient à l'objectif naturel." : null,
      antiMousse ? null : "MOUSSE : aucun produit anti-mousse ; scarifier, aérer, laisser entrer la lumière, corriger un sol acide.",
      profile?.sol === "calcaire" ? "SOL CALCAIRE : risque chlorose (carence fer/manganèse). Pas d'engrais acide. Signaler si jaunissement." : null,
      profile?.sol === "argileux" ? "SOL ARGILEUX : risque compaction et anaérobie. Priorité aération si sol dur." : null,
    ].filter(Boolean).join(" | ");

    const profileCtx = [
      `Type: ${typeGazon}`,
      profile?.sol ? `Sol: ${profile.sol}` : null,
      profile?.surface ? `Surface: ${profile.surface}m²` : null,
      profile?.exposition ? `Exposition: ${profile.exposition}` : null,
      profile?.objectif ? `Objectif: ${profile.objectif}` : null,
    ].filter(Boolean).join(", ");

    // Pas de score dans un pays que l'app ne couvre pas
    const scoreCtx = score === null ? "" : ` Score actuel: ${score}/100.`;
    const weatherCtx = weather.temp_max
      ? `Temp: ${Math.round(weather.temp_max)}°C/${Math.round(weather.temp_min||0)}°C, Pluie: ${weather.precip||0}mm, Humidité: ${weather.humidity||0}%`
      : "Météo indisponible";

    const consignesPhoto = camera ? `${CONSIGNE_CONFIANCE}\n${CONSIGNE_CAMERA}` : CONSIGNE_CONFIANCE;
    const consignes = isSynth
      ? `Tu es un expert gazon synthétique pour Mongazon360.
Analyse cette photo de gazon synthétique.
RÈGLE ABSOLUE: ne jamais recommander tonte, engrais, arrosage, scarification, aération ou désherbant.
Profil: ${profileCtx}. ${weatherCtx}.${scoreCtx}

Réponds UNIQUEMENT avec ce JSON valide (sans balises markdown) :
{
  "etat_general": "excellent|bon|moyen|mauvais|critique",
  "score_visuel": <0-100>,
  "emoji": "😊|😐|😟|😰|💀",
  "resume": "2 phrases maximum sur l'état du synthétique",
  "problemes": [{"id":"slug","nom":"Nom","description":"Description","severite":"faible|moyenne|elevee|critique","impact_score":<-30 à 0>,"solution":"Action mécanique uniquement"}],
  "points_positifs": ["Point 1"],
  "actions_urgentes": ["Action entretien synthétique uniquement"],
  "actions_prochaines": ["Action entretien synthétique uniquement"],
  ${CHAMPS_CONFIANCE}
}
Problèmes synthétique à détecter : granulats tassés, drainage obstrué, décoloration UV, saleté, moisissures, dégradation fibres.
${consignesPhoto}`
      : `Expert agronome gazon pour Mongazon360. Analyse cette photo et fournis un diagnostic.
Contexte: ${profileCtx}. ${weatherCtx}.${scoreCtx}
${reglesProfil ? `RÈGLES KB OBLIGATOIRES: ${reglesProfil}` : ""}
${reglesSaison(moisActuel)}
BARÈME score_visuel (échelle EXIGEANTE, à respecter strictement) : 90-100 exceptionnel (green de golf, aucun défaut visible, TRÈS RARE) · 75-89 excellent (dense et homogène, défauts mineurs seulement) · 60-74 bon (sain avec imperfections visibles = un BEAU GAZON ORDINAIRE bien entretenu) · 45-59 moyen (zones clairsemées, jaunissements, stress marqué) · 30-44 mauvais (zones mortes, maladie, mauvaises herbes) · 0-29 critique (très dégradé ou quasi inexistant).
CALIBRAGE OBLIGATOIRE : (1) note ≥80 = RARE ; un beau gazon vert et dense "normal" est 60-74, PAS 90. (2) Ne pénalise QUE les défauts clairement VISIBLES sur la photo — n'invente jamais un défaut supposé. (3) La météo (chaleur, sécheresse, pluie) n'est PAS un défaut du gazon. (4) Exigeant mais juste : ni trop sévère ni trop généreux.
Réponds UNIQUEMENT en JSON valide (sans markdown, sans texte autour), 3 problèmes MAXIMUM, descriptions courtes :
{"etat_general":"excellent|bon|moyen|mauvais|critique","score_visuel":<0-100>,"emoji":"😊|😐|😟|😰|💀","resume":"2 phrases max adaptées au type et objectif","problemes":[{"id":"slug","nom":"Nom","description":"courte","severite":"faible|moyenne|elevee|critique","impact_score":<-30 à 0>,"solution":"action concrète adaptée au profil (bio si objectif naturel)"}],"points_positifs":["..."],"actions_urgentes":["..."],"actions_prochaines":["..."],${CHAMPS_CONFIANCE}}
Problèmes à détecter selon le type : Universel/Sport/Ornement = oïdium, helminthosporiose, fusariose, anthracnose, mousse, mauvaises herbes, zones mortes, manque eau, brûlures azote, sol compacté, tallage excessif, tonte incorrecte · Ombre = oïdium (prioritaire), mousse, tallage faible · Rustique = espèces indésirables, zones sèches · Bermuda = dormance vs maladie, pythium en été.
${consignesPhoto}`;

    const analysis = await analyserPhoto({ imageUrl, consignes, langue, titre: "Diagnostic photo" });
    if (camera && analysis.photo_exploitable) {
      if (analysis.confiance === "elevee") analysis.confiance = "moyenne";
      analysis.observations.unshift(VUE_CAMERA);
    }

    // Enregistrement, photo exploitable seulement ; un échec n'empêche pas d'afficher le résultat
    if (analysis.photo_exploitable) {
      try {
        await sb().from("diagnostics").insert({
          user_id:        clerkUserId,
          image_url:      imageUrl,
          public_id:      publicId,
          etat_general:   analysis.etat_general || null,
          score_visuel:   analysis.score_visuel || null,
          resume:         analysis.resume || null,
          problemes:      analysis.problemes || [],
          points_positifs: analysis.points_positifs || [],
          actions_urgentes: analysis.actions_urgentes || [],
          confiance:      analysis.confiance,
          observations:   analysis.observations,
        });
      } catch (e) {
        console.error("Supabase save diagnostic:", e.message);
      }
    }

    res.json({ success: true, imageUrl, publicId, analysis, date: new Date().toISOString() });

  } catch (e) {
    if (!e.affichable) await alerter("Diagnostic photo en échec", e);
    res.status(500).json({ error: e.affichable ? e.message : INDISPONIBLE });
  }
};

// ════════════════════════════════════════════════════════════════════════════
// DIAGNOSTIC ANONYME (sans inscription) — « valeur d'abord »
// Un visiteur fait 1 diagnostic sans compte, voit son score + un aperçu, puis
// s'inscrit pour débloquer l'analyse complète (rattachée au compte via claim).
// Anti-abus : 1 / appareil (anonId) + 2 / jour / IP. Stockage service_role.
// ════════════════════════════════════════════════════════════════════════════
// Consignes de saison et de conformité ajoutées aux deux analyses (avec et sans profil)
function reglesSaison(mois) {
  const hiver = [11, 12, 1, 2].includes(mois)
    ? "HIVER (novembre-février) : un gazon qui pousse peu, plus terne ou plus clair est NORMAL (repos hivernal), ne le pénalise pas. " +
      "Problèmes d'hiver à rechercher en plus : mousse, moisissure des neiges ou fusariose (plaques rondes beige-rosé, duvet blanc après la neige), " +
      "taupinières (monticules de terre), eau stagnante ou sol détrempé (drainage), feuilles mortes qui étouffent le gazon, traces brunes de pas sur gazon gelé. " +
      "Solutions d'hiver : ramasser les feuilles, étaler les taupinières au râteau, ne pas marcher sur le gazon gelé ou détrempé, noter les zones à aérer au printemps ; pas d'engrais azoté en hiver.\n"
    : "";
  return hiver + "CONFORMITÉ : ne recommande jamais de fongicide ni de désherbant chimique : solutions mécaniques, préventives ou produits de biocontrôle.";
}

// Analyse générique (sans profil — le visiteur anonyme n'en a pas encore).
const consignesVisiteur = (weather, score) => `Expert agronome gazon pour Mongazon360. Analyse cette photo et fournis un diagnostic.
${weather?.temp_max ? `Temp: ${Math.round(weather.temp_max)}°C, Pluie: ${weather.precip || 0}mm` : "Météo indisponible"}. Score de référence: ${score}/100.
${reglesSaison(new Date().getMonth() + 1)}
BARÈME score_visuel (échelle EXIGEANTE) : 90-100 exceptionnel (green de golf, aucun défaut, TRÈS RARE) · 75-89 excellent (dense, homogène, défauts mineurs) · 60-74 bon (sain avec imperfections = un beau gazon ordinaire bien entretenu) · 45-59 moyen (zones clairsemées, jaunissements, stress) · 30-44 mauvais (zones mortes, maladie, herbes) · 0-29 critique.
CALIBRAGE : (1) note ≥80 = RARE ; un beau gazon normal est 60-74, pas 90. (2) Ne pénalise QUE les défauts clairement visibles, n'invente rien. (3) La météo n'est PAS un défaut du gazon. (4) Exigeant mais juste.
Réponds UNIQUEMENT en JSON valide (sans markdown), 3 problèmes MAXIMUM, descriptions courtes :
{"etat_general":"excellent|bon|moyen|mauvais|critique","score_visuel":<0-100>,"emoji":"😊|😐|😟|😰|💀","resume":"2 phrases max","problemes":[{"id":"slug","nom":"Nom","description":"courte","severite":"faible|moyenne|elevee|critique","impact_score":<-30 à 0>,"solution":"action concrète"}],"points_positifs":["..."],"actions_urgentes":["..."],"actions_prochaines":["..."],${CHAMPS_CONFIANCE}}
${CONSIGNE_CONFIANCE}`;

async function handleAnonymousDiagnostic(req, res) {
  const { imageBase64, mimeType = "image/jpeg", weather = {}, score = 0, anonId } = req.body;
  if (!imageBase64) return res.status(400).json({ error: "Image manquante" });
  if (!anonId || String(anonId).length < 8) return res.status(400).json({ error: "Session invalide" });

  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
  const startOfDay = new Date(); startOfDay.setUTCHours(0, 0, 0, 0);

  // Anti-abus (table rate_limits) : 1 diagnostic par appareil, 2 par jour et par réseau ; au-delà, l'app invite à créer un compte
  try {
    const { count: parAppareil } = await sb().from("rate_limits").select("id", { count: "exact", head: true })
      .eq("user_id", anonId).eq("endpoint", "anon_device");
    if ((parAppareil || 0) >= 1) return res.status(429).json({ error: "trial_used" });
    const { count: parReseau } = await sb().from("rate_limits").select("id", { count: "exact", head: true })
      .eq("user_id", ip).eq("endpoint", "anon_ip").gte("window_start", startOfDay.toISOString());
    if ((parReseau || 0) >= 2) return res.status(429).json({ error: "ip_limit" });
  } catch (e) {
    console.warn("[MG360] anon rate_limit check (non bloquant):", e.message);
  }

  try {
    const { imageUrl, publicId } = await deposerPhoto(imageBase64, mimeType, "mg360,anon");
    const analysis = await analyserPhoto({ imageUrl, consignes: consignesVisiteur(weather, score), langue: langueDe(req.body.langue), titre: "Diagnostic photo sans compte" });
    const date = new Date().toISOString();
    try {
      // Le diagnostic gratuit de l'appareil n'est consommé que par un diagnostic rendu ; une photo à reprendre
      // ne compte que dans la limite par réseau (2 par jour).
      await sb().from("rate_limits").insert([
        { user_id: ip, endpoint: "anon_ip", count: 1, window_start: date },
        ...(analysis.photo_exploitable ? [{ user_id: anonId, endpoint: "anon_device", count: 1, window_start: date }] : []),
      ]);
      if (analysis.photo_exploitable) {
        await sb().from("diagnostics_anon").insert({
          anon_id: anonId, image_url: imageUrl, public_id: publicId,
          etat_general: analysis.etat_general || null, score_visuel: analysis.score_visuel || null,
          resume: analysis.resume || null, problemes: analysis.problemes || [],
          points_positifs: analysis.points_positifs || [], actions_urgentes: analysis.actions_urgentes || [],
          actions_prochaines: analysis.actions_prochaines || [],
          confiance: analysis.confiance, observations: analysis.observations,
        });
      }
    } catch (e) { console.error("[MG360] anon save:", e.message); }
    return res.json({ success: true, imageUrl, analysis, date });
  } catch (e) {
    if (!e.affichable) await alerter("Diagnostic photo sans compte en échec", e);
    return res.status(500).json({ error: e.affichable ? e.message : INDISPONIBLE });
  }
}

// Rattache le dernier diagnostic anonyme au compte fraîchement créé (Clerk requis).
async function handleClaimAnon(req, res) {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) return res.status(401).json({ error: "Token manquant" });
  let uid;
  try {
    uid = await verifiedUserId(req);
    if (!uid) throw new Error("Jeton invalide");
    await clerk.users.getUser(uid);
  } catch { return res.status(401).json({ error: "Token invalide" }); }

  const anonId = req.body?.anonId;
  if (!anonId) return res.status(400).json({ error: "anonId manquant" });

  try {
    const supabase = sb();
    const { data: rows } = await supabase.from("diagnostics_anon")
      .select("*").eq("anon_id", anonId).order("created_at", { ascending: false }).limit(1);
    const row = rows && rows[0];
    if (!row) return res.json({ success: true, claimed: false });

    await supabase.from("diagnostics").insert({
      user_id: uid, image_url: row.image_url, public_id: row.public_id,
      etat_general: row.etat_general, score_visuel: row.score_visuel, resume: row.resume,
      problemes: row.problemes || [], points_positifs: row.points_positifs || [],
      actions_urgentes: row.actions_urgentes || [],
      confiance: row.confiance, observations: row.observations || [],
    });
    await supabase.from("diagnostics_anon").delete().eq("anon_id", anonId);
    return res.json({ success: true, claimed: true });
  } catch (e) {
    console.error("[MG360] claim-anon:", e.message);
    return res.status(500).json({ error: e.message });
  }
}
