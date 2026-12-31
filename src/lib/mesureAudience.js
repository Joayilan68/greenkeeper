// src/lib/mesureAudience.js
// Mesure d'audience de l'app : pays du visiteur, origine de sa visite et mémoire permise sur son appareil (src/lib/origineVisite.mjs,
// règles communes avec les pages du site), lus une fois par chargement de l'app
import ORIGINE from "./origineVisite.json";
import { mesureVisite } from "./origineVisite.mjs";

export const MESURE = mesureVisite(ORIGINE);
