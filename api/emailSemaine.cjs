// api/emailSemaine.cjs — email « Le conseil de la semaine » (décision de Jordan du 1/12/2026, CLAUDE.md « Email du
// vendredi ») : inscription avec accord depuis l'encart des articles Conseils (case non cochée, confirmation par email),
// désinscription en un clic, envoi chaque vendredi de l'email préparé la veille et validé par Jordan dans Pilotage → Réseaux.
// Tables email_abonnes et emails_semaine (serveur uniquement, RLS sans politique). Textes de l'encart : src/lib/emailSemaine.json.
// Calendrier de la pelouse à imprimer, offert avec l'inscription (décision de Jordan du 12/12/2026 ; PDF par zone de
// public/calendrier, scripts/calendrierImprimer.mjs) : envoyé après la confirmation, ou renvoyé à un abonné qui le redemande
// (une fois par 24 h). « region » (page « Le calendrier de ma pelouse ») passe par le lien de confirmation : jamais enregistrée.
// POST /api/send?type=email { action: "inscription", email, accord, region, page, source, campagne, piege, duree } — public
//   Anti-robots : « piege » (champ caché) rempli ou envoi moins de 2 s après l'ouverture de la page → « ok » sans rien
//   enregistrer ; 50 demandes par heure au plus.
// POST /api/send?type=email { action: "confirmer" | "desinscrire" | "reinscrire", jeton, region } — public (page /email ; le
//   jeton n'est connu que de l'adresse qui a reçu nos emails)
// POST /api/send?type=email&action=desinscrire&jeton=… — désinscription en un clic des messageries (RFC 8058)
// Durées (politique de confidentialité 5.7) : demande non confirmée supprimée après 30 jours ; abonnement de 3 ans au plus
// après la confirmation ; adresse effacée 30 jours après la désinscription (la ligne reste, sans donnée personnelle, pour
// les chiffres) : entretien() de la tâche du matin.
const { reportServerError } = require("./alerting.cjs");
const { envoyerEmail } = require("./resend.cjs");
const TEXTES = require("../src/lib/emailSemaine.json");
const ZONES = require("../src/lib/zonesGazon.json");
const EDITEUR = require("../src/lib/editeur.json");

const SITE = "https://mongazon360.fr";
const DE = "Mongazon360 <bonjour@mongazon360.fr>";
const REPONSE = "contact@mongazon360.fr";
const JOUR_MS = 864e5;
const VALIDITE_MS = 30 * JOUR_MS;           // lien de confirmation, puis demande non confirmée supprimée
const EFFACEMENT_MS = 30 * JOUR_MS;         // désinscription : adresse effacée ensuite (réinscription possible jusque-là)
const DUREE_MAX_MS = 3 * 365.25 * JOUR_MS;  // abonnement : 3 ans au plus après la confirmation
const RELANCE_MS = 10 * 60e3;               // même adresse en attente : confirmation renvoyée au plus toutes les 10 min
const REPRISE_MS = 5 * 60e3;                // envoi « en cours » depuis plus longtemps : passage précédent arrêté, on reprend
const BUDGET_MS = 30000;                    // un passage d'envoi s'arrête avant la limite de 60 s de la fonction
const PAQUET = 100;                          // emails par appel à Resend (envoi groupé)
const MAX_PAR_HEURE = 50;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const texte = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
// Typographie française (comme les pages Conseils) : espace insécable avant ? ! : ; » et après «, entre un nombre et son unité
const typo = (s) => String(s).replace(/ ([?!:;»])/g, " $1").replace(/« /g, "« ")
  .replace(/(\d) (°C|%|€|m²|km\/h|mm\/h|mm|cm|km|kg|L|h|g|m)(?![\wÀ-ÿ²/])/g, "$1 $2");
const jourParis = (d = new Date()) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
const heureParis = (d = new Date()) => d.toLocaleTimeString("sv-SE", { timeZone: "Europe/Paris", hour12: false });
const dateLongue = (jour) => new Date(`${jour}T12:00:00Z`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" });

function client() {
  const { createClient } = require("@supabase/supabase-js");
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY);
}

