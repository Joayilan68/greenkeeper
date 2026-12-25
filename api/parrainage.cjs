// api/parrainage.cjs
// Parrainage et codes créateurs (tables codes + parrainages, serveur uniquement).
//   - Chaque utilisateur a un code de parrainage (créé à la demande) ; les créateurs ont un code choisi
//     dans Pilotage → Finances, avec un taux de commission sur les abonnements de leurs filleuls.
//   - Filleul : 1 mois de Premium offert à l'inscription (Premium offert, règle unique api/premium.cjs).
//   - Parrain : 1 mois offert par filleul actif (2 jours d'utilisation de l'app), 12 par an au plus ;
//     abonné → crédit Stripe d'un mois sur la prochaine facture. Récompenses versées par la tâche du matin.
//   - Partenaire de « Trouver un pro » : un code (PRO7K3QF) pour offrir un an de Premium à ses clients, 50 par an au plus
//     (« cadeau » de trouverUnPro.json) ; il ne marche que tant que son espace est ouvert.
// Conditions publiées dans les CGV (article « Parrainage et codes créateurs »).

const { randomInt } = require("crypto");
const { aTraduire, langueDuCompte } = require("./langue.cjs");
const { cadeau: CADEAU } = require("../src/lib/trouverUnPro.json");

const MOIS_OFFERT_JOURS = 30;
const RECOMPENSES_PAR_AN = 12;
const CREDIT_ABONNE_CENTIMES = Math.round(require("../src/lib/offreSaison.json").prixMensuel * 100); // un mois au prix mensuel
const JOURS_FILLEUL_ACTIF = 2; // filleul actif : app utilisée au moins 2 jours différents (CGV)

const normCode = (c) => String(c || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16);
const codeValide = (c) => /^[A-Z0-9]{3,16}$/.test(c);
const codeDePro = (c) => /^PRO\d[A-Z0-9]{4}$/.test(c); // même règle dans l'app (src/lib/codeParrainage.js)
const lien = (code) => `https://mongazon360.fr/?p=${code}`;

const clerkClient = () => require("@clerk/backend").createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
const stripeGet = async (chemin) => {
  const r = await fetch(`https://api.stripe.com/v1/${chemin}`, { headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}` } });
  if (!r.ok) throw new Error(`Stripe ${r.status}`);
  return r.json();
};
const clientStripe = async (userId) =>
  (await stripeGet(`subscriptions/search?query=${encodeURIComponent(`metadata['userId']:'${userId}'`)}&limit=1`)).data?.[0]?.customer || null;

// Jours différents où le compte a utilisé l'app (une ligne par jour dans daily_active_users)
const joursUtilisation = async (sb, userId) =>
  (await sb.from("daily_active_users").select("day", { count: "exact", head: true }).eq("user_id", userId)).count || 0;

// Ajoute des jours de Premium offert (user_access + Clerk), à partir d'aujourd'hui ou de la fin actuelle.
// Un accès offert à vie n'est pas modifié. Renvoie la nouvelle date de fin, ou null si rien n'a changé.
async function offrirJours(sb, userId, jours, libelle) {
  const { todayParis } = require("./premium.cjs");
  const { data: row } = await sb.from("user_access").select("status, guest_until").eq("user_id", userId).maybeSingle();
  if (row?.status === "guest" && !row.guest_until) return null;
  const base = row?.status === "guest" && row.guest_until > todayParis() ? new Date(row.guest_until) : new Date(todayParis());
  base.setDate(base.getDate() + jours);
  const until = base.toISOString().slice(0, 10);
  const now = new Date().toISOString();
  const { error } = await sb.from("user_access").upsert(
    { user_id: userId, status: "guest", guest_until: until, guest_label: libelle, updated_at: now, ...(row ? {} : { approved_at: now }) },
    { onConflict: "user_id" });
  if (error) throw error;
  await clerkClient().users.updateUserMetadata(userId, { publicMetadata: { guestAccess: true, guestUntil: until } });
  return until;
}

// Compte abonné : crédit posé sur ses prochaines factures Stripe
async function crediterAbonne(userId, centimes, description) {
  const client = await clientStripe(userId);
  if (!client) throw new Error("Client Stripe introuvable pour ce compte abonné");
  const r = await fetch(`https://api.stripe.com/v1/customers/${client}/balance_transactions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ amount: String(-centimes), currency: "eur", description }),
  });
  if (!r.ok) throw new Error(`Stripe : crédit refusé (HTTP ${r.status})`);
}

