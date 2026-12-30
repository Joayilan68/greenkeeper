// src/App.jsx
import { useEffect, useState, lazy, Suspense } from "react";
import { SignedIn, SignedOut, RedirectToSignIn, useUser, useAuth } from "@clerk/clerk-react";
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from "react-router-dom";
import { Analytics } from "@vercel/analytics/react";
import Dashboard from "./pages/Dashboard";
import Diagnostic from "./pages/Diagnostic";
import Classement from "./pages/Classement";
import MyLawn from "./pages/MyLawn";
import Today from "./pages/Today";
import Products from "./pages/Products";
import Setup from "./pages/Setup";
import Login from "./pages/Login";
import AccueilVisiteur from "./pages/AccueilVisiteur";
import EssaiDiagnostic from "./pages/EssaiDiagnostic";
import Subscribe from "./pages/Subscribe";
import SubscribeSuccess from "./pages/SubscribeSuccess";
import Register from "./pages/Register";
import Settings from "./pages/Settings";
import Pilotage from "./pages/Pilotage";
import Parcours from "./pages/Parcours";
import Bilan from "./pages/Bilan";
import Printemps from "./pages/Printemps";
import PrintempsVisiteur from "./pages/PrintempsVisiteur";
import Equipements from "./pages/Equipements";
import PlanAnnuel from "./pages/PlanAnnuel";
import Layout from "./components/Layout";
import { JardinCouvert } from "./components/HorsCalendrier";
import { ouvert } from "./lib/ouverture";
import { WeatherProvider } from "./lib/WeatherContext";
import { attemptChunkReload, usePilotage } from "./lib/usePilotage";
import { useSubscription } from "./lib/useSubscription"; // ✅ statut Premium → WeatherProvider (ET₀/sol)
import { useUTMCapture, getCapturedUTM } from "./lib/useUTMCapture"; // ✅ Bloc 1 — capture UTM dès l'arrivée
import { useUTMInjection } from "./lib/useUTMInjection"; // ✅ Bloc 1 — injection Clerk metadata first-touch
import { trackFunnel }     from "./lib/funnel";          // ✅ suivi d'entonnoir (conversion)
import { useMesureUsage }  from "./lib/mesure";          // mesure anonyme des pages et des tuiles (refonte)
import { deviceInfo, isRobot, estAppPlay } from "./lib/platform";
import ORIGINE from "./lib/origineVisite.json";
import { lieuVisiteur } from "./lib/origineVisite.mjs";
import { apresGeste }            from "./lib/gesteHumain";
import { connecteProbable }      from "./lib/connecteProbable";
import { chargerTextesLegaux, t, T } from "./lib/langue";
import { usePageMeta }     from "./lib/usePageMeta";      // titre / description / canonique par page
import { isAnonPending, getAnonIdIfAny, setAnonPending } from "./lib/anonId"; // ✅ rattachement diagnostic anonyme

// ── Pages chargées à la demande : pas de poids en plus au premier chargement ─────────────────────────────────────────
// Conseils en mode app, textes légaux avec leur traduction, résiliation et rétractation, rapport du mois. Une nouvelle version mise en ligne change l'adresse des fichiers :
// l'app restée ouverte se recharge une fois.
const aLaDemande = (charger) => lazy(() => charger().catch((erreur) => { if (navigator.onLine) attemptChunkReload(); throw erreur; }));
const ConseilsApp = aLaDemande(() => import("./pages/ConseilsApp"));
const texteLegal = (nom) => aLaDemande(async () => {
  const [textes] = await Promise.all([import("./pages/Legal"), chargerTextesLegaux()]);
  return { default: textes[nom] };
});
const MentionsLegales = texteLegal("MentionsLegales");
const Confidentialite = texteLegal("Confidentialite");
const CGU = texteLegal("CGU");
const CGV = texteLegal("CGV");
const Cookies = texteLegal("Cookies");
const Contrat = aLaDemande(() => import("./pages/Contrat"));
const RapportMois = aLaDemande(() => import("./pages/RapportMois"));

// ── Emails admin — accès permanent garanti ────────────────────────────────────
const ADMIN_EMAILS = ["mongazon360@gmail.com", "jordankrebs1@gmail.com"];

