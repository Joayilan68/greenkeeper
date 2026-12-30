// api/emailsProgramme.cjs — programme d'emails aux abonnés sans compte (demande de Jordan du 24/12/2026 : pouvoir les
// recontacter), textes dans src/lib/emailsProgramme.json, cadre dans api/cadreEmail.cjs :
// - bienvenue : 3 emails automatiques après la confirmation (2, 6 et 12 jours), au passage de pg_cron des publications, une
//   seule fois chacun (colonne « bienvenue » de email_abonnes : nombre reçus) ; textes validés par Jordan ;
// - emails de saison : inscrits dans emails_semaine par la tâche du matin 10 jours avant leur date, « à valider » dans
//   Pilotage → Réseaux, puis envoyés comme l'email du vendredi (api/emailSemaine.cjs).
// Réservés aux abonnés qui ont accepté les nouveautés et les offres : l'accord d'avant ne portait que sur l'email hebdomadaire.
const { placeDuJour } = require("./confirmations.cjs");
const { envoyerEmail } = require("./resend.cjs");
const { offreEnCours, OFFRE } = require("./offreSaison.cjs");
const { SITE, rendreMessage } = require("./cadreEmail.cjs");
const { ouvert } = require("./ouverture.cjs");
const PROGRAMME = require("../src/lib/emailsProgramme.json");
const FIN_ANNEE_PRO = require("../src/lib/trouverUnPro.json").offre.fin;

const ACCORD_HEBDO = "J'accepte de recevoir l'email hebdomadaire de Mongazon360. Je peux me désinscrire en un clic.";
const JOUR_MS = 864e5;
const HEURES = ["09:00", "18:00"]; // emails de bienvenue : en journée, heure de Paris
const REPIT = 2;                   // jours entre un email de bienvenue et l'email précédent
const MAX_PAR_JOUR = 40;           // emails de bienvenue par jour (offre gratuite de Resend : 100 emails par jour, tous envois compris)
const AVANCE = 10;                 // jours entre l'inscription d'un email de saison dans Pilotage et son envoi
const ABONNES_MIN = 2;             // en dessous, rien à faire valider à Jordan (même seuil que l'email du vendredi)

const jourParis = (date, jours = 0) => new Date(date.getTime() + jours * JOUR_MS).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
const jourEcrit = (jour) => new Date(`${jour}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" });
// Ce qui manque avant d'inscrire un email de saison : un texte à écrire, ou une fonction pas encore ouverte en production
const enAttente = (c) => c.attente || (c.ouvert && !ouvert(...c.ouvert) ? "part seulement si cette fonction est ouverte sur mongazon360.fr" : "");
const avecAccordLarge = (requete) => requete.neq("accord", ACCORD_HEBDO);
const lire = async (requete) => { const { data, count, error } = await requete; if (error) throw error; return data ?? count; };

// Message prêt pour un jour donné : paragraphes de saison, prix et fin de l'offre en cours. Une valeur manquante (offre
// citée hors de sa période) arrête tout : jamais d'offre fausse
function pourLeJour(message, jour) {
  const date = new Date(`${jour}T12:00:00Z`), offre = offreEnCours(date), euros = (n) => n.toFixed(2).replace(".", ",");
  const valeurs = { prixMensuel: euros(OFFRE.prixMensuel), prixAnnuel: euros(OFFRE.prixAnnuel), prixOffre: offre && euros(OFFRE.prixOffre),
    finOffre: offre && jourEcrit(`2000-${offre.fin}`), finAnneePro: jour <= FIN_ANNEE_PRO && jourEcrit(FIN_ANNEE_PRO) };
  const remplir = (t) => t.replace(/\{(\w+)\}/g, (_, cle) => {
    if (!valeurs[cle]) throw new Error(`Programme d'emails : « ${cle} » inconnu le ${jour} (« ${message.objet} »)`);
    return valeurs[cle];
  });
  const paru = (p) => (!p.mois || p.mois.includes(date.getUTCMonth() + 1)) && (!p.offre || offre);
  return { objet: remplir(message.objet), accroche: remplir(message.accroche), titre: remplir(message.titre), bouton: message.bouton,
    paragraphes: message.paragraphes.filter(paru).map((p) => remplir(p.texte || p)) };
}

