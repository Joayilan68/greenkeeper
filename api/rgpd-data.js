// api/rgpd-data.js
// ════════════════════════════════════════════════════════════════════════════
// MONGAZON360® — Conformité RGPD complète
// ════════════════════════════════════════════════════════════════════════════
//
// GET    /api/rgpd-data → Export complet des données (RGPD Art. 20 — Portabilité)
// DELETE /api/rgpd-data → Suppression cascade complète (RGPD Art. 17 — Effacement)
//
// CASCADE DE SUPPRESSION :
//   0. Abonnement Premium arrêté chez Stripe (api/contratPremium.cjs)
//   1. Photos Cloudinary (folder mg360-diagnostics/<user_id>)
//   2. Toutes les tables Supabase du compte (liste supabaseTables ci-dessous), et la liste d'attente « Trouver un pro »
//      inscrite avec l'email du compte sans être connecté (export compris)
//   3. Compte Clerk (DELETE /v1/users/{user_id})
//
// SÉCURITÉ : jeton Clerk (Bearer) à signature vérifiée — api/auth.cjs
// ════════════════════════════════════════════════════════════════════════════

const { createClient } = require("@supabase/supabase-js");
const crypto = require("crypto");
const { verifiedUserId } = require("./auth.cjs");
const { fermerAvantRetrait } = require("./equipements.cjs");
const { aTraduire } = require("./langue.cjs");

const SUPPRESSION_PARTIELLE = aTraduire("⚠️ Suppression partielle — voir le détail des erreurs");

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// ── Récupération email Clerk (affiché dans l'export) ────────────────────────
async function getClerkUserEmail(userId) {
  try {
    const res = await fetch(`https://api.clerk.com/v1/users/${userId}`, {
      headers: { "Authorization": `Bearer ${process.env.CLERK_SECRET_KEY}` },
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.email_addresses?.[0]?.email_address || null;
  } catch {
    return null;
  }
}

// ── Données rattachées à l'email du compte (gardé en minuscules) : liste d'attente « Trouver un pro », alerte « première tonte »,
// email du vendredi ──
const PAR_EMAIL = ["pros_attente", "alertes_tonte", "email_abonnes"];
const CHAMPS_PROS = "id, email, code_postal, departement, travaux, page, source, campagne, created_at, updated_at, email_envoye, prevenu_le";
const avecEmail = (email, requete) => (email ? requete(email.toLowerCase()) : Promise.resolve({ data: [] }));

// ── Suppression photos Cloudinary par folder utilisateur ─────────────────────
async function deleteCloudinaryFolder(userId) {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey    = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    return { deleted: 0, error: "Cloudinary credentials manquantes" };
  }

  try {
    const folder    = `mg360-diagnostics/${userId}`;
    const listAuth  = Buffer.from(`${apiKey}:${apiSecret}`).toString("base64");

    // Étape 1 : Lister toutes les ressources du folder utilisateur
    const listRes = await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/resources/image?prefix=${folder}&max_results=500`,
      { headers: { "Authorization": `Basic ${listAuth}` } }
    );

    if (!listRes.ok) {
      return { deleted: 0, error: `Cloudinary list failed: ${listRes.status}` };
    }

    const { resources } = await listRes.json();
    if (!resources || resources.length === 0) {
      return { deleted: 0, info: "Aucune photo à supprimer" };
    }

    // Étape 2 : Supprimer en batch (max 100 par appel selon Cloudinary)
    const publicIds  = resources.map(r => r.public_id);
    let deletedTotal = 0;

    for (let i = 0; i < publicIds.length; i += 100) {
      const batch         = publicIds.slice(i, i + 100);
      const batchTimestamp = Math.round(Date.now() / 1000);

      // Signature Cloudinary pour DELETE
      const paramsToSign = `public_ids[]=${batch.join("&public_ids[]=")}&timestamp=${batchTimestamp}`;
      const signature    = crypto
        .createHash("sha1")
        .update(paramsToSign + apiSecret)
        .digest("hex");

      const formData = new URLSearchParams();
      batch.forEach(id => formData.append("public_ids[]", id));
      formData.append("timestamp", batchTimestamp.toString());
      formData.append("api_key", apiKey);
      formData.append("signature", signature);

      const delRes = await fetch(
        `https://api.cloudinary.com/v1_1/${cloudName}/resources/image/upload`,
        {
          method:  "DELETE",
          headers: { "Authorization": `Basic ${listAuth}` },
          body:    formData,
        }
      );

      if (delRes.ok) {
        const result = await delRes.json();
        deletedTotal += Object.keys(result.deleted || {}).length;
      }
    }

    return { deleted: deletedTotal };
  } catch (e) {
    return { deleted: 0, error: e.message };
  }
}

