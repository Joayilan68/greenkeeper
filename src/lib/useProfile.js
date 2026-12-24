// src/lib/useProfile.js
// ─────────────────────────────────────────────────────────────────────────────
// Supabase = source de vérité
// localStorage = cache lecture instantanée uniquement
// Au merge : Supabase est prioritaire, les résidus synthétiques sont purgés
// ─────────────────────────────────────────────────────────────────────────────
import { useState, useEffect } from "react";
import { useAuth, useUser } from "@clerk/clerk-react";
import { supabase } from "./supabase";
import { chercherCommunes, communeDuPoint, lieuDuProfil } from "./communes";
import { choisirLangue, langueActive, langueChoisieSurAppareil, langueOuverte } from "./langue";

const KEY_NEW = "mg360_profile_v1";
const KEY_OLD = "gk_profile_v1";

// ── Champs résiduels à purger — gazon synthétique supprimé de l'app ──────────
const CHAMPS_RESIDUELS = ["isSynthetique", "diagnosticPhoto", "lastDiagnosticDate"];

function purgerResidus(p) {
  if (!p) return p;
  const clean = { ...p };
  // Purger les flags synthétiques
  CHAMPS_RESIDUELS.forEach(k => delete clean[k]);
  // Si pelouse = "synthetique" → réinitialiser (gazon non supporté)
  if (clean.pelouse === "synthetique") delete clean.pelouse;
  // Ancienne valeur de la page Profil, inconnue du reste de l'app
  if (clean.objectif === "gazon_parfait") clean.objectif = "parfait";
  // Si gazons[] contient "synthetique" → le retirer
  if (Array.isArray(clean.gazons)) {
    clean.gazons = clean.gazons.filter(g => g !== "synthetique");
    if (clean.gazons.length === 0) delete clean.gazons;
  }
  return clean;
}

function loadLocal() {
  try {
    const fresh = localStorage.getItem(KEY_NEW);
    if (fresh) return purgerResidus(JSON.parse(fresh));
    const legacy = localStorage.getItem(KEY_OLD);
    if (legacy) {
      const parsed = purgerResidus(JSON.parse(legacy));
      localStorage.setItem(KEY_NEW, JSON.stringify(parsed));
      localStorage.removeItem(KEY_OLD);
      return parsed;
    }
    return null;
  } catch { return null; }
}

// Profil enregistré ou retiré : toutes les lectures du profil (useProfile) et la commune de la météo (WeatherContext) suivent
export const PROFIL_CHANGE = "mg360:profil";
const signalerProfil = (p) => window.dispatchEvent(new CustomEvent(PROFIL_CHANGE, { detail: p }));

// Seul, sans prévenir l'app : profil d'un nouveau compte, qui n'est envoyé dans la base qu'après les consentements (/register),
// par la synchronisation de l'accueil
export function garderSurAppareil(p) {
  try { localStorage.setItem(KEY_NEW, JSON.stringify(p)); } catch {}
}
function saveLocal(p) {
  garderSurAppareil(p);
  signalerProfil(p);
}

// Lieu du jardin : commune du profil
const nomCommune = (p) => String(p.ville || "").split(",")[0].trim();
export function lieuDuJardin() {
  const p = loadLocal();
  return p?.lat && p?.lon ? { lat: p.lat, lon: p.lon, nom: nomCommune(p), pays: p.pays, departement: p.departement } : null;
}

// ── Commune complétée sans rien demander, une seule recherche à la fois ───────
// Ville tapée hors connexion : cherchée. Commune sans pays (profil d'avant leur prise en compte) : pays, département et altitude
// ajoutés, coordonnées gardées ; pays à null s'il n'est pas trouvé (pas de nouvel essai).
let recherche = false;
async function completerCommune(saveProfile) {
  const p = loadLocal();
  const place = p?.lat && p?.lon;
  if (recherche || !navigator.onLine || !p?.ville || (place ? p.pays !== undefined : p.cityVerified)) return;
  recherche = true;
  try {
    let lieu;
    if (place) {
      const { pays = null, departement = "", alt = null } = await communeDuPoint(nomCommune(p), p.lat, p.lon) || {};
      lieu = { pays, departement, alt };
    } else {
      const [commune] = await chercherCommunes(nomCommune(p));
      lieu = commune ? lieuDuProfil(commune) : { cityVerified: false, cityNotFound: true };
    }
    const actuel = loadLocal(); // modifié, ou retiré par une déconnexion, pendant la recherche
    if (actuel?.ville === p.ville && actuel.lat === p.lat) saveProfile({ ...actuel, ...lieu });
  } catch { /* service indisponible : nouvel essai à la prochaine ouverture */ }
  recherche = false;
}

// Enregistrement en cours dans la base : la lecture suivante l'attend, pour ne jamais revenir à un profil dépassé
let enregistrement = Promise.resolve();

