// api/pros.cjs — « Trouver un pro » (plan de mars 2027, décisions de Jordan du 25/12/2026 ; CLAUDE.md, « Paysagistes partenaires »)
//   1. Un particulier décrit ses travaux (page /trouver-un-pro) et confirme sa demande par email.
//   2. Elle est proposée aux paysagistes partenaires de son secteur, sans nom ni coordonnées.
//   3. Un pro l'accepte et paie le contact par carte (Stripe) : il reçoit les coordonnées et appelle. 3 pros au plus par demande.
//   4. Appel confirmé d'un clic par l'un des deux : un an de Premium offert à la personne. Injoignable : contact remboursé.
// POST /api/send?type=pro   corps : { action, jeton, … } (ACTIONS ci-dessous). Le jeton des emails ouvre la page /pro, sans compte.
// Tables pros_demandes, pros_contacts et partenaires_demandes (serveur uniquement) ; règles : src/lib/trouverUnPro.json ; prix des
// contacts dans la base seulement (system_status « tarifs_pros », saisis dans Pilotage : api/prosPilotage.cjs). Fermé en production
// par enAttente.json : « partenaires » (l'espace des pros) et « demandes » (celles des particuliers) s'ouvrent séparément.
const { reportServerError, getStatus } = require("./alerting.cjs");
const { envoyerEmail } = require("./resend.cjs");
const { adresseSite, SITE } = require("./cadreEmail.cjs");
const { ouvert } = require("./ouverture.cjs");
const { todayParis } = require("./premium.cjs");
const emails = require("./prosEmails.cjs");
const SERVICES = require("../src/lib/servicesPartenaires.json");
const REGLES = require("../src/lib/trouverUnPro.json");
const EDITEUR = require("../src/lib/editeur.json");
const PRIX = require("../src/lib/offreSaison.json");
const VERSION_CONDITIONS = require("../src/lib/textesLegaux.json").partenaires;

const { jours: JOURS, remboursement: REMBOURSEMENT, offre: OFFRE, maxPros: MAX_PROS } = REGLES;
const HEURE = 36e5, JOUR = 864e5;
const RAYON_KM = 30;           // pro qui n'a pas indiqué son rayon d'intervention
const SESSION_MS = 31 * 60e3;  // durée d'une page de paiement (30 minutes au moins chez Stripe)
const MAX_PAR_HEURE = 30;      // demandes par heure, toutes confondues : le formulaire ne doit pas servir à envoyer des emails en masse

const base = () => require("@supabase/supabase-js").createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
const stripeClient = () => new (require("stripe"))(process.env.STRIPE_SECRET_KEY);
const clerkClient = () => require("@clerk/backend").createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
const lire = async (requete) => { const { data, error } = await requete; if (error) throw error; return data; };
const texte = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const sansAccent = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/gi, " ").trim().toLowerCase();
const maintenant = () => new Date().toISOString();
const avant = (jours) => new Date(Date.now() - jours * JOUR).toISOString();
const plusTard = (le, ms) => new Date(Date.parse(le) + ms).toISOString();
const depuis = (le) => Date.now() - Date.parse(le);
const estJeton = (j) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(j || "");

// Refus lisible par la personne : code HTTP et message
class Refus extends Error { constructor(code, message) { super(message); this.code = code; } }

// Numéro français, écrit « 0612345678 » ; null sinon
function numero(v) {
  const n = String(v || "").replace(/[\s.()/-]/g, "").replace(/^(\+|00)330?/, "0");
  return /^0[1-9]\d{8}$/.test(n) ? n : null;
}
// Précisions montrées à un pro avant son paiement : sans numéro, adresse email ni lien
const masquer = (m) => (m || "").replace(/[^\s@]+@[^\s@]+/g, "•••").replace(/(https?:\/\/|www\.)\S+/gi, "•••").replace(/(\+?\d[\s.()/-]*){8,}/g, "••• ").trim();

const jourParis = (le) => new Date(le).toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" }); // « AAAA-MM-JJ »
// Jour de Paris, n jours ouvrés en France après une date
const FERIES = ["01-01", "05-01", "05-08", "07-14", "08-15", "11-01", "11-11", "12-25"];
async function joursOuvres(le, n) {
  const { ajouter, paques } = await import("../src/lib/retractation.mjs");
  const chome = (j) => [0, 6].includes(new Date(`${j}T12:00:00Z`).getUTCDay()) || FERIES.includes(j.slice(5))
    || [1, 39, 50].some((k) => ajouter(paques(Number(j.slice(0, 4))), k) === j); // lundi de Pâques, Ascension, lundi de Pentecôte
  let jour = jourParis(le);
  for (let i = 0; i < n; i++) do jour = ajouter(jour, 1); while (chome(jour));
  return jour;
}
const passe = async (le, n) => todayParis() >= await joursOuvres(le, n);

