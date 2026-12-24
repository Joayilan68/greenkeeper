// src/lib/useClassement.js
// Classement mensuel par ligues, de février à octobre (règles : CGU, article 6 f). Table `classement`, une ligne par compte,
// lue et tenue à jour par l'app : ligue, jours de connexion et score du mois ; promotions et remise à zéro le 1er de chaque
// mois par la base (cycle_mensuel_ligues, pg_cron). Joueurs simulés tirés de `seed_mois` : les mêmes sur tous les appareils.
// Appelé par l'accueil (jour de connexion et score du mois enregistrés à chaque ouverture de l'app), Mon gazon et la page
// Classement, avec les mêmes données : le même score partout.
import { useState, useEffect, useCallback, useRef } from "react";
import { useAuth } from "@clerk/clerk-react";
import { supabase } from "./supabase";
import { aTraduire, rang, t, tn } from "./langue";

const CACHE_KEY = "mg360_classement_cache"; // sessionStorage uniquement (réactivité)

// Classement ouvert de février à octobre, en pause l'hiver
const classementOuvert = () => { const mois = new Date().getMonth() + 1; return mois >= 2 && mois <= 10; };

// ── Définition des ligues (nom et description traduits par t() à l'affichage ; tailles des CGU) ─────────────────────
export const LIGUES = [
  { id:"semis",    nom:aTraduire("Ligue Semis"),    icone:"🌱", couleur:"#81c784", couleurBg:"#e8f5e9", description:aTraduire("Bienvenue dans le classement !"),    taille:30, scoreRange:[10,150]  },
  { id:"pousse",   nom:aTraduire("Ligue Pousse"),   icone:"🌿", couleur:"#43a047", couleurBg:"#c8e6c9", description:aTraduire("Tu progresses bien !"),              taille:30, scoreRange:[80,280]  },
  { id:"gazon",    nom:aTraduire("Ligue Gazon"),    icone:"🌳", couleur:"#2e7d32", couleurBg:"#a5d6a7", description:aTraduire("Le niveau des vrais jardiniers !"),  taille:20, scoreRange:[150,450] },
  { id:"champion", nom:aTraduire("Ligue Champion"), icone:"🏆", couleur:"#f9a825", couleurBg:"#fff9c4", description:aTraduire("L'élite du gazon !"),                taille:10, scoreRange:[300,700] },
  { id:"legende",  nom:aTraduire("Ligue Légende"),  icone:"💎", couleur:"#7b1fa2", couleurBg:"#f3e5f5", description:aTraduire("Le sommet absolu !"),                taille:5,  scoreRange:[500,1200]},
];

// ── Coefficient de complétude profil ─────────────────────────────────────────
function getCoeffProfil(completion) {
  return Math.min(1, Math.max(0.40, (completion || 40) / 100));
}

// ── Calcul score mensuel ──────────────────────────────────────────────────────
function calcScoreMensuel(gpDuMois, completion, joursConnexion) {
  const coeff = getCoeffProfil(completion);
  return Math.round((gpDuMois * coeff) + joursConnexion);
}

// ── Générateur pseudo-aléatoire déterministe (bots identiques multi-device) ──
function makeRand(seed) {
  let r = seed;
  return () => { r = (r * 1664525 + 1013904223) & 0xffffffff; return Math.abs(r) / 0xffffffff; };
}

// ── Génération des joueurs simulés (bots 🤖) — 100% déterministe ────────────
// Le `seed_mois` venant de Supabase garantit que tous les appareils voient les
// mêmes bots avec les mêmes scores. Les bots disparaîtront naturellement quand
// la ligue atteindra 100 users réels actifs (à gérer côté Postgres ultérieurement).
function genererJoueurs(ligueId, seed) {
  const ligue = LIGUES.find(l => l.id === ligueId);
  if (!ligue) return [];
  const rand = makeRand(seed);
  const [min, max] = ligue.scoreRange;
  const joueurs = [];
  for (let i = 0; i < ligue.taille - 1; i++) {
    const score     = Math.max(0, Math.round(min + rand() * (max - min)));
    const isPaid    = rand() > 0.55;
    const createdAt = Date.now() - Math.floor(rand() * 365 * 86400000);
    joueurs.push({ id:`bot_${i}`, numero:i + 1, score, isUser:false, isBot:true, isPaid, createdAt });
  }
  return joueurs;
}

// ── Tri avec départage : score / Premium / ancienneté ────────────────────────
function trierClassement(joueurs) {
  return [...joueurs].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (!!b.isPaid !== !!a.isPaid) return b.isPaid ? 1 : -1;
    return (a.createdAt || 0) - (b.createdAt || 0);
  });
}