// ── Hook principal ────────────────────────────────────────────────────────────
export function useProfile() {
  const { userId, isSignedIn } = useAuth();
  const { user }               = useUser(); // accès à unsafeMetadata (UTM captées)
  const [profile, setProfile]  = useState(loadLocal); // cache instantané
  const [synced, setSynced]    = useState(false);

  useEffect(() => {
    const suivre = (e) => setProfile(e.detail);
    window.addEventListener(PROFIL_CHANGE, suivre);
    return () => window.removeEventListener(PROFIL_CHANGE, suivre);
  }, []);

  // Profil enregistré dans la base (Supabase n'envoie une requête que si sa réponse est attendue : then)
  const enregistrer = (p) => {
    enregistrement = supabase.from("profiles").upsert(
      { user_id: userId, data: p, updated_at: new Date().toISOString() }, { onConflict: "user_id" },
    ).then(({ error }) => { if (error) console.warn("[MG360] profil non enregistré :", error.message); });
  };

  // ── Sync Supabase → local au montage ──────────────────────────────────────
  useEffect(() => {
    if (!isSignedIn || !userId) return;

    (async () => {
      try {
        await enregistrement;
        const { data, error } = await supabase
          .from("profiles")
          .select("data")
          .eq("user_id", userId)
          .single();

        const local = loadLocal();
        // ── Cache rattaché au compte (anti-fuite de profil entre comptes) ──
        // Le cache localStorage n'appartient qu'au userId qui l'a créé.
        // Pas de propriétaire = onboarding frais (créé avant l'inscription) → OK à réclamer.
        const cacheOwner = (() => { try { return localStorage.getItem("mg360_profile_owner"); } catch { return null; } })();
        const cacheMine  = !cacheOwner || cacheOwner === userId;
        const claimCache = () => { try { localStorage.setItem("mg360_profile_owner", userId); } catch {} };
        const purgeForeignCache = () => {
          try {
            ["mg360_profile_v1","gk_profile","mg360_onboarding_done","gk_onboarding_done",
             "mg360_location_name","mg360_lat","mg360_lon","mg360_profile_owner"
            ].forEach(k => localStorage.removeItem(k));
          } catch {}
          signalerProfil(null);
        };

        if (!error && data?.data && Object.keys(data.data).length > 0) {
          // ✅ Supabase prioritaire — purger les résidus des deux côtés
          const remote = purgerResidus(data.data);
          // Commune du compte ; celle de l'appareil ne sert que s'il n'en a pas, et si le cache est bien à CE compte
          const lieu = !(remote.lat && remote.lon) && cacheMine && local?.lat && local?.lon
            ? Object.fromEntries(Object.keys(lieuDuProfil({})).filter(k => k in local).map(k => [k, local[k]])) : {};
          const clean = { ...remote, ...lieu };
          saveLocal(clean);
          claimCache();
          if (JSON.stringify(remote) !== JSON.stringify(data.data)) enregistrer(clean);
        } else if (cacheMine && local && Object.keys(local).length > 0) {
          // Supabase vide + cache À CE COMPTE (ou onboarding frais) → migration
          saveLocal(local);
          claimCache();
          enregistrer(local);
        } else {
          // Supabase vide ET (pas de cache OU cache d'un AUTRE compte)
          // → nouvel utilisateur : profil vide → l'onboarding s'affiche.
          setProfile(null);
          if (!cacheMine) purgeForeignCache();
        }
        setSynced(true);
      } catch {
        setSynced(true); // pas bloquant
      }
    })();
  }, [isSignedIn, userId]); // eslint-disable-line

  // ── saveProfile : local immédiat + Supabase async ─────────────────────────
  const saveProfile = (p) => {
    const clean = purgerResidus(p);
    saveLocal(clean);

    if (isSignedIn && userId) {
      try { localStorage.setItem("mg360_profile_owner", userId); } catch {}
      enregistrer(clean);
    }
  };

  // Commune complétée à l'ouverture, ou au retour du réseau
  useEffect(() => {
    if (!synced) return;
    const completer = () => completerCommune(saveProfile);
    completer();
    window.addEventListener("online", completer);
    return () => window.removeEventListener("online", completer);
  }, [synced]); // eslint-disable-line

  // ── Persistance UTM (first-touch) : Clerk unsafeMetadata → profiles.data.utm ──
  // Rend l'attribution requêtable côté Supabase (le brief peut alors dire
  // "tel créateur a ramené X inscrits"). Idempotent : n'écrit qu'une fois et
  // ne réécrit jamais une attribution déjà enregistrée (first-touch respecté).
  // Les users existants sont rattrapés automatiquement au montage (UTM déjà
  // présente dans Clerk).
  useEffect(() => {
    if (!synced || !isSignedIn || !user || !profile) return;
    if (profile.utm) return;                 // déjà enregistré → ne rien faire

    const md = user.unsafeMetadata || {};
    if (!md.source) return;                  // rien à copier

    saveProfile({
      ...profile,
      utm: {
        source:      md.source,
        medium:      md.medium      || "",
        campaign:    md.campaign    || "",
        referer:     md.referer     || "",
        landingPath: md.landingPath || "",
        capturedAt:  md.utmCapturedAt || null,
      },
    });
  }, [synced, isSignedIn, user, profile?.utm]); // eslint-disable-line

  // ── Langue du compte (src/lib/langue.js), lue par le serveur pour les notifications et les emails ──
  // Celle du profil s'applique sur l'appareil, sauf langue choisie sur cet appareil : c'est alors elle que le profil garde.
  // Un compte en français sans langue notée reste tel quel (le français est la langue par défaut).
  useEffect(() => {
    if (!synced || !isSignedIn || !profile) return;
    const active = langueActive();
    if (profile.langue === active) return;
    if (profile.langue && langueOuverte(profile.langue) && !langueChoisieSurAppareil()) choisirLangue(profile.langue, { garder: false });
    else if (profile.langue || active !== "fr") saveProfile({ ...profile, langue: active });
  }, [synced, isSignedIn, profile?.langue]); // eslint-disable-line

  return { profile, saveProfile, synced };
}
