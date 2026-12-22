// Textes des formulaires de connexion et d'inscription (Clerk) : traduction de Clerk dans la langue de l'app, au ton
// informel du reste de l'app pour les textes les plus vus (« tu », go de Jordan du 14/12/2026 ; « du » en allemand,
// décision du 12/12/2026 ; l'anglais de Clerk l'est déjà). Langue du pays de l'utilisateur (demande de Jordan du
// 14/12/2026) : celle de l'app (src/lib/langue.js) ; le français est toujours là, les autres chargées à la demande.
import { frFR } from "@clerk/localizations";

const objet = (v) => v !== null && typeof v === "object";
const fusion = (base, ajouts) => Object.fromEntries(Object.keys({ ...base, ...ajouts }).map((cle) => [cle,
  objet(base[cle]) && objet(ajouts[cle]) ? fusion(base[cle], ajouts[cle]) : cle in ajouts ? ajouts[cle] : base[cle]]));

const TU = {
  signUp: {
    start: { title: "Crée ton compte", titleCombined: "Crée ton compte", actionText: "Tu as déjà un compte ?" },
    continue: { actionText: "Tu as déjà un compte ?" },
    emailCode: { title: "Vérifie ton e-mail", subtitle: "Entre le code à 6 chiffres envoyé à ton adresse e-mail" },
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

const DU = {
  signUp: {
    start: { title: "Erstelle dein Konto", titleCombined: "Erstelle dein Konto", actionText: "Du hast schon ein Konto?" },
    continue: { title: "Fülle die fehlenden Felder aus", actionText: "Du hast schon ein Konto?" },
    emailCode: { title: "Bestätige deine E-Mail", subtitle: "Gib den 6-stelligen Code ein, der an deine E-Mail-Adresse gesendet wurde" },
  },
  signIn: {
    start: { actionText: "Noch kein Konto?", actionLink: "Registrieren" },
    password: { title: "Gib dein Passwort ein" },
    emailCode: { title: "Schau in dein Postfach" },
    forgotPassword: {
      subtitle: "um dein Passwort zurückzusetzen",
      subtitle_email: "Gib zuerst den Code ein, der an deine E-Mail-Adresse gesendet wurde.",
      resendButton: "Keinen Code erhalten? Erneut senden",
    },
    forgotPasswordAlternativeMethods: {
      blockButton__resetPassword: "Passwort zurücksetzen",
      label__alternativeMethods: "Oder melde dich mit einer anderen Methode an.",
    },
    alternativeMethods: {
      blockButton__password: "Mit deinem Passwort anmelden",
      subtitle: "Probleme? Du kannst dich mit einer dieser Methoden anmelden.",
    },
    resetPassword: { successMessage: "Dein Passwort wurde geändert. Wir melden dich an, einen Moment bitte." },
  },
};

const YOU = {
  signUp: { emailCode: { subtitle: "Enter the 6-digit code sent to your email address" } },
};

const CHARGEURS = {
  en: () => import("@clerk/localizations/en-US").then((m) => fusion(m.enUS, YOU)),
  de: () => import("@clerk/localizations/de-DE").then((m) => fusion(m.deDE, DU)),
};
const chargees = { fr: fusion(frFR, TU) };

export async function chargerTraductionClerk(langue) {
  if (!chargees[langue] && CHARGEURS[langue]) chargees[langue] = await CHARGEURS[langue]();
}

export const traductionClerk = (langue) => chargees[langue] || chargees.fr;