// Adresse du site dans les liens des emails : la PROD, ou le déploiement qui reçoit la demande (STA, préversions), pour que
// la confirmation et la désinscription arrivent dans la bonne base
const adresseSite = (req) => process.env.VERCEL_ENV === "production" || !req?.headers ? SITE
  : `https://${req.headers["x-forwarded-host"] || req.headers.host}`;

async function maj(sb, id, valeurs) {
  const { error } = await sb.from("email_abonnes").update(valeurs).eq("id", id);
  if (error) throw error;
}

// ── Inscription ─────────────────────────────────────────────────────────────────────────────────────────────────────
// Contrôle des champs : renvoie { inscription } ou { erreur } (message lisible par la personne)
function verifier(b) {
  const d = {
    email: texte(b.email, 120).toLowerCase(),
    page: texte(b.page, 80) || null,
    source: texte(b.source, 40) || null,
    campagne: texte(b.campagne, 80) || null,
  };
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(d.email)) return { erreur: "L'adresse email semble incorrecte." };
  if (b.accord !== true) return { erreur: TEXTES.encart.sansAccord };
  return { inscription: d };
}

const bouton = (href, libelle) => `<a href="${esc(href)}" style="display:inline-block;background:#2e7d32;color:#ffffff;text-decoration:none;font-weight:bold;font-size:16px;padding:13px 24px;border-radius:999px">${libelle}</a>`;

// ── Calendrier à imprimer ───────────────────────────────────────────────────────────────────────────────────────────
const CALENDRIER = TEXTES.calendrier;
const REGIONS = Object.entries(ZONES).map(([cle, z]) => ({ id: cle.replace("_", "-"), nom: z.label,
  detail: [z.regions, z.voisins].filter(Boolean).join(", ") || "toute l'île" }));
const calendrierOffert = () => CALENDRIER.annee >= Number(jourParis().slice(0, 4)); // plus d'offre une fois son année finie

function emailCalendrier(abonne, region, base) {
  const { annee } = CALENDRIER, choisie = REGIONS.find((r) => r.id === region);
  const lien = (r) => base + CALENDRIER.fichier.replace("{annee}", annee).replace("{region}", r.id);
  const app = `${base}/?encart=email-app&utm_source=email&utm_medium=hebdo&utm_campaign=email-calendrier`;
  const autres = REGIONS.filter((r) => r !== choisie);
  const intro = `Voici votre calendrier ${annee} de la pelouse : les 12 mois et leurs gestes à cocher au recto, chaque geste expliqué au verso.`;
  const choix = choisie ? "Un autre jardin, une autre région ?" : "Choisissez votre région :";
  const dates = "Ses dates sont celles d'une année normale : un hiver doux les avance, un printemps froid les retarde. Dans l'app, gratuite, la date de votre première tonte est ajustée à la météo de votre jardin.";
  const suite = "Et chaque vendredi matin : le conseil de la semaine.";
  const t = (s) => typo(esc(s));
  const corps = `${para(t(intro))}${choisie ? `<p style="text-align:center;margin:0 0 22px">${bouton(lien(choisie), `🖨️ Mon calendrier, région ${esc(choisie.nom)}`)}</p>` : ""}
${para(`${t(choix)}<br/>${autres.map((r) => `<a href="${esc(lien(r))}" style="color:#2e7d32;font-weight:bold">${esc(r.nom)}</a> (${esc(r.detail)})`).join("<br/>")}`)}
${para(t(CALENDRIER.imprimer))}${para(t(dates))}${para(t(suite), 0)}<p style="text-align:center;margin:26px 0 18px">${bouton(app, "📱 Ouvrir l'app, gratuit")}</p>`;
  return emailAbonne(abonne, base, {
    objet: `Votre calendrier ${annee} de la pelouse, à imprimer`, accroche: intro, titre: "🗓️ Votre calendrier de la pelouse", sousTitre: `Mongazon360 · ${annee}`, corps,
    texte: [intro, "", ...(choisie ? [`Votre calendrier, région ${choisie.nom} : ${lien(choisie)}`, ""] : []), choix, ...autres.map((r) => `- ${r.nom} (${r.detail}) : ${lien(r)}`), "",
      CALENDRIER.imprimer, dates, suite, "", `Ouvrir l'app, gratuit : ${app}`],
  });
}

