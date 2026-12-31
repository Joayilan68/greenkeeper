// api/prosPilotage.cjs — Pilotage → Activité, carte « Trouver un pro » (src/components/TrouverUnProCard.jsx) : liste d'attente par
// département (sans nos essais), prix des contacts, entreprises partenaires, demandes des particuliers (jamais leurs coordonnées).
// /api/stats?type=trouver_un_pro, administrateurs seulement (vérifié par api/stats.js) : GET, l'état ; POST { action, id, … }, une
// action, puis l'état. Parcours d'une entreprise : « nouvelle » (page /partenaires) → conditions et tarifs envoyés, « contactee » →
// conditions acceptées dans son espace, SIRET vérifié, assurance notée → espace ouvert, « acceptee » → « terminee ».
const { reportServerError, setStatus } = require("./alerting.cjs");
const { envoyerEmail } = require("./resend.cjs");
const { todayParis } = require("./premium.cjs");
const { adresseExclue } = require("./auth.cjs");
const emails = require("./prosEmails.cjs");
const { actif, base, entretien, liberer, lire, lireTarifs, paye, proposerEnAttente, trouverCommune, Refus, RAYON_KM, VERSION_CONDITIONS } = require("./pros.cjs");

const maintenant = () => new Date().toISOString();
const texte = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const jour = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || "") ? v : null);

