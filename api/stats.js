// api/stats.js
// Fusion de stats-revenue.js et stats-users.js
//
// Usage :
//   GET /api/stats?type=revenue  → stats Stripe
//   GET /api/stats?type=users    → stats Clerk + sources UTM des inscrits
//   GET /api/stats?type=errors   → erreurs (error_events) regroupées par problème + état des tâches planifiées
//   GET /api/stats?type=seo      → position moyenne de nos pages dans Google, par mois (Search Console)
//   GET /api/stats?type=ligue    → ligue d'hiver : participation par semaine et participants les plus assidus
//   GET /api/stats?type=services → vérification en direct des services externes (Pilotage → Services)
//   GET|POST /api/stats?type=social → followers des réseaux sociaux (saisie mensuelle, Pilotage → Réseaux)
//   GET|POST /api/stats?type=guests → Premium offerts (Pilotage → Finances)
//   GET|POST /api/stats?type=codes → codes créateurs et parrainage (Pilotage → Finances)
//   GET|POST /api/stats?type=publications → lots de comm Facebook et Instagram (Pilotage → Réseaux)
//   GET|POST /api/stats?type=emails → email du vendredi : abonnés (chiffres) et emails à valider (Pilotage → Réseaux)
//   GET /api/stats?type=demandes_equipements → équipements que les utilisateurs aimeraient connecter (Pilotage → Activité)
//   GET|POST /api/stats?type=trouver_un_pro → « Trouver un pro » : partenaires, demandes, prix des contacts (prosPilotage.cjs, Pilotage → Activité)

const { verifiedUserId, compteExclu, adresseExclue, ADMIN_EMAILS } = require("./auth.cjs");

const { createClerkClient } = require("@clerk/backend");
const { createClient }      = require("@supabase/supabase-js");
const { statsRelances }     = require("./relances.cjs");
const { cleDisponible, positionsParMois } = require("./searchConsole.cjs");
const ORIGINE = require("../src/lib/origineVisite.json");
const { noms: NOMS_PROBLEMES } = require("../src/lib/problemesDiagnostic.json");
const { outreMer } = require("../src/lib/zonesClimat.json");
const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });

// Source d'une visite ou d'une inscription, ses autres noms réunis (assistants IA sous « ia »… : src/lib/origineVisite.json),
// y compris pour les visites enregistrées avant cette règle (décision de Jordan du 8/12/2026)
const sourceLue = (s) => {
  const v = String(s || "direct").toLowerCase();
  return Object.keys(ORIGINE.etiquettes).find(nom => ORIGINE.etiquettes[nom].includes(v)) || v;
};

// Jour (AAAA-MM-JJ) à l'heure de Paris : une inscription ou une visite à 0 h 30 compte pour le jour même
const jourParis = (ms) => new Date(ms).toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
const libelleJour = (jour) => `${jour.slice(8, 10)}/${jour.slice(5, 7)}`;

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "GET" && req.method !== "POST") return res.status(405).end();

  // ── AUTH ADMIN — ces stats (MRR, solde Stripe, comptes) sont confidentielles ──
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Authentification requise" });
  }
  try {
    const uid     = await verifiedUserId(req);
    if (!uid) throw new Error("Jeton invalide");
    const user    = await clerk.users.getUser(uid);
    const email   = (user.emailAddresses?.[0]?.emailAddress || "").toLowerCase();
    const isAdmin = ADMIN_EMAILS.includes(email) || user.publicMetadata?.role === "admin";
    if (!isAdmin) return res.status(403).json({ error: "Accès réservé à l'administrateur" });
  } catch {
    return res.status(401).json({ error: "Token invalide" });
  }

  const { type } = req.query;

  if (type === "guests") return handleGuests(req, res);
  if (type === "codes")  return handleCodes(req, res);
  if (type === "publications") return handlePublications(req, res);
  if (type === "emails") return handleEmails(req, res);
  if (type === "demandes_equipements") return handleDemandesEquipements(req, res);
  if (type === "trouver_un_pro") return require("./prosPilotage.cjs").handler(req, res, require("./cadreEmail.cjs").adresseSite(req));
  if (type === "avis") return handleAvis(req, res);
  // Réseaux sociaux : lecture (GET ?type=social) + écriture (POST)
  if (type === "social" || req.method === "POST") return handleSocial(req, res);
  if (type === "revenue") return handleRevenue(req, res);
  if (type === "users")   return handleUsers(req, res);
  if (type === "ligue")   return handleLigue(req, res);
  if (type === "errors")   return handleErrors(req, res);
  if (type === "services") return handleServices(req, res);
  if (type === "seo")      return handleSeo(req, res);

  return res.status(400).json({ error: 'Paramètre ?type=revenue|users|social|errors|services|seo|guests|codes|publications|emails|demandes_equipements|trouver_un_pro|avis requis' });
};

// ── Équipements que les utilisateurs aimeraient connecter (Mes équipements, anonyme) — Pilotage → Activité ──
// Regroupés par type et marque (casse ignorée), du plus demandé au moins demandé, avec quelques modèles cités
async function handleDemandesEquipements(req, res) {
  try {
    const { data, error } = await createClient(SB_URL, SB_KEY).from("equipements_demandes")
      .select("type, marque, modele, created_at").order("created_at", { ascending: false }).limit(2000);
    if (error) throw error;
    const groupes = {};
    for (const d of data || []) {
      const g = groupes[`${d.type}|${d.marque.trim().toLowerCase()}`] ||= { type: d.type, marque: d.marque.trim(), nombre: 0, modeles: [], derniere: d.created_at };
      g.nombre++;
      if (d.modele && g.modeles.length < 5 && !g.modeles.some(m => m.toLowerCase() === d.modele.toLowerCase())) g.modeles.push(d.modele);
    }
    return res.json({ success: true, total: data?.length || 0, demandes: Object.values(groupes).sort((a, b) => b.nombre - a.nombre) });
  } catch (e) {
    await require("./alerting.cjs").reportServerError("Pilotage — équipements demandés", e);
    return res.status(500).json({ success: false, error: e.message });
  }
}

// ── Avis des utilisateurs (carte « Mongazon360 t'aide-t-il ? » de l'accueil : api/avis.cjs) — Pilotage → Activité ──
async function handleAvis(req, res) {
  try {
    return res.json({ success: true, ...await require("./avis.cjs").synthese(createClient(SB_URL, SB_KEY)) });
  } catch (e) {
    await require("./alerting.cjs").reportServerError("Pilotage — avis des utilisateurs", e);
    return res.status(500).json({ success: false, error: e.message });
  }
}

// ── Référencement Google : position moyenne de toutes nos pages, par mois (Pilotage → Activité) ──
async function handleSeo(req, res) {
  if (!cleDisponible()) return res.status(200).json({ success: false, error: "Clé GSC_SERVICE_ACCOUNT_JSON absente de Vercel" });
  try {
    return res.status(200).json({ success: true, mois: await positionsParMois() });
  } catch (e) {
    await require("./alerting.cjs").reportServerError("Pilotage — position moyenne Google", e);
    return res.status(200).json({ success: false, error: e.message });
  }
}

// ── Réseaux sociaux (followers — relevé mensuel : Facebook et Instagram automatiques, les autres saisis à la main) ──
const SB_URL = process.env.SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;

