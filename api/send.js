// api/send.js
// POST /api/send?type=… → un bloc par type après la tâche planifiée (publications, bienvenue, ligue, email, alert…)
// GET  /api/send → cron quotidien 8h00 (Vercel cron, en-tête Authorization: Bearer CRON_SECRET obligatoire)

const { envoyerEmail } = require("./resend.cjs");
const { aTraduire, enLangue, LANGUES, langueDe, langueDuCompte, prix, t } = require("./langue.cjs");
const { avecMesure, jetonOuverture } = require("./notifOpen.cjs");
const emailsCompte = require("./emailsCompte.cjs"); // emails aux comptes, dans la langue de leur profil

// Comparaison à temps constant de l'en-tête Authorization avec le secret attendu (secret absent = refus)
function secretValide(entete, secret) {
  if (!secret || typeof entete !== "string") return false;
  const recu = Buffer.from(entete), attendu = Buffer.from(`Bearer ${secret}`);
  return recu.length === attendu.length && require("crypto").timingSafeEqual(recu, attendu);
}

// Abonnement push mort : 404/410 (endpoint expiré), 400/403 (abonnement invalide ou créé avec d'anciennes clés VAPID)
// sont définitifs → suppression, la table reste propre
async function supprimerAbonnementMort(supabase, err, uid) {
  if ([400, 403, 404, 410].includes(err && err.statusCode)) {
    try { await supabase.from("push_subscriptions").delete().eq("user_id", uid); }
    catch (e) { console.error("prune sub:", uid, e.message); }
  }
}

function initWebpush() {
  const webpush = require("web-push");
  webpush.setVapidDetails(
    process.env.VAPID_EMAIL || "mailto:contact@mongazon360.fr",
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
  );
  return webpush;
}

// ── Notifications du matin à l'heure choisie (Paramètres → Mes notifications, src/lib/preferencesNotifs.json) ──────────
// La tâche du matin décide pour tous ; la notification non urgente d'un compte qui a choisi une heure plus tardive est
// mise de côté (reminders.notif_log.attente) et envoyée à son heure par le passage de pg_cron (toutes les 15 min), ou par
// la tâche du soir si elle attend encore ; celle d'un autre jour n'est plus envoyée. Une notification est réservée
// (attente retirée sous condition) avant l'envoi : jamais envoyée deux fois.
const PREFS_NOTIFS = require("../src/lib/preferencesNotifs.json");
const { heureParis, ecartParis, instantParis } = require("./notificationEngine.cjs");

// Email et prénom d'un compte (Clerk), pour un message envoyé par email faute de notification
async function contactDuCompte(userId) {
  const u = await (await fetch(`https://api.clerk.com/v1/users/${userId}`,
    { headers: { Authorization: `Bearer ${process.env.CLERK_SECRET_KEY}` } })).json();
  const email = u?.email_addresses?.find(e => e.id === u.primary_email_address_id)?.email_address || u?.email_addresses?.[0]?.email_address;
  return { email, prenom: u?.first_name };
}

// Équipement connecté à vérifier (genre : « vanne » ou « robot ») : utilisateur prévenu tout de suite, par notification, sinon
// par email, quelles que soient ses préférences de conseils
async function alerterEquipement(supabase, userId, genre, ecrire) {
  try {
    const langue = await langueDuCompte(supabase, userId);
    const { title, body } = enLangue(langue, ecrire);
    const { data: sub } = await supabase.from("push_subscriptions").select("subscription").eq("user_id", userId).maybeSingle();
    if (sub?.subscription) {
      try {
        return await initWebpush().sendNotification(sub.subscription, JSON.stringify({ title, body, icon: "/icon-192.png", tag: `equipement-${genre}`,
          url: "/today", actionRoute: "/today" }), { urgency: "high" });
      } catch (e) { await supprimerAbonnementMort(supabase, e, userId); } // notification impossible : email
    }
    const { email, prenom } = await contactDuCompte(userId);
    if (email) await envoyerEmail(emailsCompte.messageCourt({ langue, email, prenom, titre: title, texte: body, genre }));
  } catch (e) {
    await require("./alerting.cjs").reportServerError(`Équipement connecté — alerte non envoyée (${genre})`, e, { "Utilisateur": userId });
  }
}

// Vanne ouverte par l'app qui ne confirme pas sa fermeture, puis la confirme (api/equipements.cjs)
const alerterVanne = (supabase, userId, nom, fermee) => alerterEquipement(supabase, userId, "vanne", () => fermee
  ? { title: t("✅ Vanne fermée"), body: t("« {nom} » a confirmé sa fermeture : tout est rentré dans l'ordre.", { nom }) }
  : { title: t("⚠️ Vérifie ta vanne d'arrosage"),
      body: t("« {nom} » n'a pas confirmé sa fermeture après l'arrosage : vérifie qu'elle est fermée, sinon ferme le robinet. L'app continue de lui envoyer l'arrêt.", { nom }) });

// Robot Gardena mis au repos « jusqu'à demain matin » que l'app n'arrive pas à relancer, puis relancé (api/equipements.cjs)
const alerterRobot = (supabase, userId, nom, relance) => alerterEquipement(supabase, userId, "robot", () => relance
  ? { title: t("✅ Ton robot a repris son planning"), body: t("« {nom} » est relancé : tout est rentré dans l'ordre.", { nom }) }
  : { title: t("⚠️ Ton robot est resté au repos"),
      body: t("L'app n'a pas réussi à relancer « {nom} » après son repos. Relance-le dans l'app Gardena, sinon Mongazon360 réessaie matin et soir.", { nom }) });

// Appel d'une tâche pg_cron de la base : secret de Supabase Vault « tache_publications » dans l'en-tête Authorization
async function tacheDeLaBase(req, supabase) {
  const { data: secret, error } = await supabase.rpc("secret_tache_publications");
  if (error) throw error;
  return secretValide(req.headers.authorization, secret);
}

