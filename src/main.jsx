import React from "react";
import ReactDOM from "react-dom/client";
import { ClerkProvider } from "@clerk/clerk-react";
import App from "./App";
import { sendBugAlert } from "./lib/usePilotage";
import { traductionClerk } from "./lib/traductionsClerk";
import { demarrerLangue, useLangue } from "./lib/langue";
import "./index.css";

const PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
// Suppression du compte : seulement depuis Paramètres, qui efface aussi les données de la base (api/rgpd-data.js) ;
// la section « Supprimer le compte » du profil Clerk (menu de la photo, « Gérer le compte ») est masquée.
const APPARENCE_CLERK = { elements: { profileSection__danger: { display: "none" } } };
// Formulaires de Clerk dans la langue de l'app (go de Jordan du 14/12/2026 : ils étaient en anglais ;
// src/lib/traductionsClerk.js). Pages de connexion et d'inscription : les nôtres (/login, /signup), jamais celles
// hébergées par Clerk (accounts.mongazon360.fr, en anglais), aussi pour les pages réservées aux comptes.

// ── Guard global — Notification API ──────────────────────────────────────────
// Safari iOS, WebViews Messenger/Facebook/Instagram/TikTok/WhatsApp
// n'exposent pas window.Notification → crash immédiat si accédé sans vérification.
// On définit un stub NO-OP pour éviter tout crash en cascade.
if (typeof window !== "undefined" && !("Notification" in window)) {
  window.Notification = {
    permission: "denied",
    requestPermission: () => Promise.resolve("denied"),
  };
}

// ── Guard global — traduction automatique et extensions du navigateur ──────────
// La traduction de Chrome (ou une extension) remplace des textes de la page par ses propres éléments : quand React
// retirait ou insérait ensuite un de ces textes, l'écran plantait (« removeChild », /demo, 26/10/2026). Le nœud
// déjà déplacé est laissé tel quel au lieu de faire planter l'écran.
if (typeof Node === "function" && Node.prototype) {
  const retirer = Node.prototype.removeChild;
  Node.prototype.removeChild = function (enfant) {
    if (enfant.parentNode !== this) {
      console.warn("[MG360] Nœud déjà déplacé par une traduction ou une extension : ignoré");
      return enfant;
    }
    return retirer.apply(this, arguments);
  };
  const inserer = Node.prototype.insertBefore;
  Node.prototype.insertBefore = function (nouveau, repere) {
    if (repere && repere.parentNode !== this) {
      console.warn("[MG360] Repère déplacé par une traduction ou une extension : insertion ignorée");
      return nouveau;
    }
    return inserer.apply(this, arguments);
  };
}

// ── Clic dans un email (lien avec m=<jeton>, api/notifOpen.cjs) ─────────────────
// Signalé une fois pour la mesure des clics (reminders.notif_log), puis retiré de l'adresse affichée.
try {
  const adresse = new URL(window.location.href);
  const jeton = adresse.searchParams.get("m");
  if (jeton) {
    fetch("/api/send?type=notif-open", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ t: jeton, canal: "email" }), keepalive: true,
    }).catch(() => {});
    adresse.searchParams.delete("m");
    window.history.replaceState(window.history.state, "", adresse.pathname + adresse.search + adresse.hash);
  }
} catch { /* navigateur ancien : clic non mesuré */ }

// ── Détection in-app browser ──────────────────────────────────────────────────
// Messenger, Facebook, Instagram, TikTok, WhatsApp, LinkedIn
// ouvrent les liens dans leur propre WebView avec des limitations sévères.
// On redirige vers le vrai navigateur pour garantir une expérience correcte.
function detectInAppBrowser() {
  const ua = navigator.userAgent || "";
  const isInApp =
    /FBAN|FBAV|Instagram|LinkedInApp|TikTok|Twitter|Line\/|MicroMessenger|WhatsApp/i.test(ua) ||
    (ua.includes("Mobile") && ua.includes("Safari") && !ua.includes("Chrome") && document.referrer.includes("messenger"));
  return isInApp;
}