// Code de parrainage de l'utilisateur (créé au premier appel : prénom + 3 caractères) et ses résultats
async function monCode(sb, userId) {
  let { data: c } = await sb.from("codes").select("code").eq("user_id", userId).maybeSingle();
  if (!c) {
    const u = await clerkClient().users.getUser(userId);
    const prefixe = (u.firstName || "AMI").normalize("NFD").replace(/[^A-Za-z]/g, "").toUpperCase().slice(0, 8) || "AMI";
    for (let i = 0; i < 5 && !c; i++) {
      const code = prefixe + Math.random().toString(36).slice(2, 5).toUpperCase();
      const { error } = await sb.from("codes").insert({ code, type: "parrain", user_id: userId });
      if (!error) c = { code };
      else if (error.code !== "23505") throw error;
    }
    if (!c) throw new Error("Code de parrainage impossible à créer");
  }
  const [{ data: filleuls }, { data: utilise }] = await Promise.all([
    sb.from("parrainages").select("recompense_at").eq("code", c.code),
    sb.from("parrainages").select("code").eq("filleul_id", userId).maybeSingle(),
  ]);
  return {
    codeUtilise: utilise?.code || null,
    code: c.code, lien: lien(c.code),
    filleuls: (filleuls || []).length,
    recompenses: (filleuls || []).filter(f => f.recompense_at).length,
  };
}

// Clients d'un partenaire inscrits avec son code au cours des 12 derniers mois
const clientsOfferts = async (sb, code) => {
  const { count, error } = await sb.from("parrainages").select("filleul_id", { count: "exact", head: true })
    .eq("code", code).gte("created_at", new Date(Date.now() - 365 * 86400000).toISOString());
  if (error) throw error;
  return count || 0;
};
// Code d'un partenaire, créé à la première ouverture de son espace
async function codeDuPartenaire(sb, partenaireId) {
  const lire = async () => (await sb.from("codes").select("code").eq("partenaire_id", partenaireId).maybeSingle()).data?.code;
  let code = await lire();
  for (let i = 0; i < 5 && !code; i++) {
    const signes = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ", nouveau = `PRO${randomInt(2, 10)}${Array.from({ length: 4 }, () => signes[randomInt(signes.length)]).join("")}`;
    const { error } = await sb.from("codes").insert({ code: nouveau, type: "pro", partenaire_id: partenaireId });
    if (!error) code = nouveau;
    else if (error.code !== "23505") throw error;
    else code = await lire(); // créé au même moment par un autre onglet
  }
  if (!code) throw new Error("Code du partenaire impossible à créer");
  return { lien: lien(code), clients: await clientsOfferts(sb, code), parAn: CADEAU.parAn };
}
// Le code d'un partenaire marche tant que son espace est ouvert, dans la limite de l'année
async function codeProValable(sb, c) {
  const { data: p } = await sb.from("partenaires_demandes").select("statut, suspendu_le").eq("id", c.partenaire_id).maybeSingle();
  return p?.statut === "acceptee" && !p.suspendu_le && await clientsOfferts(sb, c.code) < CADEAU.parAn;
}