// Renvoie vrai si l'email est parti. Un échec est signalé, sans bloquer la page /email, qui donne aussi le calendrier
async function envoyerCalendrier(abonne, region, base) {
  if (!calendrierOffert()) return false;
  try { await envoyerEmail(emailCalendrier(abonne, region, base)); return true; }
  catch (e) { await reportServerError("Email du vendredi — envoi du calendrier à imprimer", e); return false; }
}

function emailConfirmation(email, jeton, base, region) {
  const lien = `${base}/email?confirmer=${jeton}${REGIONS.some((r) => r.id === region) ? `&region=${region}` : ""}`;
  const calendrier = calendrierOffert() ? `votre calendrier ${CALENDRIER.annee} de la pelouse à imprimer, puis ` : "";
  return {
    from: DE, to: [email], reply_to: REPONSE,
    subject: "Confirmez votre inscription au conseil de la semaine",
    html: `<div style="font-family:Arial,sans-serif;font-size:15px;color:#1f2d24;line-height:1.6;max-width:600px">
<p>Bonjour,</p>
<p>Pour recevoir ${calendrier}chaque vendredi <strong>le conseil de la semaine pour votre pelouse</strong> (le bon geste du moment et l'article de la
semaine), confirmez votre adresse${typo(" :")}</p>
<p style="margin:24px 0">${bouton(lien, "Je confirme mon inscription")}</p>
<p>Vous n'êtes pas à l'origine de cette demande${typo(" ?")} Ignorez simplement cet email${typo(" :")} vous ne recevrez rien. Le lien est valable 30 jours.</p>
<p>L'équipe Mongazon360<br/><a href="${SITE}" style="color:#2e7d32">mongazon360.fr</a></p></div>`,
    text: `Bonjour,\n\nPour recevoir ${calendrier}chaque vendredi le conseil de la semaine pour votre pelouse (le bon geste du moment et l'article de la semaine), confirmez votre adresse :\n${lien}\n\nVous n'êtes pas à l'origine de cette demande ? Ignorez simplement cet email : vous ne recevrez rien. Le lien est valable 30 jours.\n\nL'équipe Mongazon360\nmongazon360.fr`,
  };
}

// Demande comptée sans donnée personnelle (Pilotage → Activité) ; un échec de la mesure ne bloque jamais l'inscription
async function compter(sb, d) {
  try {
    const { error } = await sb.from("funnel_events").insert({ step: "email_demande", meta: { page: d.page, source: d.source } });
    if (error) throw error;
  } catch (e) {
    await require("./alerting.cjs").recordError({ source: "server", severity: "warning", kind: "Mesure — demande d'email du vendredi non comptée", message: e.message });
  }
}

