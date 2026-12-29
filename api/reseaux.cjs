// api/reseaux.cjs
// Publication automatique des lots de comm sur la page Facebook et le compte Instagram de Mongazon360 (Graph API de Meta).
// Table publications (accès serveur uniquement) : lot préparé chaque samedi pour la semaine suivante, validé par Jordan
// dans Pilotage → Réseaux (api/stats.js ?type=publications), publié le jour et à l'heure prévus (heure de Paris) : appel de
// api/send.js ?type=publications toutes les 15 min par pg_cron (Supabase PROD), tâches planifiées de Vercel en secours.
// Clé META_PAGE_TOKEN (Vercel) : jeton d'un utilisateur système du portefeuille business, sans expiration (ou jeton de la
// page) ; le compte Instagram professionnel est celui relié à la page. Visuels JPEG et vidéos MP4 publics, rangés dans le
// stockage de Supabase (api/medias.cjs) et lus par Meta à leur adresse directe au moment de publier.
// Vidéo (colonne video, demande de Jordan du 7/11/2026) : publiée en Reel sur Facebook et Instagram, le visuel servant de
// couverture. Meta traite la vidéo avant de la publier : la publication l'attend au plus ATTENTE_REEL_MS, dans la limite du
// budget du passage (BUDGET_PASSAGE_MS), puis passe au statut « traitement » et se termine à un passage suivant de la tâche
// (toutes les 15 min).
// Instagram (visuel ou Reel) : conteneur noté dès sa création et publié une seule fois. Meta sans réponse pendant l'étape
// Instagram (Reel du 9/12/2026, en ligne malgré un délai dépassé) : alerte, puis vérification au passage suivant, où un
// conteneur déjà publié n'est jamais republié. Sans réponse pendant l'envoi à Facebook : erreur (un nouvel essai automatique
// pourrait la publier deux fois).
// Voix de synthèse (colonne ia, vidéos de Bob depuis le 18/11/2026) : Meta demande que la vidéo soit déclarée, elle porte
// alors l'étiquette « Infos sur l'IA » sur Facebook et Instagram (is_ai_generated).
// Marque qui nous rémunère (colonne collaboration, liens d'affiliation compris) : Meta demande sa mention « Collaboration
// commerciale », posée sur Instagram à la publication (is_paid_partnership) ; aucune option de l'API pour un Reel Facebook.
// Elle est toujours écrite aussi dans la vidéo et en tête du texte : si Meta la refuse, la publication part et une alerte le dit.

const { adresseDirecte } = require("./medias.cjs");

const META = "https://graph.facebook.com/v26.0";
const ENVOI_VIDEO = "https://rupload.facebook.com/video-upload/v26.0";
const IMAGE_TEST = "https://mongazon360.fr/images/conseils/regarnissage-avant-apres.jpg";
const ATTENTE_REEL_MS = 30000;
const ATTENTE_VISUEL_MS = 15000;
// Un passage s'arrête de lui-même après ce budget : la fonction est coupée à 60 s (maxDuration de api/send.js et de
// api/stats.js), ce qui laissait une publication « en cours » sans suite (Reel du 25/11/2026 publié sur Facebook, pas sur
// Instagram)
const BUDGET_PASSAGE_MS = 35000;
const pause = (ms) => new Promise(r => setTimeout(r, ms));
const etiquetteIA = (pub) => (pub.ia ? { is_ai_generated: "true" } : {});
const jourParis = (ms = Date.now()) => new Date(ms).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
const heureParis = (ms = Date.now()) => new Date(ms).toLocaleTimeString("sv-SE", { timeZone: "Europe/Paris" });

