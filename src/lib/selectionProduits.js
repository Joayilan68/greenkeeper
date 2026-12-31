// src/lib/selectionProduits.js
// Choix du produit du catalogue Amazon adapté au profil (gamme selon le budget, variante selon le gazon)
// et quantité selon la surface. Partagé par la page Produits, les kits de saison et les actions d'« Aujourd'hui ».
import AMAZON_PRODUCTS from "./amazonProducts";
import { typesGazon } from "./lawn";
import { engraisOrganique, zoneClimatique } from "./planEntretien";
import { choisirTondeuse } from "./tondeuses.mjs";
import TONTE from "./tonteGazon.json";
import { t, tn, localeActive } from "./langue";

export const getBudgetTier = (budget) => {
  if (budget === "0-50" || budget === "inconnu") return "eco";
  if (budget === "50-150")  return "standard";
  if (budget === "150-300") return "qualite";
  if (budget === "300-600" || budget === "600+") return "premium";
  return "standard";
};

const calcQuantite = (surface, ratio, cond) => {
  if (!surface || !ratio || !cond) return 1;
  return Math.max(1, Math.ceil((surface * ratio) / cond));
};

// Engrais du catalogue dont la gamme « qualité » est organique (base : NPK de synthèse bloqué en objectif naturel et sur un gazon rustique)
const ENGRAIS = ["engraisStarter", "engraisEte", "engraisAutomne"];

export const selectProduit = (key, tier, profile) => {
  const cat = AMAZON_PRODUCTS[key];
  if (!cat) return null;
  if (ENGRAIS.includes(key) && engraisOrganique(profile)) return cat.tiers.qualite;
  if (key === "regarnissage") {
    const gazon = typesGazon(profile).find(type => type in cat.gazons);
    if (gazon) return cat.tiers.qualite[cat.gazons[gazon]] ?? null;
    if (tier === "qualite") return cat.tiers.qualite[["ombrage", "mi-ombre"].includes(profile?.exposition) ? "ombre"
      : ["sud", "sud_ouest", "corse"].includes(zoneClimatique(profile)) ? "secheresse" : "universel"];
  }
  if (key === "tonte") return choisirTondeuse(cat.tiers[tier] ?? cat.tiers.standard, TONTE, { gamme: tier, profile });
  return cat.tiers[tier] ?? cat.tiers.standard ?? cat.tiers.eco;
};

// Repères d'une tondeuse (catalogue Amazon ou boutique LawnMaster) : hauteurs de coupe et surface
export function reperesTondeuse({ coupe: [min, max], surfaceMax }) {
  const n = (x) => x.toLocaleString(localeActive());
  return t("Coupe de {min} à {max} cm, jusqu'à {surface} m²", { min: n(min), max: n(max), surface: n(surfaceMax) });
}

// Nombre de sacs / bidons pour la surface (1 pour le matériel)
function quantitePour(cat, surface) {
  if (cat?.ratioGM2  && cat.conditionnement) return calcQuantite(surface, cat.ratioGM2,  cat.conditionnement);
  if (cat?.ratioMlM2 && cat.conditionnement) return calcQuantite(surface, cat.ratioMlM2, cat.conditionnement);
  return 1;
}

// Produits appliqués seulement sur les zones abîmées (regarnissage, mousse) : ~30 % de la surface
const ZONES_A_TRAITER = { regarnissage: 0.3, antiMousse: 0.3 };

// Quantité à acheter, la même sur tous les écrans : { quantite, zones } (zones = produit pour les zones abîmées)
export function quantiteKit(cle, cat, surface) {
  const part = ZONES_A_TRAITER[cle];
  return { quantite: quantitePour(cat, Math.round(surface * (part || 1))), zones: !!part };
}

// Quantité écrite avec un produit : « fois » suit son nom, « pour » s'affiche dessous
export function quantiteEcrite(cle, cat, surface) {
  const { quantite, zones } = quantiteKit(cle, cat, surface);
  return {
    fois: zones && quantite > 1 ? ` ×${quantite}` : "",
    pour: zones ? t("Pour les zones abîmées (~30 % de la pelouse)")
      : quantite > 1 ? tn("📐 Pour {surface} m² : {n} unité", "📐 Pour {surface} m² : {n} unités", quantite, { surface }) : "",
  };
}
