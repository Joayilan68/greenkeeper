// src/lib/usePremiereOuverture.js
// ─────────────────────────────────────────────────────────────────────────────
// Première ouverture de l'app par un compte : inscription comptée (bas de l'entonnoir, compte créé depuis moins de 10 minutes),
// puis origine de la visite (useUTMCapture.js) écrite dans le compte, pour savoir d'où viennent les inscriptions (Pilotage).
// Une origine déjà écrite n'est jamais remplacée. Gardée dans Clerk unsafeMetadata (modifiable par l'app ; publicMetadata est
// réservé au serveur). Un échec n'est pas retenté dans la même ouverture.
// ─────────────────────────────────────────────────────────────────────────────
import { useEffect, useRef } from "react";
import { useUser } from "@clerk/clerk-react";
import { trackFunnel } from "./funnel";
import { getCapturedUTM, clearCapturedUTM } from "./useUTMCapture";

export function usePremiereOuverture() {
  const { user, isLoaded } = useUser();
  const faite = useRef(false);

  useEffect(() => {
    if (!isLoaded || !user || faite.current) return;
    faite.current = true;
    if (user.unsafeMetadata?.source) return clearCapturedUTM();
    if (Date.now() - new Date(user.createdAt || 0).getTime() < 10 * 60 * 1000) trackFunnel("signup_completed");
    const { source, medium, campaign, referer, landingPath, capturedAt } = getCapturedUTM();
    user.update({ unsafeMetadata: { ...user.unsafeMetadata, source, medium, campaign, referer, landingPath, utmCapturedAt: capturedAt } })
      .then(clearCapturedUTM, (e) => console.warn("[origine] non écrite dans le compte :", e.message));
  }, [isLoaded, user]);
}