function toMonthStart(input) {
  if (!input) return null;
  const m = String(input).trim().match(/^(\d{4})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-01` : null;
}

async function handleSocial(req, res) {
  if (!SB_URL || !SB_KEY) return res.status(500).json({ error: "Configuration Supabase manquante" });
  const supabase = createClient(SB_URL, SB_KEY);

  // ── POST : enregistrer / supprimer ─────────────────────────────────────────
  if (req.method === "POST") {
    const body = req.body || {};

    if (body.action === "delete") {
      if (!body.compte || !body.plateforme) return res.status(400).json({ error: "compte et plateforme requis" });
      const { error } = await supabase
        .from("social_followers").delete()
        .eq("compte", body.compte).eq("plateforme", body.plateforme);
      if (error) return res.status(500).json({ error: error.message });
      return res.json({ success: true, deleted: true });
    }

    const mois    = toMonthStart(body.mois);
    const entries = Array.isArray(body.entries) ? body.entries : [];
    if (!mois)           return res.status(400).json({ error: "mois invalide (attendu YYYY-MM)" });
    if (!entries.length) return res.status(400).json({ error: "aucune entrée à enregistrer" });

    const rows = entries
      .filter(e => e && e.compte && e.plateforme)
      .map(e => ({
        compte:     String(e.compte).trim(),
        plateforme: String(e.plateforme).trim().toLowerCase(),
        mois,
        followers:  Math.max(0, parseInt(e.followers, 10) || 0),
        updated_at: new Date().toISOString(),
      }));
    if (!rows.length) return res.status(400).json({ error: "entrées invalides" });

    const { error } = await supabase
      .from("social_followers")
      .upsert(rows, { onConflict: "compte,plateforme,mois" });
    if (error) return res.status(500).json({ error: error.message });
    return res.json({ success: true, saved: rows.length });
  }

  // ── GET : lecture + agrégation ─────────────────────────────────────────────
  try {
    const { data, error } = await supabase
      .from("social_followers")
      .select("compte, plateforme, mois, followers")
      .order("mois", { ascending: true });
    if (error) throw error;

    const raw = data || [];
    const accMap = new Map();
    raw.forEach(r => {
      const key = `${r.compte}|${r.plateforme}`;
      const cur = accMap.get(key);
      if (!cur || r.mois > cur.mois) accMap.set(key, { compte: r.compte, plateforme: r.plateforme, mois: r.mois, followers: r.followers });
    });
    const accounts    = [...accMap.values()].sort((a, b) => b.followers - a.followers);
    const totalLatest = accounts.reduce((s, a) => s + (a.followers || 0), 0);

    const monthsSet = [...new Set(raw.map(r => r.mois))].sort();
    const byMonth = monthsSet.map(mois => {
      const rowsM = raw.filter(r => r.mois === mois);
      const perAccount = {};
      rowsM.forEach(r => { perAccount[`${r.compte}|${r.plateforme}`] = r.followers; });
      const total = rowsM.reduce((s, r) => s + (r.followers || 0), 0);
      const label = new Date(mois).toLocaleDateString("fr-FR", { month: "short", year: "2-digit" });
      return { mois, label, total, perAccount };
    });

    let deltaTotal = null, deltaPct = null;
    if (byMonth.length >= 2) {
      const last = byMonth[byMonth.length - 1].total;
      const prev = byMonth[byMonth.length - 2].total;
      deltaTotal = last - prev;
      deltaPct   = prev > 0 ? Math.round((deltaTotal / prev) * 1000) / 10 : null;
    }

    // Comptes relevés automatiquement chaque soir (api/reseaux.cjs, statistiques des réseaux) : plus à saisir à la main
    const auto = ((await require("./reseaux.cjs").etatStats())?.comptes || []).map(c => `${c.compte}|${c.plateforme}`);
    return res.json({ success: true, accounts, totalLatest, byMonth, deltaTotal, deltaPct, hasData: raw.length > 0, auto });
  } catch (e) {
    console.error("[MG360] stats social:", e.message);
    return res.json({ success: true, accounts: [], totalLatest: 0, byMonth: [], hasData: false });
  }
}

// ── Stats financières (Stripe) ────────────────────────────────────────────────
async function handleRevenue(req, res) {
  try {
    const stripeKey = process.env.STRIPE_SECRET_KEY;

    // ── 1. Abonnements actifs ──────────────────────────────────────────────
    const subRes = await fetch(
      "https://api.stripe.com/v1/subscriptions?status=active&limit=100&expand[]=data.items.data.price&expand[]=data.latest_invoice",
      { headers: { "Authorization": `Bearer ${stripeKey}` } }
    );
    if (!subRes.ok) throw new Error("Stripe subscriptions error: " + subRes.status);
    const subData = await subRes.json();
    const subs    = subData.data || [];

    let premiumMonthly = 0;
    let premiumYearly  = 0;
    let mensuels       = 0;   // € par mois des abonnements mensuels
    let annuels        = 0;   // € par an des abonnements annuels, au montant de la dernière facture payée
    let offresAnnuelles = 0;  // abonnés annuels facturés moins que le prix (offre saisonnière la 1re année)

    subs.forEach(sub => {
      const price    = sub.items?.data?.[0]?.price;
      const interval = price?.recurring?.interval;
      const amount   = (price?.unit_amount || 0) / 100;

      if (interval === "month") {
        premiumMonthly++;
        mensuels += amount;
      } else if (interval === "year") {
        premiumYearly++;
        const facture = sub.latest_invoice?.status === "paid" ? sub.latest_invoice.amount_paid / 100 : amount;
        if (facture < amount) offresAnnuelles++;
        annuels += facture;
      }
    });

    const totalPremium = premiumMonthly + premiumYearly;
    const arrondi = (v) => Math.round(v * 100) / 100;
    const mrr = arrondi(mensuels + annuels / 12);

    // ── 2. Revenus des 6 derniers mois et des 8 dernières semaines, remboursements déduits ; ventes hors de France ──
    const { paiements, ventesUE } = require("./ventesUE.cjs");
    const encaisses = await paiements(), maintenant = Date.now();
    const revenu = (compte) => arrondi(encaisses.filter(compte).reduce((t, p) => t + p.montant, 0));
    const [annee, mois] = jourParis(maintenant).split("-").map(Number);
    const months = Array.from({ length: 6 }, (_, i) => new Date(Date.UTC(annee, mois - 6 + i, 15))).map(d => ({
      label:   d.toLocaleDateString("fr-FR", { month:"short", year:"2-digit", timeZone:"UTC" }),
      revenue: revenu(p => jourParis(p.date).startsWith(d.toISOString().slice(0, 7))),
    }));
    const semaine = 7 * 864e5;
    const weeks = Array.from({ length: 8 }, (_, i) => 7 - i).map(i => ({
      label:   i === 0 ? "Cette sem." : `S-${i}`,
      revenue: revenu(p => p.date > maintenant - (i + 1) * semaine && p.date <= maintenant - i * semaine),
    }));

    // ── 3. Balance Stripe ─────────────────────────────────────────────────
    const balRes  = await fetch("https://api.stripe.com/v1/balance", {
      headers: { "Authorization": `Bearer ${stripeKey}` }
    });
    const balData   = await balRes.json();
    const available = (balData.available?.[0]?.amount || 0) / 100;
    const pending   = (balData.pending?.[0]?.amount   || 0) / 100;

    // ── 4. Robots et tondeuses : clics, ventes et commissions par pays ; en panne, le reste de l'onglet s'affiche ──
    const robots = await require("./ventesMarques.cjs").ventesMarques(createClient(SB_URL, SB_KEY))
      .catch(e => { console.error("stats-revenue robots:", e.message); return null; });

    res.json({
      success: true,
      premiumMonthly,
      premiumYearly,
      totalPremium,
      mensuels: arrondi(mensuels),
      annuels: arrondi(annuels),
      offresAnnuelles,
      mrr,
      arr: arrondi(mrr * 12),
      months,
      weeks,
      ventesUE: ventesUE(encaisses),
      robots,
      balance: { available, pending }
    });

  } catch (e) {
    console.error("stats-revenue:", e.message);
    res.status(500).json({ error: e.message });
  }
}

// ── Stats utilisateurs (Clerk + sources UTM Supabase) ─────────────────────────
async function handleUsers(req, res) {
  try {
    // ✅ Pagination explicite + parsing format multi-version Clerk
    // Toutes les sources en parallèle (la page attendait auparavant chaque requête l'une après l'autre)
    const [allUsersRaw, geoRows, diagRows, siteVisits, parcoursBrut, devices, sourceVisits, bob, notifs, presenceRaw, visitesParMois] = await Promise.all([
      fetchAllClerkUsers(), fetchGeoRows(), fetchDiagnosticsRows(), fetchSiteVisits(), fetchParcours(), fetchDevices(), fetchSourceVisits(), fetchBobUsage(), fetchNotifStats(), fetchPresence(), fetchVisitesParMois(),
    ]);

    // Admins et comptes de test exclus de TOUTES les stats (compteExclu)
    const exclus   = new Set(allUsersRaw.filter(compteExclu).map(u => u.id));
    const allUsers = allUsersRaw.filter(u => !exclus.has(u.id));
    const presence = presenceRaw && presenceRaw.filter(r => !exclus.has(r.user_id));

    const now    = Date.now();
    const day7   = now - 7  * 24 * 60 * 60 * 1000;
    const day30  = now - 30 * 24 * 60 * 60 * 1000;
    const jourInscription = new Map(allUsers.map(u => [u.id, jourParis(u.created_at)]));
    const aujourdhui = jourParis(now);

    const total       = allUsers.length;
    const newLast7    = allUsers.filter(u => u.created_at > day7).length;
    const newLast30   = allUsers.filter(u => u.created_at > day30).length;
    const newThisYear = allUsers.filter(u => jourInscription.get(u.id).slice(0, 4) === aujourdhui.slice(0, 4)).length;

    // Grouper par semaine (8 dernières semaines)
    const weeks = [];
    for (let i = 7; i >= 0; i--) {
      const start = now - (i + 1) * 7 * 24 * 60 * 60 * 1000;
      const end   = now - i       * 7 * 24 * 60 * 60 * 1000;
      const count = allUsers.filter(u => u.created_at >= start && u.created_at < end).length;
      weeks.push({ label: `S-${i === 0 ? "cette sem." : i}`, count });
    }

    // Grouper par mois (6 derniers mois, à l'heure de Paris)
    const months = [];
    const [annee, mois] = aujourdhui.split("-").map(Number);
    for (let i = 5; i >= 0; i--) {
      const d   = new Date(Date.UTC(annee, mois - 1 - i, 15));
      const cle = d.toISOString().slice(0, 7);
      months.push({
        label: d.toLocaleDateString("fr-FR", { month:"short", year:"2-digit", timeZone:"UTC" }),
        count: allUsers.filter(u => jourInscription.get(u.id).startsWith(cle)).length,
      });
    }

    // Nouveaux inscrits par JOUR (30 derniers jours, à l'heure de Paris) — exact, depuis created_at Clerk
    const jours30 = Array.from({ length: 30 }, (_, i) => jourParis(now - (29 - i) * 86400000));
    const days = jours30.map(jour => ({ label: libelleJour(jour), count: allUsers.filter(u => jourInscription.get(u.id) === jour).length }));

    // Nouveaux inscrits aujourd'hui (jour calendaire à Paris)
    const newToday = days[days.length - 1].count;

    // Actifs par jour (30 derniers jours) : comptes ayant utilisé l'app, hors admins et comptes de test
    const dauByDay = presence ? jours30.map(jour => ({ label: libelleJour(jour), count: presence.filter(r => r.day === jour).length })) : [];

    // Sources UTM des inscrits (first-touch, unsafe_metadata Clerk)
    const clerkSources = aggregateClerkSources(allUsers);

    const diagnostics = diagnosticsStats(diagRows, new Set(allUsers.map(u => u.id)));
    const acquisition = acquisitionStats(sourceVisits, allUsers);
    const relances = statsRelances(allUsers);
    const retention = presence && retentionCohortes(allUsers, presence);
    const parcours = parcoursAcquisition(parcoursBrut, new Map(allUsers.map(u => [u.id, u.created_at])), new Map(geoRows.map(r => [r.user_id, r.data || {}])));

    res.json({
      success: true,
      total,
      newToday,
      newLast7,
      newLast30,
      newThisYear,
      days,
      weeks,
      months,
      dauByDay,
      geo: pointsGeo(geoRows, exclus),
      diagnostics,
      siteVisits,
      visitesParMois,
      parcours,
      devices,
      acquisition,
      bob,
      notifs: notifs && { ...notifs, suivis: undefined, retours: presenceRetours(notifs.suivis, presence) },
      relances,
      retention,
      clerkSources,
    });

  } catch (e) {
    console.error("stats-users:", e.message);
    res.status(500).json({ error: e.message });
  }
}

// ── Codes créateurs et parrainage (Pilotage → Finances) : liste + résultats, ajout / modification d'un créateur ──
async function handleCodes(req, res) {
  const P  = require("./parrainage.cjs");
  const sb = createClient(SB_URL, SB_KEY);
  try {
    if (req.method === "POST") {
      try { await P.enregistrerCreateur(sb, req.body || {}); }
      catch (e) { if (e.code) throw e; return res.status(400).json({ success: false, error: e.message }); }
    }
    return res.json({ success: true, ...(await P.statsCodes(sb, await fetchAllClerkUsers())) });
  } catch (e) {
    await require("./alerting.cjs").reportServerError("Pilotage — codes créateurs en échec", e);
    return res.status(500).json({ success: false, error: e.message });
  }
}

// ── Publications Facebook et Instagram — Pilotage → Réseaux (api/reseaux.cjs) ──────────────
// GET  : publications des 14 derniers jours et à venir, avec leurs statistiques et la dernière lecture (stats_reseaux)
// POST : { action: "valider"|"refuser"|"remettre"|"reessayer", id } | { action: "valider_lot", lot } | { action: "tester" }
//        | { action: "stats" } (relire tout de suite les abonnés et les résultats des publications)
async function handlePublications(req, res) {
  const R  = require("./reseaux.cjs");
  const sb = createClient(SB_URL, SB_KEY);
  try {
    if (req.method === "POST") {
      try {
        if (req.body?.action === "tester") return res.json({ success: true, compte: await R.testerMeta(sb), publications: await R.listePublications(sb), stats: await R.etatStats() });
        if (req.body?.action === "stats") await R.lireStats(sb, { budgetMs: 40000 });
        else await R.actionPublication(sb, req.body || {});
      } catch (e) { if (e.code) throw e; return res.status(400).json({ success: false, error: e.message, stats: await R.etatStats() }); }
    }
    return res.json({ success: true, publications: await R.listePublications(sb), stats: await R.etatStats() });
  } catch (e) {
    await require("./alerting.cjs").reportServerError("Pilotage — publications en échec", e);
    return res.status(500).json({ success: false, error: e.message });
  }
}

// ── Email du vendredi « Le conseil de la semaine » — Pilotage → Réseaux (api/emailSemaine.cjs) ─────────────
// GET  : chiffres des abonnés (jamais d'adresse), emails des 8 dernières semaines et à venir, programme (bienvenue, saison), avec leur aperçu
// POST : { action: "valider"|"refuser"|"remettre"|"reessayer"|"apercu", id } ou { action: "apercu", programme }
async function handleEmails(req, res) {
  const E  = require("./emailSemaine.cjs");
  const sb = createClient(SB_URL, SB_KEY);
  try {
    if (req.method === "POST") {
      try { await E.actionPilotage(sb, req.body || {}, req); }
      catch (e) { if (e.code) throw e; return res.status(400).json({ success: false, error: e.message }); }
    }
    return res.json({ success: true, ...(await E.etatPilotage(sb, req)) });
  } catch (e) {
    await require("./alerting.cjs").reportServerError("Pilotage — email du vendredi en échec", e);
    return res.status(500).json({ success: false, error: e.message });
  }
}

// ── Premium offerts (famille, bêta…) — Pilotage → Finances ─────────────────────
// GET  : liste des comptes (Clerk guestAccess ou user_access "guest"), date de fin, dernière activité
// POST : { action:"add", email, until, label } | { action:"update", userId, until, label } | { action:"remove", userId }
//        until = "AAAA-MM-JJ" (dernier jour inclus) ou null (à vie). Le compte doit exister.
async function handleGuests(req, res) {
  const sb = createClient(SB_URL, SB_KEY);
  const primary = (u) => u.email_addresses?.find(e => e.id === u.primary_email_address_id)?.email_address
                      || u.email_addresses?.[0]?.email_address || "";
  const setClerk = async (userId, public_metadata) => {
    const r = await fetch(`https://api.clerk.com/v1/users/${userId}/metadata`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.CLERK_SECRET_KEY}` },
      body: JSON.stringify({ public_metadata }),
    });
    if (!r.ok) throw new Error(`Clerk : mise à jour refusée (HTTP ${r.status})`);
  };
  try {
    if (req.method === "POST") {
      const { action, email, label = null } = req.body || {};
      const until = req.body?.until ? String(req.body.until).slice(0, 10) : null;
      if (until && !/^\d{4}-\d{2}-\d{2}$/.test(until)) return res.status(400).json({ error: "Date de fin invalide" });
      let userId = req.body?.userId;
      if (action === "add") {
        const r = await fetch(`https://api.clerk.com/v1/users?email_address=${encodeURIComponent(String(email || "").trim())}`,
          { headers: { Authorization: `Bearer ${process.env.CLERK_SECRET_KEY}` } });
        const found = r.ok ? await r.json() : [];
        userId = (Array.isArray(found) ? found : found.data || [])[0]?.id;
        if (!userId) return res.status(404).json({ error: "Aucun compte avec cet email — la personne doit d'abord créer son compte" });
      }
      if (!userId) return res.status(400).json({ error: "Compte manquant" });
      const now = new Date().toISOString();
      if (action === "add" || action === "update") {
        const { error } = await sb.from("user_access").upsert(
          { user_id: userId, status: "guest", guest_until: until, guest_label: label, updated_at: now,
            ...(action === "add" ? { approved_at: now } : {}) },
          { onConflict: "user_id" });
        if (error) throw new Error(error.message);
        await setClerk(userId, { guestAccess: true, guestUntil: until });
      } else if (action === "remove") {
        const { error } = await sb.from("user_access")
          .update({ status: "approved", guest_until: null, updated_at: now }).eq("user_id", userId);
        if (error) throw new Error(error.message);
        await setClerk(userId, { guestAccess: null, guestUntil: null });
      } else {
        return res.status(400).json({ error: "Action inconnue" });
      }
      clerkCache = { at: 0, users: null };
    }

    const [clerkUsers, { data: rows, error }] = await Promise.all([
      fetchAllClerkUsers({ fresh: true }),
      sb.from("user_access").select("user_id, status, guest_code, guest_until, guest_label").eq("status", "guest"),
    ]);
    if (error) throw new Error(error.message);
    const rowMap = Object.fromEntries((rows || []).map(r => [r.user_id, r]));
    const guests = clerkUsers
      .filter(u => u.public_metadata?.guestAccess === true || rowMap[u.id])
      .map(u => {
        const row = rowMap[u.id] || {};
        return {
          userId:     u.id,
          email:      primary(u),
          name:       [u.first_name, u.last_name].filter(Boolean).join(" "),
          label:      row.guest_label || row.guest_code || null,
          until:      row.guest_until || u.public_metadata?.guestUntil || null,
          lastActive: u.last_active_at || null,
        };
      })
      .sort((a, b) => (a.until || "9999").localeCompare(b.until || "9999") || a.email.localeCompare(b.email));
    return res.json({ success: true, guests });
  } catch (e) {
    await require("./alerting.cjs").reportServerError("Pilotage — Premium offerts", e);
    return res.status(500).json({ error: e.message });
  }
}