async function inscription(req, res, b) {
  if (b.piege || !(Number(b.duree) >= 2000)) return res.json({ ok: true }); // robot : rien d'enregistré
  const { inscription: d, erreur } = verifier(b);
  if (erreur) return res.status(400).json({ error: erreur });
  const sb = client();
  const { data: deja, error: errLecture } = await sb.from("email_abonnes")
    .select("id, statut, jeton, demande_le, confirmation_envoyee_le").eq("email", d.email).maybeSingle();
  if (errLecture) throw errLecture;
  // Même réponse que l'adresse soit connue ou non, pour ne rien en révéler. Déjà abonné : calendrier renvoyé, sauf si un
  // email lui a été envoyé à sa demande il y a moins de 24 h (confirmation_envoyee_le) ; confirmation envoyée il y a moins
  // de 10 min : rien de plus
  const dernierEnvoi = Date.now() - new Date(deja?.confirmation_envoyee_le || 0);
  if (deja?.statut === "abonne") {
    if (dernierEnvoi >= JOUR_MS && await envoyerCalendrier({ email: d.email, jeton: deja.jeton }, b.region, adresseSite(req))) {
      await maj(sb, deja.id, { confirmation_envoyee_le: new Date().toISOString() });
    }
    return res.json({ ok: true });
  }
  if (deja?.statut === "a_confirmer" && dernierEnvoi < RELANCE_MS) return res.json({ ok: true });

  let ligne = deja;
  const accord = TEXTES.encart.accord;
  if (!deja) {
    const { count } = await sb.from("email_abonnes").select("id", { count: "exact", head: true })
      .gte("demande_le", new Date(Date.now() - 3600e3).toISOString());
    if (count >= MAX_PAR_HEURE) {
      await reportServerError("Email du vendredi — trop d'inscriptions en une heure", new Error(`${count} demandes en une heure`));
      return res.status(429).json({ error: "Trop d'inscriptions en ce moment. Réessayez plus tard." });
    }
    const { data, error } = await sb.from("email_abonnes").insert({ ...d, accord }).select("id, jeton").single();
    if (error?.code === "23505") return res.json({ ok: true }); // même adresse envoyée deux fois en même temps
    if (error) throw error;
    ligne = data;
    await compter(sb, d);
  } else if (deja.statut === "desinscrit") {
    // Nouvelle demande après une désinscription : nouvel accord, à confirmer de nouveau
    await maj(sb, deja.id, { ...d, accord, statut: "a_confirmer", demande_le: new Date().toISOString(), confirme_le: null,
      desinscrit_le: null, desinscription: null });
    await compter(sb, d);
  }
  // Confirmation renvoyée à une adresse en attente : le lien vaut de nouveau 30 jours
  if (deja?.statut === "a_confirmer") await maj(sb, deja.id, { demande_le: new Date().toISOString() });
  try {
    await envoyerEmail(emailConfirmation(d.email, ligne.jeton, adresseSite(req), b.region));
    await maj(sb, ligne.id, { confirmation_envoyee_le: new Date().toISOString() });
  } catch (e) {
    await reportServerError("Email du vendredi — email de confirmation", e, { Page: d.page || "?" });
    return res.status(502).json({ error: "L'email de confirmation n'a pas pu partir. Réessayez dans un instant." });
  }
  return res.json({ ok: true });
}

// ── Confirmation, désinscription, réinscription (page /email et lien des messageries) ───────────────────────────────
// Réponse : { ok, etat: "abonne" | "desinscrit" | "a_confirmer" | "expire" | "inconnu", calendrier: vrai s'il vient de partir par email }
async function changerEtat(sb, action, jeton, { origine = "lien", region, base = SITE } = {}) {
  if (!UUID.test(jeton)) return { ok: false, etat: "inconnu" };
  const { data: a, error } = await sb.from("email_abonnes").select("id, email, statut, demande_le").eq("jeton", jeton).maybeSingle();
  if (error) throw error;
  if (!a || !a.email) return { ok: false, etat: "inconnu" };
  const maintenant = new Date().toISOString();
  if (action === "confirmer") {
    if (a.statut !== "a_confirmer") return { ok: a.statut === "abonne", etat: a.statut };
    if (Date.now() - new Date(a.demande_le) > VALIDITE_MS) return { ok: false, etat: "expire" };
    await maj(sb, a.id, { statut: "abonne", confirme_le: maintenant });
    return { ok: true, etat: "abonne", calendrier: await envoyerCalendrier({ email: a.email, jeton }, region, base) };
  }
  if (action === "desinscrire") {
    if (a.statut !== "desinscrit") await maj(sb, a.id, { statut: "desinscrit", desinscrit_le: maintenant, desinscription: origine });
    return { ok: true, etat: "desinscrit" };
  }
  // Réinscription : seulement juste après une désinscription (bouton de la page /email), tant que l'adresse est gardée
  if (a.statut !== "desinscrit") return { ok: a.statut === "abonne", etat: a.statut };
  await maj(sb, a.id, { statut: "abonne", confirme_le: maintenant, desinscrit_le: null, desinscription: null });
  return { ok: true, etat: "abonne" };
}

