// src/lib/printemps.js
// Printemps : compte à rebours (tableau de bord, du 1er novembre à la 1re tonte) et plan de printemps
// (page /printemps : calendrier et liste d'achats). Point de départ : les dates de la zone climatique, celles d'une année
// normale (src/lib/zonesGazon.json, partagé avec le moteur des parcours) ; du 1er février au 30 avril, la 1re tonte et les
// gestes qui en dépendent suivent la météo du jardin (repriseDuPrintemps, planEntretien.js ; base, « Règles
// complémentaires » n° 22). Mois des actions du plan d'entretien (alignés sur la matrice « Zones x Mois » de la base de connaissances),
// hauteurs de tonte de l'onglet « Tonte Précise » (src/lib/tonteGazon.json).
import ZONES from "./zonesGazon.json";
import TONTE from "./tonteGazon.json";
import { aTraduire, decimales } from "./langue";
import AMAZON_PRODUCTS from "./amazonProducts";
import { engraisOrganique, moisCalendrier, zoneClimatique, hasRobotTondeuse, repriseDuPrintemps } from "./planEntretien";
import { selectProduit, quantiteKit } from "./selectionProduits";

const JOUR = 86400000;
const minuit = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

// Dates du printemps à venir : celui de l'année en cours jusqu'en mai, sinon le suivant
function datesPrintemps(profile, weather, history, today) {
  const cle = ZONES[zoneClimatique(profile)] ? zoneClimatique(profile) : "centre";
  const an = today.getMonth() >= 5 ? today.getFullYear() + 1 : today.getFullYear();
  return { cle, z: ZONES[cle], an, ...repriseDuPrintemps(cle, weather, an, history) };
}

// Mois de printemps (février → mai) d'une action du plan d'entretien pour ce profil
const moisAction = (id, zone, profile) => moisCalendrier(id, zone, profile).filter(m => m >= 2 && m <= 5);

export function compteARebours(profile, weather, history, today = new Date()) {
  const mois = today.getMonth() + 1;
  if (mois >= 6 && mois <= 10) return null; // saison en cours : le plan d'entretien suffit
  const d = datesPrintemps(profile, weather, history, today);
  const jours = Math.round((d.tonte - minuit(today)) / JOUR);
  if (d.faite || jours < -7) return null; // printemps lancé : le plan d'entretien prend le relais

  const jalons = [
    { icone: "🔧", label: aTraduire("Révision de la tondeuse, lame affûtée"), date: d.revision },
    { icone: "✂️", label: aTraduire("Première tonte (6 cm pour un gazon universel)"), date: d.tonte },
    moisAction("scarification", d.cle, profile).length && { icone: "🧹", label: aTraduire("Scarification si feutre ou mousse"), date: d.scarif },
    { icone: "🌾", label: aTraduire("Regarnissage des zones clairsemées"), date: d.regarnissage },
  ].filter(j => j && j.date >= minuit(today)).sort((a, b) => a.date - b.date).slice(0, 3);

  const debut = new Date(d.an - 1, 10, 1); // 1er novembre
  const progression = Math.min(1, Math.max(0, (today - debut) / (d.tonte - debut)));
  return { zone: d.z.label, solPousse: d.z.solPousse, jours, tonte: d.tonte, ecart: d.ecart, jalons, progression };
}

// ─── Plan de printemps ─────────────────────────────────────────────────────────
const ENGRAIS = ["engraisStarter", "engraisEte"];

// Ligne de la liste d'achats : produit du catalogue (ou accessoire), quantité pour la surface, prix indicatif
function ligneAchat(cle, profile, tier, surface, options = {}) {
  const cat = AMAZON_PRODUCTS[cle];
  // Objectif naturel, gazon rustique : gamme « qualité » = engrais organiques (base : NPK de synthèse bloqué)
  const produit = selectProduit(cle, engraisOrganique(profile) && ENGRAIS.includes(cle) ? "qualite" : tier, profile);
  if (!cat || !produit) return null;
  const { quantite, zones } = options.materiel ? { quantite: 1, zones: false } : quantiteKit(cle, cat, surface);
  return { cle, label: cat.label, produit, quantite, zones, ...options, prix: Math.round((produit.prix || 0) * quantite * 100) / 100 };
}

function accessoire(cle, label, produit, options) {
  return produit ? { cle, label, produit, quantite: 1, zones: false, materiel: true, ...options, prix: produit.prix || 0 } : null;
}

