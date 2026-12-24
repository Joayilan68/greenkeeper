// api/analyze-lawn.js
// Upload image sur Cloudinary puis analyse avec Groq Llama Vision
// Gère aussi la purge manuelle des anciennes photos (action=purge, admin) — purge auto : cron send.js

const crypto = require("crypto");
const { createClerkClient } = require("@clerk/backend");
const { verifiedUserId, ADMIN_EMAILS } = require("./auth.cjs");
const { isGuestUser } = require("./premium.cjs");
const { permisDansLePays } = require("./notificationEngine.cjs");

const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });

// Niveau de confiance, éléments observés et photo inexploitable : demandés aux trois analyses (gazon, synthétique, sans compte)
const CONSEIL_PHOTO = "Reprends la photo en plein jour, sans ombre portée, à 50 cm - 1 m du sol, la zone concernée au centre et bien nette.";
const CHAMPS_CONFIANCE = `"confiance":"elevee|moyenne|faible","observations":["..."],"photo_exploitable":true,"conseil_photo":""`;
const CONSIGNE_CONFIANCE = `CONFIANCE : "confiance" = "elevee" si la photo est nette et les signes caractéristiques bien visibles, "moyenne" s'il reste un doute entre deux causes ou qu'un détail est peu visible, "faible" si la photo est floue, sombre, lointaine ou les signes peu caractéristiques. "observations" : 2 à 4 éléments réellement visibles sur la photo qui fondent ton diagnostic (couleur, densité, taches et leur taille, mousse, feuilles, terre nue…).
Si la photo ne permet pas de diagnostiquer (pas de gazon, trop floue, trop sombre, trop lointaine, zone trop petite) : "photo_exploitable": false, explique pourquoi dans resume et, dans "conseil_photo", comment la reprendre en une phrase (en plein jour sans ombre portée, à 50 cm - 1 m du sol, zone concernée au centre, photo nette). Sinon "photo_exploitable": true ; "conseil_photo" seulement si la confiance est faible.`;

// Photo d'une caméra connectée (« Mes équipements ») : vue d'ensemble, jugée sur ce qui se voit de loin
const CONSIGNE_CAMERA = `PHOTO D'UNE CAMÉRA FIXE, vue d'ensemble prise de loin : la distance seule ne la rend pas inexploitable, il suffit que la pelouse se voie nettement et en couleurs. Juge seulement ce qui se voit de loin (couleur, homogénéité, zones jaunes, nues ou clairsemées, feuilles, neige, eau qui stagne), sans nommer de maladie, de carence ni de ravageur : pour une zone qui pose question, la solution commence par une photo de près. "confiance" : "moyenne" au plus.`;
const { observation: VUE_CAMERA } = require("../src/lib/cameras.json");

