// ════════════════════════════════════════════════════════════════════════════
// PLATFORM — Détection du contexte d'exécution
// ════════════════════════════════════════════════════════════════════════════
// Sert à savoir si l'app tourne à l'intérieur du TWA Android (application
// installée depuis le Google Play Store), sur iPhone/iPad, et si elle est
// installée (écran d'accueil) ou ouverte dans le navigateur.
//
// Contexte : les règles Google Play imposent que les achats de biens numériques
// consommés DANS l'app Android passent par Google Play Billing. Tant que ce
// n'est pas intégré, on NE propose PAS l'achat Stripe à l'intérieur du TWA.
// L'abonnement reste disponible sur le web (navigateur classique).
// ════════════════════════════════════════════════════════════════════════════

// Paquet Android de notre app (Google Play) : page d'origine (« android-app://… ») des pages qu'elle ouvre. Un autre paquet
// (Gmail, app Google…) est celui d'une app où un lien a été touché : c'est un navigateur, où Premium peut s'acheter.
export const PAQUET_ANDROID = "fr.mongazon360.app";
export const LIEN_PLAY = `https://play.google.com/store/apps/details?id=${PAQUET_ANDROID}`;
const ouverteParNotreApp = () => (document.referrer || "").startsWith(`android-app://${PAQUET_ANDROID}`);

/**
 * Détecte si l'application s'exécute dans le TWA Android (packagée pour le
 * Google Play Store), par opposition à un navigateur web classique.
 *
 * Deux signaux combinés :
 *  1. Page ouverte par notre app (ouverteParNotreApp).
 *  2. Mode "standalone" (app installée / plein écran) + user-agent Android,
 *     comme filet de sécurité.
 *
 * @returns {boolean} true si on est dans le TWA Android
 */
export function isAndroidTWA() {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return false;
  }

  // Filet de sécurité : app installée (standalone) sur Android.
  const isAndroidUA = /Android/i.test(navigator.userAgent || "");

  return ouverteParNotreApp() || (isStandalone() && isAndroidUA);
}

// App du Google Play, à distinguer de l'app installée depuis le navigateur. Chrome ne donne la page d'origine qu'à l'ouverture
// par l'icône (ni après un rechargement, ni depuis une notification) : l'appareil s'en souvient.
export function estAppPlay() {
  const ouverte = ouverteParNotreApp();
  try {
    if (ouverte) localStorage.setItem("mg360_app_play", "1");
    return ouverte || (isStandalone() && localStorage.getItem("mg360_app_play") === "1");
  } catch { return ouverte; }
}

// App lancée depuis l'écran d'accueil (PWA installée, TWA) plutôt que dans un onglet
export function isStandalone() {
  try {
    return window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;
  } catch {
    return false;
  }
}

// iPhone, iPod ou iPad (iPadOS se présente comme un Mac, mais tactile)
export function isIOS() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  return /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
}

// Famille d'appareil pour les statistiques anonymes (Pilotage → Activité)
export function deviceInfo() {
  const os = isIOS() ? "ios" : /Android/i.test(navigator.userAgent || "") ? "android" : "ordinateur";
  return { os, installed: isStandalone() };
}

// Robots (moteurs de recherche, outils de test Google/Search Console, navigateurs automatisés) :
// ils exécutent les pages mais ne doivent pas compter dans les visites ni l'entonnoir.
// Même expression dans scripts/conseils-template.mjs (pages Conseils).
export const ROBOT_UA = /bot\/|bot;|\+http|crawl|spider|slurp|google-inspectiontool|google-read-aloud|mediapartners|lighthouse|pagespeed|headless|preview|facebookexternalhit|bingpreview/i;
export function isRobot() {
  if (typeof navigator === "undefined") return true;
  return navigator.webdriver === true || ROBOT_UA.test(navigator.userAgent || "");
}

// Site de production (mongazon360.fr) : hors production (STA, préversions), certaines fonctions se testent en avance
export const enProduction = () => typeof location !== "undefined" && ["mongazon360.fr", "www.mongazon360.fr"].includes(location.hostname);

// Premier geste d'une personne sur la page (molette, doigt, clic, touche) : les mesures d'audience ne partent qu'après
// lui (src/lib/gesteHumain.js ; pages Conseils : scripts/conseils-template.mjs). Des robots qui exécutent les pages sans se
// déclarer ne font aucun de ces gestes (relevés du 30/11 au 7/12/2026 ; décision de Jordan du 7/12/2026). Pas le simple
// mouvement de souris : le navigateur en envoie un de lui-même au chargement de la page, robot compris.
export const GESTES_HUMAINS = ["wheel", "touchstart", "pointerdown", "keydown"];
export const CLE_HUMAIN = "mg360_humain"; // geste déjà fait dans l'onglet (sessionStorage, partagé avec les pages Conseils)