// ── Helper : pagination Clerk complète ─────────────────────────────────────
// Liste gardée 2 min en mémoire : l'API Clerk est l'appel le plus lent de la page,
// et Pilotage se rafraîchit toutes les 60 s.
const CLERK_CACHE_MS = 2 * 60 * 1000;
let clerkCache = { at: 0, users: null };

async function fetchAllClerkUsers({ fresh = false } = {}) {
  if (!fresh && clerkCache.users && Date.now() - clerkCache.at < CLERK_CACHE_MS) return clerkCache.users;
  const clerkKey = process.env.CLERK_SECRET_KEY;
  const limit    = 100;
  let   offset   = 0;
  const all      = [];

  for (let page = 0; page < 50; page++) {
    const res = await fetch(
      `https://api.clerk.com/v1/users?limit=${limit}&offset=${offset}&order_by=-created_at`,
      { headers: { "Authorization": `Bearer ${clerkKey}`, "Content-Type": "application/json" } }
    );

    if (!res.ok) throw new Error(`Clerk API error: ${res.status}`);
    const json = await res.json();

    // ✅ Gère les 2 formats possibles de l'API Clerk
    const batch = Array.isArray(json) ? json : (json.data || []);

    if (batch.length === 0) break;
    all.push(...batch);

    if (batch.length < limit) break;
    offset += limit;
  }

  clerkCache = { at: Date.now(), users: all };
  return all;
}