// Confiance et observations normalisées ; photo inexploitable → aucun score (ni affiché, ni enregistré, ni comparé)
function normaliserAnalyse(a) {
  const confiance = String(a.confiance || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const conseil   = typeof a.conseil_photo === "string" ? a.conseil_photo.trim() : "";
  const analyse = {
    ...a,
    confiance:         ["elevee", "moyenne", "faible"].includes(confiance) ? confiance : "moyenne",
    observations:      (Array.isArray(a.observations) ? a.observations : []).filter(o => typeof o === "string" && o.trim()).slice(0, 4),
    // un score nul sans aucun problème relevé = photo sans gazon, même si le modèle ne l'a pas signalée
    photo_exploitable: a.photo_exploitable !== false && !(Number(a.score_visuel) === 0 && !(a.problemes || []).length),
    conseil_photo:     conseil,
  };
  if (analyse.photo_exploitable) return analyse;
  return { ...analyse, etat_general: null, score_visuel: null, emoji: "📷", problemes: [], points_positifs: [],
    actions_urgentes: [], actions_prochaines: [], observations: [], conseil_photo: conseil || CONSEIL_PHOTO };
}

// Réponse du modèle sans JSON exploitable : le diagnostic est à relancer, sans score inventé
const ANALYSE_ILLISIBLE = { photo_exploitable: false, resume: "Bob n'a pas réussi à analyser cette photo." };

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
    return res.status(403).json({ error: "Fonctionnalité réservée aux membres Premium" });
  }

  // ✅ RATE LIMITING — max 3 diagnostics par jour par user
  // Table rate_limits réelle : { user_id, endpoint, count, window_start }.
  // On compte les lignes de la journée (une ligne = un diagnostic) puis on insère.
  try {
    const { createClient } = require("@supabase/supabase-js");
    const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY);
    const startOfDay = new Date(); startOfDay.setUTCHours(0, 0, 0, 0);

    const { count } = await supabase
      .from("rate_limits")
      .select("id", { count: "exact", head: true })
      .eq("user_id", clerkUserId)
      .eq("endpoint", "diag")
      .gte("window_start", startOfDay.toISOString());

    if (!isAdmin && (count || 0) >= 3) {
      return res.status(429).json({ error: "Limite atteinte — 3 diagnostics maximum par jour. Revenez demain !" });
    }

    await supabase.from("rate_limits").insert({
      user_id: clerkUserId, endpoint: "diag", count: 1, window_start: new Date().toISOString(),
    });
  } catch (e) {
    console.warn("[MG360] rate_limit check failed (non bloquant):", e.message);
    // Non bloquant — on continue si la table rate_limits est indisponible
  }

  try {
    const { imageBase64, mimeType = "image/jpeg", profile = {}, weather = {}, score = 0, camera = false } = req.body;
    if (!imageBase64) throw new Error("Image manquante");

    // ── 1. UPLOAD CLOUDINARY ──────────────────────────────────────────────
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey    = process.env.CLOUDINARY_API_KEY;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    const timestamp = Math.floor(Date.now() / 1000);
    const folder    = "mg360-diagnostics";
    const uploadDate = new Date().toISOString().split("T")[0];
    const tags       = `mg360,diag-${uploadDate}`;

    const signString = `folder=${folder}&tags=${tags}&timestamp=${timestamp}${apiSecret}`;
    const signature  = crypto.createHash("sha1").update(signString).digest("hex");

    const formData = new URLSearchParams();
    formData.append("file",      `data:${mimeType};base64,${imageBase64}`);
    formData.append("api_key",   apiKey);
    formData.append("timestamp", timestamp);
    formData.append("signature", signature);
    formData.append("folder",    folder);
    formData.append("tags",      tags);

    const uploadRes  = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
      method: "POST", body: formData
    });
    const uploadData = await uploadRes.json();
    if (uploadData.error) throw new Error("Cloudinary: " + uploadData.error.message);

    const imageUrl = uploadData.secure_url;
    const publicId = uploadData.public_id;

    // Version RÉDUITE de l'image, uniquement pour l'appel Groq : moins de pixels
    // = moins de tokens "vision" = on reste plus facilement sous la limite Groq
    // (8000 tokens/min) → beaucoup moins de 429. N'affecte NI le stockage NI
    // l'affichage : l'image pleine résolution (imageUrl) reste intacte pour
    // l'historique et le partage. c_limit ne réduit que si l'image est plus grande.
    const groqImageUrl = imageUrl.replace(
      "/image/upload/",
      "/image/upload/w_768,c_limit,q_auto/"
    );

    // ── 2. ANALYSE GROQ VISION ────────────────────────────────────────────
    const isSynth   = profile?.isSynthetique || profile?.pelouse === "synthetique" ||
      (Array.isArray(profile?.gazons) && profile.gazons.includes("synthetique"));
    const isBermuda = profile?.pelouse === "bermuda" ||
      (Array.isArray(profile?.gazons) && profile.gazons.includes("bermuda"));
    const isOmbre   = profile?.pelouse === "ombre" ||
      (Array.isArray(profile?.gazons) && profile.gazons.includes("ombre"));
    const isRustiq  = profile?.pelouse === "rustique" ||
      (Array.isArray(profile?.gazons) && profile.gazons.includes("rustique"));
    const isSport   = profile?.pelouse === "sport" ||
      (Array.isArray(profile?.gazons) && profile.gazons.includes("sport"));
    const isNaturel = profile?.objectif === "naturel";
    const antiMousse = permisDansLePays("antimousse", profile); // produit autorisé aux particuliers dans le pays du jardin

    const typeGazon  = profile?.gazons?.join("+") || profile?.pelouse || "universel";
    const moisActuel = new Date().getMonth() + 1;

    // Règles KB v3 injectées selon le profil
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
    const prompt = isSynth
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

    const groqBody = JSON.stringify({
      model:       require("./aiModels.cjs").VISION_MODEL, // qwen3.8 depuis le 14/09 (qwen3.6 décommissionné) — multimodal, params reasoning/JSON
      max_tokens:  1000,                  // réduit de 1500 → moins de tokens de sortie (marge palier gratuit Groq)
      temperature: 0.2,
      // qwen est un modèle "thinking" : sans ces réglages, il enrobe sa réponse
      // de raisonnement et le JSON.parse échoue (→ fallback "Analyse incomplète").
      reasoning_effort: "none",                  // désactive le raisonnement (qwen3)
      reasoning_format: "hidden",                // requis avec le JSON mode
      response_format:  { type: "json_object" }, // force une sortie JSON valide
      messages: [{
        role: "user",
        content: [
          { type: "image_url", image_url: { url: groqImageUrl } },
          { type: "text", text: prompt }
        ]
      }]
    });

    const callGroq = () => fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type":  "application/json",
        "Authorization": `Bearer ${process.env.GROQ_API_KEY}`
      },
      body: groqBody
    });

    // ── Appel Groq avec ré-essais sur rate limit (429) ───────────────────
    // Le palier Groq plafonne à 8000 tokens/minute (partagé entre TOUS les
    // utilisateurs). Une analyse rapprochée d'une autre → 429 « try again in Xs ».
    // On respecte le délai indiqué et on réessaie jusqu'à 3 fois, silencieusement,
    // en restant sous la maxDuration (30s) de la fonction. L'utilisateur ne voit
    // le message d'attente que si les 3 tentatives échouent.
    async function callGroqWithRetry(maxAttempts = 3) {
      let res, raw;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        res = await callGroq();
        raw = await res.text();
        if (res.status !== 429) return { res, raw };
        if (attempt === maxAttempts) break;
        const m      = raw.match(/try again in ([\d.]+)s/i);
        const waitMs = Math.min(6000, Math.round((m ? parseFloat(m[1]) : 3) * 1000) + 400);
        console.warn(`[MG360] Groq 429 — tentative ${attempt}/${maxAttempts}, retry dans ${waitMs}ms`);
        await new Promise(r => setTimeout(r, waitMs));
      }
      return { res, raw };
    }
    let { res: groqRes, raw: groqRawText } = await callGroqWithRetry();

    // ── Gestion robuste de la réponse Groq ───────────────────────────────
    // Lire le texte brut AVANT de tenter JSON.parse
    // Évite "Unexpected token 'R'" quand Groq renvoie une erreur HTTP en texte
    let groqData;
    try {
      groqData = JSON.parse(groqRawText);
    } catch {
      // Groq a retourné du texte brut (erreur HTTP, rate limit, etc.)
      await require("./alerting.cjs").reportServerError("Diagnostic photo — réponse Groq illisible",
        new Error(groqRawText.slice(0, 300)), { "Statut HTTP": groqRes.status });
      const err = new Error("Bob est momentanément indisponible. Réessaie dans quelques secondes.");
      err.reported = true;
      throw err;
    }

    if (groqData.error) {
      // On journalise le détail complet côté serveur, mais on ne montre JAMAIS
      // le texte brut de Groq à l'utilisateur (fuite d'infos internes / facturation).
      const isRate = groqRes.status === 429 ||
                     groqData.error.code === "rate_limit_exceeded" ||
                     /rate.?limit/i.test(groqData.error.message || "");
      await require("./alerting.cjs").reportServerError(isRate ? "Diagnostic photo — limite Groq atteinte" : "Diagnostic photo — erreur Groq",
        new Error(groqData.error.message || JSON.stringify(groqData.error)),
        { "Statut HTTP": groqRes.status, "Code": groqData.error.code || "—" });
      const err = new Error(isRate
        ? "Nos serveurs d'analyse sont très sollicités en ce moment 😅 Patiente quelques secondes et relance — ce n'est pas lié à toi."
        : "Bob est momentanément indisponible. Réessaie dans quelques secondes.");
      err.reported = true;
      throw err;
    }

    const rawText = groqData.choices?.[0]?.message?.content || "";

    // Extraire le JSON de la réponse en nettoyant les balises markdown éventuelles
    let analysis;
    try {
      const cleaned = rawText
        .replace(/```json\s*/gi, "")
        .replace(/```\s*/g, "")
        .trim();
      // Trouver le premier { et le dernier } pour isoler le JSON
      const start = cleaned.indexOf("{");
      const end   = cleaned.lastIndexOf("}");
      if (start === -1 || end === -1) throw new Error("Pas de JSON trouvé");
      analysis = normaliserAnalyse(JSON.parse(cleaned.slice(start, end + 1)));
    } catch (e) {
      await require("./alerting.cjs").reportServerError("Diagnostic photo — analyse illisible", e, { "Réponse": rawText.slice(0, 300) });
      analysis = normaliserAnalyse(ANALYSE_ILLISIBLE);
    }
    if (camera && analysis.photo_exploitable) {
      if (analysis.confiance === "elevee") analysis.confiance = "moyenne";
      analysis.observations.unshift(VUE_CAMERA);
    }

    // ── 3. SAUVEGARDE SUPABASE (photo exploitable uniquement) ─────────────
    if (analysis.photo_exploitable) {
      try {
        const { createClient } = require("@supabase/supabase-js");
        const supabase = createClient(
          process.env.SUPABASE_URL,
          process.env.SUPABASE_SERVICE_KEY
        );
        await supabase.from("diagnostics").insert({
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
        // Non bloquant — on renvoie quand même le résultat au client
      }
    }

    res.json({ success: true, imageUrl, publicId, analysis, date: new Date().toISOString() });

  } catch (e) {
    if (!e.reported) await require("./alerting.cjs").reportServerError("Diagnostic photo en échec", e);
    res.status(500).json({ error: e.message });
  }
};