async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Méthode non autorisée" });
  const b = req.body && typeof req.body === "object" ? req.body : {};
  const action = String(req.query.action || b.action || "");
  try {
    if (action === "inscription") return await inscription(req, res, b);
    if (["confirmer", "desinscrire", "reinscrire"].includes(action)) {
      const unClic = Boolean(req.query.jeton); // bouton « Se désabonner » de la messagerie
      return res.json(await changerEtat(client(), action, String(req.query.jeton || b.jeton || ""),
        { origine: unClic ? "un_clic" : "lien", region: b.region, base: adresseSite(req) }));
    }
    return res.status(400).json({ error: "Action inconnue" });
  } catch (e) {
    await reportServerError("Email du vendredi — action en échec", e, { Action: action });
    return res.status(500).json({ error: "L'opération n'a pas abouti. Réessayez dans un instant." });
  }
}

// ── Email du vendredi ───────────────────────────────────────────────────────────────────────────────────────────────
// contenu (écrit par la tâche « Email du vendredi », tiré des articles et de la base de connaissances, jamais de réponse
// du quiz) : { intro?, geste: { titre, texte }, article: { slug, titre, texte }, quiz: true pendant la ligue d'hiver }
function verifierContenu(c) {
  const ok = c && typeof c === "object" && c.geste?.titre && c.geste?.texte && c.article?.slug && c.article?.titre && c.article?.texte;
  if (!ok) throw new Error("Contenu incomplet : geste (titre, texte) et article (slug, titre, texte) sont nécessaires");
  if (!/^[a-z0-9-]+$/.test(c.article.slug)) throw new Error(`Adresse d'article invalide : « ${c.article.slug} »`);
}

const titre2 = (t) => `<h2 style="font-size:17px;line-height:1.4;color:#1a4731;margin:0 0 6px">${t}</h2>`;
const para = (t, marge = 22) => `<p style="font-size:15px;line-height:1.6;margin:0 0 ${marge}px">${t}</p>`;

