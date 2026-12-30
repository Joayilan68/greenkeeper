// api/confirmations.cjs — emails de confirmation des visiteurs (email du vendredi : table email_abonnes ; alerte « première tonte » :
// alertes_tonte), pour qu'un jour d'affluence ne perde aucune adresse : un article de presse peut amener des centaines de visiteurs, et
// l'offre gratuite de Resend s'arrête à 100 emails par jour (de minuit à minuit, UTC), tous envois confondus. Au-delà de MAX_DU_JOUR, ou
// si Resend refuse l'envoi, la demande attend (« a_confirmer », confirmation_envoyee_le vide) et son email part à un passage suivant de
// pg_cron, la plus ancienne d'abord. Avec une offre payante, Resend ne donne plus le nombre du jour : tout part aussitôt.
const { getStatus, reportServerError, signalerDemande } = require("./alerting.cjs");
const { SITE } = require("./cadreEmail.cjs");
const { enLangue, t } = require("./langue.cjs");
const { envoyerEmail } = require("./resend.cjs");

const MAX_DU_JOUR = 80;            // le reste est gardé pour les abonnements, les notifications et les alertes
const AFFLUENCE = 50;              // demandes en une heure : signalées à Jordan
const MAX_EN_ATTENTE = 500;        // emails en attente : au-delà, demandes refusées (robot)
const PAR_PASSAGE = 40;           // au plus, dans le temps donné à un passage
const DELAI_MS = 2 * 60e3;         // demande plus récente : son email est peut-être en train de partir
const HEURES = ["08:00", "22:00"]; // emails en attente : en journée, heure de Paris

const MESSAGES = {
  alertes_tonte: (a, base) => require("./alerteTonte.cjs").emailConfirmation(a, base),
  email_abonnes: (a, base) => require("./emailSemaine.cjs").emailConfirmation(a.email, a.jeton, base),
};
const lire = async (requete) => { const { data, count, error } = await requete; if (error) throw error; return data ?? count; };
const enAttente = (requete) => requete.eq("statut", "a_confirmer").is("confirmation_envoyee_le", null);
const compter = (sb, table, filtre) => lire(filtre(sb.from(table).select("id", { count: "exact", head: true })));
const noter = (sb, table, id, date) => lire(sb.from(table).update({ confirmation_envoyee_le: date }).eq("id", id));

// Emails partis aujourd'hui (api/resend.cjs le note à chaque envoi), et ceux des visiteurs qui peuvent encore partir
async function partisAujourdhui() {
  const { jour, envoyes } = (await getStatus("emails_du_jour"))?.value || {};
  return jour === new Date().toISOString().slice(0, 10) ? envoyes : 0;
}
const placeDuJour = async () => Math.max(0, MAX_DU_JOUR - await partisAujourdhui());

// Avant d'enregistrer une demande : affluence signalée une fois (de la 50e à la 54e : plusieurs demandes arrivent parfois ensemble) ; vrai
// seulement quand trop d'emails attendent déjà
async function tropDeDemandes(sb, table, nom) {
  const heure = await compter(sb, table, (q) => q.gte("demande_le", new Date(Date.now() - 3600e3).toISOString()));
  if (heure >= AFFLUENCE && heure < AFFLUENCE + 5) await signalerDemande(`Affluence — ${nom}`, `${heure} demandes en une heure, toutes enregistrées.`,
    "Un article ou une émission vient de parler de nous : rien à faire, aucune adresse n'est perdue.\nSinon, un robot remplit peut-être le formulaire : envoie cet email à Claude.");
  const attente = await compter(sb, table, enAttente);
  if (attente < MAX_EN_ATTENTE) return false;
  await reportServerError(`${nom} — demandes refusées`, new Error(`${attente} emails de confirmation attendent déjà`));
  return true;
}

