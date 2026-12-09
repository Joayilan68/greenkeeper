// api/reseaux.cjs
// Publication automatique des lots de comm sur la page Facebook et le compte Instagram de Mongazon360 (Graph API de Meta).
// Table publications (accès serveur uniquement) : lot préparé chaque samedi pour la semaine suivante, validé par Jordan
// dans Pilotage → Réseaux (api/stats.js ?type=publications), publié le jour et à l'heure prévus (heure de Paris) : appel de
// api/send.js ?type=publications toutes les 15 min par pg_cron (Supabase PROD), tâches planifiées de Vercel en secours.
// Clé META_PAGE_TOKEN (Vercel) : jeton d'un utilisateur système du portefeuille business, sans expiration (ou jeton de la
// page) ; le compte Instagram professionnel est celui relié à la page. Visuels JPEG et vidéos MP4 publics
// (public/images/reseaux), lus par Meta au moment de publier.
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
  const d = await appelMeta(`${compte.pageId}/photos`, { url: pub.visuel, caption: pub.texte_facebook }, "POST", compte.jeton);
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
    ? { media_type: "REELS", video_url: pub.video, cover_url: pub.visuel, share_to_feed: "true", ...etiquetteIA(pub) }
    : { image_url: pub.visuel };
  return (await appelMeta(`${compte.instagramId}/media`, { ...media, caption: pub.texte_instagram }, "POST", compte.jeton)).id;
}

// Reel Facebook : session d'envoi, vidéo lue par Meta à son adresse publique, puis publication (brouillon pour le test)
async function reelFacebook(compte, pub, etat = "PUBLISHED") {
  const { video_id } = await appelMeta(`${compte.pageId}/video_reels`, { upload_phase: "start" }, "POST", compte.jeton);
  const r = await fetch(`${ENVOI_VIDEO}/${video_id}`, {
    method: "POST", headers: { Authorization: `OAuth ${compte.jeton}`, file_url: pub.video }, signal: AbortSignal.timeout(30000),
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
  const { data: reel, error } = await supabase.from("publications").select("titre, date_publication, video, visuel, texte_facebook, texte_instagram, ia")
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

module.exports = { compteMeta, publierDues, listePublications, actionPublication, testerMeta };
