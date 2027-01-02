// api/ventesMarques.cjs
// Ventes de robots et de tondeuses par pays, depuis le 1er janvier (demande de Jordan du 2/01/2027) : Pilotage → Finances.
// - Clics vers les boutiques (funnel_events), par pays du visiteur : LawnMaster, Husqvarna, Gardena, et Amazon pour les tondeuses.
// - Ventes et commissions LawnMaster, par pays de l'acheteur : lues chez Awin (help.awin.com, « Get List of Transactions ») avec la
//   clé AWIN_API_TOKEN (Vercel), chaque matin et à l'ouverture de Finances ; gardées dans system_status « ventes_awin », sans rien
//   qui désigne un acheteur. Une commission est en attente jusqu'à sa validation par la marque (retour, annulation).
// - Commissions possibles : clics suivis par Awin, à raison de 3 ventes pour 60 clics (objectif de la campagne des soldes).

const { getStatus, setStatus, reportServerError } = require("./alerting.cjs");
const BOUTIQUE = require("../src/lib/boutiques.json");
const { outreMer } = require("../src/lib/zonesClimat.json");

const MARQUES = ["LawnMaster", "Husqvarna", "Gardena", "Amazon"];
const TAUX_ACHAT = 3 / 60;
const COMMISSION = 0.05;         // LawnMaster, comptée ici sur le prix hors taxes (TVA de 20 %)
const FRAICHEUR_MS = 30 * 60e3;  // Awin limite le nombre de lectures
const TONDEUSE_AMAZON = /^(tonte|manuelle|filaire|batterie|tractee|robot)/; // catégories de src/lib/amazonProducts.js

const arrondi = (v) => Math.round(v * 100) / 100;
const jourParis = (ms) => new Date(ms).toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
const lieu = (pays) => !pays ? "?" : outreMer.includes(pays) ? "OM" : pays;

// Ventes de l'année chez Awin, 31 jours au plus par demande ; jour : celui de la validation, qui suit la vente de plusieurs semaines
async function lireAwin(annee) {
  const aujourdhui = jourParis(Date.now()), demandes = [];
  for (let d = Date.parse(`${annee}-01-01T12:00:00Z`); ; d += 31 * 864e5) {
    const debut = new Date(d).toISOString().slice(0, 10), fin = new Date(d + 30 * 864e5).toISOString().slice(0, 10);
    if (debut > aujourdhui) break;
    demandes.push(new URLSearchParams({ advertiserId: BOUTIQUE.awin.annonceur, timezone: "Europe/Paris",
      startDate: `${debut}T00:00:00`, endDate: `${fin < aujourdhui ? fin : aujourdhui}T23:59:59` }));
  }
  const lots = await Promise.all(demandes.map(async q => {
    const r = await fetch(`https://api.awin.com/publishers/${BOUTIQUE.awin.editeur}/transactions/?${q}`,
      { headers: { Authorization: `Bearer ${process.env.AWIN_API_TOKEN.trim()}` }, signal: AbortSignal.timeout(6000) });
    if (!r.ok) throw new Error(`Ventes Awin : HTTP ${r.status}${[401, 403].includes(r.status) ? " (clé refusée ou arrivée à sa date de fin : en créer une autre)" : ""}`);
    return r.json();
  }));
  return lots.flat().map(v => ({ jour: String(v.validationDate || v.transactionDate).slice(0, 10), pays: lieu(v.customerCountry),
    montant: Number(v.saleAmount?.amount) || 0, commission: Number(v.commissionAmount?.amount) || 0, statut: v.commissionStatus }));
}

// Dernières ventes lues ; relues si elles datent de plus d'une demi-heure. Awin en panne : erreur signalée, dernières ventes gardées
async function ventesAwin() {
  if (!process.env.AWIN_API_TOKEN) return { etat: "sans_cle", ventes: [] };
  const annee = Number(jourParis(Date.now()).slice(0, 4)), gardees = (await getStatus("ventes_awin"))?.value;
  const connues = gardees?.annee === annee ? gardees : { ventes: [] };
  if (connues.lu_le && Date.now() - Date.parse(connues.lu_le) < FRAICHEUR_MS) return { etat: "ok", ...connues };
  try {
    const lues = { annee, lu_le: new Date().toISOString(), ventes: await lireAwin(annee) };
    await setStatus("ventes_awin", lues);
    return { etat: "ok", ...lues };
  } catch (e) {
    await reportServerError("Ventes LawnMaster — lecture chez Awin", e);
    return { etat: "erreur", ...connues };
  }
}

// Commission possible d'un clic suivi (cookie accepté) vers la boutique LawnMaster
function possible({ boutique, produit, cookie, pays }) {
  const prix = boutique === BOUTIQUE.nom && cookie && BOUTIQUE.tondeuses.find(t => t.id === produit)?.prix;
  return prix ? prix * (BOUTIQUE.code.pays.includes(pays || "FR") ? 1 - BOUTIQUE.code.remise / 100 : 1) / 1.2 * COMMISSION * TAUX_ACHAT : 0;
}

// Clics (meta des étapes « partenaire_clic » et « amazon_clic ») et ventes réunis par pays, le plus actif d'abord
function parPays(clics, { ventes, ...awin }, mois) {
  const zero = () => ({ clics: Object.fromEntries(MARQUES.map(m => [m, 0])), possible: 0, ventes: 0, montant: 0, attente: 0, validees: 0, refusees: 0 });
  const pays = {}, total = zero();
  let valideesDuMois = 0;
  const ajouter = (ou, champ, n) => { for (const t of [pays[ou] ??= zero(), total]) t[champ] += n; };
  for (const { step, meta } of clics) {
    const m = meta || {}, marque = step === "amazon_clic" ? TONDEUSE_AMAZON.test(m.produit) && "Amazon" : m.boutique, ou = lieu(m.pays);
    if (!MARQUES.includes(marque)) continue;
    for (const t of [pays[ou] ??= zero(), total]) t.clics[marque]++;
    ajouter(ou, "possible", possible(m));
  }
  for (const v of ventes) {
    const attend = v.statut === "pending";
    if (!attend && v.statut !== "approved") { ajouter(v.pays, "refusees", 1); continue; }
    ajouter(v.pays, "ventes", 1);
    ajouter(v.pays, "montant", v.montant);
    ajouter(v.pays, attend ? "attente" : "validees", v.commission);
    if (!attend && v.jour.startsWith(mois)) valideesDuMois += v.commission;
  }
  for (const t of [...Object.values(pays), total]) for (const c of ["possible", "montant", "attente", "validees"]) t[c] = arrondi(t[c]);
  const nbClics = (t) => Object.values(t.clics).reduce((a, b) => a + b, 0);
  return { awin, total, valideesDuMois: arrondi(valideesDuMois),
    pays: Object.entries(pays).map(([code, t]) => ({ code, ...t })).sort((a, b) => b.ventes - a.ventes || nbClics(b) - nbClics(a)) };
}

async function ventesMarques(sb) {
  const jour = jourParis(Date.now()), annee = Number(jour.slice(0, 4));
  const [{ data, error }, awin] = await Promise.all([
    sb.from("funnel_events").select("step, meta").in("step", ["partenaire_clic", "amazon_clic"]).gte("created_at", `${annee}-01-01T00:00:00+01:00`).limit(10000),
    ventesAwin(),
  ]);
  if (error) throw new Error(error.message);
  return { annee, ...parPays(data, awin, jour.slice(0, 7)) };
}

module.exports = { ventesMarques, ventesAwin };