// Vrai : parti (409 : déjà parti avec cette clé ; jamais deux emails pour une demande, même avec deux passages en même temps) ; faux :
// adresse impossible, demande supprimée. Refusé pour une autre raison : l'erreur est levée, la demande attend
async function envoyer(sb, table, { id, demande_le }, message) {
  try { await envoyerEmail(message, { cle: `confirmation-${id}-${Date.parse(demande_le)}` }); }
  catch (e) {
    if ([400, 422].includes(e.statut) && /`to`/.test(e.message)) { await lire(sb.from(table).delete().eq("id", id)); return false; }
    if (e.statut !== 409) throw e;
  }
  await noter(sb, table, id, new Date().toISOString());
  return true;
}
const signalerRefus = (e) => reportServerError("Email de confirmation refusé — nouvel essai automatique", e);

// Demande qui vient d'être enregistrée → réponse au formulaire (« message » : son email attend, le visiteur est prévenu), ou null pour
// une adresse impossible. Signalé une fois, à la première demande qui attend
async function confirmer(sb, table, { id, demande_le, langue }, message) {
  let refus = null;
  try { if (await placeDuJour()) return await envoyer(sb, table, { id, demande_le }, message) ? { ok: true } : null; }
  catch (e) { refus = e; }
  await noter(sb, table, id, null);
  if (!await compter(sb, table, (q) => enAttente(q).neq("id", id))) await (refus ? signalerRefus(refus)
    : signalerDemande("Emails de confirmation en attente", `${MAX_DU_JOUR} emails sont déjà partis aujourd'hui. Les demandes suivantes sont enregistrées, et leurs emails de confirmation partiront à partir de demain, 8 h.`,
      "Rien d'obligatoire : aucune adresse n'est perdue.\nPour tout envoyer aujourd'hui (un article parle de nous) : https://resend.com/settings/billing, offre Pro, 20 $ par mois, puis « Recevoir un aperçu » dans Pilotage → Réseaux → « 📬 Email du vendredi ». Les envois reprennent dans le quart d'heure."));
  return { ok: true, message: enLangue(langue, () => t("C'est noté ! L'email de confirmation arrive plus tard que d'habitude, demain matin ou dans les prochains jours. Il suffira de cliquer dedans pour confirmer.")) };
}

// Emails en attente, au passage de pg_cron (toutes les 15 min). Resend refuse tout (limite, panne) : on s'arrête là, la suite au passage
// suivant. Renvoie le nombre d'emails partis
async function envoyerEnAttente(sb, { base = SITE, budgetMs = 15000, maintenant = new Date() } = {}) {
  const heure = maintenant.toLocaleTimeString("sv-SE", { timeZone: "Europe/Paris" }), debut = Date.now();
  if (heure < HEURES[0] || heure >= HEURES[1]) return 0;
  const files = await Promise.all(Object.keys(MESSAGES).map(async (table) => (await lire(enAttente(sb.from(table).select("*"))
    .lt("demande_le", new Date(maintenant - DELAI_MS).toISOString()).order("demande_le").limit(PAR_PASSAGE))).map((demande) => ({ table, demande }))));
  const dues = files.flat().sort((x, y) => Date.parse(x.demande.demande_le) - Date.parse(y.demande.demande_le));
  if (!dues.length) return 0;
  const place = Math.min(PAR_PASSAGE, await placeDuJour());
  let partis = 0, refus = null;
  for (const { table, demande } of dues) {
    if (partis >= place || Date.now() - debut > budgetMs) break;
    try { if (await envoyer(sb, table, demande, MESSAGES[table](demande, base))) partis++; }
    catch (e) { refus = e; if (!(e.statut >= 400 && e.statut < 500) || e.statut === 429) break; }
  }
  if (refus) await signalerRefus(refus);
  return partis;
}

// Pilotage → Réseaux, carte « 📬 Email du vendredi » : emails partis aujourd'hui (0 avec une offre payante) et confirmations en attente
async function etatPilotage(sb) {
  const [envoyes, ...attentes] = await Promise.all([partisAujourdhui(), ...Object.keys(MESSAGES).map((table) => compter(sb, table, enAttente))]);
  return { envoyes, max: MAX_DU_JOUR, enAttente: attentes.reduce((total, n) => total + n, 0) };
}

module.exports = { confirmer, envoyerEnAttente, etatPilotage, placeDuJour, tropDeDemandes };