// Cadre des emails aux abonnés (conseil de la semaine, calendrier à imprimer) : en-tête, contenu, désinscription en un clic par
// le lien et par le bouton des messageries. abonne : { email, jeton } ; base : adresse du site pour les liens (PROD, ou STA pour un test)
function emailAbonne(abonne, base, { objet, accroche, titre, sousTitre, corps, texte: lignes }) {
  const desinscription = `${base}/email?desinscrire=${abonne.jeton}`;
  const unClic = `${base}/api/send?type=email&action=desinscrire&jeton=${abonne.jeton}`;
  const html = `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(objet)}</title></head>
<body style="margin:0;padding:0;background:#eef4ee">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${typo(esc(accroche))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef4ee"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:16px;font-family:Arial,sans-serif;color:#1f2d24">
<tr><td style="background:#1a4731;border-radius:16px 16px 0 0;padding:18px 24px;color:#ffffff;font-size:19px;font-weight:bold">${titre}
<div style="font-size:13px;font-weight:normal;color:#a5d6a7;margin-top:2px">${sousTitre}</div></td></tr>
<tr><td style="padding:24px 24px 8px">
${corps}</td></tr>
<tr><td style="padding:16px 24px 22px;font-size:12px;line-height:1.6;color:#64776a;border-top:1px solid #e3ece4">
Vous recevez cet email car vous vous êtes inscrit au conseil de la semaine sur mongazon360.fr. <a href="${esc(desinscription)}" style="color:#64776a">Se désinscrire en un clic</a><br/>
Mongazon360® · ${esc(EDITEUR.nom)} · <a href="${SITE}/mentions-legales" style="color:#64776a">Mentions légales</a> · <a href="${SITE}/confidentialite" style="color:#64776a">Confidentialité</a>
</td></tr></table></td></tr></table></body></html>`;
  return {
    from: DE, to: [abonne.email], reply_to: REPONSE, subject: objet, html,
    text: [...lignes, "", "—", "Vous recevez cet email car vous vous êtes inscrit au conseil de la semaine sur mongazon360.fr.",
      `Se désinscrire en un clic : ${desinscription}`, `Mongazon360® · ${EDITEUR.nom} · ${SITE}/mentions-legales`].join("\n"),
    headers: { "List-Unsubscribe": `<${unClic}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
}

function rendreEmail(e, abonne, base = SITE) {
  const c = e.contenu;
  verifierContenu(c);
  const suivi = (encart) => `${encart ? `encart=email-${encart}&` : ""}utm_source=email&utm_medium=hebdo&utm_campaign=email-${e.date_envoi}`;
  const liens = {
    article: `${base}/conseils/${c.article.slug}?${suivi()}`,
    app: `${base}/?${suivi("app")}`,
    quiz: `${base}/signup?${suivi("quiz")}`,
  };
  const t = (s) => typo(esc(s));
  const quiz = c.quiz ? titre2("❄️ Le quiz d'hiver") + para(`La question de la semaine vous attend dans l'app${typo(" :")} 3 questions, 1 minute, gratuit. <a href="${esc(liens.quiz)}" style="color:#2e7d32;font-weight:bold">Jouer au quiz</a>`) : "";
  const corps = `${c.intro ? para(t(c.intro)) : ""}${titre2(t(c.geste.titre))}${para(t(c.geste.texte))}
${titre2("📖 L'article de la semaine")}${para(`<a href="${esc(liens.article)}" style="color:#2e7d32;font-weight:bold">${t(c.article.titre)}</a><br/>${t(c.article.texte)}`)}
${quiz}<p style="text-align:center;margin:26px 0 18px">${bouton(liens.app, "📱 Ouvrir l'app, gratuit")}</p>`;
  return emailAbonne(abonne, base, {
    objet: e.objet, accroche: c.geste.texte.slice(0, 140), titre: "🌿 Le conseil de la semaine", sousTitre: `Mongazon360 · ${dateLongue(e.date_envoi)}`, corps,
    texte: [
      `Le conseil de la semaine — Mongazon360, ${dateLongue(e.date_envoi)}`, "",
      ...(c.intro ? [c.intro, ""] : []),
      c.geste.titre, c.geste.texte, "",
      `L'article de la semaine : ${c.article.titre}`, c.article.texte, liens.article, "",
      ...(c.quiz ? [`Le quiz d'hiver : la question de la semaine vous attend dans l'app (3 questions, 1 minute, gratuit) : ${liens.quiz}`, ""] : []),
      `Ouvrir l'app, gratuit : ${liens.app}`,
    ],
  });
}

// Envoie l'email validé du jour dont l'heure (heure de Paris) est passée, aux abonnés qui ne l'ont pas encore reçu.
// Appelé toutes les 15 min avec les publications (pg_cron, PROD) et par les tâches de Vercel en secours ; hors production,
// au moment de la validation (id de l'email validé, forcer : sans condition de jour ni d'heure). Un seul passage à la fois (statut « en_cours ») ;
// un passage arrêté par le temps est repris par le suivant, sans renvoyer l'email à ceux qui l'ont reçu (dernier_envoi).
// Jour passé : plus envoyé (expirer). Renvoie le nombre d'emails envoyés par ce passage.
async function envoyerDu(sb, { base = SITE, id = null, forcer = false, budgetMs = BUDGET_MS, maintenant = new Date() } = {}) {
  await expirer(sb, jourParis(maintenant));
  let q = sb.from("emails_semaine").select("*").in("statut", ["validee", "en_cours"]);
  if (id) q = q.eq("id", id);
  if (!forcer) q = q.eq("date_envoi", jourParis(maintenant)).lte("heure", heureParis(maintenant));
  const { data: dus, error } = await q.order("date_envoi").limit(1);
  if (error) throw error;
  const e = dus?.[0];
  if (!e) return 0;
  if (e.statut === "en_cours" && Date.now() - new Date(e.envoi_debut) < REPRISE_MS) return 0; // un autre passage s'en occupe
  let prise = sb.from("emails_semaine").update({ statut: "en_cours", envoi_debut: new Date().toISOString() }).eq("id", e.id).eq("statut", e.statut);
  if (e.statut === "en_cours") prise = prise.eq("envoi_debut", e.envoi_debut);
  const { data: pris, error: errPrise } = await prise.select("id");
  if (errPrise) throw errPrise;
  if (!pris?.length) return 0; // pris par un autre passage au même moment

  const debut = Date.now();
  let envoyes = e.envoyes || 0, ceTour = 0;
  try {
    for (;;) {
      if (Date.now() - debut > budgetMs) return ceTour; // reste « en_cours » : le passage suivant reprend
      const { data: lot, error: errLot } = await sb.from("email_abonnes").select("id, email, jeton").eq("statut", "abonne")
        .not("email", "is", null).or(`dernier_envoi.is.null,dernier_envoi.lt.${e.date_envoi}`).order("id").limit(PAQUET);
      if (errLot) throw errLot;
      if (!lot.length) break;
      await envoyerEmail(lot.map(a => rendreEmail(e, a, base)));
      // Sans cette marque, le paquet repartirait au tour suivant : une erreur arrête l'envoi
      const { error: errMarque } = await sb.from("email_abonnes").update({ dernier_envoi: e.date_envoi }).in("id", lot.map(a => a.id));
      if (errMarque) throw errMarque;
      envoyes += lot.length; ceTour += lot.length;
      await sb.from("emails_semaine").update({ envoyes }).eq("id", e.id);
    }
    await sb.from("emails_semaine").update({ statut: "envoyee", envoye_le: new Date().toISOString(), envoyes, erreur: null }).eq("id", e.id);
    return ceTour;
  } catch (err) {
    await sb.from("emails_semaine").update({ statut: "erreur", erreur: String(err.message).slice(0, 300), envoyes }).eq("id", e.id);
    throw err;
  }
}

// Jour passé, comme les publications : un email pas validé à temps est écarté (« Refusé ») ; un email validé mais pas
// parti et un envoi resté en cours passent en erreur, signalée (Pilotage → Bugs et email). Appelé à chaque passage d'envoi
// et à l'ouverture de la carte de Pilotage, qui ne propose plus d'action sur un jour passé.
async function expirer(sb, jour = jourParis()) {
  const table = () => sb.from("emails_semaine");
  const { error } = await table().update({ statut: "refusee", erreur: "Pas validé avant le jour prévu : non envoyé" })
    .eq("statut", "a_valider").lt("date_envoi", jour);
  if (error) throw error;
  for (const [statut, message] of [
    ["validee", "Validé, mais pas parti le jour prévu : non envoyé"],
    ["en_cours", "Envoi interrompu le jour prévu : une partie des abonnés ne l'a pas reçu"],
  ]) {
    const { data, error: err } = await table().update({ statut: "erreur", erreur: message })
      .eq("statut", statut).lt("date_envoi", jour).select("date_envoi, envoyes");
    if (err) throw err;
    for (const e of data || []) {
      await reportServerError("Email du vendredi non envoyé", new Error(message), { Jour: e.date_envoi, "Déjà envoyés": e.envoyes || 0 });
    }
  }
}

// Durées de conservation (politique de confidentialité 5.7), chaque matin
async function entretien(sb) {
  const il = (ms) => new Date(Date.now() - ms).toISOString();
  const etapes = [
    // Demandes jamais confirmées : aucun accord, rien n'est gardé
    sb.from("email_abonnes").delete().eq("statut", "a_confirmer").lt("demande_le", il(VALIDITE_MS)),
    // 3 ans après la confirmation : fin de l'abonnement (réinscription possible depuis un article)
    sb.from("email_abonnes").update({ statut: "desinscrit", desinscrit_le: new Date().toISOString(), desinscription: "duree" })
      .eq("statut", "abonne").lt("confirme_le", il(DUREE_MAX_MS)),
  ];
  for (const etape of etapes) { const { error } = await etape; if (error) throw error; }
  // Désinscrits depuis 30 jours : adresse effacée ; la ligne reste sans donnée personnelle (dates, page) pour les chiffres
  const { error } = await sb.from("email_abonnes").update({ email: null }).eq("statut", "desinscrit")
    .lt("desinscrit_le", il(EFFACEMENT_MS)).not("email", "is", null);
  if (error) throw error;
}

// ── Pilotage → Réseaux ──────────────────────────────────────────────────────────────────────────────────────────────
// Chiffres des abonnés (jamais d'adresse) et emails des 8 dernières semaines et à venir, avec l'aperçu des plus récents
// et les visites du site venues de chacun (site_visits : visiteurs non connectés, 1 par appareil et par jour)
async function etatPilotage(sb, req) {
  await expirer(sb);
  const base = adresseSite(req);
  const il7 = Date.now() - 7 * JOUR_MS;
  const depuis = jourParis(new Date(Date.now() - 56 * JOUR_MS));
  const [ab, em, vi] = await Promise.all([
    sb.from("email_abonnes").select("statut, page, confirme_le, desinscrit_le").limit(20000),
    sb.from("emails_semaine").select("*").gte("date_envoi", depuis).order("date_envoi", { ascending: false }),
    sb.from("site_visits").select("campaign").eq("source", "email").gte("day", depuis).limit(20000),
  ]);
  if (ab.error || em.error || vi.error) throw ab.error || em.error || vi.error;
  const visites = {};
  for (const v of vi.data) visites[v.campaign] = (visites[v.campaign] || 0) + 1;
  const abonnes = ab.data.filter(a => a.statut === "abonne");
  const parPage = {};
  for (const a of abonnes) parPage[a.page || "inconnue"] = (parPage[a.page || "inconnue"] || 0) + 1;
  const recent = jourParis(new Date(il7));
  return {
    abonnes: {
      abonnes: abonnes.length,
      aConfirmer: ab.data.filter(a => a.statut === "a_confirmer").length,
      nouveaux7j: abonnes.filter(a => new Date(a.confirme_le) >= il7).length,
      desinscrits7j: ab.data.filter(a => a.statut === "desinscrit" && new Date(a.desinscrit_le) >= il7).length,
      desinscrits: ab.data.filter(a => a.statut === "desinscrit").length,
      parPage: Object.entries(parPage).map(([page, nombre]) => ({ page, nombre })).sort((x, y) => y.nombre - x.nombre).slice(0, 10),
    },
    emails: em.data.map(e => {
      const ligne = { ...e, visites: visites[`email-${e.date_envoi}`] || 0 };
      if (e.date_envoi < recent) return ligne;
      try { return { ...ligne, apercu: rendreEmail(e, { email: REPONSE, jeton: "apercu" }, base).html }; }
      catch (err) { return { ...ligne, apercuErreur: err.message }; }
    }),
    production: process.env.VERCEL_ENV === "production",
  };
}

// { action: "valider" | "refuser" | "remettre" | "reessayer" | "apercu", id } ; une erreur sans « code » est un refus
// lisible par Jordan (HTTP 400)
async function actionPilotage(sb, { action, id } = {}, req) {
  const { data: e, error } = await sb.from("emails_semaine").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!e) throw new Error("Email introuvable");
  if (e.date_envoi < jourParis()) throw new Error("Jour passé : cet email ne peut plus partir");
  const passer = async (de, vers, extra = {}) => {
    if (!de.includes(e.statut)) throw new Error(`Action impossible sur un email « ${e.statut} »`);
    const { error: err } = await sb.from("emails_semaine").update({ statut: vers, ...extra }).eq("id", e.id).eq("statut", e.statut);
    if (err) throw err;
  };
  if (action === "valider") {
    verifierContenu(e.contenu);
    await passer(["a_valider"], "validee", { valide_le: new Date().toISOString() });
    // Hors production (STA, préversions : pas de tâche planifiée), l'email validé part tout de suite pour être testé
    if (process.env.VERCEL_ENV !== "production") await envoyerDu(sb, { base: adresseSite(req), id: e.id, forcer: true });
    return;
  }
  if (action === "refuser") return passer(["a_valider", "validee"], "refusee");
  if (action === "remettre") return passer(["validee", "refusee"], "a_valider", { valide_le: null });
  if (action === "reessayer") return passer(["erreur"], "validee", { erreur: null });
  if (action === "apercu") {
    const m = rendreEmail(e, { email: REPONSE, jeton: "apercu" }, adresseSite(req));
    const { headers, ...sansEnTetes } = m; // eslint-disable-line no-unused-vars
    return envoyerEmail({ ...sansEnTetes, subject: `[Aperçu] ${m.subject}` });
  }
  throw new Error("Action inconnue");
}

module.exports = { handler, verifier, changerEtat, rendreEmail, verifierContenu, envoyerDu, entretien, etatPilotage, actionPilotage };