// ════════════════════════════════════════════════════════════════════════════
// DIAGNOSTIC ANONYME (sans inscription) — « valeur d'abord »
// Un visiteur fait 1 diagnostic sans compte, voit son score + un aperçu, puis
// s'inscrit pour débloquer l'analyse complète (rattachée au compte via claim).
// Anti-abus : 1 / appareil (anonId) + 2 / jour / IP. Stockage service_role.
// ════════════════════════════════════════════════════════════════════════════
const SB_URL_A = process.env.SUPABASE_URL;
const SB_KEY_A = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;

function sbClientAnon() {
  const { createClient } = require("@supabase/supabase-js");
  return createClient(SB_URL_A, SB_KEY_A);
}

async function uploadToCloudinaryAnon(imageBase64, mimeType) {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey    = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  const timestamp = Math.floor(Date.now() / 1000);
  const folder    = "mg360-diagnostics";
  const uploadDate = new Date().toISOString().split("T")[0];
  const tags       = `mg360,anon,diag-${uploadDate}`;
  const signString = `folder=${folder}&tags=${tags}&timestamp=${timestamp}${apiSecret}`;
  const signature  = crypto.createHash("sha1").update(signString).digest("hex");
  const formData = new URLSearchParams();
  formData.append("file", `data:${mimeType};base64,${imageBase64}`);
  formData.append("api_key", apiKey);
  formData.append("timestamp", timestamp);
  formData.append("signature", signature);
  formData.append("folder", folder);
  formData.append("tags", tags);
  const r = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, { method: "POST", body: formData });
  const d = await r.json();
  if (d.error) throw new Error("Cloudinary: " + d.error.message);
  return { imageUrl: d.secure_url, publicId: d.public_id };
}