// Code saisi ou reçu par lien à l'inscription : 1 mois offert au filleul, 1 an au client d'un partenaire. Erreurs lisibles
// par l'utilisateur.
async function utiliserCode(sb, userId, brut) {
  const code = normCode(brut);
  if (!codeValide(code)) throw new Error(aTraduire("Code invalide"));
  const { data: c } = await sb.from("codes").select("code, type, user_id, actif, partenaire_id").eq("code", code).maybeSingle();
  if (!c || !c.actif || (c.type === "pro" && !await codeProValable(sb, c))) throw new Error(aTraduire("Ce code n'existe pas ou n'est plus actif"));
  if (c.user_id === userId) throw new Error(aTraduire("Tu ne peux pas utiliser ton propre code"));
  const u = await clerkClient().users.getUser(userId);
  if (Date.now() - u.createdAt > 7 * 86400000) throw new Error(aTraduire("Le code se saisit dans les 7 jours qui suivent l'inscription"));
  const { data: deja } = await sb.from("parrainages").select("code").eq("filleul_id", userId).maybeSingle();
  if (deja) throw new Error(aTraduire("Un code a déjà été utilisé sur ce compte"));
  const { error } = await sb.from("parrainages").insert({ filleul_id: userId, code });
  if (error) throw error;
  const subscribed = u.publicMetadata?.isSubscribed === true;
  const libelle = { createur: "Code créateur", pro: "Cadeau d'un paysagiste" }[c.type] || "Parrainage";
  const until = subscribed ? null : await offrirJours(sb, userId, c.type === "pro" ? CADEAU.jours : MOIS_OFFERT_JOURS, `${libelle} ${code}`);
  return { code, type: c.type, until };
}

// Email au parrain récompensé (transactionnel) ; un échec d'envoi ne remet pas en cause la récompense
async function prevenirParrain(sb, u, recompense) {
  const email = u.primaryEmailAddress?.emailAddress || u.emailAddresses?.[0]?.emailAddress;
  if (!email) return;
  try {
    await require("./resend.cjs").envoyerEmail(require("./emailsCompte.cjs").parrainRecompense(
      { langue: await langueDuCompte(sb, u.id), email, prenom: u.firstName, ...recompense }));
  } catch (e) {
    await require("./alerting.cjs").reportServerError("Parrainage — email au parrain non envoyé", e, { "Parrain": u.id });
  }
}

// Tâche du matin : récompense des parrains dont le filleul a utilisé l'app au moins 2 jours différents
async function recompenserParrains(sb) {
  const { data: enAttente } = await sb.from("parrainages").select("filleul_id, code, codes!inner(type, user_id)")
    .is("recompense_at", null).eq("codes.type", "parrain");
  let n = 0;
  for (const p of enAttente || []) {
    try {
      if (await joursUtilisation(sb, p.filleul_id) < JOURS_FILLEUL_ACTIF) continue;
      const parrain = p.codes.user_id;
      const an = new Date(Date.now() - 365 * 86400000).toISOString();
      const { data: codesParrain } = await sb.from("codes").select("code").eq("user_id", parrain);
      const { count: dejaRecompense } = await sb.from("parrainages").select("filleul_id", { count: "exact", head: true })
        .in("code", (codesParrain || []).map(c => c.code)).gte("recompense_at", an);
      let recompense = "plafond annuel atteint", gagne = null; // gagne : ce que l'email annonce
      const u = await clerkClient().users.getUser(parrain);
      if ((dejaRecompense || 0) < RECOMPENSES_PAR_AN) {
        if (u.publicMetadata?.isSubscribed === true) {
          await crediterAbonne(parrain, CREDIT_ABONNE_CENTIMES, "Parrainage Mongazon360 : 1 mois offert");
          recompense = "crédit Stripe 1 mois";
          gagne = { credit: CREDIT_ABONNE_CENTIMES / 100 };
        } else {
          const until = await offrirJours(sb, parrain, MOIS_OFFERT_JOURS, `Parrainage ${p.code}`);
          recompense = until ? `Premium offert jusqu'au ${until}` : "Premium déjà offert à vie";
          if (until) gagne = { jusque: until };
        }
      }
      await sb.from("parrainages").update({ recompense_at: new Date().toISOString(), recompense }).eq("filleul_id", p.filleul_id);
      if (gagne) await prevenirParrain(sb, u, gagne);
      n++;
    } catch (e) {
      // Un parrain en erreur n'empêche pas les autres ; il sera retenté le lendemain
      await require("./alerting.cjs").reportServerError("Parrainage — récompense non versée", e, { "Filleul": p.filleul_id, "Code": p.code });
    }
  }
  return n;
}

