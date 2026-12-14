// Textes des formulaires de connexion et d'inscription (Clerk) : traduction de Clerk dans la langue de l'app, au « tu » comme
// le reste de l'app pour les textes les plus vus (go de Jordan du 14/12/2026). Avec les langues étrangères : une traduction
// par langue, celle du pays de l'utilisateur.
import { frFR } from "@clerk/localizations";

const objet = (v) => v !== null && typeof v === "object";
const fusion = (base, ajouts) => Object.fromEntries(Object.keys({ ...base, ...ajouts }).map((cle) => [cle,
  objet(base[cle]) && objet(ajouts[cle]) ? fusion(base[cle], ajouts[cle]) : cle in ajouts ? ajouts[cle] : base[cle]]));

const TU = {
  signUp: {
    start: { title: "Crée ton compte", titleCombined: "Crée ton compte", actionText: "Tu as déjà un compte ?" },
    continue: { actionText: "Tu as déjà un compte ?" },
    emailCode: { title: "Vérifie ton e-mail", formSubtitle: "Entre le code de vérification envoyé à ton adresse e-mail" },
  },
  signIn: {
    start: { actionText: "Pas encore de compte ?" },
    password: { title: "Entre ton mot de passe" },
    emailCode: { title: "Vérifie ta messagerie" },
    forgotPassword: {
      subtitle: "pour réinitialiser ton mot de passe",
      subtitle_email: "Pour commencer, saisis le code envoyé à ton adresse e-mail.",
      resendButton: "Tu n'as pas reçu de code ? Renvoyer",
    },
    forgotPasswordAlternativeMethods: {
      blockButton__resetPassword: "Réinitialiser ton mot de passe",
      label__alternativeMethods: "Ou connecte-toi avec une autre méthode.",
    },
    alternativeMethods: {
      blockButton__password: "Se connecter avec ton mot de passe",
      subtitle: "Un souci ? Tu peux utiliser l'une de ces méthodes pour te connecter.",
    },
    resetPassword: { successMessage: "Ton mot de passe a été modifié. On te reconnecte, un instant." },
  },
};

export const TRADUCTION_CLERK = fusion(frFR, TU);