// ── Présence quotidienne (DAU) ───────────────────────────────────────────────
// Enregistre 1 ligne par utilisateur par jour dans daily_active_users.
// Idempotent (clé composite user_id+day) + garde localStorage : 1 écriture/jour/appareil.
// Hors admin (appelé uniquement pour les non-admins). Non bloquant. « play » : app du Google Play (l'app installée depuis le
// navigateur porte elle aussi « installed »).
async function pingPresence(userId) {
  if (!userId) return;
  const play = estAppPlay(); // à chaque ouverture : c'est là que l'appareil s'en souvient
  try {
    const today = new Date().toLocaleDateString("fr-CA"); // YYYY-MM-DD
    const key   = `mg360_dau_ping_${today}`;
    if (localStorage.getItem(key)) return; // déjà compté aujourd'hui sur cet appareil
    const { supabase } = await import("./lib/supabase");
    const { error } = await supabase
      .from("daily_active_users")
      .upsert({ user_id: userId, day: today, ...deviceInfo(), play }, { onConflict: "user_id,day", ignoreDuplicates: true });
    if (!error) localStorage.setItem(key, "1");
  } catch { /* non bloquant */ }
}

// ── Compteur de visites du site (anonyme, 1 par navigateur/jour) ──────────────
// Écrit directement en base via la clé anon (pas d'endpoint → reste sous le
// plafond des 12 fonctions Vercel). Garde localStorage = 1 visite/jour/appareil.
// Compte TOUS les visiteurs, y compris non connectés (landing) → vraie "visite".
// Pas de visite sur un fichier technique (/ads.txt, /app-ads.txt… servis par l'app au lieu d'une erreur) ni sur une page
// légale ouverte en arrivant (vérifications automatiques de Google Play, Meta…) : robots relevés le 6/11/2026 ; la visite
// est comptée sur la page suivante du site, s'il y en a une.
// Visite comptée au premier geste d'une personne sur la page (gesteHumain.js : robots non déclarés exclus, décision de
// Jordan du 7/12/2026), avec la page d'arrivée, la source, le pays et la langue (src/lib/origineVisite.mjs).
const PAGES_NON_COMPTEES = /\.[a-z0-9]+$|^\/(confidentialite|cookies|cgu|cgv|mentions-legales|resilier|renoncer)\/?$/i;

// ── Pages visiteur affichées sans attendre le module de connexion (go de Jordan du 13/12/2026) ─────────────────────
// Accueil, lecture des conseils, diagnostic d'essai, plan de printemps, textes légaux, résiliation et rétractation n'ont pas besoin de
// Clerk : ils s'affichent tout de suite, même si le module est lent ou bloqué. Un appareil où un compte est connecté garde l'écran de chargement, pour
// ne jamais montrer l'accueil visiteur à un connecté (src/lib/connecteProbable.js : marque posée par l'app, ou cookie de
// Clerk). L'accueil est aussi écrit dans la page au build (scripts/accueilStatique.mjs), l'app le remplace en se chargeant.
const MARQUE_CONNECTE = "mg360_connecte";
const PLAN_VISITEUR = ouvert("planVisiteur"); // plan de printemps sans compte (src/pages/PrintempsVisiteur.jsx)
const PAGES_VISITEUR = new RegExp(`^/(lire(/[^/]*)?|essai|mentions-legales|confidentialite|cgu|cgv|cookies|resilier|renoncer${PLAN_VISITEUR ? "|printemps" : ""})?/?$`);

function pingVisit() {
  if (isRobot() || PAGES_NON_COMPTEES.test(location.pathname)) return;
  const path = location.pathname;
  apresGeste(() => {
    if (connecteProbable()) return; // compte connecté révélé entre-temps : pas un prospect
    try {
      const today = new Date().toLocaleDateString("fr-CA"); // YYYY-MM-DD
      const key   = `mg360_visit_${today}`;
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, "1"); // pose le garde AVANT l'insert (anti double-comptage)
      const utm = getCapturedUTM(); // source d'arrivée → conversion par lien / campagne (Pilotage)
      import("./lib/supabase").then(({ supabase }) => {
        supabase.from("site_visits")
          .insert({
            path,
            ...deviceInfo(),
            ...lieuVisiteur(ORIGINE),
            source:   String(utm.source || "direct").slice(0, 40),
            campaign: utm.campaign ? String(utm.campaign).slice(0, 80) : null,
          })
          .then(() => {}, () => {});
      }).catch(() => {});
    } catch { /* non bloquant */ }
  });
}

