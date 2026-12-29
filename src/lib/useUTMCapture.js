// src/lib/useUTMCapture.js
// ─────────────────────────────────────────────────────────────────────────────
// Hook qui capture les UTM parameters et le referer dès l'arrivée sur le site.
// Stocke le tout en sessionStorage pour que useUTMInjection puisse les pousser
// dans Clerk unsafeMetadata une fois le user authentifié.
//
// Stratégie FIRST-TOUCH : si une capture existe déjà en sessionStorage,
// on ne l'écrase pas (même session de navigation = première source gagne).
//
// Détection de la source (src/lib/origineVisite.json, règles partagées avec les pages du site) :
//   1. utm_source explicite (priorité absolue)
//   2. Sinon, site ou app Android d'origine (document.referrer : instagram.com → instagram, app du Google Play…)
//   3. Sinon "direct"
// ─────────────────────────────────────────────────────────────────────────────
import { useEffect } from "react";
import ORIGINE from "./origineVisite.json";
import { sourceVisite } from "./origineVisite.mjs";

const STORAGE_KEY = "mg360_utm_capture";

// ── API publique ─────────────────────────────────────────────────────────────
export function getCapturedUTM() {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return {
    source:      "direct",
    medium:      "",
    campaign:    "",
    referer:     "",
    landingPath: "",
    capturedAt:  new Date().toISOString(),
  };
}

// Campagne de la visite : celle de l'adresse (la capture n'est pas encore faite au premier affichage), sinon celle de l'arrivée
export function campagneDeLaVisite() {
  try { return new URLSearchParams(window.location.search).get("utm_campaign") || getCapturedUTM().campaign; } catch { return ""; }
}

export function clearCapturedUTM() {
  try { sessionStorage.removeItem(STORAGE_KEY); } catch {}
}

// ── Hook principal ───────────────────────────────────────────────────────────
export function useUTMCapture() {
  useEffect(() => {
    try {
      const existing = sessionStorage.getItem(STORAGE_KEY);
      if (existing) return;

      const params  = new URLSearchParams(window.location.search);
      const referer = document.referrer || "";

      const capture = {
        source:      sourceVisite(ORIGINE, params.get("utm_source"), referer),
        medium:      params.get("utm_medium")   || "",
        campaign:    params.get("utm_campaign") || "",
        referer,
        landingPath: window.location.pathname + window.location.search,
        capturedAt:  new Date().toISOString(),
      };

      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(capture));
      console.log("[MG360 UTM] Capture first-touch:", capture);
    } catch (e) {
      console.warn("[MG360 UTM] capture failed:", e?.message);
    }
  }, []);
}