function distanceKm(a, b) {
  const rad = (x) => (x * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return Math.max(1, Math.round(12742 * Math.asin(Math.sqrt(h))));
}

// Commune de France métropolitaine d'un code postal (plusieurs s'en partagent un : celle du nom choisi, sinon la première)
async function trouverCommune(code, nom) {
  const communes = (await require("./communes.cjs").chercherCommunes(code, "fr", process.env.OPENMETEO_KEY)).filter((c) => c.pays === "FR");
  return communes.find((c) => sansAccent(c.nom) === sansAccent(nom)) || communes[0] || null;
}

// Prix des contacts en centimes : { entretien, projet }, ou null tant qu'ils ne sont pas saisis
async function lireTarifs() {
  const t = (await getStatus("tarifs_pros"))?.value;
  return t?.entretien > 0 && t?.projet > 0 ? t : null;
}
const typeDe = (travaux) => (travaux.some((t) => REGLES.projet.includes(t)) ? "projet" : "entretien");
// Année offerte : demande envoyée pendant l'offre, même si l'appel vient après son dernier jour
const pendantOffre = (d) => process.env.VERCEL_ENV !== "production" || (jourParis(d.created_at) >= OFFRE.debut && jourParis(d.created_at) <= OFFRE.fin);

const ouverte = (d) => d.statut === "confirmee" && depuis(d.confirmee_le) < JOURS.ouverte * JOUR;
const paye = (c) => ["paye", "appele", "rembourse"].includes(c.statut);
const enPaiement = (c) => c.statut === "propose" && !!c.session_le && depuis(c.session_le) < SESSION_MS;
const enAttente = (c) => c.statut === "propose" && Date.parse(c.reponse_avant) > Date.now();

const demandeDuContact = (sb, c) => lire(sb.from("pros_demandes").select("*").eq("id", c.demande_id).single());
const partenaireDuContact = (sb, c) => lire(sb.from("partenaires_demandes").select("*").eq("id", c.partenaire_id).single());

const mesurer = async (sb, step, meta) => {
  const { error } = await sb.from("funnel_events").insert({ step, meta });
  if (error) await reportServerError("Trouver un pro — mesure", error);
};
// Email qui ne doit pas faire échouer l'action en cours ; vrai s'il est accepté
const prevenir = async (nom, message) => {
  try { await envoyerEmail(message); return true; } catch (e) { await reportServerError(`Trouver un pro — email « ${nom} » non envoyé`, e); return false; }
};

// ── Choix des pros ──────────────────────────────────────────────────────────────────────────────────────────────────
// Ordre écrit dans leurs conditions et sur la page du service : d'abord ceux qui font le plus de travaux demandés, puis ceux
// qui ont reçu le moins de demandes en 30 jours, puis les plus proches. Aucun ne peut payer pour passer devant.
const actif = (p) => p.statut === "acceptee" && !p.pause && !p.suspendu_le && p.lat !== null && p.assurance_fin >= todayParis();
const sesServices = (p) => p.services.filter((s) => s !== "traitements" || p.agrement); // traitements : agrément obligatoire
function choisir(d, partenaires, recues = {}) {
  return partenaires.filter(actif)
    .map((p) => ({ ...p, distance: distanceKm(p, d), faits: sesServices(p).filter((s) => d.travaux.includes(s)).length, recues: recues[p.id] || 0 }))
    .filter((p) => p.faits && p.distance <= (p.rayon_km || RAYON_KM))
    .sort((a, b) => b.faits - a.faits || a.recues - b.recues || a.distance - b.distance);
}

// Email d'une demande à un pro, noté une fois accepté ; refusé, il repart avec la tâche du matin
async function annoncer(sb, p, c, d, adresse) {
  if (await prevenir("nouvelle demande", emails.nouvelleDemande(p, c, d, masquer(d.message), adresse))) {
    await lire(sb.from("pros_contacts").update({ envoye_le: maintenant() }).eq("id", c.id));
  }
}

// Propose une demande ouverte aux pros suivants, tant que moins de 3 l'ont acceptée ou peuvent encore y répondre ; renvoie leur nombre
async function proposer(sb, d, adresse) {
  if (!ouverte(d)) return 0;
  const [contacts, partenaires, recents] = await Promise.all([
    lire(sb.from("pros_contacts").select("*").eq("demande_id", d.id)),
    lire(sb.from("partenaires_demandes").select("*").eq("statut", "acceptee")),
    lire(sb.from("pros_contacts").select("partenaire_id").gte("created_at", avant(30)).limit(5000)),
  ]);
  const places = MAX_PROS - contacts.filter((c) => paye(c) || enPaiement(c) || enAttente(c)).length;
  const recues = {};
  for (const { partenaire_id: id } of recents) recues[id] = (recues[id] || 0) + 1;
  const choisis = choisir(d, partenaires.filter((p) => !contacts.some((c) => c.partenaire_id === p.id)), recues).slice(0, Math.max(0, places));
  if (!choisis.length) return 0;
  const tarifs = await lireTarifs();
  if (!tarifs) throw new Error("Prix des contacts absents : Pilotage → Activité → « Trouver un pro »");
  const type = typeDe(d.travaux), reponseAvant = `${await joursOuvres(maintenant(), JOURS.reponse)}T20:00:00Z`;
  let n = 0;
  for (const p of choisis) {
    const { data: c, error } = await sb.from("pros_contacts").insert({ demande_id: d.id, partenaire_id: p.id, type, prix_cents: tarifs[type],
      distance_km: p.distance, reponse_avant: reponseAvant }).select("*").single();
    if (error?.code === "23505") continue; // déjà proposée par un autre passage
    if (error) throw error;
    await annoncer(sb, p, c, d, adresse);
    n++;
  }
  return n;
}

async function proposerEnAttente(sb, adresse) {
  let n = 0;
  for (const d of await lire(sb.from("pros_demandes").select("*").eq("statut", "confirmee").gte("confirmee_le", avant(JOURS.ouverte)).order("confirmee_le").limit(500))) {
    n += await proposer(sb, d, adresse);
  }
  return n;
}

// Pro qui ne reçoit plus de demandes (pause, départ, suspension) : celles qu'il n'a pas encore acceptées vont aux suivants
async function liberer(sb, p, adresse) {
  for (const c of await lire(sb.from("pros_contacts").select("*").eq("partenaire_id", p.id).eq("statut", "propose"))) {
    if (enPaiement(c)) continue;
    await lire(sb.from("pros_contacts").update({ statut: "refuse" }).eq("id", c.id).eq("statut", "propose"));
    await proposer(sb, await demandeDuContact(sb, c), adresse);
  }
}

// ── Premium offert ──────────────────────────────────────────────────────────────────────────────────────────────────
// Donné au compte de la personne (celui de son adresse email) ; sans compte, il reste dû et part dès que le compte existe
// (tâche du matin). Compte abonné : crédit du même temps sur ses prochaines factures. Renvoie ce que dit l'email (prosEmails.cjs).
async function verserPremium(sb, d) {
  if (!d.premium_du) return null;
  const clerk = clerkClient();
  const compte = d.user_id ? await clerk.users.getUser(d.user_id) : (await clerk.users.getUserList({ emailAddress: [d.email], limit: 1 })).data[0];
  if (!compte) return null;
  const jours = d.premium_du;
  // Réservé avant d'être donné : jamais deux fois
  const [pris] = await lire(sb.from("pros_demandes").update({ premium_du: 0, premium_donne: d.premium_donne + jours, user_id: compte.id })
    .eq("id", d.id).eq("premium_du", jours).select("id"));
  if (!pris) return null;
  try {
    const { offrirJours, crediterAbonne } = require("./parrainage.cjs");
    if (compte.publicMetadata?.isSubscribed !== true) {
      const jusque = await offrirJours(sb, compte.id, jours, "Trouver un pro");
      return jusque ? { jusque } : { aVie: true };
    }
    const annuel = jours === OFFRE.jours && compte.publicMetadata.contrat?.formule === "annuel";
    const credit = Math.round((annuel ? PRIX.prixAnnuel : PRIX.prixMensuel * Math.round(jours / 30.4)) * 100);
    await crediterAbonne(compte.id, credit, "Trouver un pro : Premium offert");
    return { credit };
  } catch (e) {
    await sb.from("pros_demandes").update({ premium_du: jours, premium_donne: d.premium_donne }).eq("id", d.id);
    throw e;
  }
}
const offrir = async (sb, d) => {
  try { return await verserPremium(sb, d); }
  catch (e) { await reportServerError("Trouver un pro — Premium offert pas encore donné (nouvel essai demain matin)", e); return null; }
};

// Un an par foyer : même adresse email, même téléphone ou même compte
async function dejaOfferte(sb, d) {
  const champs = [["email", d.email], ["telephone", d.telephone], ...(d.user_id ? [["user_id", d.user_id]] : [])];
  const trouvees = await Promise.all(champs.map(([c, v]) => lire(sb.from("pros_demandes").select("id").eq(c, v).not("annee_offerte_le", "is", null).limit(1))));
  return trouvees.some((l) => l.length);
}
const anneeAOffrir = async (sb, d) => pendantOffre(d) && !await dejaOfferte(sb, d);

// L'appel a eu lieu, d'après le pro ou la personne : le contact est clos, l'année de Premium est offerte
async function appelConfirme(sb, c, d, par, adresse) {
  const [fait] = await lire(sb.from("pros_contacts").update({ statut: "appele", appele_le: maintenant(), appele_par: par }).eq("id", c.id).eq("statut", "paye").select("id"));
  if (!fait) return;
  await mesurer(sb, "pro_appele", { par, type: c.type });
  if (!await anneeAOffrir(sb, d)) return;
  const [due] = await lire(sb.from("pros_demandes").update({ annee_offerte_le: maintenant(), premium_du: d.premium_du + OFFRE.jours })
    .eq("id", d.id).is("annee_offerte_le", null).select("*"));
  if (due) await prevenir("année offerte", emails.anneeOfferte(due, await offrir(sb, due), adresse));
}

// ── Paiement d'un contact ───────────────────────────────────────────────────────────────────────────────────────────

// Client Stripe du pro : son nom, en français, sur ses factures
async function clientDuPro(sb, stripe, p) {
  if (p.stripe_client) return p.stripe_client;
  const { id } = await stripe.customers.create({ name: p.entreprise, email: p.email, preferred_locales: ["fr"], metadata: { partenaire: p.id } });
  await lire(sb.from("partenaires_demandes").update({ stripe_client: id }).eq("id", p.id));
  return id;
}

// Session payée (webhook Stripe, ou retour du pro sur sa page) : traitée une seule fois
async function paiementRecu(sb, session, adresse) {
  const id = session.metadata?.contact;
  if (session.payment_status !== "paid" || !id) return;
  const [c] = await lire(sb.from("pros_contacts").update({ statut: "paye", paye_le: maintenant(), stripe_session: session.id })
    .eq("id", id).in("statut", ["propose", "refuse"]).select("*"));
  if (!c) { // déjà traitée ; ou contact payé deux fois, depuis deux fenêtres : le second paiement est rendu
    const deja = await lire(sb.from("pros_contacts").select("stripe_session").eq("id", id).maybeSingle());
    if (deja?.stripe_session === session.id) return;
    await rendre(session.id);
    return reportServerError("Trouver un pro — contact payé deux fois, second paiement rendu", new Error(session.id));
  }
  const [d, p, autres] = await Promise.all([demandeDuContact(sb, c), partenaireDuContact(sb, c), lire(sb.from("pros_contacts").select("*").eq("demande_id", c.demande_id).neq("id", c.id))]);
  // Demande annulée, ou complète, pendant le paiement
  const motif = d.statut !== "confirmee" ? "annulee" : autres.filter(paye).length >= MAX_PROS ? "complet" : null;
  if (motif) return rembourser(sb, c, d, p, motif, adresse);
  const offre = await anneeAOffrir(sb, d);
  await prevenir("coordonnées du client", emails.coordonnees(p, c, d, adresse, offre));
  await prevenir("un pro a accepté", emails.accepteePar(d, p, adresse, offre));
  await mesurer(sb, "pro_contact_paye", { type: c.type, departement: d.departement });
}

// Rend un paiement : avoir sur sa facture, qui rembourse la carte ; sans facture, ou si l'avoir est refusé, remboursement simple
async function rendre(idSession) {
  const stripe = stripeClient(), s = await stripe.checkout.sessions.retrieve(idSession);
  if (s.invoice) {
    try {
      return await stripe.creditNotes.create({ invoice: s.invoice, amount: s.amount_total, refund_amount: s.amount_total, reason: "order_change",
        memo: "Contact remboursé (conditions des partenaires)" }, { idempotencyKey: `avoir-${s.id}` });
    } catch (e) { if (e.type !== "StripeInvalidRequestError") throw e; }
  }
  return stripe.refunds.create({ payment_intent: s.payment_intent }, { idempotencyKey: `remboursement-${s.id}` });
}

async function rembourser(sb, c, d, p, motif, adresse) {
  const [pris] = await lire(sb.from("pros_contacts").update({ statut: "rembourse", rembourse_le: maintenant(), motif }).eq("id", c.id).eq("statut", "paye").select("*"));
  if (!pris) return;
  try { await rendre(pris.stripe_session); }
  catch (e) {
    await sb.from("pros_contacts").update({ statut: "paye", rembourse_le: null, motif: null }).eq("id", c.id);
    throw e;
  }
  await prevenir("contact remboursé", emails.contactRembourse(p, pris, d, adresse));
  await mesurer(sb, "pro_contact_rembourse", { type: c.type, motif });
}

// ── Ce que voit chacun sur sa page /pro ─────────────────────────────────────────────────────────────────────────────

const parId = (l) => Object.fromEntries(l.map((x) => [x.id, x]));

async function etatDemande(sb, d) {
  const contacts = await lire(sb.from("pros_contacts").select("*").eq("demande_id", d.id).order("created_at"));
  const ids = contacts.filter(paye).map((c) => c.partenaire_id);
  const pros = parId(ids.length ? await lire(sb.from("partenaires_demandes").select("id, entreprise, telephone, commune, services_personne").in("id", ids)) : []);
  return {
    demande: { etat: d.statut === "confirmee" && !ouverte(d) ? "terminee" : d.statut, prenom: d.prenom, commune: d.commune, travaux: d.travaux, surface: d.surface_m2,
      delai: d.delai, message: d.message, telephone: d.telephone, ouverte_jusqu_au: d.confirmee_le && plusTard(d.confirmee_le, JOURS.ouverte * JOUR),
      proposee: contacts.filter((c) => !paye(c)).length, annee_offerte: !!d.annee_offerte_le, offre: await anneeAOffrir(sb, d) },
    contacts: contacts.filter(paye).map((c) => {
      const { id, services_personne, ...p } = pros[c.partenaire_id];
      return { id: c.id, statut: c.statut, motif: c.motif, le: c.paye_le, relance: !!c.pas_appele_le, conteste: !!c.conteste_le, ...p, credit_impot: emails.creditImpot({ services_personne }, d), avis: c.avis_le ? { note: c.avis_note, choisi: c.avis_choisi } : null };
    }),
  };
}

// Un contact vu par le pro : les coordonnées de la personne seulement une fois payé, et jamais après un remboursement
function vueContact(c, d, autres) {
  const connu = ["paye", "appele"].includes(c.statut);
  return {
    id: c.id, statut: c.statut, motif: c.motif, prix: c.prix_cents, distance: c.distance_km, reponse_avant: c.reponse_avant, paye_le: c.paye_le, appele_le: c.appele_le,
    ouverte: ouverte(d) && autres.filter((x) => x.id !== c.id && (paye(x) || enPaiement(x))).length < MAX_PROS,
    travaux: d.travaux, commune: d.commune, code_postal: d.code_postal, surface: d.surface_m2, delai: d.delai, message: connu ? d.message : masquer(d.message),
    ...(connu && { prenom: d.prenom, telephone: d.telephone, email: d.email, accord: d.accord, accord_le: d.created_at, confirme_le: d.confirmee_le,
      injoignable_des: plusTard(c.paye_le, REMBOURSEMENT.apresHeures * HEURE), injoignable_avant: plusTard(c.paye_le, REMBOURSEMENT.avantJours * JOUR) }),
  };
}

async function etatPartenaire(sb, p) {
  const contacts = await lire(sb.from("pros_contacts").select("*").eq("partenaire_id", p.id).order("created_at", { ascending: false }).limit(60));
  const ids = contacts.map((c) => c.demande_id);
  const [demandes, tous] = ids.length ? await Promise.all([lire(sb.from("pros_demandes").select("*").in("id", ids)), lire(sb.from("pros_contacts").select("*").in("demande_id", ids))]) : [[], []];
  const d = parId(demandes);
  return {
    partenaire: { entreprise: p.entreprise, commune: p.commune || p.code_postal, rayon: p.rayon_km || RAYON_KM, services: sesServices(p), statut: p.statut, pause: p.pause,
      suspendu: p.suspendu_le && p.suspension_motif, assurance_fin: p.assurance_fin, conditions: p.conditions_version, conditions_le: p.conditions_acceptees_le, version: VERSION_CONDITIONS },
    tarifs: await lireTarifs(),
    cadeau: p.statut === "acceptee" && !p.suspendu_le ? await require("./parrainage.cjs").codeDuPartenaire(sb, p.id) : null,
    contacts: contacts.map((c) => vueContact(c, d[c.demande_id], tous.filter((x) => x.demande_id === c.demande_id))),
  };
}

// ── Actions de la page /trouver-un-pro et de la page /pro ───────────────────────────────────────────────────────────

async function demandeDe(sb, jeton) {
  const d = estJeton(jeton) && await lire(sb.from("pros_demandes").select("*").eq("jeton", jeton).maybeSingle());
  if (!d) throw new Refus(404, "Cette demande n'existe plus. Une demande est effacée au bout de 12 mois, ou de 30 jours sans confirmation.");
  return d;
}
async function partenaireDe(sb, jeton) {
  const p = estJeton(jeton) && await lire(sb.from("partenaires_demandes").select("*").eq("jeton", jeton).maybeSingle());
  if (!p || ["nouvelle", "refusee"].includes(p.statut)) throw new Refus(404, `Cet espace n'est pas ouvert. Une question ? Écrivez-nous à ${EDITEUR.email}.`);
  return p;
}
async function contactDe(sb, champ, id, contact) {
  const c = estJeton(contact) && await lire(sb.from("pros_contacts").select("*").eq("id", contact).eq(champ, id).maybeSingle());
  if (!c) throw new Refus(404, "Ce contact est introuvable.");
  return c;
}
const NUMERO_FAUX = "Indiquez un numéro de téléphone français à 10 chiffres.";

async function verifierDemande(b) {
  const d = {
    prenom: texte(b.prenom, 60), email: texte(b.email, 120).toLowerCase(), telephone: numero(b.telephone), code_postal: texte(b.code_postal, 5),
    travaux: [...new Set(Array.isArray(b.travaux) ? b.travaux.filter((t) => Object.hasOwn(SERVICES, t)) : [])], surface_m2: Math.round(Number(b.surface)) || null,
    delai: Object.hasOwn(REGLES.delais, b.delai) ? b.delai : null, message: String(b.message ?? "").trim().slice(0, 800) || null,
    source: texte(b.source, 40) || null, page: texte(b.page, 80) || null, campagne: texte(b.campagne, 80) || null,
  };
  if (!d.travaux.length) throw new Refus(400, "Cochez au moins un type de travaux.");
  if (!/^\d{5}$/.test(d.code_postal)) throw new Refus(400, "Le code postal doit compter 5 chiffres.");
  if (d.surface_m2 !== null && (d.surface_m2 < 1 || d.surface_m2 > 100000)) throw new Refus(400, "La surface doit être comprise entre 1 et 100 000 m².");
  if (d.prenom.length < 2) throw new Refus(400, "Indiquez votre prénom.");
  if (!d.telephone) throw new Refus(400, NUMERO_FAUX);
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(d.email)) throw new Refus(400, "L'adresse email semble incorrecte.");
  if (b.accord !== true) throw new Refus(400, "Cochez la case qui autorise l'appel : sans votre accord, aucun professionnel ne peut vous téléphoner.");
  const lieu = await trouverCommune(d.code_postal, b.commune);
  if (!lieu) throw new Refus(400, "Ce code postal est introuvable en France métropolitaine.");
  return { ...d, commune: lieu.nom, lat: lieu.lat, lon: lieu.lon, accord: REGLES.accord };
}