function AppWithWeather({ children }) {
  usePilotage();
  usePageMeta();
  useUTMCapture();   // capte les UTM dès l'arrivée sur le site
  useUTMInjection(); // ✅ FIX 01/06/2026 — injecte les UTM dans Clerk unsafeMetadata (first-touch)

  // Compteur de visites = haut d'entonnoir : UNIQUEMENT les visiteurs NON connectés
  // (les prospects qui arrivent sur la landing). Les connectés sont déjà comptés
  // dans "Actifs aujourd'hui" → on ne les compte pas deux fois.
  const { user: visitUser, isLoaded: visitLoaded } = useUser();
  const { getToken } = useAuth();
  const { pathname: pageVisite } = useLocation();
  useEffect(() => {
    // connecté (ou probablement, tant que Clerk n'est pas chargé) → c'est un "actif", pas un prospect
    if (visitLoaded ? visitUser : connecteProbable()) return;
    pingVisit();              // visiteur anonyme = prospect (1 visite par jour : les pages suivantes ne recomptent pas)
  }, [visitLoaded, visitUser, pageVisite]);

  // Suivi d'entonnoir : bas de tunnel — l'inscription vient d'aboutir.
  // On détecte un compte "tout neuf" (créé il y a < 10 min) une seule fois.
  useEffect(() => {
    if (!visitLoaded || !visitUser) return;
    try {
      const key = `mg360_signup_tracked_${visitUser.id}`;
      if (localStorage.getItem(key)) return;
      const createdMs = visitUser.createdAt ? new Date(visitUser.createdAt).getTime() : 0;
      const isFresh = createdMs && (Date.now() - createdMs) < 10 * 60 * 1000;
      if (isFresh) {
        trackFunnel("signup_completed");
        localStorage.setItem(key, "1");
      }
    } catch { /* non bloquant */ }
  }, [visitLoaded, visitUser]);

  // Rattachement : si un diagnostic anonyme attend (fait avant inscription),
  // on le rattache au compte fraîchement connecté — sans lui refaire la photo.
  useEffect(() => {
    if (!visitLoaded || !visitUser) return;
    if (!isAnonPending()) return;
    (async () => {
      try {
        const anonId = getAnonIdIfAny();
        if (!anonId) { setAnonPending(false); return; }
        const token = await getToken();
        if (!token) return; // on retentera au prochain chargement
        await fetch("/api/analyze-lawn", {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
          body: JSON.stringify({ action: "claim-anon", anonId }),
        });
        setAnonPending(false);
      } catch { /* non bloquant — retenté au prochain chargement */ }
    })();
  }, [visitLoaded, visitUser]);

  const { isPaid, isAdmin, isLoading } = useSubscription(); // ✅ transmet le statut Premium → active ET₀/sol dans la météo
  useMesureUsage(!visitLoaded ? (connecteProbable() ? null : "visiteur")
    : (visitUser && isLoading) || isAdmin ? null : !visitUser ? "visiteur" : isPaid ? "premium" : "gratuit");
  return <WeatherProvider isPaid={isPaid}>{children}</WeatherProvider>;
}

// ── Écran de chargement pendant l'initialisation de Clerk ──────────────────────
// Clerk toujours pas chargé au bout de 10 s (connexion lente, bloqueur de publicités, panne) : message, « Réessayer » et
// lien vers les Conseils (pages statiques, sans Clerk) au lieu de la roue seule (go de Jordan du 3/12/2026) ; l'app
// s'affiche d'elle-même si Clerk finit par se charger. Compté dans funnel_events (« chargement_lent ») ; l'échec du
// chargement de Clerk reste alerté comme toute erreur (usePilotage.js, décision de Jordan du 3/12/2026).
const ATTENTE_CLERK_MS = 10000;