// ── Bienvenue ───────────────────────────────────────────────────────────────────────────────────────────────────────
// Renvoie le nombre d'emails partis. Rien la veille, le jour ni le lendemain d'un email envoyé à tous, pour qu'aucun abonné
// n'en reçoive deux coup sur coup. Réservés avant l'envoi (jamais deux fois) ; refusés par Resend : rendus, repris 2 jours plus tard
async function envoyerBienvenue(sb, { base = SITE, maintenant = new Date() } = {}) {
  const heure = maintenant.toLocaleTimeString("sv-SE", { timeZone: "Europe/Paris" }), jour = jourParis(maintenant);
  if (heure < HEURES[0] || heure >= HEURES[1]) return 0;
  const autour = await lire(sb.from("emails_semaine").select("id").neq("statut", "refusee")
    .gte("date_envoi", jourParis(maintenant, -1)).lte("date_envoi", jourParis(maintenant, 1)).limit(1));
  if (autour.length) return 0;
  const dejaPartis = await lire(sb.from("email_abonnes").select("id", { count: "exact", head: true }).eq("dernier_envoi", jour));
  let reste = Math.min(MAX_PAR_JOUR - dejaPartis, await placeDuJour()), partis = 0;
  for (const [i, message] of PROGRAMME.bienvenue.entries()) {
    if (reste <= 0) break;
    const dus = await lire(avecAccordLarge(sb.from("email_abonnes").select("id").eq("statut", "abonne").eq("bienvenue", i).not("email", "is", null))
      .lte("confirme_le", new Date(maintenant.getTime() - message.jours * JOUR_MS).toISOString())
      .or(`dernier_envoi.is.null,dernier_envoi.lte.${jourParis(maintenant, -REPIT)}`).order("confirme_le").limit(reste));
    if (!dus.length) continue;
    const reserver = (de, vers) => sb.from("email_abonnes").update({ bienvenue: vers, dernier_envoi: jour }).in("id", dus.map((a) => a.id)).eq("bienvenue", de);
    const abonnes = await lire(reserver(i, i + 1).select("id, email, jeton"));
    if (!abonnes.length) continue; // pris par un autre passage au même moment
    const pret = pourLeJour(message, jour);
    try { await envoyerEmail(abonnes.map((a) => rendreMessage(pret, a, base, `bienvenue-${i + 1}`, "bienvenue"))); }
    catch (e) { await lire(reserver(i + 1, i).select("id")); throw e; }
    partis += abonnes.length; reste -= abonnes.length;
  }
  return partis;
}

// ── Emails de saison ────────────────────────────────────────────────────────────────────────────────────────────────
// Inscrit « à valider » ceux des 10 prochains jours, une seule fois chacun (un email refusé par Jordan ne revient pas)
async function inscrireCampagnes(sb, maintenant = new Date()) {
  const proches = PROGRAMME.campagnes.filter((c) => !enAttente(c) && c.date > jourParis(maintenant) && c.date <= jourParis(maintenant, AVANCE));
  if (!proches.length) return 0;
  const abonnes = await lire(avecAccordLarge(sb.from("email_abonnes").select("id", { count: "exact", head: true }).eq("statut", "abonne")));
  if (abonnes < ABONNES_MIN) return 0;
  const deja = (await lire(sb.from("emails_semaine").select("date_envoi").in("date_envoi", proches.map((c) => c.date)))).map((e) => e.date_envoi);
  const lignes = proches.filter((c) => !deja.includes(c.date)).map((c) => {
    const { objet, ...saison } = pourLeJour(c, c.date);
    return { date_envoi: c.date, objet, contenu: { saison } };
  });
  if (lignes.length) await lire(sb.from("emails_semaine").insert(lignes).select("id"));
  return lignes.length;
}

// ── Pilotage → Réseaux ──────────────────────────────────────────────────────────────────────────────────────────────
// Email du programme tel qu'il partirait : « bienvenue-<n> » (aujourd'hui) ou la date d'un email de saison
function messageDuProgramme(cle, abonne, base) {
  const n = Number(String(cle).match(/^bienvenue-(\d)$/)?.[1]);
  const message = n ? PROGRAMME.bienvenue[n - 1] : PROGRAMME.campagnes.find((c) => c.date === cle && !enAttente(c));
  if (!message) throw new Error("Email du programme introuvable");
  return n ? rendreMessage(pourLeJour(message, jourParis(new Date())), abonne, base, cle, "bienvenue")
    : rendreMessage(pourLeJour(message, cle), abonne, base, `email-${cle}`, "saison");
}

// Emails de bienvenue (envoyés, visites du site) et emails de saison pas encore inscrits, avec leur aperçu
// etapes : colonne « bienvenue » de chaque abonné ; inscrits : dates déjà dans emails_semaine ; visites : par campagne
function etatProgramme({ base, etapes, inscrits, visites }) {
  const apercu = (cle) => messageDuProgramme(cle, { email: "", jeton: "apercu" }, base).html;
  const aujourdhui = jourParis(new Date());
  return {
    bienvenue: PROGRAMME.bienvenue.map(({ jours, objet }, i) => {
      const cle = `bienvenue-${i + 1}`;
      return { cle, jours, objet, envoyes: etapes.filter((n) => n > i).length, visites: visites[cle] || 0, apercu: apercu(cle) };
    }),
    saison: PROGRAMME.campagnes.filter((c) => c.date >= aujourdhui && !inscrits.includes(c.date)).map((c) => (enAttente(c)
      ? { cle: c.date, objet: c.objet, attente: enAttente(c) }
      : { cle: c.date, objet: pourLeJour(c, c.date).objet, apercu: apercu(c.date) })),
    avance: AVANCE,
  };
}

module.exports = { avecAccordLarge, envoyerBienvenue, inscrireCampagnes, messageDuProgramme, etatProgramme };
