// src/lib/depenses.js
// Suivi des dépenses gazon (page Produits) : achats déclarés par l'utilisateur (Amazon ne dit
// jamais qui a acheté quoi), stockés dans le profil (profile.achats), comparés au budget annuel.
// Seule l'année en cours compte : le compteur repart de zéro au 1er janvier et les achats des
// années passées sont retirés au prochain enregistrement.

import { langueActive, localeActive, t } from "./langue";

// Plafond de chaque tranche de budget du profil (Setup) ; « 600+ » et « inconnu » : pas de plafond
const PLAFONDS = { "0-50": 50, "50-150": 150, "150-300": 300, "300-600": 600 };

const anneeEnCours = () => String(new Date().getFullYear());

export const achatsAnnee = (profile) =>
  (Array.isArray(profile?.achats) ? profile.achats : []).filter(a => a.date?.startsWith(anneeEnCours()));

export const totalAnnee = (profile) =>
  Math.round(achatsAnnee(profile).reduce((s, a) => s + (Number(a.prix) || 0), 0) * 100) / 100;

export const plafondBudget = (profile) => PLAFONDS[profile?.budget] ?? null;

// Montant à la française (« 12 € », « 12,50 € ») ; dans une autre langue, à sa façon (« €12.50 » en anglais)
export const euros = (n) => {
  const v = Math.round(Number(n) * 100) / 100;
  const dec = Number.isInteger(v) ? 0 : 2;
  const chiffres = { minimumFractionDigits: dec, maximumFractionDigits: dec };
  return langueActive() === "fr" ? `${v.toLocaleString("fr-FR", chiffres)} €`
    : v.toLocaleString(localeActive(), { style: "currency", currency: "EUR", ...chiffres });
};

// Budget à prévoir pour une liste d'au moins deux produits : une fourchette large (de -20 % à +30 % des prix repères, à 5 € près),
// jamais le prix d'un produit (règle d'Amazon : amazonProducts.js)
export function budgetAPrevoir(lignes) {
  const total = lignes.reduce((somme, l) => somme + l.prix, 0);
  if (lignes.length < 2) return null;
  return { min: euros(Math.floor(total * 0.8 / 5) * 5), max: euros(Math.ceil(total * 1.3 / 5) * 5) };
}

export function ajouterAchat(profile, { label, prix, cle = null, kit = null }) {
  const achat = {
    id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    date: new Date().toLocaleDateString("fr-CA"), // AAAA-MM-JJ, heure locale
    label: String(label).trim().slice(0, 80),
    prix: Math.round(Number(prix) * 100) / 100,
    ...(cle ? { cle } : {}),
    ...(kit ? { kit } : {}), // saison du kit de saison noté d'un clic
  };
  return { ...profile, achats: [...achatsAnnee(profile), achat] };
}

// Libellé d'un achat à l'écran : celui du catalogue (« catégorie · produit ×2 »), gardé en français, est traduit
export const libelleAchat = ({ label }) => label.split(" · ").map((partie) => {
  const [, nom, fois = ""] = partie.match(/^(.*?)( ×\d+)?$/);
  return t(nom) + fois;
}).join(" · ");

export const retirerAchat = (profile, id) =>
  ({ ...profile, achats: achatsAnnee(profile).filter(a => a.id !== id) });
