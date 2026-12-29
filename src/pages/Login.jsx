import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { SignIn, SignUp } from "@clerk/clerk-react";
import { appShell } from "../lib/styles";
import { isInAppBrowser } from "../lib/inapp";
import { trackFunnelOncePerSession } from "../lib/funnel";
import BarreVisiteur from "../components/BarreVisiteur";
import ChoixLangue from "../components/ChoixLangue";
import LiensContrat from "../components/LiensContrat";
import { t } from "../lib/langue";
import { ouvert } from "../lib/ouverture";
import { THEMES } from "../lib/themesApp";

// Étapes de l'inscription (demande de Jordan du 21/12/2026 : voir où les visiteurs s'arrêtent), une fois par visite, lues sur
// le formulaire de Clerk (classes « cl- » prévues pour sa personnalisation), qui ne prévient pas l'app de ce qui s'y passe :
// formulaire affiché, formulaire envoyé (« Continuer » ou touche Entrée) ou bouton Google cliqué, contrôle anti-robot à
// l'écran (« Vérifiez que vous êtes humain » : replié à une hauteur nulle quand il passe tout seul), page du code envoyé par
// email affichée, premier message d'erreur (champ en cause). Le compte créé reste l'étape signup_completed (App.jsx). Jamais
// rien de ce qui est saisi : seulement la méthode, le champ et le navigateur intégré (Facebook, Instagram…).
function EtapesInscription({ inApp, children }) {
  const zone = useRef(null);
  useEffect(() => {
    const formulaire = zone.current;
    const lire = () => {
      if (formulaire.querySelector(".cl-formButtonPrimary")) trackFunnelOncePerSession("inscription_formulaire", { inapp: inApp });
      if (formulaire.querySelector("#clerk-captcha")?.offsetHeight > 20) trackFunnelOncePerSession("inscription_controle", { inapp: inApp });
      if (formulaire.querySelector(".cl-otpCodeField")) trackFunnelOncePerSession("inscription_code", { inapp: inApp });
      const erreur = formulaire.querySelector(".cl-formFieldErrorText, .cl-otpCodeFieldErrorText, .cl-alert");
      if (!erreur) return;
      const champ = erreur.matches(".cl-otpCodeFieldErrorText") ? "code" : erreur.id.replace("error-", "") || "formulaire";
      trackFunnelOncePerSession("inscription_erreur", { champ, inapp: inApp });
    };
    const noterEnvoi = (methode) => trackFunnelOncePerSession("inscription_envoi", { methode, inapp: inApp });
    const surEnvoi = () => noterEnvoi("email");
    const surClic = (e) => { if (e.target.closest(".cl-socialButtonsBlockButton")) noterEnvoi("google"); };
    const observateur = new MutationObserver(lire);
    observateur.observe(formulaire, { childList: true, subtree: true, attributeFilter: ["style"] }); // style : contrôle déplié
    formulaire.addEventListener("submit", surEnvoi, true);
    formulaire.addEventListener("click", surClic, true);
    return () => {
      observateur.disconnect();
      formulaire.removeEventListener("submit", surEnvoi, true);
      formulaire.removeEventListener("click", surClic, true);
    };
  }, [inApp]);
  return <div ref={zone} style={{ display: "contents" }}>{children}</div>;
}

const PASTILLE = { display: "inline-block", marginTop: 14, fontSize: 12.5, fontWeight: 700, color: "#0b1f12", background: "linear-gradient(135deg,#66BB6A,#43A047)", borderRadius: 999, padding: "6px 16px" };

// Nom de famille : l'app ne s'en sert jamais, retiré de l'inscription (décision de Jordan du 23/12/2026) ; facultatif dans Clerk
const SANS_NOM = { formField__lastName: { display: "none" } };

