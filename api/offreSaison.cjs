// api/offreSaison.cjs
// Offre saisonnière côté serveur — mêmes règles que src/lib/offreSaison.js (config partagée
// src/lib/offreSaison.json) : prix de Premium, et annuel à prix réduit la 1re année pendant les périodes creuses.
const config = require("../src/lib/offreSaison.json");
const { jourMois, langueActive } = require("./langue.cjs");

function offreEnCours(date = new Date()) {
  const md  = date.toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" }).slice(5); // "MM-JJ"
  return config.fenetres.find(f => f.debut <= f.fin
    ? md >= f.debut && md <= f.fin
    : md >= f.debut || md <= f.fin) || null; // fenêtre à cheval sur deux années (hiver)
}
// Dernier jour d'une offre, dans la langue de l'envoi : « 25/02 », « 25 February »
function finOffre({ fin }) {
  const [m, j] = fin.split("-");
  return langueActive() === "fr" ? `${j}/${m}` : jourMois(new Date(Date.UTC(2000, m - 1, j)));
}

// Bon de réduction Stripe de la 1re année (créé à la première utilisation)
async function couponSaison(stripe) {
  try {
    return (await stripe.coupons.retrieve(config.couponStripe)).id;
  } catch {
    return (await stripe.coupons.create({
      id: config.couponStripe, amount_off: config.remiseCentimes, currency: "eur", duration: "once",
      name: `Offre saison — 1re année à ${String(config.prixOffre).replace(".", ",")} €`,
    })).id;
  }
}

module.exports = { OFFRE: config, offreEnCours, finOffre, couponSaison };