async function annulerDemande(sb, d, adresse) {
  const annulee = await lire(sb.from("pros_demandes").update({ statut: "annulee", annulee_le: maintenant() }).eq("id", d.id).select("*").single());
  for (const c of await lire(sb.from("pros_contacts").select("*").eq("demande_id", d.id).eq("statut", "paye"))) {
    try { await rembourser(sb, c, annulee, await partenaireDuContact(sb, c), "annulee", adresse); }
    catch (e) { await reportServerError("Trouver un pro — contact à rembourser à la main (demande annulée)", e, { Contact: c.id }); }
  }
  return annulee;
}

const ACTIONS = {
  // Particuliers
  demandes: {
    // Entreprises qui reçoivent des demandes aujourd'hui, montrées sous la case d'accord
    partenaires: async (sb) => ({ partenaires: (await lire(sb.from("partenaires_demandes").select("*").eq("statut", "acceptee").order("entreprise"))).filter(actif)
      .map(({ entreprise, commune, departement, services_personne }) => ({ entreprise, commune, departement, services_personne })) }),

    async demander(sb, b, adresse) {
      if (b.piege || !(Number(b.duree) >= 3000)) return { ok: true }; // robot : rien d'enregistré
      const demande = await verifierDemande(b);
      const siennes = await lire(sb.from("pros_demandes").select("*").eq("email", demande.email).in("statut", ["a_confirmer", "confirmee"]));
      const recent = (d) => d.confirmation_envoyee_le && depuis(d.confirmation_envoyee_le) < 10 * 60e3; // un email toutes les 10 minutes au plus
      const envoyer = async (d, message) => {
        if (recent(d)) return;
        try { await envoyerEmail(message(d, adresse)); }
        catch (e) {
          await reportServerError("Trouver un pro — email de confirmation", e);
          throw new Refus(502, "L'email de confirmation n'est pas parti. Vérifiez votre adresse, puis réessayez.");
        }
        await lire(sb.from("pros_demandes").update({ confirmation_envoyee_le: maintenant() }).eq("id", d.id));
      };
      const enCours = siennes.find((d) => ouverte(d) && demande.travaux.every((t) => d.travaux.includes(t)));
      if (enCours) { await envoyer(enCours, emails.dejaEnCours); return { ok: true }; }

      // Pas encore confirmée : la même est corrigée, sans doublon
      const attente = siennes.find((d) => d.statut === "a_confirmer");
      if (attente) {
        await envoyer(await lire(sb.from("pros_demandes").update({ ...demande, created_at: maintenant() }).eq("id", attente.id).select("*").single()), emails.aConfirmer);
        return { ok: true };
      }
      const { count, error } = await sb.from("pros_demandes").select("id", { count: "exact", head: true }).gte("created_at", plusTard(maintenant(), -HEURE));
      if (error) throw error;
      if (count >= MAX_PAR_HEURE) {
        await reportServerError("Trouver un pro — trop de demandes en une heure", new Error(`${count} demandes en une heure`));
        throw new Refus(429, "Trop de demandes en ce moment. Réessayez plus tard.");
      }
      const d = await lire(sb.from("pros_demandes").insert(demande).select("*").single());
      await mesurer(sb, "pro_demande", { source: d.source, page: d.page, campagne: d.campagne, travaux: d.travaux });
      await envoyer(d, emails.aConfirmer);
      return { ok: true };
    },

    demande: async (sb, b) => etatDemande(sb, await demandeDe(sb, b.jeton)),

    async confirmer(sb, b, adresse) {
      const d = await demandeDe(sb, b.jeton);
      const [confirmee] = await lire(sb.from("pros_demandes").update({ statut: "confirmee", confirmee_le: maintenant() }).eq("id", d.id).eq("statut", "a_confirmer").select("*"));
      if (confirmee) {
        await mesurer(sb, "pro_confirmee", { source: d.source, campagne: d.campagne, departement: d.departement });
        try { await proposer(sb, confirmee, adresse); }
        catch (e) { await reportServerError("Trouver un pro — demande confirmée mais pas encore proposée (nouvel essai demain matin)", e); }
      }
      return etatDemande(sb, confirmee || d);
    },

    async corriger(sb, b, adresse) {
      const d = await demandeDe(sb, b.jeton), telephone = numero(b.telephone);
      if (!telephone) throw new Refus(400, NUMERO_FAUX);
      if (telephone === d.telephone) return etatDemande(sb, d);
      const corrigee = await lire(sb.from("pros_demandes").update({ telephone }).eq("id", d.id).select("*").single());
      for (const c of await lire(sb.from("pros_contacts").select("*").eq("demande_id", d.id).eq("statut", "paye"))) {
        await prevenir("nouveau numéro", emails.nouveauNumero(await partenaireDuContact(sb, c), c, corrigee, adresse));
      }
      return etatDemande(sb, corrigee);
    },

    // Annulée : plus aucun pro ne peut l'accepter ; un contact payé, pas encore appelé, est remboursé
    async annuler(sb, b, adresse) {
      const d = await demandeDe(sb, b.jeton);
      return etatDemande(sb, d.statut === "annulee" ? d : await annulerDemande(sb, d, adresse));
    },

    // Réponse à « L'appel a-t-il eu lieu ? »
    async appel(sb, b, adresse) {
      const d = await demandeDe(sb, b.jeton), c = await contactDe(sb, "demande_id", d.id, b.contact);
      if (b.oui === true && c.statut === "paye") await appelConfirme(sb, c, d, "client", adresse);
      else if (b.oui === true && c.statut === "rembourse" && c.motif === "injoignable" && !c.conteste_le) {
        await lire(sb.from("pros_contacts").update({ conteste_le: maintenant() }).eq("id", c.id));
        await reportServerError("Trouver un pro — remboursé comme injoignable alors que la personne dit avoir été appelée", new Error("À voir avec le partenaire"), { Contact: c.id });
      } else if (b.oui === false && c.statut === "paye" && !c.pas_appele_le && await prevenir("la personne attend l'appel", emails.attendAppel(await partenaireDuContact(sb, c), c, d, adresse))) {
        await lire(sb.from("pros_contacts").update({ pas_appele_le: maintenant() }).eq("id", c.id));
      }
      return etatDemande(sb, await demandeDe(sb, b.jeton));
    },

    async avis(sb, b) {
      const d = await demandeDe(sb, b.jeton), c = await contactDe(sb, "demande_id", d.id, b.contact), note = Math.round(Number(b.note));
      if (!(note >= 1 && note <= 5)) throw new Refus(400, "Choisissez une note de 1 à 5.");
      await lire(sb.from("pros_contacts").update({ avis_note: note, avis_choisi: b.choisi === true, avis_commentaire: String(b.commentaire ?? "").trim().slice(0, 800) || null, avis_le: maintenant() }).eq("id", c.id));
      return etatDemande(sb, d);
    },
  },

  // Professionnels
  partenaires: {
    async espace(sb, b, adresse) {
      const p = await partenaireDe(sb, b.jeton);
      // Retour de la page de paiement avant le webhook de Stripe : vérifié ici
      for (const c of await lire(sb.from("pros_contacts").select("*").eq("partenaire_id", p.id).in("statut", ["propose", "refuse"]).not("stripe_session", "is", null))) {
        if (depuis(c.session_le) < JOUR) await paiementRecu(sb, await stripeClient().checkout.sessions.retrieve(c.stripe_session), adresse);
      }
      return etatPartenaire(sb, p);
    },

    async conditions(sb, b) {
      const p = await partenaireDe(sb, b.jeton);
      if (b.accepte !== true) throw new Refus(400, "Cochez la case pour accepter les conditions.");
      if (p.conditions_version === VERSION_CONDITIONS) return etatPartenaire(sb, p);
      const a = await lire(sb.from("partenaires_demandes").update({ conditions_acceptees_le: maintenant(), conditions_version: VERSION_CONDITIONS }).eq("id", p.id).select("*").single());
      await prevenir("conditions acceptées", emails.conditionsAcceptees(a));
      return etatPartenaire(sb, a);
    },

    async pause(sb, b, adresse) {
      const p = await partenaireDe(sb, b.jeton);
      const a = await lire(sb.from("partenaires_demandes").update({ pause: b.pause === true }).eq("id", p.id).select("*").single());
      if (a.pause) await liberer(sb, a, adresse); else await proposerEnAttente(sb, adresse);
      return etatPartenaire(sb, a);
    },

    // Page de paiement de Stripe, toujours en euros ; la même est rendue tant qu'elle est ouverte
    async accepter(sb, b, adresse) {
      const p = await partenaireDe(sb, b.jeton), c = await contactDe(sb, "partenaire_id", p.id, b.contact), d = await demandeDuContact(sb, c);
      if (!actif(p)) throw new Refus(403, "Votre espace ne peut pas recevoir de contact pour le moment.");
      if (!["propose", "refuse"].includes(c.statut)) throw new Refus(409, "Vous avez déjà répondu à cette demande.");
      const stripe = stripeClient();
      if (c.stripe_session) {
        const s = await stripe.checkout.sessions.retrieve(c.stripe_session);
        if (s.payment_status === "paid") { await paiementRecu(sb, s, adresse); return { paye: true }; }
        if (s.status === "open") return { url: s.url };
      }
      // Place prise avant le paiement, puis vérifiée : 3 pros au plus, même s'ils acceptent en même temps
      await lire(sb.from("pros_contacts").update({ statut: "propose", session_le: maintenant() }).eq("id", c.id));
      try {
        const autres = (await lire(sb.from("pros_contacts").select("*").eq("demande_id", d.id))).filter((x) => x.id !== c.id);
        if (!ouverte(d)) throw new Refus(409, "Cette demande n'est plus ouverte.");
        if (autres.filter(paye).length >= MAX_PROS) throw new Refus(409, "3 professionnels ont déjà accepté cette demande.");
        if (autres.filter((x) => paye(x) || enPaiement(x)).length >= MAX_PROS) throw new Refus(409, "D'autres professionnels sont en train d'accepter cette demande. Réessayez dans une demi-heure.");

        const objet = `Contact « Trouver un pro », ${d.commune} : ${emails.travaux(d.travaux)}`, metadata = { type: "contact_pro", contact: c.id };
        const retour = `${adresse}/pro#partenaire=${p.jeton}&contact=${c.id}`;
        const session = await stripe.checkout.sessions.create({
          mode: "payment", payment_method_types: ["card"], adaptive_pricing: { enabled: false }, locale: "fr", expires_at: Math.floor((Date.now() + SESSION_MS) / 1000),
          customer: await clientDuPro(sb, stripe, p), customer_update: { address: "auto" }, billing_address_collection: "required",
          line_items: [{ quantity: 1, price_data: { currency: "eur", unit_amount: c.prix_cents, product_data: { name: objet.slice(0, 250) } } }],
          metadata, payment_intent_data: { metadata },
          invoice_creation: { enabled: true, invoice_data: { description: "Prestation de services : mise en relation avec un particulier.", metadata,
            ...(p.siret && { custom_fields: [{ name: "SIRET du client", value: p.siret }] }),
            footer: `${EDITEUR.nom}, ${EDITEUR.forme}, ${EDITEUR.adresse}, SIRET ${EDITEUR.siret}. TVA non applicable, article 293 B du CGI. Payée par carte à la commande, sans escompte. `
              + "En cas de retard de paiement : pénalités de trois fois le taux d'intérêt légal et indemnité forfaitaire de 40 € pour frais de recouvrement." } },
          success_url: retour, cancel_url: retour,
        });
        await lire(sb.from("pros_contacts").update({ stripe_session: session.id }).eq("id", c.id));
        return { url: session.url };
      } catch (e) {
        await sb.from("pros_contacts").update({ statut: c.statut, session_le: null }).eq("id", c.id); // place rendue
        throw e;
      }
    },

    async refuser(sb, b, adresse) {
      const p = await partenaireDe(sb, b.jeton), c = await contactDe(sb, "partenaire_id", p.id, b.contact);
      const [refuse] = await lire(sb.from("pros_contacts").update({ statut: "refuse" }).eq("id", c.id).eq("statut", "propose").select("*"));
      if (refuse) await proposer(sb, await demandeDuContact(sb, c), adresse); // au pro suivant
      return etatPartenaire(sb, p);
    },

    // Après l'appel : « appele », ou « injoignable » (contact remboursé)
    async resultat(sb, b, adresse) {
      const p = await partenaireDe(sb, b.jeton), c = await contactDe(sb, "partenaire_id", p.id, b.contact), d = await demandeDuContact(sb, c);
      if (c.statut === "paye" && b.resultat === "appele") await appelConfirme(sb, c, d, "pro", adresse);
      if (c.statut === "paye" && b.resultat === "injoignable") {
        if (depuis(c.paye_le) < REMBOURSEMENT.apresHeures * HEURE) throw new Refus(409, `Le remboursement est possible ${REMBOURSEMENT.apresHeures} heures après le paiement, après deux essais à deux moments différents.`);
        if (depuis(c.paye_le) > REMBOURSEMENT.avantJours * JOUR) throw new Refus(409, `Le délai de ${REMBOURSEMENT.avantJours} jours pour demander le remboursement est passé.`);
        await rembourser(sb, c, d, p, "injoignable", adresse);
        await prevenir("un pro n'a pas réussi à joindre la personne", emails.injoignable(d, p, adresse));
      }
      return etatPartenaire(sb, p);
    },

    // Facture d'un contact, ou l'avoir qui l'annule quand il est remboursé
    async facture(sb, b) {
      const p = await partenaireDe(sb, b.jeton), c = await contactDe(sb, "partenaire_id", p.id, b.contact);
      const stripe = stripeClient(), facture = c.paye_le && (await stripe.checkout.sessions.retrieve(c.stripe_session, { expand: ["invoice"] })).invoice;
      const url = facture && (b.avoir === true ? (await stripe.creditNotes.list({ invoice: facture.id, limit: 1 })).data[0]?.pdf : facture.hosted_invoice_url);
      if (!url) throw new Refus(404, `Ce document n'est pas encore prêt. Réessayez dans quelques minutes, ou écrivez-nous à ${EDITEUR.email}.`);
      return { url };
    },

    async quitter(sb, b, adresse) {
      const p = await partenaireDe(sb, b.jeton);
      const a = await lire(sb.from("partenaires_demandes").update({ statut: "terminee", terminee_le: maintenant() }).eq("id", p.id).select("*").single());
      await liberer(sb, a, adresse);
      return etatPartenaire(sb, a);
    },
  },
};

