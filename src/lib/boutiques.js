// src/lib/boutiques.js
// Boutique LawnMaster dans l'app (src/lib/boutiques.json) : tondeuse conseillée, puis clic vers la boutique avec le choix du
// cookie d'Awin (cookieBoutique.mjs), compté dans funnel_events (étape partenaire_clic : origine, produit, cookie accepté ou non)
import BOUTIQUE from "./boutiques.json";
import TONTE from "./tonteGazon.json";
import { choixAwin, noterChoixAwin, lienBoutique, fenetreBoutique, offreBoutique } from "./cookieBoutique.mjs";
import { choisirTondeuse } from "./tondeuses.mjs";
import { trackFunnel } from "./funnel";
import { MESURE } from "./mesureAudience";
import { ouvert } from "./ouverture";
import { t } from "./langue";

const { awin } = BOUTIQUE;
export const PRIX_LE = new Date(BOUTIQUE.prixLe); // jour où les prix ont été relus
export const CODE = BOUTIQUE.code; // code de réduction de nos lecteurs

// Tondeuse de la boutique pour ce jardin ; aucune tant que la boutique n'est pas ouverte ici (src/lib/enAttente.json), dans un
// pays où elle ne livre pas, ni pour une pelouse trop grande
export function tondeuseBoutique(gamme, profile) {
  const pays = profile?.pays || "FR";
  if (!ouvert("boutique") || !BOUTIQUE.pays.includes(pays)) return null;
  const produit = choisirTondeuse(BOUTIQUE.tondeuses, TONTE, { gamme, profile, strict: true });
  return produit && offreBoutique(BOUTIQUE, produit, pays);
}

// Choix du cookie sur cet appareil (Paramètres, politique de cookies) : { ok, le }, ou null
export const lireChoix = () => choixAwin(awin);
export const changerChoix = (ok) => { noterChoixAwin(awin, ok); return lireChoix(); };

// Clic sur un lien dont l'adresse est produit.url (page de la boutique) : question posée au premier, puis choix gardé 6 mois
export function clicBoutique(e, produit, origine) {
  const compter = (cookie) => trackFunnel("partenaire_clic", { boutique: BOUTIQUE.nom, origine, produit: produit.id, cookie, pays: MESURE.lieu().pays });
  const choix = lireChoix();
  if (choix) {
    e.currentTarget.href = lienBoutique(awin, produit.url, choix.ok);
    return compter(choix.ok);
  }
  const textes = Object.fromEntries(Object.entries(BOUTIQUE.textes).map(([cle, texte]) => [cle, t(texte)]));
  if (fenetreBoutique(awin, produit.url, textes, compter)) e.preventDefault();
  else compter(false);
}