function LoadingScreen() {
  const [lent, setLent] = useState(false);
  useEffect(() => {
    const minuteur = setTimeout(() => {
      setLent(true);
      trackFunnel("chargement_lent", { page: window.location.pathname.slice(0, 80) });
    }, ATTENTE_CLERK_MS);
    return () => clearTimeout(minuteur);
  }, []);
  return (
    <div style={{
      minHeight: "100vh",
      background: "linear-gradient(180deg, #1a3d2b 0%, #0f2419 100%)",
      display: "flex", alignItems: "center", justifyContent: "center",
    }}>
      <div style={{ textAlign: "center", padding: "0 24px", maxWidth: 360 }}>
        <div style={{ fontSize: 40, marginBottom: 16 }}>🌿</div>
        <div style={{ width: 32, height: 32, border: "3px solid rgba(82,183,136,0.3)",
          borderTop: "3px solid #52b788", borderRadius: "50%",
          animation: "spin 1s linear infinite", margin: "0 auto" }}
        />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        {lent && (
          <div role="status" style={{ marginTop: 22, color: "#e8f5e9", fontFamily: "inherit" }}>
            <div style={{ fontSize: 17, fontWeight: 800, lineHeight: 1.35 }}>{t("Le chargement prend plus de temps que prévu")}</div>
            <p style={{ fontSize: 14, color: "#a5d6a7", lineHeight: 1.5, margin: "8px 0 16px" }}>
              {t("Ta connexion internet est peut-être lente, ou un bloqueur de publicités empêche l'app de s'ouvrir.")}
            </p>
            <button onClick={() => window.location.reload()} style={{ background: "linear-gradient(135deg,#43a047,#2e7d32)",
              color: "#fff", border: "none", borderRadius: 12, padding: "12px 22px", fontSize: 15, fontWeight: 800,
              cursor: "pointer", fontFamily: "inherit" }}>{t("Réessayer")}</button>
            <p style={{ fontSize: 13, color: "#a5d6a7", margin: "16px 0 0" }}>
              <T texte={"En attendant : <0>lire nos conseils gazon</0>"} balises={[<a href="/conseils" style={{ color: "#c8e6c9", fontWeight: 700 }} />]} />
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Attente du chargement Clerk + présence quotidienne ──────────────────────
// Écran de chargement tant que Clerk n'a pas déterminé l'état de connexion, sauf sur les pages visiteur (PAGES_VISITEUR).
// Tout utilisateur connecté a accès à l'app (plus de liste d'attente depuis l'ouverture).
function useAuthReady() {
  const { user, isLoaded } = useUser();

  useEffect(() => {
    if (!isLoaded) return;
    try { if (user) localStorage.setItem(MARQUE_CONNECTE, "1"); else localStorage.removeItem(MARQUE_CONNECTE); }
    catch { /* stockage indisponible */ }
  }, [isLoaded, user]);

  useEffect(() => {
    if (!isLoaded || !user) return;
    const email   = user.primaryEmailAddress?.emailAddress || "";
    const isAdmin = ADMIN_EMAILS.includes(email) || user.publicMetadata?.role === "admin";
    if (!isAdmin) pingPresence(user.id); // DAU — compter l'utilisateur (hors admin) une fois par jour
  }, [isLoaded, user]);

  return isLoaded;
}

function PrivateRoute({ children }) {
  return (
    <>
      <SignedIn>{children}</SignedIn>
      <SignedOut><RedirectToSignIn /></SignedOut>
    </>
  );
}

// ── Route admin uniquement ────────────────────────────────────────────────────
function AdminRoute({ children }) {
  const { user, isLoaded } = useUser();
  if (!isLoaded) return null;
  const email   = user?.primaryEmailAddress?.emailAddress || "";
  const isAdmin = ADMIN_EMAILS.includes(email) || user?.publicMetadata?.role === "admin";
  if (!isAdmin) return <Navigate to="/" replace />;
  return (
    <>
      <SignedIn>{children}</SignedIn>
      <SignedOut><RedirectToSignIn /></SignedOut>
    </>
  );
}

// Comme SignedOut et SignedIn de Clerk, mais la page visiteur s'affiche déjà pendant le chargement du module : le même
// composant reste en place quand il arrive (rien n'est rechargé), et laisse la place à la page du compte s'il est connecté.
function Visiteur({ children }) {
  const { isLoaded, isSignedIn } = useAuth();
  if (isLoaded) return isSignedIn ? null : children;
  return connecteProbable() ? null : children;
}

function Connecte({ children }) {
  const { isLoaded, isSignedIn } = useAuth();
  return isLoaded && isSignedIn ? children : null;
}

function AppRoutes() {
  const authReady = useAuthReady();
  const { pathname } = useLocation();

  if (!authReady && (connecteProbable() || !PAGES_VISITEUR.test(pathname))) return <LoadingScreen />;
  const planDuCompte = <Layout><JardinCouvert><Printemps /></JardinCouvert></Layout>;

  return (
    <Routes>
      <Route path="/login"             element={<Login mode="signin" />} />
      <Route path="/signup"            element={<Login mode="signup" />} />
      <Route path="/essai"             element={<EssaiDiagnostic />} />
      <Route path="/register"          element={<PrivateRoute><Register /></PrivateRoute>} />

      <Route path="/subscribe"         element={<PrivateRoute><Subscribe /></PrivateRoute>} />
      <Route path="/subscribe/success" element={<PrivateRoute><SubscribeSuccess /></PrivateRoute>} />

      <Route element={<Suspense fallback={null}><Outlet /></Suspense>}>
        <Route path="/mentions-legales"  element={<MentionsLegales />} />
        <Route path="/confidentialite"   element={<Confidentialite />} />
        <Route path="/cgu"               element={<CGU />} />
        <Route path="/cgv"               element={<CGV />} />
        <Route path="/cookies"           element={<Cookies />} />
        <Route path="/resilier"          element={<Contrat key="resilier" geste="resilier" />} />
        <Route path="/renoncer"          element={<Contrat key="renoncer" geste="renoncer" />} />
      </Route>

      <Route path="/parametres"        element={<PrivateRoute><Layout><Settings /></Layout></PrivateRoute>} />
      <Route path="/pilotage"          element={<AdminRoute><Layout><Pilotage /></Layout></AdminRoute>} />

      <Route path="/"                  element={<><Connecte><Layout><Dashboard /></Layout></Connecte><Visiteur><AccueilVisiteur /></Visiteur></>} />
      <Route path="/lire"              element={<Suspense fallback={null}><Connecte><Layout><ConseilsApp /></Layout></Connecte><Visiteur><ConseilsApp visiteur /></Visiteur></Suspense>} />
      <Route path="/lire/:slug"        element={<Suspense fallback={null}><Connecte><Layout><ConseilsApp /></Layout></Connecte><Visiteur><ConseilsApp visiteur /></Visiteur></Suspense>} />
      <Route path="/diagnostic"        element={<PrivateRoute><Layout><Diagnostic /></Layout></PrivateRoute>} />
      <Route path="/my-lawn"           element={<PrivateRoute><Layout><JardinCouvert><MyLawn /></JardinCouvert></Layout></PrivateRoute>} />
      <Route path="/parcours"          element={<PrivateRoute><Layout><JardinCouvert><Parcours /></JardinCouvert></Layout></PrivateRoute>} />
      <Route path="/today"             element={<PrivateRoute><Layout><JardinCouvert><Today /></JardinCouvert></Layout></PrivateRoute>} />
      <Route path="/products"          element={<PrivateRoute><Layout><JardinCouvert><Products /></JardinCouvert></Layout></PrivateRoute>} />
      <Route path="/setup"             element={<PrivateRoute><Layout><Setup /></Layout></PrivateRoute>} />
      <Route path="/classement"        element={<PrivateRoute><Layout><Classement /></Layout></PrivateRoute>} />
      <Route path="/bilan"             element={<PrivateRoute><Layout><JardinCouvert><Bilan /></JardinCouvert></Layout></PrivateRoute>} />
      {ouvert("rapportMois") && <Route path="/rapport" element={<PrivateRoute><Layout><JardinCouvert><Suspense fallback={null}><RapportMois /></Suspense></JardinCouvert></Layout></PrivateRoute>} />}
      <Route path="/printemps"         element={PLAN_VISITEUR ? <><Connecte>{planDuCompte}</Connecte><Visiteur><PrintempsVisiteur /></Visiteur></> : <PrivateRoute>{planDuCompte}</PrivateRoute>} />
      <Route path="/equipements"       element={<PrivateRoute><Layout><Equipements /></Layout></PrivateRoute>} />
      <Route path="/plan-annuel"       element={<PrivateRoute><Layout><JardinCouvert><PlanAnnuel /></JardinCouvert></Layout></PrivateRoute>} />
      <Route path="*"                  element={<SignedOut><RedirectToSignIn /></SignedOut>} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppWithWeather>
        <AppRoutes />
      </AppWithWeather>
      <Analytics />
    </BrowserRouter>
  );
}