export function planPrintemps(profile, tier, weather, history, today = new Date()) {
  const d = datesPrintemps(profile, weather, history, today);
  const mois = (id) => moisAction(id, d.cle, profile);
  const naturel = profile?.objectif === "naturel", organique = engraisOrganique(profile);
  const robot = hasRobotTondeuse(profile);
  const hauteur = decimales(TONTE.types[TONTE.alias[profile?.pelouse] || "universel"].printemps);
  const starter = mois("engrais_starter"), antimousse = mois("antimousse"), desherbage = mois("desherbage"), ete = mois("engrais_ete");
  const scarif = mois("scarification").length > 0; // ombre, sport, rustique : pas de scarification au printemps, aération à la place
  const nord = d.cle === "nord" || d.cle === "nord_est";

  // Étapes du calendrier : textes traduits à l'affichage, t(label) et t(detail, vars) (page /printemps)
  const etapes = [
    { cle: "revision", icone: robot ? "🤖" : "🔧", date: d.revision,
      label: robot ? aTraduire("Remise en route du robot") : aTraduire("Révision de la tondeuse"),
      detail: robot ? aTraduire("Nettoyage, lames neuves, mise à jour, hauteur de coupe haute.")
        : aTraduire("Lame affûtée et tondeuse révisée avant le rush du printemps.") },
    starter.length && { cle: "starter", icone: "🌱", mois: starter,
      label: organique ? aTraduire("Engrais organique de printemps") : aTraduire("Engrais de démarrage"),
      detail: organique
        ? aTraduire("Farine de corne ou guano, par temps doux (au moins {temperature} °C) et sans gel, sur la pelouse en place, avant ou après la scarification.")
        : aTraduire("NPK 12-5-5 organo-minéral, 30-40 g/m², par temps doux (au moins {temperature} °C) et sans gel, sur la pelouse en place, avant ou après la scarification."),
      vars: { temperature: nord ? 10 : 8 } },
    { cle: "tonte", icone: "✂️", date: d.tonte, label: aTraduire("Première tonte"),
      detail: naturel
        ? aTraduire("En haut de la fourchette de printemps de ton gazon ({hauteur} cm, +1 cm en objectif naturel), sans couper plus d'un tiers.")
        : aTraduire("En haut de la fourchette de printemps de ton gazon ({hauteur} cm), sans couper plus d'un tiers."),
      vars: { hauteur } },
    antimousse.length && { cle: "antimousse", icone: "💊", mois: antimousse, label: aTraduire("Anti-mousse, si mousse"),
      detail: aTraduire("Sur les zones moussues seulement, puis ratisser la mousse morte avant de regarnir.") },
    scarif
      ? { cle: "scarification", icone: "🧹", date: d.scarif, label: aTraduire("Scarification, si feutre ou mousse"),
          detail: aTraduire("Sinon, une aération suffit : jamais les deux en même temps.") }
      : { cle: "aeration", icone: "🌀", mois: mois("aeration"), label: aTraduire("Aération"),
          detail: aTraduire("Au printemps, ton gazon s'aère : pas de scarification.") },
    { cle: "regarnissage", icone: "🌾", date: d.regarnissage, label: aTraduire("Regarnissage des zones clairsemées"),
      detail: aTraduire("Sol griffé, ~25 g/m² de semences, sol gardé humide jusqu'à la levée, 1er engrais 45 à 60 jours après le semis : le parcours Regarnissage te guide jour par jour.") },
    desherbage.length && { cle: "desherbage", icone: "🪴", mois: desherbage, label: aTraduire("Désherbage manuel"),
      detail: aTraduire("Pissenlits et plantains arrachés avec leur racine, sol souple après une pluie.") },
    ete.length && { cle: "ete", icone: "☀️", mois: ete, label: organique ? aTraduire("Engrais organique d'été") : aTraduire("Engrais d'été"),
      detail: aTraduire("Bien espacé de l'engrais de démarrage, jamais sur sol détrempé.") },
  ].filter(Boolean).map(e => {
    const debut = e.date || new Date(d.an, e.mois[0] - 1, 1);
    const fin = e.date || new Date(d.an, e.mois[e.mois.length - 1], 0); // dernier jour du dernier mois
    return { ...e, debut, passee: fin < minuit(today) };
  }).sort((a, b) => a.debut - b.debut);

  const surface = profile?.surface || 100;
  const acc = (cle) => AMAZON_PRODUCTS[cle]?.accessoires || {};
  const achats = [
    starter.length && ligneAchat("engraisStarter", profile, tier, surface),
    ligneAchat("regarnissage", profile, tier, surface),
    antimousse.length && ligneAchat("antiMousse", profile, tier, surface, { optionnel: aTraduire("si mousse"), phyto: true }),
    ete.length && ligneAchat("engraisEte", profile, tier, surface),
    scarif
      ? ligneAchat("verticut", profile, tier, surface, { materiel: true, optionnel: aTraduire("si feutre ou mousse") })
      : ligneAchat("aeration", profile, tier, surface, { materiel: true, label: aTraduire("Aérateur") }),
    starter.length && accessoire("epandeur", aTraduire("Épandeur"), acc("engraisStarter").epandeur),
    accessoire("rateau", aTraduire("Râteau à gazon"), ["eco", "standard"].includes(tier) ? acc("regarnissage").rateauEco : acc("regarnissage").rateauStandard),
    desherbage.length && ligneAchat("desherbage", profile, tier, surface, { materiel: true }),
  ].filter(Boolean);

  return { annee: d.an, zone: d.z.label, tonte: d.tonte, faite: d.faite, ecart: d.ecart, surface, etapes, achats };
}

// Suivi de la liste d'achats (profile.planPrintemps) : { annee, faits: { cle: { statut: "achete" | "deja", achat? } } }
export const faitsPlan = (profile, annee) =>
  profile?.planPrintemps?.annee === annee ? (profile.planPrintemps.faits || {}) : {};

export function marquerPlan(profile, annee, cle, fait) {
  const faits = { ...faitsPlan(profile, annee) };
  if (fait) faits[cle] = fait; else delete faits[cle];
  return { ...profile, planPrintemps: { annee, faits } };
}