// Création de compte, page courte : au 1er coup d'œil, sans défiler, ce que la personne venait chercher, le bouton Google, l'email, le mot de
// passe et « Continuer ». Champs et boutons plus hauts, pour le doigt. Le titre du formulaire de Clerk est déjà au-dessus et ses espaces
// sont réduits, à sa première étape seulement : celle du code reçu par email garde son titre et son explication.
const COURTE = {
  logoBox: { display: "none" },
  card: { "&.cl-signUp-start": { padding: "16px 24px 18px", gap: "0px" }, "&.cl-signUp-start .cl-header": { display: "none" }, "&.cl-signUp-start .cl-main": { gap: "12px" },
    "&.cl-signUp-start .cl-form": { gap: "16px" }, "&.cl-signUp-start .cl-form > :first-of-type": { gap: "12px" } },
  socialButtonsBlockButton: { minHeight: "38px", "&[data-variant]": { boxShadow: "0 0 0 1px rgba(165,214,167,0.6)" } },
  formFieldInput: { minHeight: "36px" },
  formButtonPrimary: { minHeight: "38px" },
};
// Ce qu'elle venait chercher : thème du lien (« encart » = <thème>-<position>, « lire- » devant depuis la lecture d'un article dans l'app),
// ou de la page d'avant (diagnostic d'essai)
const themeDuLien = (state) => state?.theme || (new URLSearchParams(window.location.search).get("encart") || "").replace(/^lire-/, "").split("-")[0];

