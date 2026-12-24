// api/ventesUE.cjs
// Ventes aux particuliers des autres pays de l'UE (décision de Jordan du 12/12/2026) : jusqu'à 10 000 € par an, tous ces pays
// réunis, cette année et la précédente, la franchise de TVA française s'applique (article 293 B) ; alerte à 8 000 € pour étudier
// à temps le guichet unique (OSS) et le régime européen des petites entreprises.
// Carte : Pilotage → Finances. Relevé chaque matin (api/send.js) dans system_status « ventes_ue », lu par le point du lundi.

const alerting = require("./alerting.cjs");

const PLAFOND = 10000;
const ALERTE  = 8000;
const AUTRES_PAYS_UE = ["AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "ES", "FI", "GR", "HR", "HU", "IE", "IT", "LT", "LU", "LV",
  "MT", "NL", "PL", "PT", "RO", "SE", "SI", "SK"];
// TVA française : ni un autre pays de l'UE, ni une vente hors de l'UE
const FRANCE = ["FR", "MC", ...require("../src/lib/zonesClimat.json").outreMer];

const annee = (ms) => Number(new Date(ms).toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" }).slice(0, 4));

// Paiements acceptés depuis le 1er janvier de l'année précédente, du plus récent au plus ancien : date (ms), montant en euros
// (tous nos prix sont en euros), remboursement déduit, pays de l'adresse de paiement, sinon de la carte
async function paiements() {
  const depuis = Date.parse(`${annee(Date.now()) - 1}-01-01T00:00:00+01:00`) / 1000, lus = [];
  for (let suite = ""; ;) {
    const r = await fetch(`https://api.stripe.com/v1/charges?created[gte]=${depuis}&limit=100${suite}`,
      { headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}` } });
    if (!r.ok) throw new Error(`Paiements Stripe : HTTP ${r.status}`);
    const { data, has_more } = await r.json();
    for (const c of data) if (c.paid) {
      lus.push({ date: c.created * 1000, montant: (c.amount - c.amount_refunded) / 100,
        pays: c.billing_details?.address?.country || c.payment_method_details?.card?.country || "?" });
    }
    if (!has_more) return lus;
    suite = `&starting_after=${data.at(-1).id}`;
  }
}

// Total de l'année en cours puis de la précédente, et montant par pays ; ventes hors de l'UE à part (hors de ce seuil)
function ventesUE(liste) {
  const annees = [0, 1].map(n => ({ annee: annee(Date.now()) - n, total: 0, pays: {}, horsUE: {} }));
  const plus = (a, b) => Math.round((a + b) * 100) / 100;
  for (const { date, montant, pays } of liste) {
    const a = annees.find(x => x.annee === annee(date));
    if (!a || !montant || FRANCE.includes(pays)) continue;
    const groupe = AUTRES_PAYS_UE.includes(pays) ? a.pays : a.horsUE;
    groupe[pays] = plus(groupe[pays] || 0, montant);
    if (groupe === a.pays) a.total = plus(a.total, montant);
  }
  return { plafond: PLAFOND, alerte: ALERTE, annees };
}

// Relevé du matin ; alerte par email au passage de 8 000 €, puis de 10 000 €, une fois chacune par année
async function relever() {
  const releve = ventesUE(await paiements()), { annee: an, total } = releve.annees[0];
  const avant = (await alerting.getStatus("ventes_ue"))?.value?.signale;
  const palier = [PLAFOND, ALERTE].find(p => total >= p) || 0, dejaSignale = avant?.annee === an ? avant.palier : 0;
  if (palier > dejaSignale) {
    await alerting.recordError({
      source: "server", severity: "warning",
      kind: `TVA — ${palier} € de ventes dans les autres pays de l'UE`,
      message: `${total.toFixed(2)} € de ventes aux particuliers des autres pays de l'UE en ${an}.`,
      details: { "À faire": palier === PLAFOND
        ? "Seuil de 10 000 € dépassé : la TVA du pays du client est due dès la vente qui le dépasse (guichet unique ou régime européen des petites entreprises)."
        : "Choisir avant 10 000 € entre le guichet unique (OSS) et le régime européen des petites entreprises, sur les sites officiels." },
    }, { forceEmail: true });
  }
  await alerting.setStatus("ventes_ue", { ...releve, signale: { annee: an, palier: Math.max(palier, dejaSignale) } });
}

module.exports = { paiements, ventesUE, relever };