// ── Helper : agrégation sources inscrits Clerk (unsafe_metadata) ───────────
// Lit user.unsafe_metadata.source écrit à la première ouverture du compte (src/lib/usePremiereOuverture.js)
function aggregateClerkSources(clerkUsers) {
  const counts = {
    direct: 0, instagram: 0, tiktok: 0, facebook: 0,
    twitter: 0, youtube: 0, pinterest: 0, google: 0, email: 0,
    linkedin: 0, conseils: 0, bilan: 0, ia: 0, "google play": 0, autre: 0,
  };

  clerkUsers.forEach(u => {
    const src = sourceLue(u.unsafe_metadata?.source || u.public_metadata?.source);
    if (counts[src] !== undefined) counts[src]++;
    else counts.autre++;
  });

  return counts;
}

// ── Helper : diagnostics photo de tous les inscrits (hors admins) ──────────────
// Total, 7 derniers jours, score visuel moyen, problèmes les plus détectés.
async function fetchDiagnosticsRows() {
  try {
    const sb = createClient(SB_URL, SB_KEY);
    const { data, error } = await sb.from("diagnostics").select("user_id, created_at, score_visuel, problemes").limit(10000);
    if (error) throw new Error(error.message);
    return data || [];
  } catch (e) {
    console.warn("stats-users diagnostics:", e.message);
    return null;
  }
}

function diagnosticsStats(allRows, userIds) {
  if (!allRows) return null;
  const rows  = allRows.filter(r => userIds.has(r.user_id));
  const day7  = Date.now() - 7 * 86400e3;
  const scores = rows.map(r => r.score_visuel).filter(v => typeof v === "number");
  const probs = {};
  for (const r of rows) for (const p of (Array.isArray(r.problemes) ? r.problemes : [])) {
    const nom = p?.langue ? NOMS_PROBLEMES[p.id] : p?.nom; // diagnostic dans une autre langue : nom français de la liste
    if (nom) probs[nom] = (probs[nom] || 0) + 1;
  }
  return {
    total:  rows.length,
    last7:  rows.filter(r => new Date(r.created_at).getTime() >= day7).length,
    users:  new Set(rows.map(r => r.user_id)).size,
    avgScore: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
    topProblems: Object.entries(probs).sort((a, b) => b[1] - a[1]).slice(0, 5),
  };
}

// ── Helper : points géographiques des inscrits (profiles.lat/lon agrégés) ─────
// Regroupe par coordonnées arrondies (≈ même ville) avec un compteur, hors admins et comptes de test.
async function fetchGeoRows() {
  try {
    if (!SB_URL || !SB_KEY) return [];
    const r = await fetch(`${SB_URL}/rest/v1/profiles?select=user_id,data`, {
      headers: { "apikey": SB_KEY, "Authorization": `Bearer ${SB_KEY}` }
    });
    return r.ok ? await r.json() : [];
  } catch (e) {
    console.warn("stats-users geo:", e.message);
    return [];
  }
}

function pointsGeo(rows, exclus) {
  const map = new Map();
  (rows || []).filter(row => !exclus.has(row.user_id)).forEach(row => {
    const d   = row.data || {};
    const lat = parseFloat(d.lat), lon = parseFloat(d.lon);
    if (!isFinite(lat) || !isFinite(lon)) return;
    const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
    const cur = map.get(key);
    if (cur) { cur.count++; }
    else map.set(key, { ville: String(d.ville || "").split(",")[0].trim(), lat: +lat.toFixed(3), lon: +lon.toFixed(3), count: 1 });
  });
  return [...map.values()].sort((a, b) => b.count - a.count);
}

// ── Helper : parcours d'acquisition (Pilotage → Activité, carte « Parcours d'acquisition ») ──────────────────────────
// Lignes brutes des 60 derniers jours : visites des visiteurs non connectés (site_visits), entrées dans l'app, lectures
// d'articles, abonnements payants et mesures de la mise en prod du 22/11 (funnel_events), liste d'attente « Besoin d'un
// pro ? » (pros_attente) ; calcul dans parcoursAcquisition.
async function fetchParcours() {
  try {
    const sb = createClient(SB_URL, SB_KEY);
    const depuis = new Date(Date.now() - 61 * 864e5).toISOString();
    const lire = async (requete) => {
      const lignes = [];
      for (let de = 0; ; de += 1000) {
        const { data, error } = await requete().range(de, de + 999);
        if (error) throw new Error(error.message);
        lignes.push(...data);
        if (data.length < 1000) return lignes;
      }
    };
    const [visites, evenements, inscrites] = await Promise.all([
      lire(() => sb.from("site_visits").select("path, source, pays, langue, created_at").eq("signed_in", false).gte("created_at", depuis).order("created_at")),
      lire(() => sb.from("funnel_events").select("step, path, meta, visite, created_at")
        .in("step", ["page_view", "conseils_vue", "premium_souscrit", "premium_retracte", ...ETAPES_2211, ...ETAPES_INSCRIPTION, ...ETAPES_CALENDRIER, ...ETAPES_EMAIL, "app_telecharger"])
        .gte("created_at", depuis).order("created_at")),
      lire(() => sb.from("pros_attente").select("email, source, created_at").gte("created_at", depuis).order("created_at")),
    ]);
    return { visites, evenements, attente: inscrites.filter((a) => !adresseExclue(a.email)) };
  } catch (e) {
    console.warn("stats-users parcours:", e.message);
    return null;
  }
}

// Parcours d'acquisition des 30 derniers jours (aujourd'hui compris, heure de Paris), comparé aux 30 jours d'avant, avec les
// définitions du point KPI du lundi (CLAUDE.md « Mesure de la refonte ») : visites des visiteurs non connectés (1 par appareil
// et par jour) → entrées dans l'app (essai du diagnostic, plan de printemps sans compte, création de compte, démo avant le 1/11) → inscriptions (date de
// création du compte Clerk, admins et comptes de test exclus ; un ancien compte qui revient n'en est pas une) → abonnements
// Premium payants (premium_souscrit).
// Une mesure née pendant la période précédente n'a pas de comparaison (« avant » vide).
const ENTREES_APP = ["/essai", "/printemps", "/signup", "/demo"];
const MESURE_DEPUIS = { entrees: "2026-10-09", niveau: "2026-10-09", premium: "2026-10-31", nouveautes: "2026-11-22",
  inscription: "2026-12-22" };
// Mesures de la mise en prod du 22/11 : photo d'exemple et ce qu'elle donne, partages en image, clics vers Amazon et, depuis,
// vers les boutiques des marques (partenaire_clic)
const ETAPES_2211 = ["anon_diag_exemple", "anon_diag_started", "signup_from_teaser", "partage_score", "partage_quiz", "amazon_clic", "partenaire_clic"];
// Étapes de l'inscription (demande de Jordan du 21/12/2026) : écran d'inscription, formulaire de Clerk affiché, formulaire
// envoyé, contrôle anti-robot à l'écran, page du code envoyé par email, message d'erreur affiché (src/pages/Login.jsx), compte
// créé (src/lib/usePremiereOuverture.js)
const ETAPES_INSCRIPTION = ["auth_screen_view", "inscription_formulaire", "inscription_envoi", "inscription_controle", "inscription_code",
  "inscription_erreur", "signup_completed"];