// mode = "signup" (création de compte, parcours d'acquisition par défaut)
//      | "signin" (connexion, pour ceux qui ont déjà un compte)
export default function Login({ mode = "signin" }) {
  useEffect(() => {
    trackFunnelOncePerSession("auth_screen_view", { mode });
  }, [mode]);

  // Navigateur in-app (Instagram, TikTok…) : Google/Facebook y sont bloqués par
  // Google (webview interdit). On masque donc les boutons sociaux natifs de Clerk
  // (ils échoueraient) et on affiche à la place un bouton "Google" qui OUVRE le
  // vrai navigateur, où l'auth sociale fonctionne. L'email, lui, marche ici même.
  const inApp = isInAppBrowser();
  const isSignup = mode === "signup";
  const courte = isSignup && ouvert("inscriptionCourte");
  const { state } = useLocation();
  const [theme] = useState(() => THEMES.find((th) => th.id === themeDuLien(state) && th.inscription));
  // Venue de son plan de printemps sans compte (src/pages/PrintempsVisiteur.jsx) : la page dit ce que le compte garde, et le formulaire
  // remonte (ni mascotte, ni logo répété par Clerk)
  const depuisLePlan = isSignup && !courte && ouvert("planVisiteur") && new URLSearchParams(window.location.search).get("encart") === "printemps-plan";
  const path = (isSignup ? "/signup" : "/login") + window.location.search;

  const openInRealBrowser = () => {
    if (isSignup) trackFunnelOncePerSession("inscription_envoi", { methode: "google", inapp: inApp });
    const url = "https://mongazon360.fr" + path;
    const ua = typeof navigator !== "undefined" ? (navigator.userAgent || "") : "";
    try {
      if (/Android/i.test(ua)) {
        window.location.href =
          `intent://mongazon360.fr${path}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end`;
      } else if (/iPhone|iPad|iPod/i.test(ua)) {
        window.location.href = "x-safari-" + url;
      } else {
        window.open(url, "_blank");
      }
    } catch {
      window.open(url, "_blank");
    }
  };

  const appearance = {
    layout: inApp ? {} : { socialButtonsPlacement: "top", socialButtonsVariant: "blockButton" },
    // Dans l'in-app : cacher les boutons sociaux natifs (ils ne marchent pas) + le séparateur. Ailleurs, texte du bouton
    // « Continuer avec Google » en clair sur le fond vert (il était presque illisible : constat de Jordan du 14/12/2026).
    elements: inApp ? { socialButtonsRoot: { display: "none" }, dividerRow: { display: "none" } }
      : { socialButtonsBlockButtonText: { color: "#e8f5e9", fontWeight: 600 } },
    variables: {
      colorPrimary: "#43a047",
      colorBackground: "#1a4731",
      colorNeutral: "#e8f5e9",
      colorText: "#e8f5e9",
      colorInputBackground: "rgba(255,255,255,0.08)",
      colorInputText: "#e8f5e9",
      borderRadius: "14px",
    },
  };

  return (
    <div style={{ ...appShell, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: courte ? "16px 16px 96px" : "24px 16px 96px" }}>
      {courte && <div style={{ textAlign: "center", marginBottom: 14 }}>
        <div style={{ fontSize: 19, fontWeight: 800, color: "#a5d6a7" }}>Mongazon360<sup style={{ fontSize: 10, fontWeight: 600, marginLeft: 2, color: "#81c784" }}>®</sup></div>
        <h1 style={{ fontSize: 19, fontWeight: 800, color: "#F1F8F2", margin: "2px 0 0", lineHeight: 1.3, textWrap: "balance" }}>{theme ? `${theme.icone} ${t(theme.inscription)}` : t("Crée ton compte")}</h1>
        <div style={{ ...PASTILLE, marginTop: 8, padding: "4px 14px" }}>
          {theme?.id === "equipements" ? t("🎁 7 jours de Premium offerts") : theme ? t("Compte gratuit, sans carte bancaire") : t("Gratuit, sans carte bancaire")}
        </div>
      </div>}
      {!courte && <div style={{ textAlign: "center", marginBottom: 24 }}>
        {!depuisLePlan && <img
          src="/mg360-mascot-transparent.png"
          alt="Mongazon360"
          style={{ width: 72, height: 72, objectFit: "contain", display: "block", margin: "0 auto 8px" }}
        />}
        {/* ✅ Marque EUIPO déposée le 30/05/2026 et enregistrée le 22/09/2026 — ® justifié */}
        <div style={{ fontSize: 26, fontWeight: 800, color: "#a5d6a7" }}>
          Mongazon360<sup style={{ fontSize: 12, fontWeight: 600, marginLeft: 2, color: "#81c784" }}>®</sup>
        </div>
        <div style={{ fontSize: 13, color: "#81c784", marginTop: 4 }}>
          {depuisLePlan ? t("🌱 Garde ton plan de printemps") : isSignup ? t("Crée ton compte — c'est immédiat") : t("Content de te revoir")}
        </div>
        <div style={PASTILLE}>
          {depuisLePlan ? t("Gratuit, sans carte bancaire") : t("🎁 7 jours de Premium offerts")}
        </div>
      </div>}

      {/* In-app : bouton Google qui ouvre le vrai navigateur (où Google marche) */}
      {inApp && (
        <div style={{ width: "100%", maxWidth: 400, marginBottom: 16 }}>
          <button onClick={openInRealBrowser} style={{
            width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 10,
            background: "#fff", color: "#3c4043", border: "none", borderRadius: 14, padding: "13px 16px",
            fontSize: 14.5, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", boxShadow: "0 4px 12px rgba(0,0,0,0.25)",
          }}>
            <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
              <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
            </svg>
            {t("Continuer avec Google")}
          </button>
          <div style={{ fontSize: 11, color: "#81c784", textAlign: "center", marginTop: 8, lineHeight: 1.4 }}>
            {t("Ouvre ton navigateur (Google ne fonctionne pas dans Instagram)")}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "16px 0 4px" }}>
            <div style={{ flex: 1, height: 1, background: "rgba(165,214,167,0.25)" }} />
            <span style={{ fontSize: 12, color: "#81c784" }}>{t("ou avec ton email")}</span>
            <div style={{ flex: 1, height: 1, background: "rgba(165,214,167,0.25)" }} />
          </div>
        </div>
      )}

      {isSignup ? (
        <EtapesInscription inApp={inApp}>
          <SignUp
            routing="hash"
            signInUrl="/login"
            afterSignUpUrl="/"
            afterSignInUrl="/"
            appearance={{ ...appearance, elements: { ...appearance.elements, ...SANS_NOM, ...(depuisLePlan && { logoBox: { display: "none" } }), ...(courte && COURTE) } }}
          />
        </EtapesInscription>
      ) : (
        <SignIn
          routing="hash"
          signUpUrl="/signup"
          afterSignInUrl="/"
          afterSignUpUrl="/"
          appearance={appearance}
        />
      )}

      {/* ✅ Mention légale discrète marque déposée */}
      <div style={{ marginTop: 20, fontSize: 10, color: "#4a7c5c", textAlign: "center", maxWidth: 360, lineHeight: 1.6 }}>
        {t("Mongazon360® est une marque déposée et enregistrée à l'EUIPO — protégée dans les 27 pays de l'Union européenne.")}
      </div>

      {/* Langue : celle du téléphone, sinon choisie ici (src/lib/langue.js) */}
      <ChoixLangue />
      <LiensContrat />

      {/* Barre du bas du visiteur : création de compte et connexion restent dans l'app (décision de Jordan du 29/10/2026) */}
      <BarreVisiteur />
    </div>
  );
}