function InAppBrowserBanner() {
  const [copied, setCopied] = React.useState(false);
  const url = "https://mongazon360.fr";
  const isAndroid = /Android/i.test(navigator.userAgent || "");
  const isIOS     = /iPhone|iPad|iPod/i.test(navigator.userAgent || "");

  const handleOpen = () => {
    if (isAndroid) {
      // Intent Android — ouvre dans Chrome directement
      window.location.href =
        `intent://mongazon360.fr#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end`;
    } else if (isIOS) {
      // iOS — copier le lien (Safari ne peut pas être forcé depuis un WebView)
      try {
        navigator.clipboard.writeText(url).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 3000);
        });
      } catch {
        // Fallback si clipboard API indisponible
        setCopied(true);
        setTimeout(() => setCopied(false), 3000);
      }
    } else {
      // Fallback universel
      window.open(url, "_blank");
    }
  };

  return (
    <div style={{
      minHeight: "100vh",
      background: "linear-gradient(180deg, #1a3d2b 0%, #0f2419 100%)",
      display: "flex", flexDirection: "column",
      alignItems: "center", justifyContent: "center",
      padding: "32px 24px", textAlign: "center",
      fontFamily: "'Nunito', sans-serif",
    }}>
      {/* Logo app — chemin public */}
      <img
        src="/icon-192x192.png"
        alt="Mongazon360"
        style={{ width: 100, height: 100, objectFit: "contain", marginBottom: 20 }}
        onError={(e) => { e.target.style.display = "none"; }}
      />
      <div style={{ fontSize: 22, fontWeight: 800, color: "#F1F8F2", marginBottom: 12 }}>
        Mongazon360
      </div>
      <div style={{ fontSize: 14, color: "#81c784", marginBottom: 24, lineHeight: 1.6, maxWidth: 300 }}>
        Pour une expérience optimale, ouvrez l'application dans votre navigateur habituel.
      </div>

      <button
        onClick={handleOpen}
        style={{
          background: "linear-gradient(135deg,#43a047,#2e7d32)",
          color: "#fff", border: "none", borderRadius: 14,
          padding: "14px 28px", fontSize: 15, fontWeight: 800,
          cursor: "pointer", marginBottom: 16,
          boxShadow: "0 4px 16px rgba(46,125,50,0.4)",
          width: "100%", maxWidth: 320,
        }}
      >
        {copied
          ? "✅ Lien copié — collez-le dans Safari"
          : isIOS
            ? "📋 Copier le lien"
            : "Ouvrir dans Chrome →"
        }
      </button>

      <div style={{ fontSize: 11, color: "#4a7c5c", lineHeight: 1.8 }}>
        {isIOS
          ? "Collez ensuite le lien dans la barre d'adresse de Safari"
          : "Ou copiez l'adresse manuellement :"
        }<br />
        <span style={{ color: "#66BB6A", fontWeight: 700, fontSize: 13 }}>mongazon360.fr</span>
      </div>
    </div>
  );
}

// ── Error Boundary ────────────────────────────────────────────────────────────
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    console.error("[MG360] Erreur capturée:", error.message, info);
    // Plantage d'écran : ces erreurs n'atteignent pas window.onerror → signalement explicite
    sendBugAlert("Plantage d'écran", error?.message || String(error), {
      "Stack":      String(error?.stack || "").substring(0, 500),
      "Composants": String(info?.componentStack || "").substring(0, 500),
    });
  }
  render() {
    if (this.state.error) {
      return (
        <div style={{
          minHeight: "100vh", background: "#0f2419",
          display: "flex", flexDirection: "column",
          alignItems: "center", justifyContent: "center",
          padding: "24px", fontFamily: "monospace",
        }}>
          <div style={{ fontSize: 40, marginBottom: 16 }}>⚠️</div>
          <div style={{ color: "#ef9a9a", fontSize: 14, fontWeight: 700, marginBottom: 8 }}>
            Erreur de chargement
          </div>
          <div style={{
            color: "#ffcc80", fontSize: 12,
            background: "rgba(255,255,255,0.05)",
            padding: "12px 16px", borderRadius: 8,
            maxWidth: 400, wordBreak: "break-all",
          }}>
            {this.state.error.message}
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// ── Service Worker ────────────────────────────────────────────────────────────
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js")
      .catch((err) => console.warn("[MG360] SW non enregistré:", err.message));
  });
}

// ── Render ────────────────────────────────────────────────────────────────────
// L'app (dont la landing publique) s'affiche PARTOUT, y compris dans les
// navigateurs in-app (Instagram, TikTok…). Le garde-fou "ouvre dans ton
// navigateur" ne s'affiche plus qu'à l'étape de connexion (voir Login.jsx),
// pour ne plus tuer la conversion du trafic social/pub dès l'arrivée.
// Langue (src/lib/langue.js) : connue avant le premier affichage ; à un changement, l'app est réaffichée dans la
// nouvelle langue et les formulaires de Clerk la suivent.
function Racine() {
  const langue = useLangue();
  return (
    <ClerkProvider publishableKey={PUBLISHABLE_KEY} localization={traductionClerk(langue)} signInUrl="/login" signUpUrl="/signup"
      afterSignOutUrl="/login" appearance={APPARENCE_CLERK}>
      <ErrorBoundary>
        <App key={langue} />
      </ErrorBoundary>
    </ClerkProvider>
  );
}

demarrerLangue().then(() => ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <ErrorBoundary>
      <Racine />
    </ErrorBoundary>
  </React.StrictMode>
));