// Outil « Le calendrier de ma pelouse » (page /calendrier-pelouse, scripts/calendrierPelouse.mjs)
const ETAPES_CALENDRIER = ["calendrier_pelouse", "partage_calendrier"];
// Email laissé par un visiteur : email du vendredi, alerte « première tonte » (demandes acceptées, comptées par la page)
const ETAPES_EMAIL = ["email_demande", "alerte_demande"];
const plusFrequents = (o, n = 6) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n);
// comptes : identifiant → date de création ; profils : identifiant → données du profil
function parcoursAcquisition(brut, comptes, profils) {
  if (!brut) return null;
  const jour = (t) => new Date(t).toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
  const debut = jour(Date.now() - 29 * 864e5), debutAvant = jour(Date.now() - 59 * 864e5);
  const periode = (j) => (j >= debut ? "n" : j >= debutAvant ? "avant" : null);
  const compteur = (mesure) => ({ n: 0, avant: mesure && MESURE_DEPUIS[mesure] > debutAvant ? null : 0, depuis: mesure ? MESURE_DEPUIS[mesure] : null });
  const ajouter = (c, p) => { if (p === "n") c.n++; else if (p === "avant" && c.avant !== null) c.avant++; };

  const visites = { ...compteur(null), conseils: 0, accueil: 0, autres: 0, sources: {} };
  for (const v of brut.visites) {
    const p = periode(jour(v.created_at));
    ajouter(visites, p);
    if (p !== "n") continue;
    if (v.path?.startsWith("/conseils")) visites.conseils++; else if (v.path === "/") visites.accueil++; else visites.autres++;
    const source = sourceLue(v.source);
    visites.sources[source] = (visites.sources[source] || 0) + 1;
  }

  const entrees = compteur("entrees"), niveau = compteur("niveau"), premium = { ...compteur("premium"), offre: 0, retractes: 0 };
  const lectures = new Map(), entreesParVisite = new Map(), emailsParVisite = new Map();
  for (const e of brut.evenements) {
    const j = jour(e.created_at), p = periode(j);
    if (e.step === "page_view" && e.meta?.niveau === "visiteur" && ENTREES_APP.includes(e.path)) {
      ajouter(entrees, p);
      if (e.visite && !entreesParVisite.has(e.visite)) entreesParVisite.set(e.visite, e.created_at);
    }
    if (e.step === "page_view" && e.path === "/subscribe") ajouter(niveau, p);
    if (e.step === "premium_souscrit") { ajouter(premium, p); if (p === "n" && e.meta?.offre) premium.offre++; }
    if (e.step === "premium_retracte" && p === "n") premium.retractes++;
    if (e.step === "conseils_vue" && p === "n" && e.visite && !lectures.has(e.visite)) lectures.set(e.visite, e.created_at);
    if (ETAPES_EMAIL.includes(e.step) && p === "n" && e.visite) emailsParVisite.set(e.visite, e.created_at);
  }
  // Articles qui mènent à l'app ou à un email laissé : visite qui lit un article, puis entre dans l'app ou s'inscrit à un email
  // (même identifiant de visite) ; utiles : l'un ou l'autre (objectif du 30/06/2027 : 12 % des lectures, CLAUDE.md)
  const suivies = (...parVisite) => [...lectures].filter(([v, t]) => parVisite.some((suite) => suite.get(v) >= t)).length;
  const articles = { lecteurs: lectures.size, versApp: suivies(entreesParVisite), emails: suivies(emailsParVisite), utiles: suivies(entreesParVisite, emailsParVisite) };

  const inscriptions = compteur(null);
  for (const creeLe of comptes.values()) ajouter(inscriptions, periode(jour(creeLe)));

  return { debut, visites: { ...visites, sources: Object.entries(visites.sources).sort((a, b) => b[1] - a[1]).slice(0, 5) },
    entrees, inscriptions, premium, niveau, articles, nouveautes: nouveautes2211(brut, periode, jour),
    lieux: parcoursParLieu(brut, comptes, profils, debut, jour),
    etapesInscription: etapesInscription(brut, debut, jour), calendrier: calendrierPelouse(brut, periode, jour, entreesParVisite, emailsParVisite),
    telecharger: pageTelecharger(brut, periode, jour) };
}

// Mêmes étapes par pays et par langue (plan des langues), sur les 30 derniers jours, au plus tôt depuis la première visite qui
// porte un pays : visites et entrées d'après le pays du visiteur (src/lib/origineVisite.mjs), comptes d'après leur profil (pays
// du jardin, langue choisie), abonnements d'après l'adresse de paiement. Clés : code du pays, « OM » (outre-mer), « autre »,
// « ? » (inconnu)
function parcoursParLieu(brut, comptes, profils, debut, jour) {
  const premiere = brut.visites.find(v => v.pays && jour(v.created_at) >= debut);
  if (!premiere) return null;
  const depuis = Date.parse(premiere.created_at), pays = {}, langues = {};
  const compter = (etape, date, p, langue) => {
    if (new Date(date) < depuis) return;
    const cles = [[pays, !p ? "?" : p === "OM" || outreMer.includes(p) ? "OM" : ORIGINE.pays.includes(p) ? p : "autre"], [langues, langue || "?"]];
    for (const [table, cle] of cles) (table[cle] ||= { visites: 0, entrees: 0, inscriptions: 0, premium: 0 })[etape]++;
  };
  for (const v of brut.visites) compter("visites", v.created_at, v.pays, v.langue);
  for (const { step, path, meta, created_at } of brut.evenements) {
    if (step === "page_view" && meta?.niveau === "visiteur" && ENTREES_APP.includes(path)) compter("entrees", created_at, meta.pays, meta.langue);
    if (step === "premium_souscrit") compter("premium", created_at, meta?.pays, meta?.langue);
  }
  for (const [id, creeLe] of comptes) compter("inscriptions", creeLe, profils.get(id)?.pays, profils.get(id)?.langue || "fr");
  const lignes = (table) => Object.entries(table).map(([cle, n]) => ({ cle, ...n })).sort((a, b) => b.visites - a.visites || b.inscriptions - a.inscriptions);
  return { depuis: jour(depuis), pays: lignes(pays), langues: lignes(langues) };
}

// Outil « Le calendrier de ma pelouse » sur les 30 derniers jours : visites où un calendrier a été affiché, celles qui entrent
// ensuite dans l'app, zones et moyens d'accès (une fois par zone et par onglet), pays autres que la France, partages. Hors de
// France, une visite n'a pas d'identifiant : chaque calendrier affiché en est une
function calendrierPelouse(brut, periode, jour, entreesParVisite, emailsParVisite) {
  const visites = new Map(), zones = {}, acces = {}, pays = {};
  let partages = 0;
  for (const e of brut.evenements) {
    if (!ETAPES_CALENDRIER.includes(e.step) || periode(jour(e.created_at)) !== "n") continue;
    if (e.step === "partage_calendrier") { partages++; continue; }
    const m = e.meta || {};
    for (const [o, v] of [[zones, m.zone], [acces, m.acces], [pays, m.pays !== "FR" && m.pays]]) if (v) o[v] = (o[v] || 0) + 1;
    if (!visites.has(e.visite || e)) visites.set(e.visite || e, e.created_at);
  }
  return { visites: visites.size, versApp: [...visites].filter(([v, t]) => entreesParVisite.get(v) >= t).length, emails: [...visites.keys()].filter((v) => emailsParVisite.has(v)).length, partages,
    zones: plusFrequents(zones, 8), acces: plusFrequents(acces), pays: plusFrequents(pays) };
}

// Page « Télécharger l'app » (/telecharger, scripts/telechargerApp.mjs) sur les 30 derniers jours : visites (une fois par
// onglet) par appareil et par source, clics vers Google Play, app ouverte depuis la page
function pageTelecharger(brut, periode, jour) {
  const n = { visites: 0, googlePlay: 0, ouvertures: 0 }, appareils = {}, sources = {};
  for (const e of brut.evenements) {
    if (e.step !== "app_telecharger" || periode(jour(e.created_at)) !== "n") continue;
    const m = e.meta || {};
    if (m.action === "google_play") n.googlePlay++;
    else if (m.action === "ouvrir") n.ouvertures++;
    else {
      n.visites++;
      for (const [o, v] of [[appareils, m.appareil || "?"], [sources, sourceLue(m.source)]]) o[v] = (o[v] || 0) + 1;
    }
  }
  return { ...n, appareils: plusFrequents(appareils), sources: plusFrequents(sources) };
}

// Étapes de l'inscription sur les 30 derniers jours, depuis le début de la mesure au plus tôt (une fois par visite) : où les
// visiteurs s'arrêtent entre l'écran d'inscription et le compte créé ; envoi par email ou avec Google, champ du premier
// message d'erreur, formulaires affichés dans un navigateur intégré
function etapesInscription(brut, debut, jour) {
  const depuis = MESURE_DEPUIS.inscription > debut ? MESURE_DEPUIS.inscription : debut;
  const e = { depuis, ecrans: 0, formulaires: 0, envois: 0, email: 0, google: 0, controles: 0, codes: 0, erreurs: 0, comptes: 0, inapp: 0 }, champs = {};
  for (const ev of brut.evenements) {
    if (jour(ev.created_at) < depuis) continue;
    const m = ev.meta || {};
    if (ev.step === "auth_screen_view" && m.mode === "signup") e.ecrans++;
    else if (ev.step === "inscription_formulaire") { e.formulaires++; if (m.inapp) e.inapp++; }
    else if (ev.step === "inscription_envoi") { e.envois++; if (m.methode === "google") e.google++; else e.email++; }
    else if (ev.step === "inscription_controle") e.controles++;
    else if (ev.step === "inscription_code") e.codes++;
    else if (ev.step === "inscription_erreur") { e.erreurs++; champs[m.champ] = (champs[m.champ] || 0) + 1; }
    else if (ev.step === "signup_completed") e.comptes++;
  }
  return { ...e, champs: plusFrequents(champs) };
}