// Pilotage → Finances : codes créateurs et parrainage, avec inscrits, actifs, abonnés, CA et commission.
// CA = factures payées par les filleuls pendant la durée de commission, y compris par un filleul désabonné depuis.
async function statsCodes(sb, clerkUsers) {
  const [{ data: codes }, { data: filleuls }] = await Promise.all([
    sb.from("codes").select("*").order("created_at", { ascending: false }),
    sb.from("parrainages").select("filleul_id, code, created_at, recompense_at"),
  ]);
  const abonnement = new Map(clerkUsers.map(u => [u.id, u.public_metadata || {}])); // isSubscribed, subscriptionStatus
  const parCode = {};
  for (const f of filleuls || []) (parCode[f.code] ||= []).push(f);

  const createurs = [];
  for (const c of (codes || []).filter(c => c.type === "createur")) {
    const liste = parCode[c.code] || [];
    let ca = 0;
    for (const f of liste.filter(f => abonnement.get(f.filleul_id)?.subscriptionStatus)) { // abonné un jour
      try {
        const client = await clientStripe(f.filleul_id);
        if (!client) continue;
        const fin = new Date(f.created_at); fin.setMonth(fin.getMonth() + c.duree_mois);
        const factures = await stripeGet(`invoices?customer=${client}&status=paid&limit=100`);
        ca += (factures.data || []).filter(i => i.created * 1000 <= fin.getTime())
          .reduce((s, i) => s + (i.amount_paid || 0) - (i.post_payment_credit_notes_amount || 0), 0); // remboursé (avoir) : déduit
      } catch (e) { console.warn("[parrainage] CA créateur :", e.message); }
    }
    const jours = await Promise.all(liste.map(f => joursUtilisation(sb, f.filleul_id)));
    createurs.push({
      code: c.code, nom: c.nom, email: c.email, actif: c.actif, commissionPct: c.commission_pct, dureeMois: c.duree_mois,
      lien: lien(c.code), inscrits: liste.length,
      actifs: jours.filter(n => n >= JOURS_FILLEUL_ACTIF).length,
      abonnes: liste.filter(f => abonnement.get(f.filleul_id)?.isSubscribed === true).length,
      ca: ca / 100, commission: Math.round(ca * (c.commission_pct || 0)) / 10000,
    });
  }
  const parrainages = (filleuls || []).filter(f => (codes || []).find(c => c.code === f.code)?.type === "parrain");
  return {
    createurs,
    parrainage: {
      parrains: new Set(parrainages.map(f => f.code)).size,
      filleuls: parrainages.length,
      recompenses: parrainages.filter(f => f.recompense_at).length,
    },
  };
}

// Pilotage → Finances : ajout ou modification d'un code créateur
async function enregistrerCreateur(sb, { code, nom, email, commissionPct, dureeMois, actif }) {
  const c = normCode(code);
  if (!codeValide(c)) throw new Error("Code : 3 à 16 lettres ou chiffres");
  if (codeDePro(c)) throw new Error("PRO suivi d'un chiffre : réservé aux codes des paysagistes partenaires");
  const pct = Number(commissionPct);
  if (!(pct >= 0 && pct <= 100)) throw new Error("Commission entre 0 et 100 %");
  const { data: existant } = await sb.from("codes").select("type").eq("code", c).maybeSingle();
  if (existant && existant.type !== "createur") throw new Error("Ce code est déjà pris");
  const { error } = await sb.from("codes").upsert({
    code: c, type: "createur", nom: String(nom || "").slice(0, 80) || null, email: String(email || "").slice(0, 120) || null,
    commission_pct: pct, duree_mois: Number(dureeMois) > 0 ? Number(dureeMois) : 12, actif: actif !== false,
  }, { onConflict: "code" });
  if (error) throw error;
}

module.exports = { normCode, monCode, codeDuPartenaire, utiliserCode, recompenserParrains, statsCodes, enregistrerCreateur, offrirJours, crediterAbonne };
