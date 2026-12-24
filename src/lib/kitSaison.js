// src/lib/kitSaison.js
// Kit de saison (page Produits) : les produits dont l'action est de saison ce mois-ci dans la zone de
// l'utilisateur (mois du plan d'entretien, alignés sur la matrice « Zones x Mois » de la base de
// connaissances), dans la gamme du budget et en quantité pour la surface. Si rien n'est de saison
// (cœur de l'hiver), le kit prépare le premier mois qui en a.
import AMAZON_PRODUCTS from "./amazonProducts";
import { ACTIONS_PLAN, zoneClimatique } from "./planEntretien";
import { selectProduit, quantiteKit } from "./selectionProduits";
import { aTraduire, nomMois, t } from "./langue";

// Produit du catalogue → action du plan d'entretien, dans l'ordre d'affichage
const PRODUIT_ACTION = [
  ["engraisStarter", "engrais_starter"], ["engraisEte", "engrais_ete"], ["engraisAutomne", "engrais_automne"],
  ["regarnissage", "regarnissage"], ["antiMousse", "antimousse"],
  ["verticut", "scarification"], ["aeration", "aeration"], ["desherbage", "desherbage"], ["biostimulant", "biostimulant"],
];
const MAX_PRODUITS = 4;
const ENGRAIS_SYNTHESE = ["engraisStarter", "engraisEte", "engraisAutomne"];

const SAISONS = {
  printemps: { icone: "🌱", titre: aTraduire("Kit de printemps") }, ete: { icone: "☀️", titre: aTraduire("Kit d'été") },
  automne: { icone: "🍂", titre: aTraduire("Kit d'automne") }, hiver: { icone: "❄️", titre: aTraduire("Kit d'hiver") },
};
const saisonDuMois = (m) => m >= 3 && m <= 5 ? "printemps" : m >= 6 && m <= 8 ? "ete" : m >= 9 && m <= 11 ? "automne" : "hiver";

function produitsDuMois(profile, zone, mois) {
  return PRODUIT_ACTION.filter(([cle, id]) => {
    if (profile?.objectif === "naturel" && ENGRAIS_SYNTHESE.includes(cle)) return false; // base : NPK de synthèse bloqué
    const action = ACTIONS_PLAN.find(a => a.id === id);
    return action?.getMois(zone, profile?.sol, false, profile).includes(mois);
  }).map(([cle]) => cle)
    .filter((cle, _, liste) => !(cle === "aeration" && liste.includes("verticut"))) // base : scarification OU aération
    .slice(0, MAX_PRODUITS);
}

export function kitDuMois(profile, tier, month = new Date().getMonth() + 1) {
  const zone = zoneClimatique(profile);
  let mois = month, cles = produitsDuMois(profile, zone, mois);
  for (let n = 1; !cles.length && n < 12; n++) { mois = (month + n - 1) % 12 + 1; cles = produitsDuMois(profile, zone, mois); }
  const saison = saisonDuMois(mois);
  const surface = profile?.surface || 100;
  const items = cles.map(cle => {
    const cat = AMAZON_PRODUCTS[cle];
    const produit = selectProduit(cle, tier, profile);
    if (!cat || !produit) return null;
    const { quantite, zones } = quantiteKit(cle, cat, surface);
    return { cle, cat, produit, quantite, zones, prix: Math.round((produit.prix || 0) * quantite * 100) / 100 };
  }).filter(Boolean);
  const total = Math.round(items.reduce((somme, i) => somme + i.prix, 0) * 100) / 100;
  return {
    saison: `${saison}-${mois}`, ...SAISONS[saison], surface, items, total, aPreparer: mois !== month,
    sousTitre: mois === month ? t("Les produits de saison en {mois} dans votre zone", { mois: nomMois(mois) }) : t("À préparer pour {mois}", { mois: nomMois(mois) }),
  };
}