// Mesures nouvelles de la mise en prod du 22/11, sur les 30 derniers jours (pas encore de comparaison) : clics des encarts
// de l'app (page_view avec « encart » : <thème>-<position> depuis les pages web, lire-<thème>-<position> depuis la lecture
// dans l'app), articles lus dans l'app (/lire/<slug>) par les visiteurs et les comptes, liste d'attente « Besoin d'un pro ? »
// par source, photo d'exemple du diagnostic d'essai (vues, essai lancé ensuite dans la même visite, création de compte
// depuis l'exemple), partages en image par canal, clics vers Amazon et vers les boutiques des marques par origine (avec le nombre
// de cookies d'Awin acceptés : les seuls achats qui rapportent une commission)
function nouveautes2211(brut, periode, jour) {
  const n = { depuis: MESURE_DEPUIS.nouveautes, encarts: { total: 0, site: 0, app: 0, themes: {}, positions: {} },
    lire: { visiteurs: 0, comptes: 0, articles: {} }, pro: { total: 0, sources: {} },
    exemple: { vues: 0, essais: 0, comptes: 0 }, partages: { score: {}, quiz: {} }, amazon: {},
    boutique: { awin: 0, cookie: 0, origines: {} } };
  const exemples = new Map(), essais = [];
  for (const e of brut.evenements) {
    if (periode(jour(e.created_at)) !== "n") continue;
    const m = e.meta || {};
    if (e.step === "page_view" && m.encart) {
      const app = m.encart.startsWith("lire-"), valeur = app ? m.encart.slice(5) : m.encart, tiret = valeur.lastIndexOf("-");
      n.encarts.total++; n.encarts[app ? "app" : "site"]++;
      const theme = tiret > 0 ? valeur.slice(0, tiret) : valeur, position = tiret > 0 ? valeur.slice(tiret + 1) : "?";
      n.encarts.themes[theme] = (n.encarts.themes[theme] || 0) + 1;
      n.encarts.positions[position] = (n.encarts.positions[position] || 0) + 1;
    }
    if (e.step === "page_view" && e.path?.startsWith("/lire/")) {
      n.lire[m.niveau === "visiteur" ? "visiteurs" : "comptes"]++;
      const slug = e.path.slice(6);
      n.lire.articles[slug] = (n.lire.articles[slug] || 0) + 1;
    }
    if (e.step === "anon_diag_exemple") { n.exemple.vues++; if (e.visite && !exemples.has(e.visite)) exemples.set(e.visite, e.created_at); }
    if (e.step === "anon_diag_started" && e.visite) essais.push(e);
    if (e.step === "signup_from_teaser" && m.from === "exemple") n.exemple.comptes++;
    if (e.step === "partage_score" || e.step === "partage_quiz") {
      const c = n.partages[e.step === "partage_score" ? "score" : "quiz"], canal = m.canal || "?";
      c[canal] = (c[canal] || 0) + 1;
    }
    if (e.step === "amazon_clic") n.amazon[m.origine || "?"] = (n.amazon[m.origine || "?"] || 0) + 1;
    if (e.step === "partenaire_clic") {
      const o = m.origine === "offre" ? `page ${m.boutique}` : m.origine || "?";
      if (m.boutique === "LawnMaster") { n.boutique.awin++; if (m.cookie) n.boutique.cookie++; }
      n.boutique.origines[o] = (n.boutique.origines[o] || 0) + 1;
    }
  }
  n.exemple.essais = new Set(essais.filter(e => exemples.has(e.visite) && e.created_at >= exemples.get(e.visite)).map(e => e.visite)).size;
  for (const a of brut.attente || []) {
    if (periode(jour(a.created_at)) !== "n") continue;
    n.pro.total++; n.pro.sources[a.source || "?"] = (n.pro.sources[a.source || "?"] || 0) + 1;
  }
  return { ...n, encarts: { ...n.encarts, themes: plusFrequents(n.encarts.themes), positions: plusFrequents(n.encarts.positions) },
    lire: { ...n.lire, articles: plusFrequents(n.lire.articles, 5) }, pro: { ...n.pro, sources: plusFrequents(n.pro.sources) } };
}

// ── Lecture complète d'une table par pages de 1 000 lignes (plafond d'une requête Supabase) ──
async function selectAll(sb, table, cols, notNullCol) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from(table).select(cols).not(notNullCol, "is", null)
      .order("day", { ascending: false }).range(from, from + 999);
    if (error) throw new Error(error.message);
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

// ── Helper : jours d'utilisation de l'app par compte (daily_active_users, hors admins) ──
async function fetchPresence() {
  try {
    return await selectAll(createClient(SB_URL, SB_KEY), "daily_active_users", "user_id, day", "day");
  } catch (e) {
    console.warn("stats-users presence:", e.message);
    return null;
  }
}

// ── Rétention : les inscrits reviennent-ils ? ──────────────────────────────────
// Un inscrit est « revenu à J+n » s'il a utilisé l'app au moins une fois n jours ou plus après son
// inscription. Seuls comptent les inscrits depuis le début de la mesure (1re ligne de
// daily_active_users) et assez anciens pour avoir atteint J+n. Cohortes = mois d'inscription.
const PALIERS_RETENTION = [7, 30, 90];
function retentionCohortes(users, presence) {
  if (!presence.length) return null;
  const debut = presence.reduce((m, r) => r.day < m ? r.day : m, presence[0].day);
  const derniere = new Map(); // compte → dernier jour d'utilisation
  for (const r of presence) if (!derniere.has(r.user_id) || r.day > derniere.get(r.user_id)) derniere.set(r.user_id, r.day);
  const jour = jourParis;
  const age = (u) => Math.floor((Date.now() - u.created_at) / 86400000);
  const ecart = (u) => derniere.has(u.id) ? Math.floor((Date.parse(derniere.get(u.id)) - Date.parse(jour(u.created_at))) / 86400000) : -1;

  const mesure = (liste) => Object.fromEntries(PALIERS_RETENTION.map(n => {
    const eligibles = liste.filter(u => age(u) >= n);
    return [`j${n}`, { eligibles: eligibles.length, revenus: eligibles.filter(u => ecart(u) >= n).length }];
  }));
  const inscrits = users.filter(u => jour(u.created_at) >= debut);
  const parMois = {};
  for (const u of inscrits) (parMois[jour(u.created_at).slice(0, 7)] ||= []).push(u);
  return {
    debut,
    global: { inscrits: inscrits.length, ...mesure(inscrits) },
    cohortes: Object.entries(parMois).sort(([a], [b]) => b.localeCompare(a)).slice(0, 6)
      .map(([mois, liste]) => ({ mois, inscrits: liste.length, ...mesure(liste) })),
  };
}

// ── Helper : notifications du moteur sur 14 jours (journal reminders.notif_log) ──
// Push : envoyées, ouvertes (clic mesuré par le service worker), taux par type ; emails : envoyés.
// Démarrage et relances (push et email) : envois gardés par compte pour mesurer les retours (presenceRetours).
async function fetchNotifStats() {
  try {
    const { data, error } = await createClient(SB_URL, SB_KEY).from("reminders").select("user_id, notif_log").limit(5000);
    if (error) throw new Error(error.message);
    const types = {};
    const suivis = [];
    let push = 0, ouvertes = 0, emails = 0, emailsDemarrage = 0;
    for (const r of data || []) for (const h of r.notif_log?.history || []) {
      const t = String(h.type || "autre").replace(/^(entretien|maladie|urgence|conseil|gami|relance|demarrage|hiver|printemps|bilan)_.*/, "$1");
      if (t === "demarrage" || t === "relance") suivis.push({ user: r.user_id, date: h.date, type: t, canal: h.channel === "email" ? "email" : "push" });
      if (h.channel === "email") { if (t === "demarrage" || t === "relance") emailsDemarrage++; else emails++; continue; }
      push++;
      if (h.opened) ouvertes++;
      types[t] = types[t] || { envoyees: 0, ouvertes: 0 };
      types[t].envoyees++;
      if (h.opened) types[t].ouvertes++;
    }
    return { push, ouvertes, emails, emailsDemarrage, parType: Object.entries(types).sort((a, b) => b[1].envoyees - a[1].envoyees), suivis };
  } catch (e) {
    console.warn("stats-users notifs:", e.message);
    return null;
  }
}

// Retour après un message de démarrage ou une relance = visite dans l'app le jour même (envoi à 8 h) ou le lendemain
function presenceRetours(suivis, presence) {
  const jours = new Set((presence || []).map(p => `${p.user_id}|${p.day}`));
  const lendemain = (d) => new Date(Date.parse(d) + 86400000).toISOString().slice(0, 10);
  const res = {};
  for (const s of suivis || []) {
    const k = `${s.type} · ${s.canal}`;
    res[k] = res[k] || { envoyes: 0, retours: 0 };
    res[k].envoyes++;
    if (jours.has(`${s.user}|${s.date}`) || jours.has(`${s.user}|${lendemain(s.date)}`)) res[k].retours++;
  }
  return Object.entries(res);
}

// ── Helper : utilisation de Bob sur 30 jours (1 ligne rate_limits par question) ─
// Premium (endpoint "bob") et gratuit ("bob_free", 3 questions par mois).
async function fetchBobUsage() {
  try {
    const sb    = createClient(SB_URL, SB_KEY);
    const since = new Date(Date.now() - 30 * 86400e3).toISOString();
    const { data, error } = await sb.from("rate_limits").select("user_id, endpoint, window_start")
      .in("endpoint", ["bob", "bob_free"]).gte("window_start", since).limit(10000);
    if (error) throw new Error(error.message);
    const rows  = data || [];
    const month = new Date().toISOString().slice(0, 7);
    const freeThisMonth = {};
    for (const r of rows) if (r.endpoint === "bob_free" && r.window_start.slice(0, 7) === month)
      freeThisMonth[r.user_id] = (freeThisMonth[r.user_id] || 0) + 1;
    return {
      questionsPremium: rows.filter(r => r.endpoint === "bob").length,
      questionsGratuites: rows.filter(r => r.endpoint === "bob_free").length,
      utilisateurs: new Set(rows.map(r => r.user_id)).size,
      gratuitsAuMax: Object.values(freeThisMonth).filter(n => n >= 3).length,
    };
  } catch (e) {
    console.warn("stats-users bob:", e.message);
    return null;
  }
}

// ── Helper : visites par source d'arrivée (conversion par lien / campagne) ─────
async function fetchSourceVisits() {
  try {
    return await selectAll(createClient(SB_URL, SB_KEY), "site_visits", "day, source, campaign", "source");
  } catch (e) {
    console.warn("stats-users source visits:", e.message);
    return null;
  }
}

