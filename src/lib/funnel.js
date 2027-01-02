// src/lib/funnel.js
// ────────────────────────────────────────────────────────────────────────────
// SUIVI D'ENTONNOIR (funnel) — écrit dans Supabase `funnel_events` via la clé
// anon (comme pingVisit). Aucune fonction serveur → reste sous le plafond des
// 12 fonctions Vercel. Non bloquant : si l'insert échoue, ça ne casse rien.
//
// Étapes suivies :
//   • landing_view      → un prospect (non connecté) voit l'accueil visiteur
//   • cta_click         → il clique sur un bouton d'action (avec la source)
//   • auth_screen_view  → il arrive sur l'écran compte (inscription / connexion)
//   • inscription_formulaire, inscription_envoi, inscription_controle, inscription_code, inscription_erreur → étapes de
//                         l'inscription (Login.jsx) : formulaire de Clerk affiché, formulaire envoyé ou bouton Google cliqué
//                         (meta.methode : email ou google), contrôle anti-robot à l'écran, page du code envoyé par email,
//                         premier message d'erreur (meta.champ) ; meta.inapp = navigateur intégré (Facebook, Instagram…)
//   • signup_completed  → il a créé son compte (nouvel utilisateur)
//   • page_view, tuile  → mesure d'usage des pages et des tuiles (voir mesure.js)
//   • premium_souscrit  → abonnement payant pris (écrit par le webhook Stripe, api/webhook.js)
//   • premium_retracte  → abonnement remboursé dans les 14 jours (« Renoncer au contrat ici », api/contratPremium.cjs)
//   • conseils_vue      → page Conseils lue (écrit par les pages Conseils, scripts/conseils-template.mjs)
//   • app_telecharger   → page « Télécharger l'app » (scripts/telechargerApp.mjs) : vue, clic vers Google Play, app ouverte
//                         (meta.action, meta.appareil)
//   • amazon_clic       → clic vers Amazon (meta.origine) : « article », encadré « Le matériel conseillé » des pages
//                         Conseils ; « app », boutons « 🛒 Amazon » (BoutonAmazon.jsx) ; « bob », liens de Bob
//   • partenaire_clic   → clic vers la boutique d'une marque (meta.boutique ; meta.origine : « article », « app » ou « offre » ;
//                         meta.produit ; meta.cookie : cookie d'Awin accepté ou non, src/lib/cookieBoutique.mjs ;
//                         meta.pays, comme pour amazon_clic : pays du visiteur, pour Pilotage → Finances, api/ventesMarques.cjs)
//   • offre_vue         → page d'offre /lawnmaster, /husqvarna ou /gardena ouverte (meta.marque, source, campagne)
//   • email_demande, alerte_demande → inscription à l'email du vendredi ou à l'alerte « première tonte » acceptée (meta.page,
//                         meta.source ; FormulaireEmail.jsx et pages du site, jamais l'adresse) ; alerte_confirmee : lien de
//                         confirmation cliqué (écrit par le serveur, api/alerteTonte.cjs)
//
// Les vues (landing_view, auth_screen_view) sont limitées à 1 par SESSION de
// navigateur pour que l'entonnoir soit comparable étape par étape. Les clics
// ne sont pas dédupliqués (ce sont des actions volontaires).
//
// Chaque ligne porte un identifiant de visite (colonne « visite ») tiré au hasard et gardé dans l'onglet le temps
// de la visite (sessionStorage, effacé à sa fermeture) : il relie les étapes d'une même visite pour compter des
// visiteurs distincts (vue funnel_visites_30j), sans cookie ni lien avec un compte (décision du 26/10/2026). Hors de
// France, où rien n'est gardé sur l'appareil : pas d'identifiant, et la « session » est la page ouverte (mesureAudience.js).
//
// Une étape n'est enregistrée qu'après le premier geste d'une personne sur la page (gesteHumain.js, décision de
// Jordan du 7/12/2026) : celles demandées avant attendent, avec la page où elles ont eu lieu.
// ────────────────────────────────────────────────────────────────────────────

import { isRobot } from "./platform";
import { apresGeste } from "./gesteHumain";
import { MESURE } from "./mesureAudience";

export function trackFunnel(step, meta) {
  if (isRobot()) return; // robots d'indexation : pas des prospects
  const path = typeof location !== "undefined" ? location.pathname : null;
  apresGeste(() => {
    try {
      import("./supabase").then(({ supabase }) => {
        supabase.from("funnel_events")
          .insert({ step, meta: meta || null, path, visite: MESURE.identifiant() })
          .then(() => {}, () => {});
      }).catch(() => {});
    } catch { /* non bloquant */ }
  });
}

// Variante « une fois par session » (pour les vues d'écran).
export function trackFunnelOncePerSession(step, meta) {
  const cle = `mg360_funnel_${step}`;
  if (MESURE.memoire().getItem(cle)) return;
  MESURE.garder(cle, "1");
  trackFunnel(step, meta);
}
