// src/lib/gesteHumain.js
// Mesures d'audience de l'app (visites, étapes de l'entonnoir) envoyées seulement après le premier geste d'une personne
// sur la page (GESTES_HUMAINS de platform.js) : des robots qui exécutent les pages sans se déclarer (visites « directes »
// sur ordinateur, une page par appareil, la nuit comprise : relevés du 30/11 au 7/12/2026) ne sont plus comptés
// (décision de Jordan du 7/12/2026). Une mesure demandée avant le geste attend ; sans geste, elle ne part pas. Le geste
// vaut pour tout l'onglet (même clé que les pages Conseils), ou pour la page là où la mesure ne garde rien (mesureAudience.js).
import { GESTES_HUMAINS, CLE_HUMAIN } from "./platform";
import { MESURE } from "./mesureAudience";

let humain = MESURE.memoire().getItem(CLE_HUMAIN) === "1";
const enAttente = [];

function marquer() {
  if (humain) return;
  humain = true;
  GESTES_HUMAINS.forEach(g => window.removeEventListener(g, marquer, true));
  MESURE.garder(CLE_HUMAIN, "1");
  enAttente.splice(0).forEach(f => { try { f(); } catch { /* non bloquant */ } });
}

if (!humain && typeof window !== "undefined") {
  GESTES_HUMAINS.forEach(g => window.addEventListener(g, marquer, { capture: true, passive: true }));
}

export function apresGeste(f) {
  if (humain) f(); else enAttente.push(f);
}