// ── Suppression compte Clerk ─────────────────────────────────────────────────
async function deleteClerkAccount(userId) {
  try {
    const res = await fetch(`https://api.clerk.com/v1/users/${userId}`, {
      method:  "DELETE",
      headers: { "Authorization": `Bearer ${process.env.CLERK_SECRET_KEY}` },
    });
    if (!res.ok) {
      const err = await res.text();
      return { success: false, error: `Clerk ${res.status}: ${err}` };
    }
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// HANDLER PRINCIPAL
// ══════════════════════════════════════════════════════════════════════════════
module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();

  // ── Authentification Clerk ─────────────────────────────────────────────────
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Token manquant" });
  }

  const userId = await verifiedUserId(req);
  if (!userId) return res.status(401).json({ error: "Authentification échouée : jeton invalide" });

  // ══════════════════════════════════════════════════════════════════════════
  // GET — Export RGPD Article 20 (Portabilité)
  // ══════════════════════════════════════════════════════════════════════════
  if (req.method === "GET") {
    try {
      // Email du compte (affiché dans l'export)
      const email = await getClerkUserEmail(userId);

      // Récupérer toutes les données en parallèle
      const [
        profileRes,
        historyRes,
        greenRes,
        greenJournalRes,
        streakRes,
        diagsRes,
        remindersRes,
        consentsRes,
        accessRes,
        pushSubRes,
        parcoursRes,
        ligueRes,
        classementRes,
        dauRes,
        equipementsRes,
        codeRes,
        parrainageRes,
        prosCompteRes,
        prosEmailRes,
        demandesProRes,
        avisRes,
        alerteRes,
        vendrediRes,
      ] = await Promise.allSettled([
        supabase.from("profiles").select("*").eq("user_id", userId).maybeSingle(),
        supabase.from("histories").select("*").eq("user_id", userId).order("created_at", { ascending: false }),
        supabase.from("greenpoints").select("*").eq("user_id", userId).maybeSingle(),
        supabase.from("greenpoints_events").select("action, points, label, date_ms, source, cree_le").eq("user_id", userId).order("date_ms"),
        supabase.from("streaks").select("*").eq("user_id", userId).maybeSingle(),
        supabase.from("diagnostics").select("*").eq("user_id", userId).order("created_at", { ascending: false }),
        supabase.from("reminders").select("*").eq("user_id", userId).maybeSingle(),
        supabase.from("user_consents").select("*").eq("user_id", userId).maybeSingle(),
        supabase.from("user_access").select("*").eq("user_id", userId).maybeSingle(),
        supabase.from("push_subscriptions").select("*").eq("user_id", userId).maybeSingle(),
        supabase.from("parcours").select("*").eq("user_id", userId).order("created_at", { ascending: false }),
        supabase.from("ligue_hiver").select("saison, semaine, defi_le, quiz_le, quiz_reponses, quiz_bonnes").eq("user_id", userId).order("semaine"),
        supabase.from("classement").select("*").eq("user_id", userId).maybeSingle(),
        supabase.from("daily_active_users").select("*").eq("user_id", userId).order("day", { ascending: false }),
        supabase.from("equipements").select("type, marque, nom, statut, mesures, mesures_at, created_at").eq("user_id", userId),
        supabase.from("codes").select("code, created_at").eq("user_id", userId).maybeSingle(),
        supabase.from("parrainages").select("code, created_at").eq("filleul_id", userId).maybeSingle(),
        supabase.from("pros_attente").select(CHAMPS_PROS).eq("user_id", userId),
        avecEmail(email, (e) => supabase.from("pros_attente").select(CHAMPS_PROS).eq("email", e)),
        require("./pros.cjs").sesDemandes(supabase, { userId, email }).then((data) => ({ data })),
        supabase.from("avis_utilisateurs").select("note, manque, langue, premium, anciennete_jours, created_at").eq("user_id", userId),
        avecEmail(email, (e) => supabase.from("alertes_tonte").select("commune, langue, statut, demande_le, confirme_le, envois").eq("email", e)),
        avecEmail(email, (e) => supabase.from("email_abonnes").select("statut, accord, demande_le, confirme_le, desinscrit_le").eq("email", e)),
      ]);

      const getData = (r) => (r.status === "fulfilled" ? r.value?.data : null);
      const prosAttente = [...new Map([...(getData(prosCompteRes) || []), ...(getData(prosEmailRes) || [])]
        .map((p) => [p.id, p])).values()].map(({ id, ...ligne }) => ligne);

      return res.status(200).json({
        // ── Métadonnées RGPD ─────────────────────────────────────────────────
        meta: {
          export_date:    new Date().toISOString(),
          droits_rgpd:    "Données exportées conformément au RGPD — Article 20 (droit à la portabilité)",
          format:         "JSON v1",
          responsable:    "Mongazon360® — auto-entrepreneur immatriculé en France",
          contact_dpo:    "contact@mongazon360.fr",
          marque_deposee: "Mongazon360® — Marque de l'Union européenne n° 019373252, déposée le 30/05/2026 et enregistrée le 22/09/2026 à l'EUIPO — Classes 9, 42, 44 — 27 pays UE",
          user_id:        userId,
          email:          email || "non récupéré",
        },

        // ── Données utilisateur ──────────────────────────────────────────────
        profil:              getData(profileRes)?.data || getData(profileRes) || null,
        historique_actions:  getData(historyRes) || [],
        diagnostics_photos:  getData(diagsRes) || [],

        gamification: {
          greenpoints: {
            total:       getData(greenRes)?.total || 0,
            historique:  getData(greenRes)?.historique || [],
            journal:     getData(greenJournalRes) || [], // chaque gain enregistré par la base (depuis le 10/11/2026)
            recompenses: getData(greenRes)?.recompenses || [],
          },
          streak: {
            actuel:             getData(streakRes)?.actuel || 0,
            record:             getData(streakRes)?.record || 0,
            dernier_jour:       getData(streakRes)?.dernier_jour || null,
          },
        },

        rappels_entretien:   getData(remindersRes) || null,
        consentements_rgpd:  getData(consentsRes) || null,
        statut_acces:        getData(accessRes) || null,
        parcours:            getData(parcoursRes) || [],
        ligue_hiver:         getData(ligueRes) || [],
        classement:          getData(classementRes) || null,
        jours_actifs:        getData(dauRes) || [],
        equipements_connectes: getData(equipementsRes) || [], // clés d'accès chiffrées non exportées
        code_parrainage:     getData(codeRes) || null,
        inscrit_avec_le_code: getData(parrainageRes) || null,
        liste_attente_trouver_un_pro: prosAttente,
        demandes_trouver_un_pro: getData(demandesProRes) || [],
        avis_sur_l_app:      getData(avisRes) || [],
        alerte_premiere_tonte: getData(alerteRes) || [],
        email_du_vendredi:   getData(vendrediRes) || [],
        abonnement_push:     getData(pushSubRes) ? "Présent (détails masqués pour sécurité)" : "Aucun",
      });
    } catch (e) {
      await require("./alerting.cjs").reportServerError("RGPD — export des données en échec", e, { "Utilisateur": userId });
      return res.status(500).json({ error: "Erreur lors de l'export : " + e.message });
    }
  }

  // ══════════════════════════════════════════════════════════════════════════
  // DELETE — Suppression RGPD Article 17 (Effacement / Droit à l'oubli)
  // ══════════════════════════════════════════════════════════════════════════
  if (req.method === "DELETE") {
    // Vanne d'arrosage encore ouverte par l'app : fermée d'abord, l'accès étant effacé avec le compte
    try { await fermerAvantRetrait(supabase, userId); }
    catch (e) { return res.status(400).json({ error: e.message }); }

    const report = {
      success:           true,
      timestamp:         new Date().toISOString(),
      user_id:           userId,
      abonnements_premium: null,
      cloudinary:        null,
      supabase_tables:   {},
      clerk_account:     null,
      errors:            [],
    };

    try {
      // Email du compte, lu avant la suppression du compte Clerk (liste d'attente inscrite sans être connecté)
      const email = await getClerkUserEmail(userId);

      // ── Étape 0 : abonnement Premium arrêté avec le compte, sinon il serait encore prélevé (un email le confirme) ──
      try { report.abonnements_premium = `✅ ${await require("./contratPremium.cjs").arreterPourSuppression(userId)} arrêté(s)`; }
      catch (e) {
        await require("./alerting.cjs").reportServerError("RGPD — compte supprimé, abonnement Premium à arrêter à la main dans Stripe", e, { "Utilisateur": userId });
        report.abonnements_premium = `⚠️ ${e.message}`;
        report.errors.push(`Stripe: ${e.message}`);
      }

      // ── Étape 1 : Cloudinary (photos diagnostics) ──────────────────────────
      report.cloudinary = await deleteCloudinaryFolder(userId);

      // ── Étape 2 : Toutes les tables Supabase avec user_id ─────────────────
      const supabaseTables = [
        "profiles",
        "histories",
        "diagnostics",
        "greenpoints",
        "greenpoints_events",  // ajout 10/11 — journal des GreenPoints gagnés
        "streaks",
        "reminders",
        "user_consents",
        "user_access",
        "push_subscriptions",
        "parcours",            // ajout 21/08 — programme gazon (donnée perso)
        "ligue_hiver",         // ajout 20/10 — défis et quiz de la ligue d'hiver
        "classement",          // ajout 21/08 — ligue / classement
        "daily_active_users",  // ajout 21/08 — journal d'activité
        "equipements",         // ajout 28/09 — équipements connectés et leurs clés d'accès chiffrées
        "rate_limits",         // ajout 16/11 — compteurs d'utilisation (Bob, diagnostics)
        "codes",              // ajout 05/10 — code de parrainage (ses filleuls sont détachés en cascade)
        "parrainages",         // ajout 05/10 — code utilisé à l'inscription (colonne filleul_id)
        "pros_attente",        // ajout 19/12 — liste d'attente « Trouver un pro » (ligne du compte connecté)
        "avis_utilisateurs",   // ajout 20/12 — avis sur l'app (question de l'accueil)
      ];

      const tableResults = await Promise.allSettled(
        supabaseTables.map(table =>
          supabase.from(table).delete().eq(table === "parrainages" ? "filleul_id" : "user_id", userId)
        )
      );

      tableResults.forEach((r, i) => {
        const table = supabaseTables[i];
        if (r.status === "fulfilled" && !r.value?.error) {
          report.supabase_tables[table] = "✅ supprimé";
        } else {
          const err = r.reason?.message || r.value?.error?.message || "erreur inconnue";
          report.supabase_tables[table] = `⚠️ ${err}`;
          report.errors.push(`Supabase.${table}: ${err}`);
        }
      });

      for (const table of email ? PAR_EMAIL : []) {
        const { error } = await avecEmail(email, (e) => supabase.from(table).delete().eq("email", e));
        report.supabase_tables[`${table} (email du compte)`] = error ? `⚠️ ${error.message}` : "✅ supprimé";
        if (error) report.errors.push(`Supabase.${table} (email): ${error.message}`);
      }

      // Demandes « Trouver un pro » (compte ou email) : annulées, contacts pas encore appelés remboursés au pro, puis effacées
      try {
        await require("./pros.cjs").effacerDemandes(supabase, { userId, email });
        report.supabase_tables.pros_demandes = "✅ supprimé";
      } catch (e) {
        report.supabase_tables.pros_demandes = `⚠️ ${e.message}`;
        report.errors.push(`Supabase.pros_demandes: ${e.message}`);
      }

      // ── Étape 3 : Suppression compte Clerk (DERNIÈRE étape) ───────────────
      const clerkResult = await deleteClerkAccount(userId);
      if (clerkResult.success) {
        report.clerk_account = "✅ supprimé définitivement";
      } else {
        report.clerk_account = `⚠️ ${clerkResult.error}`;
        report.errors.push(`Clerk: ${clerkResult.error}`);
      }

      // ── Résumé final ──────────────────────────────────────────────────────
      report.success = report.errors.length === 0;
      report.message = report.success
        ? aTraduire("✅ Toutes vos données ont été supprimées conformément au RGPD Article 17")
        : SUPPRESSION_PARTIELLE;

      return res.status(200).json(report);
    } catch (e) {
      await require("./alerting.cjs").reportServerError("RGPD — suppression de compte en échec", e, { "Utilisateur": userId });
      report.success = false;
      report.message = SUPPRESSION_PARTIELLE;
      report.errors.push(`Fatal: ${e.message}`);
      return res.status(500).json(report);
    }
  }

  return res.status(405).json({ error: "Méthode non autorisée — GET ou DELETE uniquement" });
};
