// src/lib/gesteHumain.js
// Mesures d'audience de l'app (visites, étapes de l'entonnoir) envoyées seulement après le premier geste d'une personne
// sur la page (GESTES_HUMAINS de platform.js) : des robots qui exécutent les pages sans se déclarer (visites « directes »
// sur ordinateur, une page par appareil, la nuit comprise : relevés du 30/11 au 7/12/2026) ne sont plus comptés
// (décision de Jordan du 7/12/2026). Une mesure demandée avant le geste attend ; sans geste, elle ne part pas. Le geste
// vaut pour tout l'onglet (sessionStorage, même clé que les pages Conseils).
import { GESTES_HUMAINS, CLE_HUMAIN } from "./platform";

let humain = false;
try { humain = sessionStorage.getItem(CLE_HUMAIN) === "1"; } catch { /* stockage indisponible : on attend le geste */ }
const enAttente = [];

function marquer() {
  if (humain) return;
  humain = true;
  GESTES_HUMAINS.forEach(g => window.removeEventListener(g, marquer, true));
  try { sessionStorage.setItem(CLE_HUMAIN, "1"); } catch { /* non bloquant */ }
  enAttente.splice(0).forEach(f => { try { f(); } catch { /* non bloquant */ } });
}

if (!humain && typeof window !== "undefined") {
  GESTES_HUMAINS.forEach(g => window.addEventListener(g, marquer, { capture: true, passive: true }));
}

export function apresGeste(f) {
  if (humain) f(); else enAttente.push(f);
}