// Meta sans réponse (délai dépassé, réseau coupé) : erreur « sansReponse », la demande a pu aboutir quand même
async function appelMeta(chemin, params = {}, methode = "GET", jeton = process.env.META_PAGE_TOKEN) {
  if (!jeton) throw new Error("Connexion Meta pas encore faite (clé META_PAGE_TOKEN absente)");
  const corps = new URLSearchParams({ ...params, access_token: jeton });
  const dansUrl = methode !== "POST";
  const r = await fetch(dansUrl ? `${META}/${chemin}?${corps}` : `${META}/${chemin}`, {
    method: methode, signal: AbortSignal.timeout(15000), ...(dansUrl ? {} : { body: corps }),
  }).catch((e) => {
    const message = e.name === "TimeoutError" ? "Meta n'a pas répondu à temps (15 s)" : `Meta injoignable (${e.message})`;
    throw Object.assign(new Error(message, { cause: e }), { sansReponse: true });
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.error) throw new Error(`Meta : ${d.error?.message || `erreur ${r.status}`}`);
  return d;
}

// Page Mongazon360, son jeton et le compte Instagram professionnel relié. Un utilisateur système (indépendant des sessions
// Facebook) obtient le jeton de la page à chaque passage ; une clé de page est utilisée telle quelle.
async function compteMeta() {
  const moi = await appelMeta("me", { fields: "id,name" });
  const champs = "instagram_business_account{id,username}";
  const instagram = (ig) => ({ instagramId: ig?.id || null, instagram: ig?.username || null });
  const pages = await appelMeta("me/accounts", { fields: `id,name,access_token,${champs}` })
    .then((d) => d.data || [], (e) => { if (/nonexisting field/.test(e.message)) return null; throw e; });
  if (!pages) {
    const d = await appelMeta("me", { fields: champs });
    return { pageId: moi.id, page: moi.name, jeton: process.env.META_PAGE_TOKEN, ...instagram(d.instagram_business_account) };
  }
  const page = pages.find((p) => /mongazon360/i.test(p.name));
  if (!page) throw new Error(`La page Mongazon360 n'est pas attribuée au compte « ${moi.name} » de la clé META_PAGE_TOKEN`);
  return { pageId: page.id, page: page.name, jeton: page.access_token, ...instagram(page.instagram_business_account) };
}

async function publierFacebook(compte, pub) {
  const d = await appelMeta(`${compte.pageId}/photos`, { url: adresseDirecte(pub.visuel), caption: pub.texte_facebook }, "POST", compte.jeton);
  return d.post_id || d.id;
}

// État d'un conteneur Instagram : « IN_PROGRESS » (en traitement), « FINISHED » (prêt à publier) ou « PUBLISHED » (déjà en
// ligne) ; refusé ou expiré : erreur, conteneur à recréer au prochain essai
async function etatConteneur(compte, id, quoi) {
  const { status_code, status } = await appelMeta(id, { fields: "status_code,status" }, "GET", compte.jeton);
  if (status_code === "ERROR" || status_code === "EXPIRED") {
    throw Object.assign(new Error(`Instagram refuse ${quoi} (${status || status_code})`), { refaire: { instagram_conteneur: null } });
  }
  return status_code;
}

// Conteneur prêt à publier dans le délai (test de la connexion)
async function conteneurTraite(compte, id, quoi, ms, pas) {
  const limite = Date.now() + ms;
  for (;;) {
    if (await etatConteneur(compte, id, quoi) === "FINISHED") return true;
    if (Date.now() > limite) return false;
    await pause(pas);
  }
}

// Conteneur Instagram : visuel, ou Reel (vidéo et couverture), lus par Meta à leur adresse publique
async function creerConteneur(compte, pub) {
  if (!compte.instagramId) throw new Error("Aucun compte Instagram professionnel relié à la page Facebook");
  const media = pub.video
    ? { media_type: "REELS", video_url: adresseDirecte(pub.video), cover_url: adresseDirecte(pub.visuel), share_to_feed: "true", ...etiquetteIA(pub) }
    : { image_url: adresseDirecte(pub.visuel) };
  const envoyer = (plus) => appelMeta(`${compte.instagramId}/media`, { ...media, ...plus, caption: pub.texte_instagram }, "POST", compte.jeton);
  if (!pub.collaboration) return (await envoyer({})).id;
  return (await envoyer({ is_paid_partnership: "true" }).catch(async (e) => {
    if (e.sansReponse) throw e;
    await require("./alerting.cjs").reportServerError("Mention « Collaboration commerciale » refusée par Instagram", e, {
      "Publication": pub.titre, "À faire": "l'ajouter à la main sur la publication Instagram (la vidéo et le texte la portent déjà)" });
    return envoyer({});
  })).id;
}

// Reel Facebook : session d'envoi, vidéo lue par Meta à son adresse publique, puis publication (brouillon pour le test)
async function reelFacebook(compte, pub, etat = "PUBLISHED") {
  const { video_id } = await appelMeta(`${compte.pageId}/video_reels`, { upload_phase: "start" }, "POST", compte.jeton);
  const r = await fetch(`${ENVOI_VIDEO}/${video_id}`, {
    method: "POST", headers: { Authorization: `OAuth ${compte.jeton}`, file_url: adresseDirecte(pub.video) }, signal: AbortSignal.timeout(30000),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.success) throw new Error(`Meta : vidéo refusée par Facebook (${d.debug_info?.message || d.error?.message || `erreur ${r.status}`})`);
  await appelMeta(`${compte.pageId}/video_reels`, { video_id, upload_phase: "finish", video_state: etat, description: pub.texte_facebook, ...etiquetteIA(pub) }, "POST", compte.jeton);
  return video_id;
}

// Erreur de Facebook pendant le traitement du Reel : vidéo à renvoyer au prochain essai
async function verifierReelFacebook(compte, videoId) {
  const { status: s = {} } = await appelMeta(videoId, { fields: "status" }, "GET", compte.jeton);
  const erreur = s.uploading_phase?.errors?.[0]?.message || s.processing_phase?.error?.message || s.publishing_phase?.error?.message;
  if (erreur || ["error", "expired", "upload_failed"].includes(s.video_status)) {
    throw Object.assign(new Error(`Facebook n'a pas pu publier la vidéo (${erreur || s.video_status})`), { refaire: { facebook_id: null } });
  }
}

// Instagram (visuel ou Reel) : conteneur créé une seule fois et noté aussitôt, puis publié quand Instagram l'a traité (Reel :
// Facebook vérifié à chaque tour). true : en ligne ; false : suite au passage suivant (traitement plus long que l'attente ou
// que la fin du passage, ou Meta sans réponse : alerte, Instagram a pu publier quand même). Un conteneur déjà publié
// (« PUBLISHED ») n'est jamais republié ; l'identifiant de sa publication reste alors inconnu.
async function publierInstagram(noter, compte, pub, fin, verifier) {
  try {
    let conteneur = pub.instagram_conteneur;
    if (!conteneur) {
      if (Date.now() > fin) return false;
      conteneur = await creerConteneur(compte, pub); await noter({ instagram_conteneur: conteneur });
    }
    const limite = Math.min(Date.now() + (pub.video ? ATTENTE_REEL_MS : ATTENTE_VISUEL_MS), fin);
    for (;;) {
      if (verifier) await verifier();
      const etat = await etatConteneur(compte, conteneur, pub.video ? "la vidéo" : "le visuel");
      if (etat === "PUBLISHED") return true;
      if (etat === "FINISHED") {
        const { id } = await appelMeta(`${compte.instagramId}/media_publish`, { creation_id: conteneur }, "POST", compte.jeton);
        await noter({ instagram_id: id });
        return true;
      }
      if (Date.now() > limite) return false;
      await pause(pub.video ? 5000 : 3000);
    }
  } catch (e) {
    if (!e.sansReponse) throw e;
    await require("./alerting.cjs").reportServerError("Publication réseaux sans réponse de Meta", e, { "Publication": pub.titre,
      "Jour": pub.date_publication, "Suite": "vérifiée au passage suivant (15 min), jamais publiée deux fois" });
    return false;
  }
}

// Une publication sur les deux réseaux ; chaque réseau publié est noté aussitôt, pour ne jamais le republier lors d'un
// nouvel essai (même si la tâche est coupée entre les deux). Renvoie « publiee », « traitement » (pas encore en ligne sur
// Instagram : suite au passage suivant) ou « erreur ».
async function publierUne(supabase, compte, pub, fin = Date.now() + BUDGET_PASSAGE_MS) {
  const noter = (champs) => supabase.from("publications").update(champs).eq("id", pub.id);
  try {
    let facebook = pub.facebook_id;
    if (!facebook) {
      facebook = pub.video ? await reelFacebook(compte, pub) : await publierFacebook(compte, pub);
      await noter({ facebook_id: facebook });
    }
    const verifier = pub.video ? () => verifierReelFacebook(compte, facebook) : null;
    if (!pub.instagram_id && !await publierInstagram(noter, compte, pub, fin, verifier)) {
      await noter({ statut: "traitement", erreur: null });
      return "traitement";
    }
    await noter({ statut: "publiee", erreur: null, publiee_le: new Date().toISOString() });
    return "publiee";
  } catch (e) {
    await noter({ statut: "erreur", erreur: e.message.slice(0, 300), ...e.refaire });
    await require("./alerting.cjs").reportServerError("Publication réseaux en échec", e, { "Publication": pub.titre, "Jour": pub.date_publication });
    return "erreur";
  }
}

// Jour passé : une publication validée n'est plus publiée (texte daté), une publication pas validée est écartée, une
// publication restée en cours ou en traitement (exécution interrompue, vidéo jamais traitée) est à vérifier, et signalée
// (Pilotage → Bugs et email)
async function expirer(supabase, jour) {
  const table = () => supabase.from("publications");
  await table().update({ statut: "erreur", erreur: "Jour de publication passé : non publiée" }).eq("statut", "validee").lt("date_publication", jour);
  await table().update({ statut: "refusee", erreur: "Pas validée avant le jour prévu" }).eq("statut", "a_valider").lt("date_publication", jour);
  const message = "Publication interrompue : vérifier la page et Instagram";
  const { data: interrompues } = await table().update({ statut: "erreur", erreur: message })
    .in("statut", ["en_cours", "traitement"]).lt("date_publication", jour).select("titre, date_publication, facebook_id, instagram_id");
  for (const p of interrompues || []) {
    await require("./alerting.cjs").reportServerError("Publication réseaux interrompue", new Error(message), {
      "Publication": p.titre, "Jour": p.date_publication,
      "Facebook": p.facebook_id ? "envoyée" : "non", "Instagram": p.instagram_id ? "publiée" : "non",
    });
  }
}

// Reels en traitement chez Meta, puis publications validées du jour dont l'heure est passée (validée en retard : publiée au
// passage suivant). Chacune est réservée (statut en_cours) avant d'être publiée : deux appels simultanés ne la publient
// jamais deux fois. Budget du passage dépassé : les suivantes attendent le passage suivant.
async function publierDues(supabase, ms = Date.now()) {
  const fin = Date.now() + BUDGET_PASSAGE_MS;
  const jour = jourParis(ms);
  await expirer(supabase, jour);
  const [enTraitement, dues] = await Promise.all([
    supabase.from("publications").select("*").eq("statut", "traitement").order("heure"),
    supabase.from("publications").select("*").eq("statut", "validee").eq("date_publication", jour).lte("heure", heureParis(ms)).order("heure"),
  ]);
  for (const { error } of [enTraitement, dues]) if (error) throw error;
  const liste = [...enTraitement.data, ...dues.data];
  if (!liste.length) return 0;
  const compte = await compteMeta();
  let n = 0;
  for (const pub of liste) {
    if (Date.now() > fin) break;
    const { data: prise, error: e } = await supabase.from("publications").update({ statut: "en_cours" })
      .eq("id", pub.id).eq("statut", pub.statut).select("id");
    if (e) throw e;
    if (prise?.length && await publierUne(supabase, compte, pub, fin) === "publiee") n++;
  }
  return n;
}

// Pilotage → Réseaux : publications des 14 derniers jours et à venir
async function listePublications(supabase) {
  await expirer(supabase, jourParis());
  const { data, error } = await supabase.from("publications").select("*")
    .gte("date_publication", jourParis(Date.now() - 14 * 86400000)).order("date_publication").order("heure");
  if (error) throw error;
  return data || [];
}

// Actions de Jordan : valider (une ou tout le lot), refuser, remettre à valider, nouvel essai d'une publication en erreur.
// Une publication dont le jour est passé ne peut plus être validée.
async function actionPublication(supabase, { action, id, lot }) {
  const table = () => supabase.from("publications");
  const verifier = ({ error }) => { if (error) throw error; };
  const jour = jourParis();
  const validee = { statut: "validee", erreur: null, validee_le: new Date().toISOString() };
  if (action === "valider") return verifier(await table().update(validee).eq("id", id).eq("statut", "a_valider").gte("date_publication", jour));
  if (action === "valider_lot") return verifier(await table().update(validee).eq("lot", lot).eq("statut", "a_valider").gte("date_publication", jour));
  if (action === "refuser") return verifier(await table().update({ statut: "refusee" }).eq("id", id).in("statut", ["a_valider", "validee", "erreur"]));
  if (action === "remettre") return verifier(await table().update({ statut: "a_valider", erreur: null, validee_le: null }).eq("id", id).in("statut", ["validee", "refusee"]).gte("date_publication", jour));
  if (action === "reessayer") {
    const { data: pub, error } = await table().select("*").eq("id", id).eq("statut", "erreur").maybeSingle();
    if (error) throw error;
    if (!pub) throw new Error("Publication introuvable ou pas en erreur");
    if (pub.date_publication < jour) throw new Error("Jour de publication passé : publie-la à la main si elle est encore d'actualité");
    if (pub.date_publication > jour) return verifier(await table().update({ statut: "validee", erreur: null }).eq("id", id));
    const compte = await compteMeta();
    const { data: prise, error: e } = await table().update({ statut: "en_cours", erreur: null }).eq("id", id).eq("statut", "erreur").select("id");
    if (e) throw e;
    if (!prise?.length) throw new Error("Publication déjà en cours");
    if (await publierUne(supabase, compte, pub) === "erreur") throw new Error("Nouvel essai en échec : voir le message de la publication");
    return;
  }
  throw new Error("Action inconnue");
}

// Test de la connexion : photo Facebook non publiée (supprimée aussitôt) et conteneur Instagram jamais publié ; avec la
// vidéo du prochain Reel : brouillon Facebook (supprimé aussitôt) et conteneur Instagram jamais publié, attendu 20 s au
// plus. Seuls les noms de la page et du compte Instagram sont renvoyés à Pilotage (jamais le jeton)
async function testerMeta(supabase) {
  const compte = await compteMeta();
  const photo = await appelMeta(`${compte.pageId}/photos`, { url: IMAGE_TEST, caption: "Test de connexion Mongazon360", published: "false" }, "POST", compte.jeton);
  await appelMeta(photo.id, {}, "DELETE", compte.jeton).catch(() => {});
  if (compte.instagramId) {
    const conteneur = await creerConteneur(compte, { visuel: IMAGE_TEST, texte_instagram: "Test de connexion Mongazon360" });
    if (!await conteneurTraite(compte, conteneur, "le visuel", 12000, 3000)) throw new Error("Instagram n'a pas fini de traiter le visuel de test");
  }
  const { data: reel, error } = await supabase.from("publications").select("titre, date_publication, video, visuel, texte_facebook, texte_instagram, ia, collaboration")
    .not("video", "is", null).in("statut", ["a_valider", "validee"]).gte("date_publication", jourParis())
    .order("date_publication").order("heure").limit(1).maybeSingle();
  if (error) throw error;
  let video = null;
  if (reel) {
    const brouillon = await reelFacebook(compte, reel, "DRAFT");
    await appelMeta(brouillon, {}, "DELETE", compte.jeton).catch(() => {});
    const traitee = !!compte.instagramId && await conteneurTraite(compte, await creerConteneur(compte, reel), "la vidéo", 20000, 4000);
    video = { titre: reel.titre, jour: reel.date_publication, instagram: traitee };
  }
  return { page: compte.page, instagram: compte.instagram, video };
}

// ── Statistiques (go de Jordan du 20/12/2026) ──────────────────────────────────────────────────────────────────────────
// Chaque soir (passage pg_cron à partir de 21 h, api/send.js) et à la demande (Pilotage → Réseaux) : abonnés des pages
// Facebook et des comptes Instagram de la clé (relevé du mois de social_followers : les autres réseaux restent saisis à la
// main) et résultats des publications des 30 derniers jours (colonne stats de publications). Une mesure que Meta refuse
// (autorisation absente, mesure retirée) est notée dans system_status « stats_reseaux » et affichée dans Pilotage, sans
// bloquer les autres. Des nombres seulement, aucune donnée personnelle.
const JOURS_STATS = 30;
const normaliser = (s) => String(s || "").normalize("NFD").replace(/[^a-z0-9]/gi, "").toLowerCase();
const nombre = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(+v) ? null : +v);
const sansVide = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined));
const mediane = (xs) => {
  const v = xs.filter((x) => x !== null && Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  return v.length % 2 ? v[(v.length - 1) / 2] : Math.round((v[v.length / 2 - 1] + v[v.length / 2]) / 2);
};

// Pages de la clé (Mongazon360, Bob gazon…), avec leur jeton et leur compte Instagram professionnel
async function pagesMeta() {
  const d = await appelMeta("me/accounts", { fields: "id,name,access_token,instagram_business_account{id,username}" })
    .catch((e) => { if (/nonexisting field/.test(e.message)) return null; throw e; });
  if (d) return d.data || [];
  const p = await appelMeta("me", { fields: "id,name,instagram_business_account{id,username}" });
  return [{ ...p, access_token: process.env.META_PAGE_TOKEN }];
}

// Autorisations de la clé : celles des statistiques qui lui manquent sont affichées dans Pilotage avec la liste complète, pour
// recréer la clé avec les mêmes autorisations plus celles-là (sans perdre celles de la publication)
const AUTORISATIONS_STATS = ["read_insights", "pages_read_user_content", "instagram_manage_insights"];
async function autorisationsCle(manquants) {
  try {
    const d = await appelMeta("me/permissions");
    return (d.data || []).filter((p) => p.status === "granted").map((p) => p.permission).sort();
  } catch {
    try {
      const d = await appelMeta("debug_token", { input_token: process.env.META_PAGE_TOKEN });
      return [...(d.data?.scopes || [])].sort();
    } catch (e) { manquants.set("Autorisations de la clé", e.message.slice(0, 200)); return null; }
  }
}

// Une mesure peut revenir pour plusieurs périodes (jour, semaine, 28 jours, durée de vie) : la durée de vie l'emporte (sinon le
// chiffre du jour, souvent 0, remplaçait le total) ; noms et périodes reçus notés dans « vus » (diagnostic dans stats_reseaux)
function valeursMesures(data, vus) {
  const res = {};
  for (const m of data || []) {
    vus?.add(`${m.name}/${m.period || "?"}`);
    if (!(m.name in res) || m.period === "lifetime") res[m.name] = m.values?.[0]?.value ?? m.total_value?.value;
  }
  return res;
}

// Mesures « insights » : toutes en un appel, sinon une à une (une mesure retirée par Meta ne bloque pas les autres)
async function mesures(chemin, noms, jeton, manquants, quoi, vus) {
  const lire = async (liste) => {
    const d = await appelMeta(chemin, { metric: liste.join(",") }, "GET", jeton);
    return Object.fromEntries(Object.entries(valeursMesures(d.data, vus)).map(([nom, v]) => [nom, nombre(v)]));
  };
  try { return await lire(noms); }
  catch (e) {
    // Autorisation absente : inutile d'essayer chaque mesure
    if (/permission|\(#10\)|\(#200\)/i.test(e.message)) { manquants.set(quoi, e.message.slice(0, 200)); return {}; }
    const res = {};
    for (const nom of noms) {
      try { Object.assign(res, await lire([nom])); }
      catch (e) { manquants.set(`${quoi} : ${nom}`, e.message.slice(0, 200)); }
    }
    return res;
  }
}

async function abonnes(pages, manquants) {
  const comptes = [];
  for (const p of pages) {
    try {
      const d = await appelMeta(p.id, { fields: "followers_count,fan_count" }, "GET", p.access_token);
      comptes.push({ nom: p.name, plateforme: "facebook", followers: nombre(d.followers_count ?? d.fan_count) });
    } catch (e) { manquants.set(`Abonnés Facebook (${p.name})`, e.message.slice(0, 200)); }
    const ig = p.instagram_business_account;
    if (!ig?.id) continue;
    try {
      const d = await appelMeta(ig.id, { fields: "followers_count,username" }, "GET", p.access_token);
      comptes.push({ nom: d.username || ig.username, plateforme: "instagram", followers: nombre(d.followers_count) });
    } catch (e) { manquants.set(`Abonnés Instagram (${ig.username})`, e.message.slice(0, 200)); }
  }
  return comptes.filter((c) => c.followers !== null);
}

// Relevé du mois en cours, sous le nom de compte déjà utilisé dans social_followers (« Bob gazon » pour la page bobgazon…)
async function noterAbonnes(supabase, comptes) {
  if (!comptes.length) return [];
  const { data: anciens, error: e } = await supabase.from("social_followers").select("compte, plateforme");
  if (e) throw e;
  const libelle = (c) => (anciens || []).find((a) => a.plateforme === c.plateforme && normaliser(a.compte) === normaliser(c.nom))?.compte || c.nom;
  const lignes = comptes.map((c) => ({ compte: libelle(c), plateforme: c.plateforme, mois: `${jourParis().slice(0, 7)}-01`,
    followers: c.followers, updated_at: new Date().toISOString() }));
  const { error } = await supabase.from("social_followers").upsert(lignes, { onConflict: "compte,plateforme,mois" });
  if (error) throw error;
  return lignes.map(({ compte, plateforme, followers }) => ({ compte, plateforme, followers }));
}

async function mediasInstagram(compte, manquants) {
  if (!compte.instagramId) return [];
  try {
    const d = await appelMeta(`${compte.instagramId}/media`, { fields: "id,caption,timestamp,like_count,comments_count", limit: "50" }, "GET", compte.jeton);
    return d.data || [];
  } catch (e) { manquants.set("Instagram : liste des publications", e.message.slice(0, 200)); return []; }
}

// Publication Instagram d'un conteneur déjà publié dont l'identifiant n'a pas été noté (publierInstagram) : même jour
// (heure de Paris) et même début de texte
const mediaDe = (pub, medias) => medias.find((m) => jourParis(Date.parse(m.timestamp)) === pub.date_publication
  && normaliser(m.caption).slice(0, 60) === normaliser(pub.texte_instagram).slice(0, 60))?.id || null;

// Valeur d'une mesure qui détaille ses chiffres (réactions par type, commentaires et partages) : somme ou clé demandée
const detail = (v, cle) => {
  if (!v || typeof v !== "object") return null;
  if (!cle) return Object.values(v).reduce((s, x) => s + (nombre(x) || 0), 0);
  const k = Object.keys(v).find((x) => x.toLowerCase() === cle);
  return k ? nombre(v[k]) : null;
};

async function statsPublication(pub, compte, medias, manquants, vus) {
  const stats = {};
  if (pub.facebook_id) {
    const fb = {};
    if (pub.video) {
      try {
        const d = await appelMeta(`${pub.facebook_id}/video_insights`, {}, "GET", compte.jeton);
        const brut = valeursMesures(d.data, vus.video);
        const m = (nom) => nombre(brut[nom]);
        fb.vues = m("blue_reels_play_count") ?? m("fb_reels_total_plays") ?? m("post_video_views") ?? m("total_video_views") ?? null;
        fb.portee = m("post_total_media_view_unique") ?? m("post_impressions_unique") ?? m("total_video_impressions_unique") ?? null;
        fb.reactions = detail(brut.post_video_likes_by_reaction_type);
        fb.commentaires = detail(brut.post_video_social_actions, "comment");
        fb.partages = detail(brut.post_video_social_actions, "share");
      } catch (e) { manquants.set("Facebook (vidéos) : vues, portée et réactions", e.message.slice(0, 200)); }
      if (fb.reactions === null || fb.reactions === undefined) {
        try {
          const d = await appelMeta(pub.facebook_id, { fields: "likes.summary(total_count).limit(0),comments.summary(total_count).limit(0)" }, "GET", compte.jeton);
          fb.reactions = nombre(d.likes?.summary?.total_count);
          fb.commentaires ??= nombre(d.comments?.summary?.total_count);
        } catch (e) { manquants.set("Facebook (vidéos) : j'aime et commentaires", e.message.slice(0, 200)); }
      }
    } else {
      // post_impressions_unique retirée par Meta en 2026 : post_total_media_view_unique (personnes touchées), post_media_view (vues)
      const m = await mesures(`${pub.facebook_id}/insights`, ["post_total_media_view_unique", "post_media_view", "post_clicks"],
        compte.jeton, manquants, "Facebook (images)", vus.image);
      fb.portee = m.post_total_media_view_unique ?? null;
      fb.vues = m.post_media_view ?? null;
      fb.clics = m.post_clicks ?? null;
      try {
        const d = await appelMeta(pub.facebook_id, { fields: "shares,reactions.summary(total_count).limit(0),comments.summary(total_count).limit(0)" }, "GET", compte.jeton);
        fb.reactions = nombre(d.reactions?.summary?.total_count);
        fb.commentaires = nombre(d.comments?.summary?.total_count);
        fb.partages = nombre(d.shares?.count ?? 0);
      } catch (e) { manquants.set("Facebook (images) : réactions, commentaires et partages", e.message.slice(0, 200)); }
    }
    stats.facebook = sansVide(fb);
  }
  const instagramId = pub.instagram_id || mediaDe(pub, medias);
  if (instagramId) {
    const media = medias.find((x) => x.id === instagramId);
    const m = await mesures(`${instagramId}/insights`, ["reach", "views", "shares", "saved"], compte.jeton, manquants,
      pub.video ? "Instagram (vidéos)" : "Instagram (images)");
    stats.instagram = sansVide({ portee: m.reach ?? null, vues: m.views ?? null, likes: nombre(media?.like_count),
      commentaires: nombre(media?.comments_count), partages: m.shares ?? null, enregistrements: m.saved ?? null });
  }
  return { stats, instagramId };
}

// Médianes des 30 derniers jours, images et vidéos à part (Facebook et Instagram additionnés pour chaque publication)
async function resumeStats(supabase) {
  const { data, error } = await supabase.from("publications").select("video, stats").eq("statut", "publiee")
    .not("stats", "is", null).gte("date_publication", jourParis(Date.now() - JOURS_STATS * 86400000));
  if (error) throw error;
  const somme = (p, champ) => {
    const a = p.stats?.facebook?.[champ], b = p.stats?.instagram?.[champ];
    return a === undefined && b === undefined ? null : (a || 0) + (b || 0);
  };
  const groupe = (video) => {
    const l = (data || []).filter((p) => !!p.video === video);
    return { publications: l.length, portee: mediane(l.map((p) => somme(p, "portee"))), vues: mediane(l.map((p) => somme(p, "vues"))),
      clics: mediane(l.map((p) => p.stats?.facebook?.clics ?? null)) };
  };
  return { images: groupe(false), videos: groupe(true) };
}

async function lireStats(supabase, { budgetMs = 25000 } = {}) {
  const fin = Date.now() + budgetMs;
  const manquants = new Map();
  const alerting = require("./alerting.cjs");
  try {
    const pages = await pagesMeta();
    const page = pages.find((p) => /mongazon360/i.test(p.name)) || pages[0];
    if (!page) throw new Error("Aucune page Facebook attribuée à la clé META_PAGE_TOKEN");
    const compte = { pageId: page.id, jeton: page.access_token, instagramId: page.instagram_business_account?.id || null };
    const autorisations = await autorisationsCle(manquants);
    const vus = { video: new Set(), image: new Set() };
    const comptes = await noterAbonnes(supabase, await abonnes(pages, manquants));
    const medias = await mediasInstagram(compte, manquants);
    const { data: pubs, error } = await supabase.from("publications")
      .select("id, date_publication, video, texte_instagram, facebook_id, instagram_id, stats_le").eq("statut", "publiee")
      .gte("date_publication", jourParis(Date.now() - JOURS_STATS * 86400000)).order("stats_le", { ascending: true, nullsFirst: true });
    if (error) throw error;
    let lues = 0;
    for (const pub of pubs || []) {
      if (Date.now() > fin) break;
      const { stats, instagramId } = await statsPublication(pub, compte, medias, manquants, vus);
      const maintenant = new Date().toISOString();
      const champs = { stats, stats_le: maintenant, ...(instagramId && !pub.instagram_id ? { instagram_id: instagramId } : {}) };
      const { error: e } = await supabase.from("publications").update(champs).eq("id", pub.id).eq("statut", "publiee");
      if (e) throw e;
      lues++;
    }
    const etat = { jour: jourParis(), lu_le: new Date().toISOString(), complet: lues === (pubs || []).length, comptes,
      publications: lues, manquants: [...manquants].map(([quoi, message]) => ({ quoi, message })), resume: await resumeStats(supabase),
      autorisations, a_ajouter: autorisations ? AUTORISATIONS_STATS.filter((a) => !autorisations.includes(a)) : null,
      mesures_video: [...vus.video].sort(), mesures_images: [...vus.image].sort() };
    await alerting.setStatus("stats_reseaux", etat);
    return etat;
  } catch (e) {
    await alerting.setStatus("stats_reseaux", { jour: jourParis(), lu_le: new Date().toISOString(), erreur: e.message.slice(0, 300) });
    throw e;
  }
}

// Passage du soir : une lecture par jour (reprise au passage suivant si le budget n'a pas suffi ; pas de nouvel essai le jour
// d'une erreur, déjà signalée)
async function statsDuJour(supabase, options) {
  const etat = (await require("./alerting.cjs").getStatus("stats_reseaux"))?.value;
  if (etat?.jour === jourParis() && (etat.complet || etat.erreur)) return null;
  return lireStats(supabase, options);
}

const etatStats = async () => (await require("./alerting.cjs").getStatus("stats_reseaux"))?.value || null;

module.exports = { compteMeta, publierDues, listePublications, actionPublication, testerMeta, lireStats, statsDuJour, etatStats };
