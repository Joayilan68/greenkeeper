// src/lib/useReminders.js
// Rappels d'entretien (table reminders, source unique) : l'accord aux notifications les active tous d'un seul geste
// (page des consentements, ProposerNotifications) ; thèmes, rythme et heure se règlent ensuite dans Paramètres.
import { useState, useEffect } from "react";
import { useAuth } from "@clerk/clerk-react";
import { supabase } from "./supabase";

const TYPES = ["tonte", "arrosage", "engrais", "fongicide", "aeration", "desherbage"];
const rappelsParDefaut = () => Object.fromEntries(TYPES.map(id => [id, { enabled: false, lastSent: null, email: false, push: false }]));

export function useReminders(syncFromReminders) {
  const { userId, isSignedIn } = useAuth();
  const [reminders, setReminders] = useState(rappelsParDefaut);

  useEffect(() => {
    if (!isSignedIn || !userId) return;
    (async () => {
      try {
        const { data, error } = await supabase.from("reminders").select("preferences").eq("user_id", userId).single();
        const gardes = data?.preferences;
        if (!error && gardes && Object.keys(gardes).length > 0) {
          setReminders(Object.fromEntries(Object.entries(rappelsParDefaut()).map(([id, defaut]) => {
            const { days: _ancien, ...rappel } = gardes[id] && typeof gardes[id] === "object" ? gardes[id] : {};
            return [id, { ...defaut, ...rappel }];
          })));
        } else {
          // Pas encore de ligne pour cet utilisateur : créée avec les réglages par défaut
          setReminders(rappelsParDefaut());
          await enregistrer(rappelsParDefaut());
        }
      } catch { /* pas bloquant : réglages par défaut */ }
    })();
  }, [isSignedIn, userId]); // eslint-disable-line

  const enregistrer = (preferences) => supabase.from("reminders").upsert(
    { user_id: userId, preferences, consents: {}, updated_at: new Date().toISOString() }, { onConflict: "user_id" });

  // Active tous les rappels (dates des derniers envois gardées, pour ne pas fausser les intervalles) et les consentements dérivés
  const enableAll = () => {
    const actives = Object.fromEntries(TYPES.map(id => [id, { ...reminders[id], enabled: true, push: true }]));
    setReminders(actives);
    if (isSignedIn && userId) enregistrer(actives).then(({ error }) => { if (error) console.warn("[MG360] reminders upsert:", error.message); });
    syncFromReminders?.(actives).catch(() => {});
  };

  return { enableAll };
}