// Annuaire officiel des entreprises (API Recherche d'entreprises de l'État, sans clé) : établissement en activité, commune
async function chercherEntreprise(siret) {
  const r = await fetch(`https://recherche-entreprises.api.gouv.fr/search?q=${siret}&per_page=1`, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Refus(502, `L'annuaire des entreprises ne répond pas (HTTP ${r.status}). Réessaie dans quelques minutes.`);
  const e = (await r.json()).results?.[0], x = e?.matching_etablissements?.find((m) => m.siret === siret);
  return { siret, verifie_le: maintenant(), actif: x?.etat_administratif === "A", ...(x && { nom: e.nom_complet, activite: x.activite_principale, commune: x.libelle_commune, code_postal: x.code_postal }) };
}

function resumer(contacts) {
  const nb = (...statuts) => contacts.filter((c) => statuts.includes(c.statut)).length;
  return { proposes: contacts.length, payes: contacts.filter(paye).length, appeles: nb("appele"), rembourses: nb("rembourse"),
    encaisse: contacts.filter((c) => ["paye", "appele"].includes(c.statut)).reduce((s, c) => s + c.prix_cents, 0) };
}

async function etat(sb) {
  const [inscrites, partenaires, contacts, demandes, tarifs, codes] = await Promise.all([
    lire(sb.from("pros_attente").select("email, departement, travaux, prevenu_le").limit(5000)),
    lire(sb.from("partenaires_demandes").select("*").order("created_at", { ascending: false }).limit(1000)),
    lire(sb.from("pros_contacts").select("*").order("created_at", { ascending: false }).limit(5000)),
    lire(sb.from("pros_demandes").select("id, created_at, statut, confirmee_le, commune, departement, travaux, source, campagne, annee_offerte_le").order("created_at", { ascending: false }).limit(1000)),
    lireTarifs(),
    lire(sb.from("codes").select("code, partenaire_id").eq("type", "pro").limit(1000)),
  ]);
  const attente = inscrites.filter((a) => !adresseExclue(a.email));
  // Clients inscrits avec le lien d'un partenaire (un an de Premium offert)
  const inscrits = codes.length ? await lire(sb.from("parrainages").select("code").in("code", codes.map((c) => c.code)).limit(5000)) : [];
  const clients = (partenaire) => inscrits.filter((i) => i.code === codes.find((c) => c.partenaire_id === partenaire)?.code).length;
  const parDep = {}, travaux = {};
  const ligne = (d) => (parDep[d] ||= { departement: d, particuliers: 0, demandes: 0, pros: 0, actifs: 0 });
  for (const a of attente) { ligne(a.departement).particuliers++; for (const t of a.travaux) travaux[t] = (travaux[t] || 0) + 1; }
  for (const d of demandes) if (d.confirmee_le) ligne(d.departement).demandes++;
  for (const p of partenaires) { const l = ligne(p.departement); l.pros++; if (actif(p)) l.actifs++; }
  const notes = contacts.filter((c) => c.avis_note).map((c) => c.avis_note);
  return {
    tarifs, version: VERSION_CONDITIONS, attente: { total: attente.length, prevenus: attente.filter((a) => a.prevenu_le).length, travaux },
    departements: Object.values(parDep).sort((a, b) => b.demandes - a.demandes || b.particuliers - a.particuliers || b.pros - a.pros),
    total: { ...resumer(contacts), demandes: demandes.length, confirmees: demandes.filter((d) => d.confirmee_le).length, annees: demandes.filter((d) => d.annee_offerte_le).length,
      contestes: contacts.filter((c) => c.conteste_le).length, avis: notes.length, moyenne: notes.length ? notes.reduce((s, n) => s + n, 0) / notes.length : null },
    partenaires: partenaires.map(({ jeton, stripe_client, lat, lon, ...p }) => ({ ...p, situee: lat !== null, actif: actif({ ...p, lat }), clients: clients(p.id), ...resumer(contacts.filter((c) => c.partenaire_id === p.id)) })),
    demandes: demandes.slice(0, 30).map((d) => ({ ...d, ...resumer(contacts.filter((c) => c.demande_id === d.id)) })),
  };
}

const ACTIONS = {
  // Prix des deux types de contact, en euros ; un contact déjà proposé garde le sien
  async tarifs(sb, b) {
    const cents = (v) => Math.round(Number(String(v).replace(",", ".")) * 100), t = { entretien: cents(b.entretien), projet: cents(b.projet) };
    if (!(t.entretien >= 100 && t.projet >= 100)) throw new Refus(400, "Il faut deux prix d'au moins 1 €, par exemple 12,50.");
    await setStatus("tarifs_pros", t);
  },
  // Passage de la tâche du matin, tout de suite (essais sur la STA, où aucune tâche ne tourne)
  passage: (sb, b, p, adresse) => entretien(sb, adresse),

  async conditions(sb, b, p, adresse) {
    const tarifs = await lireTarifs();
    if (!tarifs) throw new Refus(400, "Enregistre d'abord les prix des deux contacts.");
    await envoyerEmail(emails.conditionsTarifs(p, tarifs, adresse));
    await modifier(sb, p, { statut: p.statut === "nouvelle" ? "contactee" : p.statut, conditions_envoyees_le: maintenant(), relance_le: null });
  },
  // SIRET en activité dans l'annuaire officiel ; commune et position, pour la distance des demandes
  async verifier(sb, b, p) {
    const siret = String(b.siret || p.siret || "").replace(/\s/g, "");
    if (!/^\d{14}$/.test(siret)) throw new Refus(400, "Le SIRET doit compter 14 chiffres.");
    const annuaire = await chercherEntreprise(siret), lieu = await trouverCommune(p.code_postal, annuaire.code_postal === p.code_postal ? annuaire.commune : "");
    await modifier(sb, p, { siret, annuaire, rayon_km: p.rayon_km || RAYON_KM, ...(lieu && { commune: lieu.nom, lat: lieu.lat, lon: lieu.lon }) });
  },
  noter: (sb, b, p) => modifier(sb, p, { assurance_fin: jour(b.assurance_fin), agrement: texte(b.agrement, 60) || null, services_personne: b.services_personne === true,
    rayon_km: Math.min(300, Math.max(1, Math.round(Number(b.rayon_km)) || RAYON_KM)) }),
  async ouvrir(sb, b, p, adresse) {
    const manque = [!p.conditions_version && "les conditions acceptées par l'entreprise", !(p.annuaire?.actif && p.lat !== null) && "un SIRET en activité (« Vérifier »)",
      !(p.assurance_fin >= todayParis()) && "une attestation d'assurance en cours"].filter(Boolean);
    if (manque.length) throw new Refus(400, `Il manque ${manque.join(", ")}.`);
    const a = await modifier(sb, p, { statut: "acceptee", active_le: p.active_le || maintenant(), terminee_le: null, suspendu_le: null, suspension_motif: null, pause: false });
    await envoyerEmail(emails.espaceOuvert(a, adresse));
    await proposerEnAttente(sb, adresse);
  },
  async suspendre(sb, b, p, adresse) {
    const { ajouter } = await import("../src/lib/retractation.mjs"), motif = texte(b.motif, 600);
    if (motif.length < 10) throw new Refus(400, "Écris le motif : il est envoyé à l'entreprise (règlement européen 2019/1150).");
    const a = await modifier(sb, p, { suspendu_le: maintenant(), suspension_motif: motif });
    await envoyerEmail(emails.suspension(a, ajouter(todayParis(), 30), adresse));
    await liberer(sb, a, adresse);
  },
  refuser: (sb, b, p) => modifier(sb, p, { statut: "refusee" }),
};
const modifier = (sb, p, champs) => lire(sb.from("partenaires_demandes").update(champs).eq("id", p.id).select("*").single());

async function handler(req, res, adresse) {
  try {
    const sb = base(), b = req.body || {};
    if (req.method === "POST") {
      if (!Object.hasOwn(ACTIONS, b.action)) throw new Refus(400, "Action inconnue");
      const p = ["tarifs", "passage"].includes(b.action) ? null : await lire(sb.from("partenaires_demandes").select("*").eq("id", b.id).single());
      await ACTIONS[b.action](sb, b, p, adresse);
    }
    return res.json({ success: true, ...await etat(sb) });
  } catch (e) {
    if (e instanceof Refus) return res.status(e.code).json({ success: false, error: e.message });
    await reportServerError("Pilotage — Trouver un pro", e);
    return res.status(500).json({ success: false, error: e.message });
  }
}

module.exports = { handler };