async function groqChatWithRetryAnon(groqBody, maxAttempts = 3) {
  const call = () => fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${process.env.GROQ_API_KEY}` },
    body: groqBody,
  });
  let res, raw;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    res = await call();
    raw = await res.text();
    if (res.status !== 429) return { res, raw };
    if (attempt === maxAttempts) break;
    const m = raw.match(/try again in ([\d.]+)s/i);
    const waitMs = Math.min(6000, Math.round((m ? parseFloat(m[1]) : 3) * 1000) + 400);
    await new Promise(r => setTimeout(r, waitMs));
  }
  return { res, raw };
}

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
async function runAnonDiagnostic({ imageBase64, mimeType = "image/jpeg", weather = {}, score = 0 }) {
  const { imageUrl, publicId } = await uploadToCloudinaryAnon(imageBase64, mimeType);
  const groqImageUrl = imageUrl.replace("/image/upload/", "/image/upload/w_768,c_limit,q_auto/");
  const weatherCtx = weather && weather.temp_max
    ? `Temp: ${Math.round(weather.temp_max)}°C, Pluie: ${weather.precip || 0}mm`
    : "Météo indisponible";
  const prompt = `Expert agronome gazon pour Mongazon360. Analyse cette photo et fournis un diagnostic.
${weatherCtx}. Score de référence: ${score}/100.
${reglesSaison(new Date().getMonth() + 1)}
BARÈME score_visuel (échelle EXIGEANTE) : 90-100 exceptionnel (green de golf, aucun défaut, TRÈS RARE) · 75-89 excellent (dense, homogène, défauts mineurs) · 60-74 bon (sain avec imperfections = un beau gazon ordinaire bien entretenu) · 45-59 moyen (zones clairsemées, jaunissements, stress) · 30-44 mauvais (zones mortes, maladie, herbes) · 0-29 critique.
CALIBRAGE : (1) note ≥80 = RARE ; un beau gazon normal est 60-74, pas 90. (2) Ne pénalise QUE les défauts clairement visibles, n'invente rien. (3) La météo n'est PAS un défaut du gazon. (4) Exigeant mais juste.
Réponds UNIQUEMENT en JSON valide (sans markdown), 3 problèmes MAXIMUM, descriptions courtes :
{"etat_general":"excellent|bon|moyen|mauvais|critique","score_visuel":<0-100>,"emoji":"😊|😐|😟|😰|💀","resume":"2 phrases max","problemes":[{"id":"slug","nom":"Nom","description":"courte","severite":"faible|moyenne|elevee|critique","impact_score":<-30 à 0>,"solution":"action concrète"}],"points_positifs":["..."],"actions_urgentes":["..."],"actions_prochaines":["..."],${CHAMPS_CONFIANCE}}
${CONSIGNE_CONFIANCE}`;
  const groqBody = JSON.stringify({
    model: require("./aiModels.cjs").VISION_MODEL,
    max_tokens: 1000,
    temperature: 0.2,
    reasoning_effort: "none",
    reasoning_format: "hidden",
    response_format: { type: "json_object" },
    messages: [{ role: "user", content: [
      { type: "image_url", image_url: { url: groqImageUrl } },
      { type: "text", text: prompt },
    ] }],
  });
  const { res: groqRes, raw: groqRaw } = await groqChatWithRetryAnon(groqBody);
  let groqData;
  try { groqData = JSON.parse(groqRaw); }
  catch { throw new Error("Bob est momentanément indisponible. Réessaie dans quelques secondes."); }
  if (groqData.error) {
    const isRate = groqRes.status === 429 || /rate.?limit/i.test(groqData.error.message || "");
    throw new Error(isRate
      ? "Nos serveurs d'analyse sont très sollicités 😅 Patiente quelques secondes et relance."
      : "Bob est momentanément indisponible. Réessaie dans quelques secondes.");
  }
  const rawText = groqData.choices?.[0]?.message?.content || "";
  let analysis;
  try {
    const cleaned = rawText.replace(/```json\s*/gi, "").replace(/```\s*/g, "").trim();
    const s = cleaned.indexOf("{"), e = cleaned.lastIndexOf("}");
    if (s === -1 || e === -1) throw new Error("no json");
    analysis = normaliserAnalyse(JSON.parse(cleaned.slice(s, e + 1)));
  } catch (err) {
    await require("./alerting.cjs").reportServerError("Diagnostic photo sans compte — analyse illisible", err, { "Réponse": rawText.slice(0, 300) });
    analysis = normaliserAnalyse(ANALYSE_ILLISIBLE);
  }
  return { imageUrl, publicId, analysis };
}

async function handleAnonymousDiagnostic(req, res) {
  const { imageBase64, mimeType = "image/jpeg", weather = {}, score = 0, anonId } = req.body || {};
  if (!imageBase64) return res.status(400).json({ error: "Image manquante" });
  if (!anonId || String(anonId).length < 8) return res.status(400).json({ error: "Session invalide" });

  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
  const startOfDay = new Date(); startOfDay.setUTCHours(0, 0, 0, 0);

  // ── Anti-abus : 1 diagnostic / appareil (anonId), 2 / jour / IP ──
  // Table rate_limits réelle : { user_id, endpoint, count, window_start }.
  try {
    const supabase = sbClientAnon();
    const dev = await supabase.from("rate_limits")
      .select("id", { count: "exact", head: true })
      .eq("user_id", anonId).eq("endpoint", "anon_device");
    if ((dev.count || 0) >= 1) {
      return res.status(429).json({ error: "trial_used", message: "Tu as déjà utilisé ton diagnostic gratuit 🌱 Crée ton compte pour continuer — 7 jours Premium offerts !" });
    }
    const ipc = await supabase.from("rate_limits")
      .select("id", { count: "exact", head: true })
      .eq("user_id", ip).eq("endpoint", "anon_ip")
      .gte("window_start", startOfDay.toISOString());
    if ((ipc.count || 0) >= 2) {
      return res.status(429).json({ error: "ip_limit", message: "Trop de diagnostics gratuits depuis ce réseau aujourd'hui. Crée ton compte pour continuer." });
    }
  } catch (e) {
    console.warn("[MG360] anon rate_limit check (non bloquant):", e.message);
  }

  try {
    const { imageUrl, publicId, analysis } = await runAnonDiagnostic({ imageBase64, mimeType, weather, score });
    try {
      const supabase = sbClientAnon();
      // Le diagnostic gratuit de l'appareil n'est consommé que par un diagnostic rendu ; une photo à reprendre
      // ne compte que dans la limite par réseau (2 par jour).
      const nowIso = new Date().toISOString();
      if (!analysis.photo_exploitable) {
        await supabase.from("rate_limits").insert({ user_id: ip, endpoint: "anon_ip", count: 1, window_start: nowIso });
        return res.json({ success: true, imageUrl, analysis, date: nowIso });
      }
      await supabase.from("rate_limits").insert([
        { user_id: anonId, endpoint: "anon_device", count: 1, window_start: nowIso },
        { user_id: ip,     endpoint: "anon_ip",     count: 1, window_start: nowIso },
      ]);
      await supabase.from("diagnostics_anon").insert({
        anon_id: anonId, image_url: imageUrl, public_id: publicId,
        etat_general: analysis.etat_general || null, score_visuel: analysis.score_visuel || null,
        resume: analysis.resume || null, problemes: analysis.problemes || [],
        points_positifs: analysis.points_positifs || [], actions_urgentes: analysis.actions_urgentes || [],
        actions_prochaines: analysis.actions_prochaines || [],
        confiance: analysis.confiance, observations: analysis.observations,
      });
    } catch (e) { console.error("[MG360] anon save:", e.message); }
    return res.json({ success: true, imageUrl, analysis, date: new Date().toISOString() });
  } catch (e) {
    await require("./alerting.cjs").reportServerError("Diagnostic photo sans compte en échec", e);
    return res.status(500).json({ error: e.message });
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
    const supabase = sbClientAnon();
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