// ── Helpers dates ─────────────────────────────────────────────────────────────
function debutMoisActuel() {
  const d = new Date(); d.setUTCHours(0,0,0,0); d.setUTCDate(1); return d.getTime();
}
function finMoisActuel() {
  const d = new Date(); d.setUTCHours(23,59,59,999); d.setUTCMonth(d.getUTCMonth()+1,0); return d.getTime();
}
function joursRestantsMois() { return Math.ceil((finMoisActuel() - Date.now()) / 86400000); }
function dateJourKey() {
  const d = new Date();
  return `${d.getUTCFullYear()}-${d.getUTCMonth()+1}-${d.getUTCDate()}`;
}

// ── État par défaut (nouveau user, ou Supabase vide / hors-ligne) ────────────
function defaultState() {
  return {
    ligueActuelle:       "semis",
    connexionsDuMois:    [],
    historique_ligues:   [],
    seed_mois:           debutMoisActuel(),
    dernier_mois:        null,
    meilleur_classement: null,
    score_mensuel_final: 0,
    createdAt:           Date.now(),
  };
}

// ── Cache sessionStorage (réactivité UI) ─────────────────────────────────────
function readCache() {
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch { return null; }
}
function writeCache(state) {
  try { sessionStorage.setItem(CACHE_KEY, JSON.stringify(state)); } catch {}
}

// ── Sync vers Supabase (best-effort, debouncé côté caller) ───────────────────
async function syncToSupabase(userId, state) {
  if (!userId) return;
  try {
    await supabase.from("classement").upsert({
      user_id:              userId,
      ligue_actuelle:       state.ligueActuelle,
      connexions_du_mois:   state.connexionsDuMois,
      historique_ligues:    state.historique_ligues,
      seed_mois:            state.seed_mois,
      dernier_mois:         state.dernier_mois,
      meilleur_classement:  state.meilleur_classement,
      score_mensuel_final:  state.score_mensuel_final || 0,
    }, { onConflict: "user_id" });
  } catch (e) {
    console.warn("[MG360] classement sync échec (fallback cache):", e?.message);
  }
}