async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Méthode non autorisée" });
  const b = req.body || {}, groupe = Object.keys(ACTIONS).find((g) => Object.hasOwn(ACTIONS[g], b.action));
  if (!groupe) return res.status(400).json({ error: "Action inconnue" });
  if (!ouvert("trouverUnPro", groupe)) return res.status(404).json({ error: `« Trouver un pro » ouvre ${REGLES.ouverture}.` });
  try {
    return res.json(await ACTIONS[groupe][b.action](base(), b, adresseSite(req)));
  } catch (e) {
    if (e instanceof Refus) return res.status(e.code).json({ error: e.message });
    await reportServerError(`Trouver un pro — action « ${b.action} »`, e);
    return res.status(500).json({ error: "L'opération n'a pas abouti. Réessayez dans un instant." });
  }
}

// ── Chaque matin (api/send.js) ──────────────────────────────────────────────────────────────────────────────────────
// Un email n'est noté qu'une fois accepté : refusé, il repart le lendemain.
async function entretien(sb = base(), adresse = SITE) {
  const bilan = {};
  const etape = async (nom, lignes, faire) => {
    bilan[nom] = 0;
    try { for (const ligne of await lire(lignes)) if (await faire(ligne)) bilan[nom]++; }
    catch (e) { await reportServerError(`Trouver un pro — ${nom}`, e); }
  };
  const demandes = () => sb.from("pros_demandes").select("*"), contacts = () => sb.from("pros_contacts").select("*"), partenaires = () => sb.from("partenaires_demandes").select("*");
  const noter = (table, id, champs) => lire(sb.from(table).update(champs).eq("id", id));

  // Durées de la politique de confidentialité (5.5 et 5.6) : demande d'un particulier non confirmée 30 jours, 12 mois ensuite ; liste
  // d'attente 12 mois au plus, 30 jours après l'email d'ouverture ; entreprise 3 ans après sa demande, ou après la fin du partenariat
  const effacer = (nom, requete) => etape(`${nom} : effacement`, requete.select("id"), () => true);
  await effacer("demandes non confirmées", sb.from("pros_demandes").delete().eq("statut", "a_confirmer").lt("created_at", avant(JOURS.confirmation)));
  await effacer("demandes", sb.from("pros_demandes").delete().lt("created_at", avant(365)));
  await effacer("liste d'attente", sb.from("pros_attente").delete().lt("created_at", avant(365)));
  await effacer("liste d'attente prévenue", sb.from("pros_attente").delete().lt("prevenu_le", avant(30)));
  await effacer("entreprises", sb.from("partenaires_demandes").delete().in("statut", ["nouvelle", "contactee", "refusee"]).lt("created_at", avant(3 * 365)));
  await effacer("anciens partenaires", sb.from("partenaires_demandes").delete().eq("statut", "terminee").lt("terminee_le", avant(3 * 365)));

  await etape("liste d'attente prévenue", sb.from("pros_attente").select("*").is("prevenu_le", null).order("created_at").limit(40), async (a) =>
    ouvert("trouverUnPro", "demandes") && await prevenir("ouverture", emails.ouverture(a, adresse)) && (await noter("pros_attente", a.id, { prevenu_le: maintenant() }), true));

  await etape("demandes renvoyées aux pros", contacts().eq("statut", "propose").is("envoye_le", null).gt("reponse_avant", maintenant()).limit(100), async (c) => {
    await annoncer(sb, await partenaireDuContact(sb, c), c, await demandeDuContact(sb, c), adresse);
    return true;
  });
  await etape("demandes proposées", demandes().eq("statut", "confirmee").gte("confirmee_le", avant(JOURS.ouverte)).order("confirmee_le").limit(500), (d) => proposer(sb, d, adresse));

  await etape("sans pro disponible", demandes().eq("statut", "confirmee").is("sans_pro_le", null).gte("confirmee_le", avant(JOURS.ouverte)).limit(500), async (d) => {
    if (!await passe(d.confirmee_le, JOURS.sansPro) || (await lire(contacts().eq("demande_id", d.id))).some(paye)) return false;
    if (!d.premium_du && !d.premium_donne && await anneeAOffrir(sb, d)) d = await lire(sb.from("pros_demandes").update({ premium_du: OFFRE.joursSansPro }).eq("id", d.id).select("*").single());
    const offert = d.premium_du + d.premium_donne > 0;
    return await prevenir("aucun pro disponible", emails.sansPro(d, offert, await offrir(sb, d), adresse)) && (await noter("pros_demandes", d.id, { sans_pro_le: maintenant() }), true);
  });

  await etape("« L'appel a-t-il eu lieu ? »", contacts().eq("statut", "paye").is("question_le", null).limit(500), async (c) =>
    await passe(c.paye_le, JOURS.question) && await prevenir("l'appel a-t-il eu lieu", emails.appelRecu(await demandeDuContact(sb, c), c, await partenaireDuContact(sb, c), adresse))
      && (await noter("pros_contacts", c.id, { question_le: maintenant() }), true));

  await etape("avis demandés", contacts().eq("statut", "appele").lt("appele_le", avant(JOURS.avis)).gte("appele_le", avant(JOURS.avis + 30)).limit(500), async (c) => {
    const d = await demandeDuContact(sb, c);
    return !d.avis_demande_le && await prevenir("avis", emails.avis(d, adresse)) && (await noter("pros_demandes", d.id, { avis_demande_le: maintenant() }), true);
  });

  await etape("Premium donné à la création du compte", demandes().gt("premium_du", 0).limit(200), (d) => offrir(sb, d));

  await etape("partenaires relancés", partenaires().eq("statut", "contactee").is("relance_le", null).is("conditions_acceptees_le", null).not("conditions_envoyees_le", "is", null), async (p) =>
    await passe(p.conditions_envoyees_le, JOURS.relance) && await prevenir("relance d'un partenaire", emails.relanceConditions(p, adresse)) && (await noter("partenaires_demandes", p.id, { relance_le: maintenant() }), true));

  await etape("assurances et suspensions", partenaires().eq("statut", "acceptee"), async (p) => {
    if (p.suspendu_le && depuis(p.suspendu_le) > 30 * JOUR) return (await noter("partenaires_demandes", p.id, { statut: "terminee", terminee_le: maintenant() }), true);
    const bientot = p.assurance_fin >= todayParis() && Date.parse(p.assurance_fin) < Date.now() + 30 * JOUR && !(p.relance_le && depuis(p.relance_le) < 40 * JOUR);
    return bientot && await prevenir("assurance à renouveler", emails.assuranceAFinir(p, adresse)) && (await noter("partenaires_demandes", p.id, { relance_le: maintenant() }), true);
  });
  return bilan;
}

