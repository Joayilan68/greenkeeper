// src/lib/mesureAudience.js
// Mesure d'audience de l'app : pays du visiteur, origine de sa visite et mémoire permise sur son appareil (src/lib/origineVisite.mjs,
// règles communes avec les pages du site), lus une fois par chargement de l'app
import ORIGINE from "./origineVisite.json";
import { mesureVisite } from "./origineVisite.mjs";
import { isStandalone, ouverteParNotreApp } from "./platform";

export const MESURE = mesureVisite(ORIGINE);

// App du Google Play, à distinguer de l'app installée depuis le navigateur. Chrome ne donne la page d'origine qu'à l'ouverture
// par l'icône (ni après un rechargement, ni depuis une notification) : en France, l'appareil s'en souvient
export function estAppPlay() {
  if (ouverteParNotreApp()) { MESURE.garder("mg360_app_play", "1", true); return true; }
  return isStandalone() && MESURE.memoire(true).getItem("mg360_app_play") === "1";
}