// Visites (non connectés, 1 par appareil/jour) et inscriptions par source et par campagne,
// depuis le début de la mesure des sources. Taux = inscrits / visites.
function acquisitionStats(visits, users) {
  if (!visits?.length) return null;
  const debut   = visits.map(v => v.day).sort()[0];
  const debutMs = Date.parse(debut);
  const bySource = {}, byCampaign = {};
  const add = (map, key, field, extra) => {
    map[key] = map[key] || { ...extra, visits: 0, signups: 0 };
    map[key][field]++;
  };
  for (const v of visits) {
    const source = sourceLue(v.source);
    add(bySource, source, "visits", { source });
    if (v.campaign) add(byCampaign, `${source}|${v.campaign}`, "visits", { source, campaign: v.campaign });
  }
  for (const u of users) {
    if (u.created_at < debutMs) continue;
    const source   = sourceLue(u.unsafe_metadata?.source);
    const campaign = u.unsafe_metadata?.campaign || "";
    add(bySource, source, "signups", { source });
    if (campaign) add(byCampaign, `${source}|${campaign}`, "signups", { source, campaign });
  }
  const finish = (map) => Object.values(map)
    .map(r => ({ ...r, rate: r.visits ? Math.round(r.signups / r.visits * 1000) / 10 : null }))
    .sort((a, b) => b.visits - a.visits || b.signups - a.signups);
  return { debut, sources: finish(bySource), campagnes: finish(byCampaign) };
}

// ── Helper : appareils (étude Apple) — actifs connectés et visiteurs ──────────
// Depuis le début de la mesure (référence de la décision App Store) et sur 30 jours.
// Actifs : dernier appareil connu par utilisateur, et comptes qui ont ouvert l'app du Google Play dans la période (mesurée
// depuis playDepuis). Visiteurs : 1 par appareil/jour.
async function fetchDevices() {
  const count = (rows) => {
    const c = { total: rows.length, ios: 0, iosInstalled: 0, android: 0, androidInstalled: 0, ordinateur: 0 };
    for (const r of rows) {
      c[r.os]++;
      if (r.installed && r.os !== "ordinateur") c[`${r.os}Installed`]++;
    }
    return c;
  };
  try {
    const sb = createClient(SB_URL, SB_KEY);
    const [dau, visits] = await Promise.all([
      selectAll(sb, "daily_active_users", "user_id, day, os, installed, play", "os"),
      selectAll(sb, "site_visits", "day, os, installed", "os"),
    ]);
    const periode = (since) => {
      const latest = new Map(), play = new Set();
      for (const r of dau) if (r.day >= since) {
        if (!latest.has(r.user_id)) latest.set(r.user_id, r);
        if (r.play) play.add(r.user_id);
      }
      return { actifs: { ...count([...latest.values()]), play: play.size }, visiteurs: count(visits.filter(r => r.day >= since)) };
    };
    const days = [...dau, ...visits].map(r => r.day).sort();
    return {
      debut:  days[0] || null,
      playDepuis: dau.filter(r => r.play !== null).at(-1)?.day || null,
      depuis: periode(""),
      j30:    periode(new Date(Date.now() - 30 * 86400e3).toISOString().slice(0, 10)),
    };
  } catch (e) {
    console.warn("stats-users devices:", e.message);
    return null;
  }
}

// ── Helper : visites du site par mois, depuis le début du comptage (9/9/2026) ─────────────────────────────────────────
// Pilotage → Activité, tableau « Visites du site par mois » (demande de Jordan du 7/12/2026) : visiteurs non connectés,
// 1 par appareil et par jour (site_visits), par mois de Paris, avec la moyenne par jour (le 1er mois commence au premier
// jour compté, le mois en cours s'arrête à aujourd'hui) et les principales origines.
async function fetchVisitesParMois() {
  try {
    const sb = createClient(SB_URL, SB_KEY);
    const lignes = [];
    for (let de = 0; ; de += 1000) {
      const { data, error } = await sb.from("site_visits").select("created_at, source").eq("signed_in", false)
        .order("created_at").range(de, de + 999);
      if (error) throw new Error(error.message);
      lignes.push(...data);
      if (data.length < 1000) break;
    }
    return regrouperParMois(lignes, new Date());
  } catch (e) {
    console.warn("stats-users visitesParMois:", e.message);
    return null;
  }
}

function regrouperParMois(lignes, maintenant) {
  const jour = (t) => new Date(t).toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" }); // AAAA-MM-JJ
  const aujourdhui = jour(maintenant);
  const mois = new Map(); // lignes lues dans l'ordre des dates : mois dans l'ordre
  for (const l of lignes) {
    const j = jour(l.created_at), cle = j.slice(0, 7);
    if (!mois.has(cle)) mois.set(cle, { mois: cle, premierJour: j, visites: 0, google: 0, facebook: 0, ia: 0, autres: 0 });
    const m = mois.get(cle);
    m.visites++;
    const source = sourceLue(l.source);
    if (source === "google") m.google++; else if (source === "facebook") m.facebook++; else if (source === "ia") m.ia++; else m.autres++;
  }
  return [...mois.values()].map((m, i) => {
    const [annee, numero] = m.mois.split("-").map(Number);
    const enCours = aujourdhui.startsWith(m.mois);
    const debut = i === 0 ? Number(m.premierJour.slice(8)) : 1;
    const fin = enCours ? Number(aujourdhui.slice(8)) : new Date(Date.UTC(annee, numero, 0)).getUTCDate();
    const jours = fin - debut + 1;
    return { mois: m.mois, depuis: i === 0 ? m.premierJour : null, enCours, jours, visites: m.visites,
      parJour: Math.round(m.visites / jours * 10) / 10, google: m.google, facebook: m.facebook, ia: m.ia, autres: m.autres };
  });
}

// ── Helper : visites du site (table site_visits, 1 par visiteur/jour) ─────────
// Renvoie { byDay:[{label,count}], today, total30 } sur 30 jours.
async function fetchSiteVisits() {
  const empty = { byDay: [], today: 0, total30: 0 };
  try {
    if (!SB_URL || !SB_KEY) return empty;
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const r = await fetch(
      `${SB_URL}/rest/v1/site_visits_by_day?day=gte.${since}&order=day.asc`,
      { headers: { "apikey": SB_KEY, "Authorization": `Bearer ${SB_KEY}` } }
    );
    if (!r.ok) return empty;
    const rows     = await r.json();
    const todayStr = jourParis(Date.now());
    const byDay    = (rows || []).map(x => ({
      label: new Date(x.day).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" }),
      count: parseInt(x.count) || 0,
    }));
    const today   = parseInt((rows || []).find(x => x.day === todayStr)?.count) || 0;
    const total30 = byDay.reduce((s, d) => s + d.count, 0);
    return { byDay, today, total30 };
  } catch (e) {
    console.warn("stats-users siteVisits:", e.message);
    return empty;
  }
}

// ── Erreurs applicatives (table error_events) — onglet Pilotage → Bugs ────────
// Regroupe par empreinte (même problème) sur 30 jours + état des tâches planifiées.
async function handleErrors(req, res) {
  try {
    const sb    = createClient(SB_URL, SB_KEY);
    const since = new Date(Date.now() - 30 * 86400e3).toISOString();
    const d7    = Date.now() - 7 * 86400e3;

    const [{ data: rows, error }, { data: status }] = await Promise.all([
      sb.from("error_events")
        .select("created_at, source, severity, kind, message, fingerprint, path, user_id, user_agent, details, emailed")
        .gte("created_at", since).order("created_at", { ascending: false }).limit(2000),
      sb.from("system_status").select("key, value, updated_at"),
    ]);
    if (error) throw new Error(error.message);

    const groups = new Map();
    for (const r of rows || []) {
      let g = groups.get(r.fingerprint);
      if (!g) {
        g = { fingerprint: r.fingerprint, kind: r.kind, message: r.message, severity: r.severity, source: r.source,
              count: 0, count7: 0, users: new Set(), firstSeen: r.created_at, lastSeen: r.created_at,
              lastPath: r.path, lastUserAgent: r.user_agent, lastDetails: r.details, emailed: false, dates: [] };
        groups.set(r.fingerprint, g);
      }
      g.count++;
      if (g.dates.length < 5) g.dates.push(r.created_at); // dernières occurrences, de la plus récente à la plus ancienne
      if (new Date(r.created_at).getTime() >= d7) g.count7++;
      if (r.user_id) g.users.add(r.user_id);
      if (r.emailed) g.emailed = true;
      g.firstSeen = r.created_at; // tri décroissant → la dernière ligne vue est la plus ancienne
    }
    const problems = [...groups.values()]
      .map(g => ({ ...g, users: g.users.size }))
      .sort((a, b) => new Date(b.lastSeen) - new Date(a.lastSeen));

    const recent = (rows || []).filter(r => new Date(r.created_at).getTime() >= d7);
    res.json({
      success: true,
      kpi: {
        events7:   recent.filter(r => r.severity !== "info").length,
        problems7: new Set(recent.filter(r => r.severity !== "info").map(r => r.fingerprint)).size,
        users7:    new Set(recent.filter(r => r.user_id).map(r => r.user_id)).size,
        server7:   recent.filter(r => r.source === "server" && r.severity !== "info").length,
      },
      problems,
      status: Object.fromEntries((status || []).map(s => [s.key, { ...s.value, updated_at: s.updated_at }])),
    });
  } catch (e) {
    console.error("[MG360] stats errors:", e.message);
    res.status(500).json({ error: e.message });
  }
}