// ── Droits de la personne (api/rgpd-data.js) : ses demandes, retrouvées par son compte ou par son adresse email ────────
async function demandesDuCompte(sb, { userId, email }) {
  const listes = await Promise.all([["user_id", userId], ["email", email?.toLowerCase()]].filter(([, v]) => v).map(([c, v]) => lire(sb.from("pros_demandes").select("*").eq(c, v))));
  return Object.values(parId(listes.flat()));
}
// Copie de ses données, avec les entreprises qui ont reçu ses coordonnées
const sesDemandes = async (sb, qui) => Promise.all((await demandesDuCompte(sb, qui)).map(async ({ id, jeton, user_id, lat, lon, ...d }) =>
  ({ ...d, entreprises: (await etatDemande(sb, { ...d, id })).contacts.map(({ entreprise, le, statut, avis }) => ({ entreprise, coordonnees_transmises_le: le, statut, avis })) })));
// Suppression : contacts payés et pas encore appelés remboursés, puis demandes effacées
async function effacerDemandes(sb, qui) {
  for (const d of await demandesDuCompte(sb, qui)) {
    if (d.statut === "confirmee") await annulerDemande(sb, d, SITE);
    await lire(sb.from("pros_demandes").delete().eq("id", d.id));
  }
}

module.exports = { handler, entretien, sesDemandes, effacerDemandes, paiementRecu: (session, adresse) => paiementRecu(base(), session, adresse), Refus, RAYON_KM, VERSION_CONDITIONS,
  actif, base, choisir, joursOuvres, liberer, lire, lireTarifs, masquer, numero, paye, proposerEnAttente, trouverCommune };