async function envoyerNotifsEnAttente(supabase, { tout = false } = {}) {
  const { data: rows, error } = await supabase.from("reminders").select("user_id, notif_log, preferences")
    .not("notif_log->attente", "is", null);
  if (error) throw new Error(error.message);
  const jour = new Date().toISOString().slice(0, 10);
  const dues = (rows || []).filter(r => r.notif_log?.attente
    && (r.notif_log.attente.date !== jour || tout || Date.parse(r.notif_log.attente.envoi) <= Date.now()));
  if (!dues.length) return 0;
  const { appendNotifLog } = require("./notificationEngine.cjs");
  const ids = dues.map(r => r.user_id);
  const [{ data: subs }, { data: consents }, { data: seriesDuJour }] = await Promise.all([
    supabase.from("push_subscriptions").select("user_id, subscription").in("user_id", ids),
    supabase.from("user_consents").select("user_id, notifications").in("user_id", ids),
    supabase.from("streaks").select("user_id").in("user_id", ids).eq("dernier_jour", jour),
  ]);
  let webpush = null, envoyees = 0;
  for (const r of dues) {
    const { attente: d, ...log } = r.notif_log;
    // Réservation : attente retirée seulement si elle n'a pas changé (un autre passage l'a peut-être déjà prise)
    const { data: pris, error: e1 } = await supabase.from("reminders").update({ notif_log: log })
      .eq("user_id", r.user_id).eq("notif_log->attente->>envoi", d.envoi).select("user_id");
    if (e1) throw new Error(e1.message);
    if (!pris?.length || d.date !== jour || !consents?.find(c => c.user_id === r.user_id)?.notifications) continue;
    // Rappel de la série : sans objet si l'app a été ouverte depuis ce matin (jour déjà compté)
    if (d.type === "gami_streak" && seriesDuJour?.some(s => s.user_id === r.user_id)) continue;
    const sub = subs?.find(x => x.user_id === r.user_id)?.subscription;
    const jeton = jetonOuverture(r.user_id, jour, d.type);
    try {
      let canal = null;
      if (sub) {
        webpush = webpush || initWebpush();
        await webpush.sendNotification(sub, JSON.stringify({ title: d.title, body: d.body, icon: "/icon-192.png", tag: d.tag,
          url: d.url, actionRoute: d.url, t: jeton }));
        canal = "push";
      } else {
        const { email, prenom } = await contactDuCompte(r.user_id);
        if (email) {
          await envoyerEmail(emailsCompte.messageCourt({ langue: await langueDuCompte(supabase, r.user_id), email, prenom,
            titre: d.title, texte: d.body, chemin: avecMesure(d.url || "/today", jeton) }));
          canal = "email";
        }
      }
      if (!canal) continue;
      const maintenant = new Date().toISOString();
      const preferences = d.rappels
        ? { ...r.preferences, ...Object.fromEntries(d.rappels.map(id => [id, { ...r.preferences?.[id], lastSent: maintenant }])) }
        : r.preferences;
      await supabase.from("reminders").update({
        notif_log: appendNotifLog(log, { date: jour, priority: d.priority, type: d.type, slot: "matin", ...(canal === "email" ? { channel: "email" } : {}) }),
        preferences, updated_at: maintenant,
      }).eq("user_id", r.user_id);
      envoyees++;
    } catch (e) {
      await supprimerAbonnementMort(supabase, e, r.user_id);
      await require("./alerting.cjs").reportServerError("Notification à l'heure choisie non envoyée", e, { user: r.user_id });
    }
  }
  return envoyees;
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Admin-Secret");
  if (req.method === "OPTIONS") return res.status(200).end();

  // ── GET = CRON (matin 8h / soir 17h locale via Vercel) ────────────────────
  // Itération 2a : PUSH piloté par le moteur intelligent (notificationEngine).
  //   ?slot=matin (défaut) → priorité la plus haute disponible (niveaux 2-6)
  //   ?slot=soir           → arrosage (N10, bilan hydrique ET₀)
  // Sans abonnement push actif, la même décision part par EMAIL (conseils par email).
  if (req.method === "GET") {
    // Réservé aux tâches planifiées de Vercel, qui envoient la variable CRON_SECRET (Vercel) dans l'en-tête Authorization
    if (!secretValide(req.headers.authorization, process.env.CRON_SECRET)) {
      if (/vercel-cron/i.test(req.headers["user-agent"] || "")) {
        await require("./alerting.cjs").reportServerError("Tâche planifiée refusée",
          new Error("En-tête CRON_SECRET absent ou différent : vérifier la variable CRON_SECRET dans Vercel"), { "Créneau": req.query.slot || "matin" });
      }
      return res.status(401).json({ error: "Non autorisé" });
    }
    try {
      const { createClient } = require("@supabase/supabase-js");
      const supabase = createClient(
        process.env.SUPABASE_URL,
        process.env.SUPABASE_SERVICE_KEY
      );
      const webpush = initWebpush();

      const { decideNotification, appendNotifLog, conseilDuJour, annonceDuJour, annoncePour, permisParPreferences } = require("./notificationEngine.cjs");
      const { clerkGuestActive, essaiActif } = require("./premium.cjs");
      // Parcours (même source que Today.jsx/phaseParcours()) et zone du jardin d'après son pays
      const { currentPhase, canSow, zoneDuJardin, zoneMeteo, paysCouvert } = require("./parcoursEngine.cjs");

      const pruneSub = (err, uid) => supprimerAbonnementMort(supabase, err, uid);

      // Comptes Clerk (email + prénom), chargés une seule fois par exécution
      let clerkUsersCache = null;
      const getClerkUsers = async () => {
        if (clerkUsersCache) return clerkUsersCache;
        const users = [];
        for (let page = 0, offset = 0; page < 20; page++, offset += 100) {
          const r = await fetch(`https://api.clerk.com/v1/users?limit=100&offset=${offset}&order_by=-created_at`,
            { headers: { Authorization: `Bearer ${process.env.CLERK_SECRET_KEY}`, "Content-Type": "application/json" } });
          if (!r.ok) throw new Error(`Clerk : liste des comptes refusée (HTTP ${r.status})`);
          const j = await r.json();
          const batch = Array.isArray(j) ? j : (j.data || []);
          users.push(...batch);
          if (batch.length < 100) break;
        }
        clerkUsersCache = users;
        return users;
      };
      const primaryEmail = (u) => u.email_addresses?.find(e => e.id === u.primary_email_address_id)?.email_address
                               || u.email_addresses?.[0]?.email_address || null;

      // Conseils par email : relais des notifications pour les comptes consentants sans abonnement
      // push actif. Mêmes décisions et même plafond (2/jour) que le push ; budget par exécution
      // pour rester sous le quota Resend gratuit (100 emails/jour, tous envois confondus).
      const EMAIL_CONSEILS_PAR_CRENEAU = 45;
      let emailFallbackSent = 0, emailFallbackCapped = 0;
      const sendConseilEmail = async (contact, titre, texte, chemin) => {
        if (emailFallbackSent >= EMAIL_CONSEILS_PAR_CRENEAU) { emailFallbackCapped++; return false; }
        await envoyerEmail(emailsCompte.messageCourt({ ...contact, titre, texte, chemin }));
        emailFallbackSent++;
        return true;
      };

      // Créneau courant (matin par défaut si non précisé)
      const slot = (req.query.slot === "soir") ? "soir" : "matin";
      const today = new Date().toISOString().slice(0, 10);
      const month = new Date().getMonth() + 1;

      // Notifications du matin à l'heure choisie restées en attente : celles d'un autre jour retirées ; le soir, celles du jour
      // envoyées (secours du passage de pg_cron). Avant la lecture des rappels : la boucle lit un journal à jour.
      let differeesEnvoyees = 0, differees = 0;
      try { differeesEnvoyees = await envoyerNotifsEnAttente(supabase, { tout: slot === "soir" }); }
      catch (e) { await require("./alerting.cjs").reportServerError("Notification à l'heure choisie non envoyée", e, { "Créneau": slot }); }

      // Récupérer rappels + souscriptions + consentements + profils + parcours actifs
      const [{ data: remindersData }, { data: subsData }, { data: consentsData }, { data: profilesData }, { data: parcoursActifsData }] = await Promise.all([
        supabase.from("reminders").select("*"),
        supabase.from("push_subscriptions").select("*"),
        supabase.from("user_consents").select("user_id, notifications, marketing"),
        supabase.from("profiles").select("user_id, data"),
        supabase.from("parcours").select("*").eq("statut", "actif"),
      ]);

      const subMap = {};
      (subsData || []).forEach(s => { subMap[s.user_id] = s.subscription; });
      const consentMap = {};
      (consentsData || []).forEach(c => { consentMap[c.user_id] = c; });
      const profileMap = {};
      (profilesData || []).forEach(p => { profileMap[p.user_id] = p.data || {}; });
      const langueDuProfil = (uid) => langueDe(profileMap[uid]?.langue);
      // Actions notées dans l'app depuis 7 mois, par compte : dernière tonte, dernier engrais, dernière aération, et 1re tonte de
      // l'année, qui ouvre la saison dans ce jardin
      const actionsNotees = {};
      try {
        const depuis = new Date(Date.now() - 210 * 86400000).toISOString();
        const lignes = await require("./bilanMois.cjs").toutes(() => supabase.from("histories").select("user_id, action, date")
          .gte("created_at", depuis).order("created_at"));
        for (const a of lignes) (actionsNotees[a.user_id] ||= []).push(a);
      } catch (e) { await require("./alerting.cjs").reportServerError("Tâche planifiée — actions notées", e); }
      // Séries de jours d'utilisation à garder, le matin : comptées jusqu'à hier, pas encore aujourd'hui (niveau 5 du moteur)
      const serieParCompte = {};
      if (slot === "matin") {
        try {
          const hier = new Date(Date.parse(today) - 86400000).toISOString().slice(0, 10);
          const lignes = await require("./bilanMois.cjs").toutes(() => supabase.from("streaks").select("user_id, actuel")
            .eq("dernier_jour", hier).gte("actuel", 2).order("user_id"));
          for (const s of lignes) serieParCompte[s.user_id] = s.actuel;
        } catch (e) { await require("./alerting.cjs").reportServerError("Tâche planifiée — séries", e); }
      }
      // ← nouveau : parcours actif par user (un seul actif possible, cf. règle useParcours.js)
      const parcoursMap = {};
      (parcoursActifsData || []).forEach(p => { parcoursMap[p.user_id] = p; });

      // Destinataires des conseils par email : consentement « notifications » sans abonnement push
      const emailConseilMap = {}; // user_id → { email, prenom, langue }
      if ((consentsData || []).some(c => c.notifications && !subMap[c.user_id])) {
        try {
          for (const u of await getClerkUsers()) {
            const email = primaryEmail(u);
            if (email && consentMap[u.id]?.notifications && !subMap[u.id]) {
              emailConseilMap[u.id] = { email, prenom: u.first_name, langue: langueDuProfil(u.id) };
            }
          }
        } catch (e) { await require("./alerting.cjs").reportServerError("Tâche planifiée — conseils par email", e); }
      }

      // Jours sans visite dans l'app (dernière activité de session Clerk) → anti-fatigue.
      // Si Clerk ne répond pas : aucun ralentissement (jours = 0).
      const joursInactifMap = {};
      try {
        for (const u of await getClerkUsers()) {
          if (u.last_active_at) joursInactifMap[u.id] = Math.floor((Date.now() - u.last_active_at) / 86400000);
        }
      } catch (e) { console.warn("[cron] activité Clerk indisponible :", e.message); }

      // Annonce aux utilisateurs du jour (src/lib/annonces.json), le matin : texte de chaque compte créé avant l'annonce, avec
      // l'offre de saison pour un compte sans Premium ; le moteur la propose une seule fois (niveau 4)
      const annonce = slot === "matin" ? annonceDuJour(today) : null;
      const annonceParCompte = {};
      if (annonce) {
        try {
          const { OFFRE, offreEnCours, finOffre } = require("./offreSaison.cjs");
          const offre = offreEnCours();
          for (const u of await getClerkUsers()) {
            const pm = u.public_metadata || {};
            const premium = pm.isSubscribed === true || ["active", "trialing"].includes(pm.subscriptionStatus)
              || clerkGuestActive(pm) || essaiActif(u.created_at);
            annonceParCompte[u.id] = enLangue(langueDuProfil(u.id), () => annoncePour(annonce, { creeLe: u.created_at, premium, pays: profileMap[u.id]?.pays,
              offre: offre && { prixOffre: prix(OFFRE.prixOffre), finOffre: finOffre(offre) } }));
          }
        } catch (e) { await require("./alerting.cjs").reportServerError("Tâche planifiée — annonce aux utilisateurs", e); }
      }

      // Ligue d'hiver : défi et quiz de la semaine déjà faits ou non, et astuces tirées des quiz passés (ligueHiver.cjs)
      const ligueHiver = require("./ligueHiver.cjs");
      let ligueCtx = null;
      try { ligueCtx = await ligueHiver.contexteNotifications(supabase, ligueHiver.jourParis()); }
      catch (e) { await require("./alerting.cjs").reportServerError("Tâche planifiée — ligue d'hiver", e); }

      // Le conseil de la semaine, le matin (même article que la carte de l'accueil : src/lib/conseilSemaine.mjs), sans les
      // articles du défi et du quiz d'hiver de la semaine et de la suivante ; dans chaque langue ouverte, liste des articles
      // publiée sur le site
      const articlesSemaine = {};
      if (slot === "matin") {
        const signaler = (e) => require("./alerting.cjs").reportServerError("Tâche planifiée — conseil de la semaine", e);
        try {
          const { conseilDeLaSemaine, articlesDuQuiz } = await import("../src/lib/conseilSemaine.mjs");
          const exclus = articlesDuQuiz(require("../src/lib/ligueHiver.json").programme, ligueHiver.semaineDe(today));
          await Promise.all(LANGUES.map(async (langue) => {
            const r = await fetch(`https://mongazon360.fr/conseils-app/${langue === "fr" ? "" : `${langue}/`}index.json`, { signal: AbortSignal.timeout(10000) });
            if (!r.ok) throw new Error(`liste des articles (${langue}) : HTTP ${r.status}`);
            const choix = conseilDeLaSemaine(await r.json(), today, exclus);
            if (choix) articlesSemaine[langue] = { slug: choix.article.slug, titre: choix.article.title, nouveau: choix.nouveau };
          }).map((lecture) => lecture.catch(signaler)));
        } catch (e) { await signaler(e); }
      }

      // Cache météo par zone arrondie (1 fetch/zone/exécution → protège le quota)
      const weatherCache = {}; // séries Open-Meteo par coordonnées (partagées entre utilisateurs)
      // Utilisateurs ayant une station météo ou un capteur de sol lu avec l'arrosage : mesures du jardin appliquées au jour 0
      const { data: stationsData } = await supabase.from("equipements").select("user_id, type, marque").in("type", ["station", "arrosage"]);
      const avecStation = new Set((stationsData || []).filter(e => e.type === "station").map(e => e.user_id));
      const { BOXES } = require("./boxes.cjs");
      const avecCapteur = new Set((stationsData || []).filter(e => ["gardena", ...Object.keys(BOXES)].includes(e.marque)).map(e => e.user_id));
      const { mesuresStation, appliquerStation, mesureSol, appliquerSol, etatSol } = require("./equipements.cjs");
      async function getWeatherForUser(profile, userId) {
        const lat = profile && profile.lat;
        const lon = profile && profile.lon;
        if (typeof lat !== "number" || typeof lon !== "number") return null;
        const zone = zoneMeteo(profile);
        const key = `${lat.toFixed(2)}_${lon.toFixed(2)}_${zone}`;
        if (!(key in weatherCache)) {
          try {
            const base = process.env.SELF_BASE_URL || "https://mongazon360.fr";
            const r = await fetch(`${base}/api/weather?lat=${lat}&lon=${lon}&premium=true&zone=${zone}`);
            weatherCache[key] = r.ok ? ((await r.json()).daily || {}) : null;
          } catch (e) {
            require("./alerting.cjs").reportServerError("Tâche planifiée — météo", e);
            weatherCache[key] = null;
          }
        }
        let d = weatherCache[key];
        if (!d) return null;
        let m = null, sol = null;
        if (avecStation.has(userId)) {
          m = await mesuresStation(supabase, userId).catch(() => null);
          if (m) d = appliquerStation(d, m);
        }
        if (m || avecCapteur.has(userId)) {
          sol = await mesureSol(supabase, userId, m).catch(() => null);
          d = appliquerSol(d, sol);
        }
        // On expose au moteur la météo du JOUR (index 0)
        return {
          temp_min: d.temperature_2m_min ? d.temperature_2m_min[0] : null,
          temp_max: d.temperature_2m_max ? d.temperature_2m_max[0] : null,
          precip:   d.precipitation_sum  ? d.precipitation_sum[0]  : null,
          precip_veille: d.precip_veille ?? null,
          code:     d.weathercode ? d.weathercode[0] : null,
          wind:     d.windspeed_10m_max  ? d.windspeed_10m_max[0]  : null,
          humidity: d.relative_humidity_2m_mean ? d.relative_humidity_2m_mean[0] : null,
          soil_temp: d.soil_temp ? d.soil_temp[0] : null,
          et0:      d.et0 ? d.et0[0] : null,
          premiere_tonte: d.premiere_tonte || null,
          sol:      sol ? { humidite: sol.humidite, etat: etatSol(sol.humidite, profile?.sol) } : null,
        };
      }

      let pushSent = 0, emailSent = 0, skipped = 0;
      const pushedToday = new Set(); // users déjà notifiés ce jour (anti-doublon socle/relance)

      // ── RELANCE DES INACTIFS (J+7, J+21, J+45 sans visite) ET DÉMARRAGE (J+1 à J+6) — MATIN ──
      // Règles et textes : relances.cjs. Push si abonné, sinon email (relances : consentement conseils
      // ou offres ; démarrage : message de service, sans condition) ; admins exclus ; 20 emails par jour au plus (quota Resend). Contenu : la
      // décision du moteur, sinon le conseil du jour. Un compte relancé ne reçoit ni notification du
      // moteur ni email d'offre ce jour-là.
      const RELANCES_EMAIL_MAX = 20;
      const relancesDuJour = new Set();
      let relancesPush = 0, relancesEmail = 0;
      if (slot === "matin") {
        try {
          const { palierDu, messageRelance, marquerRetours, ajouterRelance, etapeDemarrage, messageDemarrage,
            jamaisRevenu, aRegarnir, JOUR_FINAL_DEMARRAGE } = require("./relances.cjs");
          const { ADMIN_EMAILS } = require("./auth.cjs");
          const remMap = {};
          (remindersData || []).forEach(r => { remMap[r.user_id] = r; });
          const majRelances = async (uid, relances, cle = "relances") => {
            const r = await fetch(`https://api.clerk.com/v1/users/${uid}/metadata`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.CLERK_SECRET_KEY}` },
              body: JSON.stringify({ private_metadata: { [cle]: relances } }),
            });
            if (!r.ok) throw new Error(`Clerk : enregistrement de la relance refusé (HTTP ${r.status}) pour ${uid}`);
          };

          for (const u of await getClerkUsers()) {
            const retours = marquerRetours(u);
            if (retours) {
              await majRelances(u.id, retours);
              u.private_metadata = { ...u.private_metadata, relances: retours };
            }
            const palier = palierDu(u);
            const etape = palier ? null : etapeDemarrage(u); // séquence de démarrage (J+1 à J+6) des nouveaux inscrits
            if (!palier && !etape) continue;
            const email = primaryEmail(u);
            if (u.banned || ADMIN_EMAILS.includes((email || "").toLowerCase())) continue;
            if (profileMap[u.id]?.notifs?.rythme === "alertes") continue; // « Alertes seulement » (Paramètres → Mes notifications)
            if (!paysCouvert(profileMap[u.id])) continue; // pas encore de calendrier à lui proposer
            const consent = consentMap[u.id] || {};
            // Démarrage = message de service (prise en main du compte) : par email même sans les conseils de Bob
            const canal = consent.notifications && subMap[u.id] ? "push"
              : email && (etape || consent.notifications || consent.marketing) && relancesEmail < RELANCES_EMAIL_MAX ? "email" : null;
            if (!canal) continue;

            const profile = profileMap[u.id] || {};
            const profilComplet = !!(profile.pelouse || profile.gazons?.length);
            const parcoursRow = parcoursMap[u.id];
            const parcoursState = parcoursRow ? currentPhase({ type: parcoursRow.type, dateSemis: parcoursRow.date_semis, today }) : null;
            const action = profilComplet && decideNotification({
              profile, weather: await getWeatherForUser(profile, u.id),
              reminderPrefs: remMap[u.id]?.preferences || {},
              history: actionsNotees[u.id],
              notifLog: remMap[u.id]?.notif_log, month, slot, today,
              parcours: parcoursState?.termine ? null : parcoursState,
              joursInactif: 7, // sans série ni astuce : l'action la plus utile
            });
            let probleme = null;
            const premier = !!etape && !(u.private_metadata?.demarrage || []).length;
            const final = etape === JOUR_FINAL_DEMARRAGE && jamaisRevenu(u); // dernier message, selon sa situation
            if ((premier || final) && profilComplet) {
              const { data: diag } = await supabase.from("diagnostics").select("problemes")
                .eq("user_id", u.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
              probleme = Array.isArray(diag?.problemes) ? diag.problemes[0] || null : null;
            }
            // Zones à regarnir : fenêtre de semis de sa zone aujourd'hui (base de connaissances)
            const semis = final && aRegarnir(probleme) ? canSow({ zoneKey: zoneDuJardin(profile), dateSemis: today, soilTempSource: "estime" }) : null;
            const msg = enLangue(profile.langue, () => {
              const contexte = { ville: profile.ville, action, conseil: conseilDuJour(today, month), profilComplet, probleme, premier, final, semis };
              return palier ? messageRelance(palier, contexte) : messageDemarrage(etape, contexte);
            });
            const typeMsg = palier ? `relance_${palier}` : `demarrage_${etape}`;

            try {
              if (canal === "push") {
                await webpush.sendNotification(subMap[u.id], JSON.stringify({
                  title: msg.title, body: msg.body, icon: "/icon-192.png", tag: "mg360-relance",
                  url: msg.url, actionRoute: msg.url, t: jetonOuverture(u.id, today, typeMsg),
                }));
                if (remMap[u.id]) {
                  await supabase.from("reminders").update({
                    notif_log: appendNotifLog(remMap[u.id].notif_log, { date: today, priority: 5, type: typeMsg, slot }),
                    updated_at: new Date().toISOString(),
                  }).eq("user_id", u.id);
                }
                relancesPush++;
              } else {
                await envoyerEmail(emailsCompte.relance({ langue: profile.langue, email, prenom: u.first_name, message: msg, profilComplet,
                  jeton: jetonOuverture(u.id, today, typeMsg) }));
                if (remMap[u.id]) { // trace de l'email (Pilotage : envois et retours des messages de démarrage et des relances)
                  await supabase.from("reminders").update({
                    notif_log: appendNotifLog(remMap[u.id].notif_log, { date: today, priority: 5, type: typeMsg, slot, channel: "email" }),
                    updated_at: new Date().toISOString(),
                  }).eq("user_id", u.id);
                }
                relancesEmail++;
              }
            } catch (e) {
              if (canal === "push") await pruneSub(e, u.id);
              else await require("./alerting.cjs").reportServerError("Tâche planifiée — relance des inactifs", e, { user: u.id });
              continue;
            }
            if (palier) await majRelances(u.id, ajouterRelance(u, { p: palier, at: today, canal }));
            else await majRelances(u.id, [...(u.private_metadata?.demarrage || []), etape], "demarrage");
            relancesDuJour.add(u.id);
            pushedToday.add(u.id);
          }
        } catch (e) { await require("./alerting.cjs").reportServerError("Tâche planifiée — relance des inactifs", e); }
      }

      // Bilan du mois précédent (api/bilanMois.cjs) : le matin des 1er, 2 et 3 du mois
      let bilansMois = {};
      if (slot === "matin" && Number(today.slice(8, 10)) <= 3) {
        try { bilansMois = await require("./bilanMois.cjs").bilansDuMois(supabase, today, langueDuProfil); }
        catch (e) { await require("./alerting.cjs").reportServerError("Tâche planifiée — bilan du mois", e); }
      }

      for (const row of (remindersData || [])) {
        const { user_id, email, preferences, notif_log } = row;
        if (relancesDuJour.has(user_id)) continue;
        const prefs = preferences || {};
        const userConsents = consentMap[user_id] || {};
        const profile = profileMap[user_id] || {};
        const sub = subMap[user_id];

        // Déjà servi sur ce créneau aujourd'hui (exécution relancée) → pas de socle en plus
        if (notif_log?.history?.some(h => h.date === today && h.slot === slot)) pushedToday.add(user_id);

        const contact = emailConseilMap[user_id];
        const weather = (userConsents.notifications && (sub || contact)) || (userConsents.marketing && email)
          ? await getWeatherForUser(profile, user_id)
          : null;

        // ── État réel du parcours actif — MÊME source que Today.jsx (phaseParcours/useParcours) ──
        const parcoursRow = parcoursMap[user_id];
        let parcoursState = parcoursRow
          ? currentPhase({ type: parcoursRow.type, dateSemis: parcoursRow.date_semis, today })
          : null;
        if (parcoursState && parcoursState.termine) parcoursState = null; // aligné : phaseParcours() renvoie null si J>60

        // Décision UNIQUE du moteur (sert au push ET à l'email)
        const decision = decideNotification({
          profile, weather,
          reminderPrefs: prefs,
          history: actionsNotees[user_id],
          notifLog: notif_log,
          month, slot, today,
          serie: serieParCompte[user_id] || null,
          parcours: parcoursState,
          joursInactif: joursInactifMap[user_id] ?? 0,
          ligue: ligueCtx?.pour(user_id, profile) || null,
          annonce: annonceParCompte[user_id] || null,
          article: articlesSemaine[langueDe(profile?.langue)] || null,
          bilanMois: bilansMois[user_id] || null,
        });

        if (!decision) continue;

        // Heure choisie plus tardive (Paramètres → Mes notifications) : notification non urgente du matin mise de côté,
        // envoyée à son heure (envoyerNotifsEnAttente)
        const heureChoisie = (Number(profile.notifs?.heure) || PREFS_NOTIFS.heureDefaut) + ecartParis(profile); // à l'heure du jardin
        if (slot === "matin" && decision.priority !== 1 && heureChoisie > heureParis()
          && userConsents.notifications && (sub || contact)) {
          const { error: eAttente } = await supabase.from("reminders").update({
            notif_log: { history: [], ignored_streak: 0, ...notif_log, attente: { ...decision, date: today, envoi: instantParis(today, heureChoisie) } },
          }).eq("user_id", user_id);
          if (eAttente) await require("./alerting.cjs").reportServerError("Notification à l'heure choisie non enregistrée", new Error(eAttente.message), { user: user_id });
          else { pushedToday.add(user_id); differees++; }
          continue;
        }

        let logUpdated = notif_log;

        // ── PUSH : toute décision, si consentement + subscription ─────────────
        if (userConsents.notifications && sub) {
          try {
            await webpush.sendNotification(sub, JSON.stringify({
              title: decision.title,
              body:  decision.body,
              icon:  "/icon-192.png",
              tag:   decision.tag,
              url:   decision.url,
              actionRoute: decision.url,
              t:     jetonOuverture(user_id, today, decision.type),
            }));
            logUpdated = appendNotifLog(logUpdated, {
              date: today, priority: decision.priority, type: decision.type, slot,
            });
            pushSent++;
            pushedToday.add(user_id);
          } catch (e) {
            console.error("cron push:", user_id, e.message);
            await pruneSub(e, user_id);
            skipped++;
          }
        }

        // ── CONSEIL PAR EMAIL : même décision que le push, pour les comptes sans abonnement ──
        if (userConsents.notifications && !sub && contact) {
          try {
            if (await sendConseilEmail(contact, decision.title, decision.body,
              avecMesure(decision.url || "/today", jetonOuverture(user_id, today, decision.type)))) {
              logUpdated = appendNotifLog(logUpdated, {
                date: today, priority: decision.priority, type: decision.type, slot, channel: "email",
              });
              pushedToday.add(user_id);
            }
          } catch (e) { await require("./alerting.cjs").reportServerError("Tâche planifiée — conseils par email", e, { user: user_id }); }
        }

        // ── EMAIL : UNIQUEMENT urgences niveau 1, max 1/jour ──────────────────
        // Consentement marketing requis. Plafond via notif_log (email_sent flag du jour).
        if (decision.priority === 1 && userConsents.marketing && email) {
          const alreadyEmailedToday = (logUpdated && Array.isArray(logUpdated.history))
            ? logUpdated.history.some(h => h.date === today && h.channel === "email")
            : false;
          if (!alreadyEmailedToday) {
            try {
              await envoyerEmail(emailsCompte.messageCourt({ langue: profile.langue, email, titre: decision.title, texte: decision.body, genre: "alerte" }));
              logUpdated = appendNotifLog(logUpdated, {
                date: today, priority: 1, type: decision.type, slot, channel: "email",
              });
              emailSent++;
            } catch (e) { await require("./alerting.cjs").reportServerError("Tâche planifiée — alerte urgente par email", e, { user: user_id }); }
          }
        }

        // Persister le notif_log si modifié ; rappels d'entretien envoyés : lastSent à jour (intervalles KB)
        if (logUpdated !== notif_log) {
          const maintenant = new Date().toISOString();
          const prefsMaj = decision.rappels
            ? { ...prefs, ...Object.fromEntries(decision.rappels.map(id => [id, { ...prefs[id], lastSent: maintenant }])) }
            : prefs;
          await supabase.from("reminders")
            .update({ notif_log: logUpdated, preferences: prefsMaj, updated_at: maintenant })
            .eq("user_id", user_id);
        }
      }

      // ── SURVEILLANCE DES PARCOURS (fenêtre de semis) — créneau MATIN ────────
      // Pour chaque parcours 'en_attente_fenetre' : détecter l'ouverture de la
      // fenêtre (canSow) et notifier selon N12/N13 (ouverture + relance) et N14
      // (anticipation ~10-14j avant). La notif parcours s'AJOUTE à l'entretien.
      let parcoursSent = 0;
      if (slot === "matin") {
        try {
          const { messageFenetre } = require("./relances.cjs");
          const { data: parcoursData } = await supabase
            .from("parcours")
            .select("*")
            .eq("statut", "en_attente_fenetre");

          for (const p of (parcoursData || [])) {
            const profile = profileMap[p.user_id] || {};
            const sub = subMap[p.user_id];
            const consent = consentMap[p.user_id] || {};
            if (!consent.notifications || !sub || !paysCouvert(profile)) continue; // pas de push possible, ou pas de calendrier

            // Verdict pour AUJOURD'HUI (date du jour = candidat de semis)
            const verdict = canSow({ zoneKey: zoneDuJardin(profile), dateSemis: today, soilTempSource: "estime" });

            const ev = (p.etapes_validees && typeof p.etapes_validees === "object" && !Array.isArray(p.etapes_validees))
              ? p.etapes_validees : {};
            const suivi = ev.fenetre || { nbRappels: 0, premierRappel: null, dernierRappel: null, anticipe: false };

            let envoyer = false;
            const rappels = suivi.nbRappels || 0;

            // ── Fenêtre OUVERTE (feu_vert ou avertissement) → N12 / N13 ────────
            if (verdict.verdict === "feu_vert" || verdict.verdict === "avertissement") {
              // N13 : quotidien les 7 premiers jours, puis 1 fois tous les 3 jours
              const dernier = suivi.dernierRappel ? new Date(suivi.dernierRappel) : null;
              const joursDepuisDernier = dernier ? Math.floor((Date.now() - dernier.getTime()) / 86400000) : 999;
              envoyer = joursDepuisDernier >= (rappels < 7 ? 1 : 3);
              if (envoyer) {
                suivi.nbRappels = rappels + 1;
                suivi.premierRappel = suivi.premierRappel || today;
                suivi.dernierRappel = today;
              }
            }
            // ── Fenêtre PAS ENCORE ouverte → N14 (anticipation, 1 seule fois) ──
            else if (verdict.motif === "hors_saison" && !suivi.anticipe) {
              // On envoie l'anticipation une seule fois quand on approche (heuristique :
              // dès qu'un parcours en attente est vu et pas encore anticipé).
              envoyer = suivi.anticipe = true;
            }

            if (envoyer) {
              const notif = enLangue(profile.langue, () => messageFenetre({ regarnissage: p.type === "regarnissage", verdict, rappels }));
              try {
                await webpush.sendNotification(sub, JSON.stringify({
                  title: notif.title, body: notif.body,
                  icon: "/icon-192.png", tag: "mg360-parcours-fenetre",
                  url: "/parcours", actionRoute: "/parcours",
                }));
                await supabase.from("parcours")
                  .update({ etapes_validees: { ...ev, fenetre: suivi }, updated_at: new Date().toISOString() })
                  .eq("id", p.id);
                parcoursSent++;
              } catch (e) {
                console.error("cron parcours:", p.user_id, e.message);
                await pruneSub(e, p.user_id);
              }
            }
          }
        } catch (e) {
          require("./alerting.cjs").reportServerError("Tâche planifiée — surveillance parcours", e);
        }
      }

      // ── CLÔTURE AUTOMATIQUE des parcours terminés (J > 60) — créneau MATIN ──
      // Un parcours actif dont la date de semis dépasse 60 jours est considéré
      // terminé : on passe son statut à 'termine' pour libérer l'utilisateur
      // (plus de blocages d'entretien, carte Dashboard à jour).
      let parcoursTermines = 0;
      if (slot === "matin") {
        try {
          const limite = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10);
          const { data: aClore } = await supabase
            .from("parcours")
            .select("id")
            .eq("statut", "actif")
            .lt("date_semis", limite);
          for (const p of (aClore || [])) {
            const { error } = await supabase
              .from("parcours")
              .update({ statut: "termine", updated_at: new Date().toISOString() })
              .eq("id", p.id);
            if (!error) parcoursTermines++;
          }
        } catch (e) {
          require("./alerting.cjs").reportServerError("Tâche planifiée — clôture parcours", e);
        }
      }

      // ── RELANCE FIN D'ESSAI PREMIUM (email + push) — créneau MATIN ─────────
      // Essai = 7 jours à partir de la création du compte (api/premium.cjs) ; relance à J-2, J-1
      // et le dernier jour les comptes non abonnés, une seule fois par jalon.
      let trialRelances = 0;
      if (slot === "matin") {
        try {
          const { ESSAI_MS } = require("./premium.cjs");
          const clerkKey = process.env.CLERK_SECRET_KEY;
          for (const u of await getClerkUsers()) {
            const um = u.unsafe_metadata || {};
            const pm = u.public_metadata || {};
            if (!u.created_at) continue;
            if (pm.isSubscribed === true || pm.subscriptionStatus === "active"
                || pm.subscriptionStatus === "trialing" || clerkGuestActive(pm)) continue;

            const daysLeft = Math.ceil((u.created_at + ESSAI_MS - Date.now()) / 86400000);
            const jours = daysLeft === -1 ? 0 : daysLeft, flagKey = [0, 1, 2].includes(jours) ? `trialRemindedJ${jours}` : null;
            if (!flagKey || um[flagKey]) continue;

            const email  = primaryEmail(u);
            const sub    = subMap[u.id];
            const consent = consentMap[u.id] || {};
            const langue = langueDuProfil(u.id);

            if (consent.notifications && sub) {
              try {
                await webpush.sendNotification(sub, JSON.stringify({
                  ...emailsCompte.notificationFinEssai({ langue, jours }),
                  icon: "/icon-192.png", tag: "mg360-trial-end", url: "/subscribe", actionRoute: "/subscribe",
                }));
                pushedToday.add(u.id);
              } catch (e) { console.error("cron trial push:", u.id, e.message); await pruneSub(e, u.id); }
            }
            if (email) {
              try {
                await envoyerEmail(emailsCompte.finEssai({ langue, email, prenom: u.first_name, jours }));
              } catch (e) { await require("./alerting.cjs").reportServerError("Tâche planifiée — email de fin d'essai", e, { user: u.id }); }
            }
            try {
              await fetch(`https://api.clerk.com/v1/users/${u.id}/metadata`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json", Authorization: `Bearer ${clerkKey}` },
                body: JSON.stringify({ unsafe_metadata: { [flagKey]: true } }),
              });
            } catch (e) { console.error("cron trial flag:", u.id, e.message); }
            trialRelances++;
          }
        } catch (e) { await require("./alerting.cjs").reportServerError("Tâche planifiée — relances essai", e); }
      }

      // ── OFFRE SAISONNIÈRE + FIN DE BÊTA — emails, créneau MATIN ────────────
      // 1. Premium offert à date (bêta) : annonce à J-7 et J-1, avec l'offre en cours au lendemain.
      // 2. Période creuse en cours : 1 email de lancement par compte gratuit ayant accepté les
      //    offres (marketing), marqué dans Clerk (private_metadata.offreSaison) ; 25/jour max
      //    pour rester sous le quota Resend (100/jour, conseils par email compris).
      let offreEmails = 0;
      if (slot === "matin") {
        try {
          const { offreEnCours } = require("./offreSaison.cjs");
          const offre = offreEnCours();
          const saisonKey = offre && `${new Date().getMonth() < 6 && offre.nom === "hiver" ? new Date().getFullYear() - 1 : new Date().getFullYear()}-${offre.nom}`;
          let campagne = 0;

          for (const u of await getClerkUsers()) {
            const pm = u.public_metadata || {};
            const email = primaryEmail(u);
            if (!email) continue;
            const compte = { langue: langueDuProfil(u.id), email, prenom: u.first_name };

            // 1. Fin de bêta à J-7 / J-1
            if (pm.guestAccess === true && pm.guestUntil) {
              const joursRestants = Math.round((Date.parse(pm.guestUntil) - Date.parse(today)) / 86400000);
              if (joursRestants === 7 || joursRestants === 1) {
                const lendemain = new Date(Date.parse(pm.guestUntil) + 36 * 3600e3);
                await envoyerEmail(emailsCompte.finPremiumOffert({ ...compte, jours: joursRestants, fin: pm.guestUntil, offre: offreEnCours(lendemain) }));
                offreEmails++;
              }
              continue;
            }

            // 2. Lancement de l'offre saisonnière
            if (!offre || campagne >= 25 || relancesDuJour.has(u.id)) continue;
            if (!consentMap[u.id]?.marketing || (u.private_metadata || {}).offreSaison === saisonKey) continue;
            if (pm.isSubscribed === true || pm.subscriptionStatus === "active" || pm.subscriptionStatus === "trialing" || clerkGuestActive(pm)) continue;
            await envoyerEmail(emailsCompte.offreSaison({ ...compte, offre }));
            offreEmails++;
            await fetch(`https://api.clerk.com/v1/users/${u.id}/metadata`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.CLERK_SECRET_KEY}` },
              body: JSON.stringify({ private_metadata: { offreSaison: saisonKey } }),
            });
            campagne++;
          }
        } catch (e) { await require("./alerting.cjs").reportServerError("Tâche planifiée — emails offre saisonnière", e); }
      }

      // ── BOB : 3 QUESTIONS GRATUITES ÉPUISÉES → OFFRE PREMIUM — créneau MATIN ──
      // Comptes gratuits ayant posé leurs 3 questions du mois (rate_limits « bob_free »),
      // consentement offres (marketing) requis ; 1 email par mois au plus, marqué dans Clerk
      // (private_metadata.relanceBob = AAAA-MM) ; 15 par jour au plus (quota Resend).
      let relancesBob = 0;
      if (slot === "matin") {
        try {
          const { offreEnCours } = require("./offreSaison.cjs");
          const mois = today.slice(0, 7);
          const { data: questions, error } = await supabase.from("rate_limits").select("user_id")
            .eq("endpoint", "bob_free").gte("window_start", `${mois}-01`).limit(10000);
          if (error) throw new Error(error.message);
          const parCompte = {};
          for (const q of questions || []) parCompte[q.user_id] = (parCompte[q.user_id] || 0) + 1;
          const auMax = new Set(Object.keys(parCompte).filter(id => parCompte[id] >= 3));

          for (const u of auMax.size ? await getClerkUsers() : []) {
            if (relancesBob >= 15) break;
            if (!auMax.has(u.id) || relancesDuJour.has(u.id) || !consentMap[u.id]?.marketing) continue;
            const pm = u.public_metadata || {};
            if (pm.isSubscribed === true || pm.subscriptionStatus === "active" || pm.subscriptionStatus === "trialing" || clerkGuestActive(pm)) continue;
            if ((u.private_metadata || {}).relanceBob === mois) continue;
            const email = primaryEmail(u);
            if (!email) continue;

            await envoyerEmail(emailsCompte.questionsBob({ langue: langueDuProfil(u.id), email, prenom: u.first_name, offre: offreEnCours(), mois }));
            const m = await fetch(`https://api.clerk.com/v1/users/${u.id}/metadata`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.CLERK_SECRET_KEY}` },
              body: JSON.stringify({ private_metadata: { relanceBob: mois } }),
            });
            if (!m.ok) throw new Error(`Clerk : marquage de la relance Bob refusé (HTTP ${m.status}) pour ${u.id}`);
            relancesBob++;
          }
        } catch (e) { await require("./alerting.cjs").reportServerError("Tâche planifiée — relance Bob (3/3)", e); }
      }

      // ── RÉCOMPENSES DE PARRAINAGE — créneau MATIN (filleul actif 2 jours → 1 mois au parrain) ──
      let parrainsRecompenses = 0;
      if (slot === "matin") {
        try { parrainsRecompenses = await require("./parrainage.cjs").recompenserParrains(supabase); }
        catch (e) { await require("./alerting.cjs").reportServerError("Tâche planifiée — récompenses de parrainage", e); }
      }

      // ── ROBOTS GARDENA MIS AU REPOS LA VEILLE : planning relancé le matin, nouvel essai le soir ──
      let robotsRelances = 0;
      try { robotsRelances = await require("./equipements.cjs").reprendreRobotsGardena(supabase, (eq, relance) => alerterRobot(supabase, eq.user_id, eq.nom, relance)); }
      catch (e) { await require("./alerting.cjs").reportServerError("Tâche planifiée — reprise des robots Gardena", e); }

      // ── VISUELS ET VIDÉOS DES RÉSEAUX DE PLUS DE 3 SEMAINES — créneau MATIN (stockage de Supabase, api/medias.cjs) ──
      let mediasRetires = 0;
      if (slot === "matin") {
        try { mediasRetires = await require("./medias.cjs").menageReseaux(supabase); }
        catch (e) { await require("./alerting.cjs").reportServerError("Tâche planifiée — ménage des visuels des réseaux", e); }
      }

      // ── FIN DES PREMIUM OFFERTS À DATE (bêta…) — créneau MATIN ─────────────
      // Date de fin dépassée → user_access repasse en "approved" et Clerk perd
      // guestAccess/guestUntil. Les accès sans date (famille) ne sont jamais touchés.
      let premiumOffertsExpires = 0;
      if (slot === "matin") {
        try {
          const { todayParis } = require("./premium.cjs");
          const expired = new Set();
          const { data: rows } = await supabase.from("user_access")
            .select("user_id").eq("status", "guest").lt("guest_until", todayParis());
          for (const r of rows || []) expired.add(r.user_id);
          for (const u of await getClerkUsers()) {
            const pm = u.public_metadata || {};
            if (pm.guestAccess === true && !clerkGuestActive(pm)) expired.add(u.id);
          }
          for (const uid of expired) {
            await supabase.from("user_access")
              .update({ status: "approved", updated_at: new Date().toISOString() })
              .eq("user_id", uid).eq("status", "guest");
            const r = await fetch(`https://api.clerk.com/v1/users/${uid}/metadata`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.CLERK_SECRET_KEY}` },
              body: JSON.stringify({ public_metadata: { guestAccess: null, guestUntil: null } }),
            });
            if (!r.ok) throw new Error(`Clerk : retrait du Premium offert refusé (HTTP ${r.status}) pour ${uid}`);
            premiumOffertsExpires++;
          }
        } catch (e) { await require("./alerting.cjs").reportServerError("Tâche planifiée — fin des Premium offerts", e); }
      }

      // ── SOCLE QUOTIDIEN — 1 conseil gazon utile/jour — créneau MATIN ───────
      // Garantit au moins une notification/jour aux comptes consentants qui
      // n'ont pas déjà reçu de push (moteur intelligent ou relance essai).
      let baselineSent = 0;
      if (slot === "matin") {
        const astuce = (uid) => enLangue(langueDuProfil(uid), () => conseilDuJour(today, month, ligueCtx?.astuces));
        // Astuce du jour : seulement si ses préférences la permettent (thème « Astuces », rythme), dans un pays couvert
        const logParCompte = Object.fromEntries((remindersData || []).map(x => [x.user_id, x.notif_log]));
        const permisSocle = (uid) => paysCouvert(profileMap[uid]) && permisParPreferences("conseil_jour", profileMap[uid], logParCompte[uid], today);
        for (const s of (subsData || [])) {
          const uid = s.user_id;
          if (pushedToday.has(uid) || (joursInactifMap[uid] ?? 0) >= 7 || !permisSocle(uid)) continue;
          const consent = consentMap[uid] || {};
          if (!consent.notifications) continue;
          try {
            await webpush.sendNotification(s.subscription, JSON.stringify({
              ...astuce(uid), icon: "/icon-192.png",
              tag: "mg360-conseil-jour", url: "/today", actionRoute: "/today",
            }));
            pushedToday.add(uid);
            baselineSent++;
          } catch (e) { console.error("cron baseline:", uid, e.message); await pruneSub(e, uid); }
        }
        for (const [uid, contact] of Object.entries(emailConseilMap)) {
          if (pushedToday.has(uid) || (joursInactifMap[uid] ?? 0) >= 7 || !permisSocle(uid)) continue;
          try {
            const { title, body } = astuce(uid);
            if (await sendConseilEmail(contact, title, body)) pushedToday.add(uid);
          } catch (e) { await require("./alerting.cjs").reportServerError("Tâche planifiée — conseils par email", e, { user: uid }); }
        }
      }

      if (emailFallbackCapped) {
        await require("./alerting.cjs").reportServerError("Conseils par email — plafond atteint",
          new Error(`${emailFallbackCapped} conseil(s) non envoyé(s) : plafond de ${EMAIL_CONSEILS_PAR_CRENEAU} emails par créneau (quota Resend gratuit 100/jour)`));
      }

      // ── Ligue d'hiver : participations supprimées le 1er août qui suit la saison (règlement, CGU 6 g) — créneau MATIN ──
      if (slot === "matin") {
        try { await ligueHiver.purgerSaisonsTerminees(supabase, ligueHiver.jourParis()); }
        catch (e) { await require("./alerting.cjs").reportServerError("Tâche planifiée — ligue d'hiver", e); }
      }

      // ── Avis sur l'app : supprimés 2 ans après la réponse (politique de confidentialité 5.8) — créneau MATIN ──
      if (slot === "matin") {
        try { await require("./avis.cjs").purger(supabase); }
        catch (e) { await require("./alerting.cjs").reportServerError("Tâche planifiée — avis des utilisateurs", e); }
      }

      // ── RÉTENTION RGPD — photos de diagnostic > 90 jours — créneau MATIN ──
      let photosPurgees = 0;
      if (slot === "matin") {
        try {
          const { purgeOldDiagnosticPhotos } = require("./photoRetention.cjs");
          photosPurgees = (await purgeOldDiagnosticPhotos()).deleted;
        } catch (e) { await require("./alerting.cjs").reportServerError("Tâche planifiée — purge photos (RGPD 90 j)", e); }
      }

      // ── Ventes aux particuliers des autres pays de l'UE : seuil de TVA (ventesUE.cjs) — créneau MATIN ──
      if (slot === "matin") {
        try { await require("./ventesUE.cjs").relever(); }
        catch (e) { await require("./alerting.cjs").reportServerError("Tâche planifiée — ventes dans les autres pays de l'UE", e); }
      }

      // ── Copie de la base faite cette nuit (sauvegarde.cjs), même si pg_cron n'est jamais parti — créneau MATIN ──
      if (slot === "matin") {
        try { await require("./sauvegarde.cjs").verifierNuit(); }
        catch (e) { await require("./alerting.cjs").reportServerError("Sauvegarde de la base absente cette nuit", e); }
      }

      // ── Contrôle Groq — créneau MATIN : les modèles utilisés existent-ils encore ? ──
      if (slot === "matin") {
        try {
          const modeles = Object.values(require("./aiModels.cjs"));
          const r = await fetch("https://api.groq.com/openai/v1/models", { headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}` } });
          if (!r.ok) throw new Error(`Clé Groq refusée (HTTP ${r.status})`);
          const ids = new Set(((await r.json()).data || []).map(m => m.id));
          const missing = modeles.filter(m => !ids.has(m));
          if (missing.length) throw new Error(`Modèle(s) retiré(s) par Groq : ${missing.join(", ")} — mettre à jour api/aiModels.cjs`);
        } catch (e) { await require("./alerting.cjs").reportServerError("IA Groq indisponible", e); }
      }

      // ── Publications Facebook et Instagram validées dont l'heure est passée, en secours du déclencheur pg_cron (reseaux.cjs) ──
      let publications = 0;
      try { publications = await require("./reseaux.cjs").publierDues(supabase); }
      catch (e) { await require("./alerting.cjs").reportServerError("Publications réseaux en échec", e, { "Créneau": slot }); }

      // ── Email du vendredi validé (api/emailSemaine.cjs), en secours du déclencheur pg_cron ; le MATIN, durées de conservation et
      // emails de saison des 10 prochains jours inscrits dans Pilotage (api/emailsProgramme.cjs) ──
      let emails = 0;
      try {
        const emailSemaine = require("./emailSemaine.cjs");
        emails = await emailSemaine.envoyerDu(supabase);
        if (slot === "matin") {
          await emailSemaine.entretien(supabase);
          await require("./emailsProgramme.cjs").inscrireCampagnes(supabase);
        }
      } catch (e) { await require("./alerting.cjs").reportServerError("Email du vendredi — tâche planifiée", e, { "Créneau": slot }); }

      // ── Alerte « première tonte », le MATIN : durées de conservation (alerteTonte.cjs) ──
      if (slot === "matin") {
        try { await require("./alerteTonte.cjs").entretien(supabase); }
        catch (e) { await require("./alerting.cjs").reportServerError("Alerte première tonte — tâche du matin", e); }
      }

      // ── « Trouver un pro », le MATIN : demandes proposées aux pros suivants, relances, Premium offert, durées de conservation (pros.cjs) ──
      if (slot === "matin") {
        try { await require("./pros.cjs").entretien(supabase); }
        catch (e) { await require("./alerting.cjs").reportServerError("Trouver un pro — tâche du matin", e); }
      }

      // ── Veille de marque — créneau SOIR : noms de domaine proches de Mongazon360 (veilleMarque.cjs) ──
      if (slot === "soir") {
        try { await require("./veilleMarque.cjs").veilleDomaines(today); }
        catch (e) { await require("./alerting.cjs").reportServerError("Veille de marque en échec", e); }
      }

      // ── Signal de vie + contrôle : le soir, vérifier que la tâche du matin a tourné ──
      const alerting = require("./alerting.cjs");
      if (slot === "soir") {
        const matin = await alerting.getStatus("cron_matin");
        if (matin?.value?.date !== today) {
          await alerting.reportServerError("Tâche planifiée du matin non exécutée",
            new Error(`Aucune exécution du créneau matin le ${today} (dernière : ${matin?.value?.date || "jamais"})`));
        }
      }
      await alerting.setStatus(`cron_${slot}`, { date: today, at: new Date().toISOString(), pushSent, emailSent, emailFallbackSent, photosPurgees });

      console.log(`[CRON ${slot}] reminders:`, remindersData?.length || 0, "pushSent:", pushSent, "emailSent:", emailSent, "emailFallbackSent:", emailFallbackSent, "skipped:", skipped, "parcoursSent:", parcoursSent, "parcoursTermines:", parcoursTermines, "trialRelances:", trialRelances, "baselineSent:", baselineSent, "premiumOffertsExpires:", premiumOffertsExpires, "offreEmails:", offreEmails, "relancesPush:", relancesPush, "relancesEmail:", relancesEmail, "relancesBob:", relancesBob, "photosPurgees:", photosPurgees, "parrainsRecompenses:", parrainsRecompenses, "robotsRelances:", robotsRelances, "mediasRetires:", mediasRetires, "publications:", publications, "emails:", emails, "differees:", differees, "differeesEnvoyees:", differeesEnvoyees);
      return res.json({ success: true, date: today, slot, pushSent, emailSent, emailFallbackSent, skipped, parcoursSent, parcoursTermines, trialRelances, baselineSent, premiumOffertsExpires, offreEmails, relancesPush, relancesEmail, relancesBob, photosPurgees, parrainsRecompenses, robotsRelances, mediasRetires, publications, emails, differees, differeesEnvoyees, reminders: remindersData?.length || 0 });
    } catch (e) {
      await require("./alerting.cjs").reportServerError("Tâche planifiée en échec", e, { "Créneau": req.query.slot || "matin" });
      return res.status(500).json({ error: e.message });
    }
  }

  if (req.method !== "POST") return res.status(405).end();

  const { type } = req.query;

  // ════════════════════════════════════════════════════════════════════════
  // PUBLICATIONS — appelé toutes les 15 min par pg_cron (Supabase PROD) : publie les publications Facebook et Instagram
  // validées dont l'heure est passée (sans effet sinon ; une publication n'est jamais publiée deux fois, reseaux.cjs) ;
  // à partir de 21 h (heure de Paris), une fois par jour, statistiques des réseaux (abonnés, résultats des publications)
  // POST /api/send?type=publications   en-tête Authorization: Bearer <secret Supabase Vault « tache_publications »>
  // ════════════════════════════════════════════════════════════════════════
  if (type === "publications") {
    try {
      const { createClient } = require("@supabase/supabase-js");
      const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
      if (!await tacheDeLaBase(req, supabase)) return res.status(401).json({ error: "Non autorisé" });
      const debut = Date.now();
      const publications = await require("./reseaux.cjs").publierDues(supabase);
      // Notifications du matin à l'heure choisie dont l'heure est venue
      let notifs = 0;
      try { notifs = await envoyerNotifsEnAttente(supabase); }
      catch (e) { await require("./alerting.cjs").reportServerError("Notification à l'heure choisie non envoyée", e, { "Déclencheur": "pg_cron" }); }
      // Email du vendredi validé dont l'heure est passée (api/emailSemaine.cjs), dans le temps qui reste avant 50 s
      let emails = 0;
      const reste = Math.min(30000, 50000 - (Date.now() - debut));
      if (reste > 5000) {
        try { emails = await require("./emailSemaine.cjs").envoyerDu(supabase, { budgetMs: reste }); }
        catch (e) { await require("./alerting.cjs").reportServerError("Email du vendredi — envoi en échec", e, { "Déclencheur": "pg_cron" }); }
        // Emails de bienvenue des nouveaux abonnés (api/emailsProgramme.cjs)
        try { emails += await require("./emailsProgramme.cjs").envoyerBienvenue(supabase); }
        catch (e) { await require("./alerting.cjs").reportServerError("Emails de bienvenue des abonnés — envoi en échec", e, { "Déclencheur": "pg_cron" }); }
      }
      // Alertes « première tonte » du jour, d'après la météo de chaque commune (api/alerteTonte.cjs)
      const resteAlertes = Math.min(20000, 45000 - (Date.now() - debut));
      if (resteAlertes > 5000) {
        try { emails += await require("./alerteTonte.cjs").envoyerDu(supabase, { budgetMs: resteAlertes }); }
        catch (e) { await require("./alerting.cjs").reportServerError("Alerte première tonte — envois du jour", e, { "Déclencheur": "pg_cron" }); }
      }
      // Statistiques des réseaux, une fois par jour à partir de 21 h (heure de Paris), dans le temps qui reste (reseaux.cjs)
      let stats = null;
      const resteStats = Math.min(25000, 52000 - (Date.now() - debut));
      const heure = parseInt(new Date().toLocaleTimeString("sv-SE", { timeZone: "Europe/Paris" }), 10);
      if (resteStats > 10000 && heure >= 21) {
        try { stats = await require("./reseaux.cjs").statsDuJour(supabase, { budgetMs: resteStats }); }
        catch (e) { await require("./alerting.cjs").reportServerError("Statistiques des réseaux en échec", e, { "Déclencheur": "pg_cron" }); }
      }
      return res.json({ success: true, publications, notifs, emails, stats: stats ? stats.publications : null });
    } catch (e) {
      await require("./alerting.cjs").reportServerError("Publications réseaux en échec", e, { "Déclencheur": "pg_cron" });
      return res.status(500).json({ error: e.message });
    }
  }

  // ════════════════════════════════════════════════════════════════════════
  // ARROSAGES — appelé chaque minute par pg_cron, seulement tant qu'une vanne ouverte par l'app attend son arrêt (vannes
  // sans durée : api/equipements.cjs, couperArrosages) : arrêts dus envoyés, fermetures vérifiées, utilisateur prévenu
  // POST /api/send?type=arrosages   en-tête Authorization: Bearer <secret Supabase Vault « tache_publications »>
  // ════════════════════════════════════════════════════════════════════════
  if (type === "arrosages") {
    try {
      const { createClient } = require("@supabase/supabase-js");
      const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
      if (!await tacheDeLaBase(req, supabase)) return res.status(401).json({ error: "Non autorisé" });
      const ouvertes = await require("./equipements.cjs").couperArrosages(supabase,
        { prevenir: (eq, vanne, fermee) => alerterVanne(supabase, eq.user_id, vanne.nom, fermee) });
      return res.json({ success: true, a_verifier: ouvertes.length });
    } catch (e) {
      await require("./alerting.cjs").reportServerError("Arrosage — arrêt automatique des vannes en échec", e, { "Déclencheur": "pg_cron" });
      return res.status(500).json({ error: e.message });
    }
  }

  // ════════════════════════════════════════════════════════════════════════
  // SAUVEGARDE — appelé chaque nuit par pg_cron (Supabase PROD) : copie chiffrée de la base, relue et contrôlée, gardée
  // 30 jours (api/sauvegarde.cjs) ; remise en place : docs/sauvegarde.md
  // POST /api/send?type=sauvegarde   en-tête Authorization: Bearer <secret Supabase Vault « tache_publications »>
  // ════════════════════════════════════════════════════════════════════════
  if (type === "sauvegarde") {
    try {
      const { createClient } = require("@supabase/supabase-js");
      if (!await tacheDeLaBase(req, createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY))) return res.status(401).json({ error: "Non autorisé" });
      return res.json({ success: true, ...await require("./sauvegarde.cjs").executer(req.body) });
    } catch (e) {
      await require("./alerting.cjs").reportServerError("Sauvegarde de la base en échec", e, { "Action": req.body?.action || "copie de la nuit" });
      return res.status(500).json({ error: e.message });
    }
  }

  // ════════════════════════════════════════════════════════════════════════
  // GUEST-STATUS — l'utilisateur a-t-il un accès invité ? (lecture SERVEUR)
  // POST /api/send?type=guest-status   Bearer Clerk obligatoire
  // Lit user_access en service_role → contourne le RLS (fiable au rechargement).
  // ════════════════════════════════════════════════════════════════════════
  if (type === "guest-status") {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader?.startsWith("Bearer ")) return res.status(401).json({ error: "Token manquant", isGuest: false });
      const userId = await require("./auth.cjs").verifiedUserId(req);
      if (!userId) return res.status(401).json({ error: "Token invalide", isGuest: false });

      const { createClient } = require("@supabase/supabase-js");
      const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
      const { data } = await supabase
        .from("user_access")
        .select("status, guest_until")
        .eq("user_id", userId)
        .maybeSingle();

      return res.json({ status: data?.status || null, isGuest: require("./premium.cjs").rowGuestActive(data) });
    } catch (e) {
      console.error("[send] guest-status:", e.message);
      return res.status(500).json({ error: e.message, isGuest: false });
    }
  }


  // ════════════════════════════════════════════════════════════════════════
  // VALIDATE-GUEST — Valide un code invité → user_access.status = "guest"
  // POST /api/send?type=validate-guest   body: { code }   Bearer Clerk obligatoire
  // Tout est serveur (service_role) : le client n'accède jamais à guest_codes.
  // ════════════════════════════════════════════════════════════════════════
  if (type === "validate-guest") {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader?.startsWith("Bearer ")) {
        return res.status(401).json({ error: "Token manquant" });
      }
      const userId = await require("./auth.cjs").verifiedUserId(req);
      if (!userId) return res.status(401).json({ error: "Token JWT invalide" });

      const rawCode = (req.body?.code || "").trim();
      if (!rawCode) return res.status(400).json({ ok: false, error: aTraduire("Code manquant") });

      const { createClient } = require("@supabase/supabase-js");
      const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

      // 1. Récupérer le code (correspondance exacte, sensible à la casse)
      const { data: gc, error: gcErr } = await supabase
        .from("guest_codes")
        .select("*")
        .eq("code", rawCode)
        .maybeSingle();

      if (gcErr) return res.status(500).json({ ok: false, error: "Erreur lecture code" });
      if (!gc)   return res.status(404).json({ ok: false, error: aTraduire("Code invalide") });

      // 2. Vérifications de validité
      if (gc.actif === false) {
        return res.status(403).json({ ok: false, error: aTraduire("Ce code n'est plus actif") });
      }
      if (gc.expires_at && new Date(gc.expires_at).getTime() < Date.now()) {
        return res.status(403).json({ ok: false, error: aTraduire("Ce code a expiré") });
      }
      if (gc.max_uses != null && (gc.uses_count || 0) >= gc.max_uses) {
        return res.status(403).json({ ok: false, error: aTraduire("Ce code a atteint sa limite d'utilisation") });
      }

      // 3. Écrire l'accès invité (select-then-update/insert) — AVEC contrôle d'erreur
      const nowIso = new Date().toISOString();
      const { data: existing } = await supabase
        .from("user_access")
        .select("user_id")
        .eq("user_id", userId)
        .maybeSingle();

      let writeErr = null;
      if (existing) {
        const { error } = await supabase.from("user_access")
          .update({ status: "guest", guest_code: gc.code, guest_until: gc.access_until || null, guest_label: gc.label || null, approved_at: nowIso, updated_at: nowIso })
          .eq("user_id", userId);
        writeErr = error;
      } else {
        const { error } = await supabase.from("user_access")
          .insert({ user_id: userId, status: "guest", guest_code: gc.code, guest_until: gc.access_until || null, guest_label: gc.label || null, approved_at: nowIso, updated_at: nowIso });
        writeErr = error;
      }

      if (writeErr) {
        // L'écriture a échoué → on le DIT, au lieu de prétendre que c'est validé
        console.error("[send] validate-guest write error:", writeErr.message);
        return res.status(500).json({ ok: false, error: `Écriture accès échouée : ${writeErr.message}` });
      }

      // 4. Vérifier que la ligne est bien en "guest" (lecture de contrôle)
      const { data: check } = await supabase
        .from("user_access")
        .select("status")
        .eq("user_id", userId)
        .maybeSingle();
      if (check?.status !== "guest") {
        return res.status(500).json({ ok: false, error: "Statut non confirmé après écriture" });
      }

      // 5. Marquer le Premium invité dans Clerk publicMetadata (chemin fiable,
      //    identique à un abonné Stripe — lu instantanément par useUser au rechargement).
      try {
        await fetch(`https://api.clerk.com/v1/users/${userId}/metadata`, {
          method:  "PATCH",
          headers: { "Authorization": `Bearer ${process.env.CLERK_SECRET_KEY}`, "Content-Type": "application/json" },
          body:    JSON.stringify({ public_metadata: { guestAccess: true, guestUntil: gc.access_until || null } }),
        });
      } catch (e) {
        console.warn("[send] validate-guest clerk metadata:", e.message);
      }

      // 6. Incrémenter le compteur d'utilisation du code
      await supabase.from("guest_codes")
        .update({ uses_count: (gc.uses_count || 0) + 1 })
        .eq("id", gc.id);

      return res.json({ ok: true, message: "Code invité validé — accès Premium activé" });
    } catch (e) {
      console.error("[send] validate-guest:", e.message);
      return res.status(500).json({ ok: false, error: e.message });
    }
  }

  // ════════════════════════════════════════════════════════════════════════
  // PARRAINAGE — code de l'utilisateur et code utilisé à l'inscription (api/parrainage.cjs)
  // POST /api/send?type=parrainage  { action: "mon-code" } | { action: "utiliser", code }   Bearer Clerk
  // ════════════════════════════════════════════════════════════════════════
  if (type === "parrainage") {
    const userId = await require("./auth.cjs").verifiedUserId(req);
    if (!userId) return res.status(401).json({ error: "Connexion requise" });
    const P = require("./parrainage.cjs");
    const { createClient } = require("@supabase/supabase-js");
    const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
    const { action, code } = req.body || {};
    try {
      if (action === "mon-code") return res.json(await P.monCode(sb, userId));
      if (action === "utiliser") {
        try {
          return res.json(await P.utiliserCode(sb, userId, code));
        } catch (e) {
          if (e.code) throw e; // erreur de base → alerte ; sinon message lisible pour l'utilisateur
          return res.status(400).json({ error: e.message });
        }
      }
      return res.status(400).json({ error: "Action inconnue" });
    } catch (e) {
      await require("./alerting.cjs").reportServerError("Parrainage en échec", e, { "Utilisateur": userId, "Action": action || "?" });
      return res.status(500).json({ error: "Erreur serveur, réessaie plus tard" });
    }
  }

  // ════════════════════════════════════════════════════════════════════════
  // BIENVENUE — email de bienvenue après l'inscription (transactionnel, une seule fois)
  // POST /api/send?type=bienvenue — Bearer Clerk obligatoire ; langue de l'app ; envoi marqué dans privateMetadata
  // ════════════════════════════════════════════════════════════════════════
  if (type === "bienvenue") {
    try {
      const userId = await require("./auth.cjs").verifiedUserId(req);
      if (!userId) return res.status(401).json({ error: "Connexion requise" });
      const { createClerkClient } = require("@clerk/backend");
      const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
      const u = await clerk.users.getUser(userId);
      const email = u.primaryEmailAddress?.emailAddress || u.emailAddresses?.[0]?.emailAddress;
      // Comptes de moins de 7 jours seulement, et jamais deux fois
      if (!email || u.privateMetadata?.bienvenueAt || Date.now() - u.createdAt > 7 * 86400000) return res.status(204).end();
      await clerk.users.updateUserMetadata(userId, { privateMetadata: { bienvenueAt: new Date().toISOString() } });
      const today = new Date().toISOString().slice(0, 10);
      await envoyerEmail(emailsCompte.bienvenue({ langue: req.body?.langue, email, prenom: u.firstName, jeton: jetonOuverture(userId, today, "bienvenue") }));
      try { // trace de l'envoi pour la mesure des clics (ligne de rappels créée à la première connexion)
        const { createClient } = require("@supabase/supabase-js");
        const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
        const { data: rem } = await supabase.from("reminders").select("notif_log").eq("user_id", userId).maybeSingle();
        if (rem) await supabase.from("reminders").update({
          notif_log: require("./notificationEngine.cjs").appendNotifLog(rem.notif_log, { date: today, priority: 5, type: "bienvenue", channel: "email" }),
          updated_at: new Date().toISOString(),
        }).eq("user_id", userId);
      } catch (e) { console.warn("bienvenue : trace de l'envoi impossible", e.message); }
      return res.status(204).end();
    } catch (e) {
      await require("./alerting.cjs").reportServerError("Email de bienvenue en échec", e);
      return res.status(500).json({ error: "Envoi impossible" });
    }
  }

  // ════════════════════════════════════════════════════════════════════════
  // LIGUE D'HIVER — défi et quiz de la semaine (api/ligueHiver.cjs)
  // POST /api/send?type=ligue { action: "etat" | "defi" | "quiz", semaine, reponses } — Bearer Clerk obligatoire
  // ════════════════════════════════════════════════════════════════════════
  if (type === "ligue") return require("./ligueHiver.cjs").handler(req, res);

  // ════════════════════════════════════════════════════════════════════════
  // PARTENAIRES — formulaire de la page /partenaires (paysagistes, jardiniers) : api/partenaires.cjs
  // POST /api/send?type=partenaire { entreprise, contact, email, telephone, code_postal, services[], … } — public
  // ════════════════════════════════════════════════════════════════════════
  if (type === "partenaire") return require("./partenaires.cjs").handler(req, res);

  // ════════════════════════════════════════════════════════════════════════
  // TROUVER UN PRO — liste d'attente (encart « Besoin d'un pro ? » des articles et du diagnostic) : api/trouverUnPro.cjs
  // POST /api/send?type=pro-attente { email, code_postal, travaux[], source, page, campagne } — public (Bearer Clerk facultatif)
  // ════════════════════════════════════════════════════════════════════════
  if (type === "pro-attente") return require("./trouverUnPro.cjs").handler(req, res);

  // ═════════════════════════════════════════════════════════════════
  // TROUVER UN PRO — demandes des particuliers (page /trouver-un-pro) et espace des paysagistes partenaires (page /pro) : api/pros.cjs
  // POST /api/send?type=pro { action, jeton, … } — public ; chacun retrouve sa demande ou son espace par le jeton de ses emails
  // ═════════════════════════════════════════════════════════════════
  if (type === "pro") return require("./pros.cjs").handler(req, res);

  // ════════════════════════════════════════════════════════════════════════
  // EMAIL DU VENDREDI — « Le conseil de la semaine » (encart des articles Conseils, page /email) : api/emailSemaine.cjs
  // POST /api/send?type=email { action: "inscription" | "confirmer" | "desinscrire" | "reinscrire", … } — public
  // POST /api/send?type=email&action=desinscrire&jeton=… — désinscription en un clic des messageries (RFC 8058)
  // ════════════════════════════════════════════════════════════════════════
  if (type === "email") return require("./emailSemaine.cjs").handler(req, res);

  // ════════════════════════════════════════════════════════════════════════
  // ALERTE « PREMIÈRE TONTE » — par email, sans compte (page « Le calendrier de ma pelouse », accueil visiteur) : api/alerteTonte.cjs
  // POST /api/send?type=premiere-tonte { action: "demander" | "confirmer" | "arreter", … } — public ; …&action=arreter&jeton=… :
  // arrêt en un clic des messageries (RFC 8058)
  // ════════════════════════════════════════════════════════════════════════
  if (type === "premiere-tonte") return require("./alerteTonte.cjs").handler(req, res);

  // ════════════════════════════════════════════════════════════════════════
  // AVIS SUR L'APP — carte « Mongazon360 t'aide-t-il ? » de l'accueil, après 14 jours d'utilisation : api/avis.cjs
  // POST /api/send?type=avis { note: 1 à 5, manque, langue } — Bearer Clerk obligatoire
  // ════════════════════════════════════════════════════════════════════════
  if (type === "avis") return require("./avis.cjs").handler(req, res);

  // ════════════════════════════════════════════════════════════════════════
  // CONTRAT PREMIUM — résiliation (/resilier) et rétractation (/renoncer), sans connexion : api/contratPremium.cjs
  // POST /api/send?type=contrat { geste, nom, email, contrat, fin, date, motif, langue, piege } — Bearer Clerk facultatif
  // ════════════════════════════════════════════════════════════════════════
  if (type === "contrat") return require("./contratPremium.cjs").handler(req, res);

  // ════════════════════════════════════════════════════════════════════════
  // CUSTOMER-PORTAL — Lien Stripe Customer Portal (mention 10 avocat)
  // POST /api/send?type=customer-portal — Bearer Clerk obligatoire
  // ════════════════════════════════════════════════════════════════════════
  if (type === "customer-portal") {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader?.startsWith("Bearer ")) {
        return res.status(401).json({ error: "Token manquant" });
      }

      const userId = await require("./auth.cjs").verifiedUserId(req);

      if (!userId) return res.status(401).json({ error: "Token JWT invalide" });

      // ── Vérification user existe côté Clerk Admin API ─────────────────
      const verifyRes = await fetch(`https://api.clerk.com/v1/users/${userId}`, {
        headers: { "Authorization": `Bearer ${process.env.CLERK_SECRET_KEY}` },
      });
      if (!verifyRes.ok) return res.status(401).json({ error: "User Clerk introuvable" });
      const clerkUser = await verifyRes.json();
      const email = clerkUser.email_addresses?.[0]?.email_address;
      if (!email) return res.status(400).json({ error: "Email Clerk introuvable" });

      // ── Trouver le customer Stripe par email ───────────────────────────
      const Stripe = require("stripe");
      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

      const customers = await stripe.customers.list({ email, limit: 1 });
      if (!customers.data.length) {
        return res.status(404).json({ error: aTraduire("Aucun abonnement trouvé pour ton adresse email") });
      }
      const customerId = customers.data[0].id;

      // ── Créer une session du Customer Portal ───────────────────────────
      const portalSession = await stripe.billingPortal.sessions.create({
        customer: customerId,
        return_url: `${process.env.VITE_APP_URL || "https://mongazon360.fr"}/parametres`,
      });

      return res.json({ url: portalSession.url });
    } catch (e) {
      // Le portail est la résiliation en ligne promise par les CGV (article 5 d) : une panne doit être connue
      await require("./alerting.cjs").reportServerError("Abonnement — portail de gestion et de résiliation indisponible", e);
      return res.status(500).json({ error: e.message });
    }
  }

  // ── SAVE-SUB (souscription push → Supabase) ───────────────────────────────
  if (type === "save-sub") {
    try {
      const user = await require("./auth.cjs").getAuthUser(req);
      if (!user) return res.status(401).json({ error: "Authentification requise" });
      const userId = user.id; // identité vérifiée — jamais celle envoyée par le client
      const { subscription } = req.body || {};
      if (!subscription?.endpoint) throw new Error("Données manquantes");
      const { createClient } = require("@supabase/supabase-js");
      const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
      await supabase.from("push_subscriptions").upsert(
        { user_id: userId, subscription, updated_at: new Date().toISOString() },
        { onConflict: "user_id" }
      );
      return res.json({ success: true });
    } catch (e) {
      console.error("save-sub:", e.message);
      return res.status(500).json({ error: e.message });
    }
  }

  // ── ALERT — erreur remontée par l'application (usePilotage / ErrorBoundary) ──
  // Stockage error_events + email dédoublonné côté serveur (api/alerting.cjs).
  if (type === "alert") {
    const { kind, message, severity, path, userId, userAgent, details } = req.body || {};
    if (!kind || !message) return res.status(400).json({ error: "kind et message requis" });
    const { recordError } = require("./alerting.cjs");
    const r = await recordError({
      source: "client",
      severity: ["warning", "info"].includes(severity) ? severity : "error", // info = mesure, sans email
      kind, message, path, userId, userAgent, details,
    });
    return res.json({ success: true, ...r });
  }

  // ── ALERT-TEST — bouton « Tester l'alerte email » du Pilotage (admin) ──────
  if (type === "alert-test") {
    const { recordError } = require("./alerting.cjs");
    const { isAdminRequest } = require("./auth.cjs");
    if (!(await isAdminRequest(req))) return res.status(403).json({ error: "Accès admin uniquement" });
    const r = await recordError({
      source: "server", severity: "info", kind: "Test du système d'alerte",
      message: "Test manuel depuis le Pilotage — la chaîne d'alerte (base + email) fonctionne.",
      details: { "Déclencheur": "Pilotage → Services" },
    }, { forceEmail: true });
    return res.json({ success: r.emailed, ...r, ...(r.emailed ? {} : { error: "Email non envoyé (voir journaux Vercel)" }) });
  }

  // ── NOTIFICATION-TEST — confirmation après activation (sur l'abonnement de l'appelant) ──
  if (type === "notification-test") {
    try {
      const user = await require("./auth.cjs").getAuthUser(req);
      if (!user) return res.status(401).json({ error: "Authentification requise" });
      const { createClient } = require("@supabase/supabase-js");
      const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
      const { data } = await supabase.from("push_subscriptions").select("subscription").eq("user_id", user.id).maybeSingle();
      if (!data?.subscription) return res.status(404).json({ error: "Aucun abonnement" });

      const webpush = require("web-push");
      webpush.setVapidDetails(process.env.VAPID_EMAIL || "mailto:contact@mongazon360.fr",
        process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
      await webpush.sendNotification(data.subscription, JSON.stringify({
        title: "🌿 Mongazon360", body: enLangue(req.body?.langue, () => t("C'est activé ! Bob t'enverra ses conseils ici.")),
        icon: "/icon-192.png", tag: "test", url: "/", actionRoute: "/",
      }));
      return res.json({ success: true });
    } catch (e) {
      await require("./alerting.cjs").reportServerError("Notification de test en échec", e);
      return res.status(500).json({ error: e.message });
    }
  }

  // ── NOTIF-OPEN — clic sur une notification (service worker), jeton signé ──
  // Marque l'envoi « ouvert » dans reminders.notif_log (taux d'ouverture dans Pilotage).
  if (type === "notif-open") {
    try {
      const jeton = require("./notifOpen.cjs").lireJeton(req.body?.t);
      if (!jeton) return res.status(400).json({ error: "Jeton invalide" });
      const email = req.body?.canal === "email"; // lien d'un email : « clic » ; sinon notification push : « ouverte »
      const { createClient } = require("@supabase/supabase-js");
      const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
      const { data } = await supabase.from("reminders").select("notif_log").eq("user_id", jeton.userId).maybeSingle();
      const log = data?.notif_log;
      let modifie = false;
      const history = (log?.history || []).map(h => {
        if (h.date !== jeton.date || h.type !== jeton.type) return h;
        if (email ? h.channel !== "email" || h.clic : h.channel || h.opened) return h;
        modifie = true;
        return email ? { ...h, clic: true } : { ...h, opened: true };
      });
      if (modifie) await supabase.from("reminders").update({ notif_log: { ...log, history } }).eq("user_id", jeton.userId);
      return res.status(204).end();
    } catch (e) {
      await require("./alerting.cjs").reportServerError("Notifications — enregistrement d'une ouverture", e);
      return res.status(500).json({ error: e.message });
    }
  }

  // ── PARCOURS (Création / Regarnissage) — expose le moteur au front ────────
  // ?type=parcours-cansow : analyse de fenêtre (canSow) — lecture seule, aucun écrit
  if (type === "parcours-cansow") {
    try {
      const { canSow } = require("./parcoursEngine.cjs");
      const { lat, lon, zoneKey, soilTemp, dateSemis, soilTempSource } = req.body || {};
      const verdict = canSow({ lat, lon, zoneKey, soilTemp, dateSemis, soilTempSource });
      return res.json({ success: true, verdict });
    } catch (e) {
      console.error("parcours-cansow:", e.message);
      return res.status(500).json({ error: e.message });
    }
  }

  // ?type=parcours-current : phase courante + blocages (currentPhase) — lecture seule
  if (type === "parcours-current") {
    try {
      const { currentPhase } = require("./parcoursEngine.cjs");
      const { parcoursType, dateSemis, today } = req.body || {};
      const state = currentPhase({ type: parcoursType, dateSemis, today });
      return res.json({ success: true, state });
    } catch (e) {
      console.error("parcours-current:", e.message);
      return res.status(500).json({ error: e.message });
    }
  }

  return res.status(400).json({ error: "Type inconnu" });
};