// ════════════════════════════════════════════════════════════════════════════
// HOOK PRINCIPAL
// ════════════════════════════════════════════════════════════════════════════
export function useClassement(gpHistorique = null, profile = null, isPaid = false, diagnostics = null) {
  const { userId, isSignedIn } = useAuth();
  const classementActif = classementOuvert();
  const [state, setState] = useState(() => readCache() || defaultState());
  const [loaded, setLoaded] = useState(false);
  const lastSyncedScore = useRef(null);

  // ── 1. CHARGEMENT INITIAL DEPUIS SUPABASE ────────────────────────────────
  useEffect(() => {
    if (!isSignedIn || !userId || !classementActif) return;
    let cancelled = false;

    (async () => {
      try {
        const { data, error } = await supabase
          .from("classement")
          .select("*")
          .eq("user_id", userId)
          .maybeSingle();

        if (cancelled) return;

        if (error) {
          console.warn("[MG360] classement load error, fallback cache:", error.message);
          setLoaded(true);
          return;
        }

        if (data) {
          // ✅ Donnée existante dans Supabase → source de vérité
          const supaState = {
            ligueActuelle:       data.ligue_actuelle || "semis",
            connexionsDuMois:    data.connexions_du_mois || [],
            historique_ligues:   data.historique_ligues || [],
            seed_mois:           Number(data.seed_mois) || debutMoisActuel(),
            dernier_mois:        data.dernier_mois ? Number(data.dernier_mois) : null,
            meilleur_classement: data.meilleur_classement,
            score_mensuel_final: data.score_mensuel_final || 0,
            createdAt:           new Date(data.created_at).getTime(),
          };
          lastSyncedScore.current = supaState.score_mensuel_final;
          setState(supaState);
          writeCache(supaState);
        } else {
          // ⚪ Nouveau user → création initiale dans Supabase
          const initial = defaultState();
          await syncToSupabase(userId, initial);
          setState(initial);
          writeCache(initial);
        }
        setLoaded(true);
      } catch (e) {
        console.warn("[MG360] classement load exception:", e?.message);
        setLoaded(true);
      }
    })();

    return () => { cancelled = true; };
  }, [isSignedIn, userId, classementActif]);

  // ── 2. CALCULS RÉACTIFS (côté client, instantané) ────────────────────────
  const debutMois = debutMoisActuel();
  const gpCharges = gpHistorique !== null; // GreenPoints lus dans la base (useGreenPoints)
  const gpDuMois  = (gpHistorique || []).filter(h => h.date >= debutMois).reduce((s, h) => s + (h.points || 0), 0);
  // ✅ Recalcul dynamique — 100% pur, sans dépendre de profileCompletion stocké
  // profileCompletion en cache/Supabase peut être périmé → on recalcule toujours
  const completion = (() => {
    if (!profile) return 40;
    // Champs Phase 2 (Setup.jsx)
    const p2Fields = [
      profile.sol && profile.sol !== "N/A",
      profile.exposition,
      profile.arrosage && profile.arrosage !== "N/A",
      profile.tondeuse?.length > 0,
      profile.materiel?.length > 0,
      profile.budget,
    ];
    // Champ objectif (ajouté dans Setup.jsx lors du dernier patch)
    const hasObjectif = !!profile.objectif;
    // Champs Phase 1 (onboarding)
    const hasVille  = !!profile.ville;
    const hasPelouse = !!profile.pelouse;
    const p2Done = p2Fields.filter(Boolean).length;
    const p2Pct  = Math.round((p2Done / 6) * 50);
    const base   = 40; // onboarding complet = 40%
    // Bonus objectif renseigné : +5% (plafonné à 90% sans diagnostic)
    const bonusObjectif = hasObjectif ? 5 : 0;
    // 100% = tous les champs + au moins 1 diagnostic photo (Premium)
    // diagnostics passé depuis le composant parent — source fraîche, pas de cache
    const hasDiag = isPaid && Array.isArray(diagnostics) && diagnostics.length > 0;
    if (hasDiag) return 100;
    return Math.min(90, base + p2Pct + bonusObjectif);
  })();
  const joursConnexion = (state.connexionsDuMois || []).length;
  const scoreUser      = calcScoreMensuel(gpDuMois, completion, joursConnexion);

  // ── 3. SYNC SCORE MENSUEL → SUPABASE (debouncé : seulement si change) ────
  // Le score_mensuel_final est utilisé par la fonction pg_cron du 1er du mois
  // pour calculer les promotions/relégations. Il doit donc rester à jour.
  useEffect(() => {
    if (!loaded || !userId || !gpCharges) return; // score incomplet tant que les GreenPoints ne sont pas lus
    if (scoreUser === lastSyncedScore.current) return;

    const timer = setTimeout(() => {
      lastSyncedScore.current = scoreUser;
      const newState = { ...state, score_mensuel_final: scoreUser };
      syncToSupabase(userId, newState);
      writeCache(newState);
    }, 1500); // debounce 1.5s pour éviter spam d'écritures

    return () => clearTimeout(timer);
  }, [scoreUser, loaded, userId, gpCharges]); // eslint-disable-line

  // ── 4. ENREGISTRER CONNEXION DU JOUR ─────────────────────────────────────
  const enregistrerConnexionJour = useCallback(() => {
    if (!loaded) return;
    const key = dateJourKey();
    const connexions = state.connexionsDuMois || [];
    if (connexions.includes(key)) return;

    const newState = { ...state, connexionsDuMois: [...connexions, key] };
    setState(newState);
    writeCache(newState);
    syncToSupabase(userId, newState);
  }, [state, loaded, userId]);

  // Connexion du jour enregistrée dès que la ligne du compte est lue
  useEffect(() => {
    if (!loaded || !classementActif) return;
    const key = dateJourKey();
    if ((state.connexionsDuMois || []).includes(key)) return;
    enregistrerConnexionJour();
  }, [loaded, classementActif]); // eslint-disable-line

  // ── 5. CALCUL DU CLASSEMENT AFFICHÉ (bots + user) ────────────────────────
  const ligueActuelle = LIGUES.find(l => l.id === state.ligueActuelle) || LIGUES[0];
  const bots          = genererJoueurs(state.ligueActuelle, state.seed_mois);
  const tousJoueurs   = trierClassement([
    ...bots,
    { id:"user", score:scoreUser, isUser:true, isBot:false, isPaid, createdAt:state.createdAt },
  ]);

  const positionUser         = tousJoueurs.findIndex(j => j.isUser) + 1;
  const totalJoueurs         = tousJoueurs.length;
  // Dernier rang promu et dernier rang maintenu ; pas de promotion en ligue Légende, pas de relégation en ligue Semis (CGU)
  const promusJusqua         = ligueActuelle === LIGUES[LIGUES.length - 1] ? 0 : Math.ceil(totalJoueurs * 0.50);
  const releguesApres        = ligueActuelle === LIGUES[0] ? totalJoueurs : Math.floor(totalJoueurs * 0.75);
  const enZonePromotion      = positionUser <= promusJusqua;
  const enZoneRetrogradation = positionUser > releguesApres;
  const joursRestants        = joursRestantsMois();

  const messageClassement = enZonePromotion
    ? tn("🚀 Zone de promotion ! {n} jour restant", "🚀 Zone de promotion ! {n} jours restants", joursRestants)
    : enZoneRetrogradation
      ? t("⚠️ Zone de relégation — remonte vite !")
      : t("📊 {rang} sur {total} — continue !", { rang: rang(positionUser), total: totalJoueurs });

  return {
    // Données ligue
    ligueActuelle, classementActif,
    classement: tousJoueurs, position: positionUser, totalJoueurs, promusJusqua, releguesApres,

    // Scores
    scoreUser, gpDuMois,
    coeff: getCoeffProfil(completion),
    completion, joursConnexion,

    // États
    enZonePromotion, enZoneRetrogradation, joursRestants,
    historiqueLigues: state.historique_ligues || [],

    // UI
    messageClassement,
  };
}