// ── Services externes — vérification en direct (Pilotage → Services) ─────────
// Chaque contrôle : { name, role, status: "ok"|"warn"|"ko"|"info", detail, cost }.
// Aucun contrôle ne consomme de quota significatif (appels de lecture légers).
async function handleServices(req, res) {
  const timed = (p, ms = 8000) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error("délai dépassé")), ms))]);
  const check = async (base, fn) => {
    try { return { ...base, ...(await timed(fn())) }; }
    catch (e) { return { ...base, status: "ko", detail: e.message }; }
  };
  const envOk = (...keys) => keys.every(k => !!process.env[k]);

  const checks = await Promise.all([
    check({ name: "Groq (IA)", role: "Diagnostic photo, Bob, recommandations", cost: "Palier gratuit" }, async () => {
      if (!envOk("GROQ_API_KEY")) return { status: "ko", detail: "Clé GROQ_API_KEY absente" };
      const { VISION_MODEL, TEXT_MODEL, BOB_MODEL } = require("./aiModels.cjs");
      const r = await fetch("https://api.groq.com/openai/v1/models", { headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}` } });
      if (!r.ok) return { status: "ko", detail: `Clé refusée (HTTP ${r.status})` };
      const ids = new Set(((await r.json()).data || []).map(m => m.id));
      const missing = [VISION_MODEL, TEXT_MODEL, BOB_MODEL].filter(m => !ids.has(m));
      return missing.length
        ? { status: "ko", detail: `Modèle(s) indisponible(s) chez Groq : ${missing.join(", ")} — l'IA ne fonctionne plus` }
        : { status: "ok", detail: `Photo : ${VISION_MODEL} · Bob : ${BOB_MODEL} · Conseils : ${TEXT_MODEL}` };
    }),
    check({ name: "Meta (publications)", role: "Lots de comm publiés sur Facebook et Instagram", cost: "Gratuit" }, async () => {
      if (!envOk("META_PAGE_TOKEN")) return { status: "info", detail: "Connexion Meta pas encore faite (clé META_PAGE_TOKEN absente)" };
      const c = await require("./reseaux.cjs").compteMeta();
      return c.instagramId ? { status: "ok", detail: `Page ${c.page} · Instagram @${c.instagram}` }
        : { status: "warn", detail: `Page ${c.page} : aucun compte Instagram professionnel relié` };
    }),
    check({ name: "Supabase", role: "Base de données (Irlande, UE)", cost: "Palier gratuit (500 Mo)" }, async () => {
      const sb = createClient(SB_URL, SB_KEY);
      const { data, error } = await sb.rpc("db_size_bytes");
      if (error) return { status: "ko", detail: error.message };
      const mo = Math.round(Number(data) / 1048576);
      return { status: mo > 400 ? "warn" : "ok", detail: `Base : ${mo} Mo / 500 Mo (${Math.round(mo / 5)} %)` };
    }),
    check({ name: "Sauvegarde de la base", role: "Copie chiffrée chaque nuit, gardée 30 jours", cost: "Gratuit (rangée chez Cloudinary)" }, async () => {
      const { value: v } = await require("./alerting.cjs").getStatus("sauvegarde") || {};
      if (!v) return { status: process.env.VERCEL_ENV === "production" ? "ko" : "info", detail: "Aucune copie pour l'instant" };
      const h = Math.round((Date.now() - new Date(v.at).getTime()) / 3600e3);
      return { status: h > 30 && process.env.VERCEL_ENV === "production" ? "ko" : "ok",
        detail: `Dernière copie il y a ${h} h, relue et contrôlée : ${v.lignes} lignes, ${Math.ceil(v.octets / 1024)} Ko · ${v.copies} gardée${v.copies > 1 ? "s" : ""}` };
    }),
    check({ name: "Cloudinary", role: "Photos de diagnostic, copies de la base", cost: "Palier gratuit (25 crédits/mois)" }, async () => {
      if (!envOk("CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET")) return { status: "ko", detail: "Variables Cloudinary absentes" };
      const auth = Buffer.from(`${process.env.CLOUDINARY_API_KEY}:${process.env.CLOUDINARY_API_SECRET}`).toString("base64");
      const r = await fetch(`https://api.cloudinary.com/v1_1/${process.env.CLOUDINARY_CLOUD_NAME}/usage`, { headers: { Authorization: `Basic ${auth}` } });
      if (!r.ok) return { status: "ko", detail: `HTTP ${r.status}` };
      const u = await r.json();
      const pct = u.credits?.used_percent ?? null;
      const stock = u.storage?.usage != null ? `${(u.storage.usage / 1048576).toFixed(0)} Mo stockés` : "";
      return { status: pct != null && pct > 80 ? "warn" : "ok", detail: [pct != null ? `${Math.round(pct)} % des crédits du mois` : null, stock].filter(Boolean).join(" · ") };
    }),
    check({ name: "Stripe", role: "Paiements Premium", cost: "1,5 % + 0,25 € par paiement (UE)" }, async () => {
      if (!envOk("STRIPE_SECRET_KEY")) return { status: "ko", detail: "Clé STRIPE_SECRET_KEY absente" };
      const r = await fetch("https://api.stripe.com/v1/balance", { headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}` } });
      if (!r.ok) return { status: "ko", detail: `Clé refusée (HTTP ${r.status})` };
      const live = process.env.STRIPE_SECRET_KEY.startsWith("sk_live");
      const webhook = envOk("STRIPE_WEBHOOK_SECRET");
      return { status: live && webhook ? "ok" : "warn", detail: `${live ? "Mode production" : "Mode TEST"} · webhook ${webhook ? "configuré" : "NON configuré"}` };
    }),
    check({ name: "Resend", role: "Emails (rappels, alertes)", cost: "Palier gratuit (3 000/mois, 100/jour)" }, async () => {
      if (!envOk("RESEND_API_KEY")) return { status: "ko", detail: "Clé RESEND_API_KEY absente" };
      const r = await fetch("https://api.resend.com/domains", { headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}` } });
      if (r.status === 401 || r.status === 403) return { status: "info", detail: "Clé d'envoi uniquement (statut du domaine non consultable) — envoi testable via « Tester l'alerte email »" };
      if (!r.ok) return { status: "ko", detail: `HTTP ${r.status}` };
      const doms = (await r.json()).data || [];
      const d = doms.find(x => /mongazon360/.test(x.name));
      return d ? { status: d.status === "verified" ? "ok" : "warn", detail: `Domaine ${d.name} : ${d.status}` } : { status: "warn", detail: "Domaine mongazon360.fr introuvable" };
    }),
    check({ name: "Open-Meteo", role: "Météo, sol, ET₀", cost: "Standard — 29 $/mois" }, async () => {
      if (!envOk("OPENMETEO_KEY")) return { status: "ko", detail: "Clé OPENMETEO_KEY absente" };
      const r = await fetch(`https://customer-api.open-meteo.com/v1/forecast?latitude=48.58&longitude=7.75&current=temperature_2m&apikey=${process.env.OPENMETEO_KEY}`);
      return r.ok ? { status: "ok", detail: "Licence commerciale active" } : { status: "ko", detail: `HTTP ${r.status} — clé ou abonnement à vérifier` };
    }),
    check({ name: "Clerk", role: "Authentification", cost: "Palier gratuit (10 000 utilisateurs actifs/mois)" }, async () => {
      const r = await fetch("https://api.clerk.com/v1/users/count", { headers: { Authorization: `Bearer ${process.env.CLERK_SECRET_KEY}` } });
      if (!r.ok) return { status: "ko", detail: `HTTP ${r.status}` };
      const live = (process.env.CLERK_SECRET_KEY || "").startsWith("sk_live");
      return { status: live ? "ok" : "warn", detail: `${live ? "Production" : "Mode TEST"} · ${(await r.json()).total_count} comptes` };
    }),
    check({ name: "Notifications push", role: "Alertes sur téléphone (VAPID)", cost: "Gratuit" }, async () => (
      envOk("VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY")
        ? { status: "ok", detail: "Clés configurées" }
        : { status: "ko", detail: "Clés VAPID absentes — aucune notification ne part" }
    )),
    check({ name: "Tâches planifiées", role: "Notifications, purges RGPD", cost: "Inclus Vercel" }, async () => {
      const sb = createClient(SB_URL, SB_KEY);
      const { data } = await sb.from("system_status").select("key, value, updated_at").in("key", ["cron_matin", "cron_soir"]);
      const m = (data || []).find(x => x.key === "cron_matin");
      if (!m) return { status: "info", detail: "Premier relevé demain matin" };
      const h = Math.round((Date.now() - new Date(m.updated_at).getTime()) / 3600e3);
      return { status: h > 26 ? "ko" : "ok", detail: `Dernière tâche du matin il y a ${h} h` };
    }),
  ]);

  res.json({
    success: true,
    checkedAt: new Date().toISOString(),
    services: checks,
    manual: [
      { name: "Google Play", role: "App Android (TWA)", cost: "25 $ (une fois)", detail: "Mise à jour automatique à chaque déploiement" },
      { name: "Google Sheets", role: "Roadmap du Pilotage", cost: "Gratuit", detail: "Lu en direct par l'onglet Roadmap" },
      { name: "OVH", role: "Domaines + email contact@", cost: "≈ 17 €/an", detail: "Renouvellement des domaines à surveiller" },
    ],
  });
}

// ── Ligue d'hiver : participation par semaine, badges en vue et participants les plus assidus (Pilotage → Activité) ──
async function handleLigue(req, res) {
  try {
    return res.json({ success: true, ...(await require("./ligueHiver.cjs").statsPilotage(createClient(SB_URL, SB_KEY))) });
  } catch (e) {
    await require("./alerting.cjs").reportServerError("Pilotage — ligue d'hiver", e);
    return res.status(500).json({ success: false, error: e.message });
  }
}
