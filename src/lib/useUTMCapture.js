// src/lib/useUTMCapture.js
// ─────────────────────────────────────────────────────────────────────────────
// Origine de la visite (lien suivi, sinon site ou app Android d'origine, sinon « direct »), captée dès l'arrivée et gardée le
// temps de la visite, jusqu'à ce que usePremiereOuverture.js l'écrive dans le compte (Clerk unsafeMetadata). FIRST-TOUCH : la
// première origine de la visite gagne, qu'elle ait été captée par l'app ou par une page du site (même clé).
// Règles et mémoire communes avec les pages du site : src/lib/origineVisite.mjs (« arrivee »).
// ─────────────────────────────────────────────────────────────────────────────
import { useEffect } from "react";
import { MESURE } from "./mesureAudience";

export const getCapturedUTM = () => MESURE.arrivee();

// Campagne de la visite : celle de l'adresse, sinon celle de l'arrivée (aucune quand l'écran est écrit au build)
export function campagneDeLaVisite() {
  try { return new URLSearchParams(window.location.search).get("utm_campaign") || getCapturedUTM().campaign; } catch { return ""; }
}

export function clearCapturedUTM() {
  MESURE.memoire().removeItem("mg360_utm_capture");
}

// Capte l'origine à l'ouverture de l'app, avant que l'adresse ne change
export function useUTMCapture() {
  useEffect(() => { getCapturedUTM(); }, []);
}
