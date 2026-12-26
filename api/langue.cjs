// api/langue.cjs
// Langue de l'utilisateur côté serveur : envoyée par l'app ou gardée dans le profil (data.langue) ; français si elle est inconnue
// ou pas encore ouverte en production (src/lib/langues.json), comme dans l'app.
// 1. Messages du serveur affichés par l'app : écrits en français, traduits à l'affichage d'après leur modèle (« {nom} ne répond
//    pas… », tMessage de src/lib/langue.js). aTraduire remplit les variables et marque le texte pour le contrôle des traductions
//    (scripts/traductions.mjs).
// 2. Notifications et emails, envoyés par le serveur : écrits comme dans l'app, avec t, tn et les dates de la langue, dans une
//    fonction passée à enLangue(langue, …). Leurs traductions sont à part (src/lib/traductions/serveur/<code>.json), pour que
//    l'app ne les télécharge pas ; un texte commun avec l'app a la même traduction qu'elle.
const LANGUES = require("../src/lib/langues.json").langues.filter((l) => l.production || process.env.VERCEL_ENV !== "production").map((l) => l.code);
const DICTIONNAIRES = { en: () => require("../src/lib/traductions/en.json"), de: () => require("../src/lib/traductions/de.json") };
const ENVOIS = { en: () => require("../src/lib/traductions/serveur/en.json"), de: () => require("../src/lib/traductions/serveur/de.json") };

const langueDe = (code) => (LANGUES.includes(code) ? code : "fr");
const dictionnaire = (langue) => DICTIONNAIRES[langue]?.(); // texte français → traduction ; rien en français

const aTraduire = (texte, vars = {}) => texte.replace(/\{(\w+)\}/g, (tout, nom) => (nom in vars ? String(vars[nom]) : tout));

// Langue des envois le temps de « ecrire », fonction synchrone qui rend le message (rien d'attendu à l'intérieur : un autre
// message pourrait changer la langue entre-temps)
let active = "fr";
function enLangue(code, ecrire) {
  const avant = active;
  active = langueDe(code);
  try {
    const message = ecrire();
    if (message instanceof Promise) throw new Error("enLangue : la fonction doit être synchrone");
    return message;
  } finally { active = avant; }
}
const langueActive = () => active;
const traduction = (texte) => ENVOIS[active]?.()[texte] ?? dictionnaire(active)?.[texte];
const t = (texte, vars) => aTraduire((traduction(texte) ?? texte).split("¦")[0], vars);
// Pluriel de la langue, comme dans l'app : en français, 0 et 1 au singulier ; clé : le singulier français
function tn(un, plusieurs, n, vars) {
  const forme = new Intl.PluralRules(active).select(n) === "one" ? "one" : "other";
  return aTraduire(traduction(un)?.[forme] ?? (forme === "one" ? un : plusieurs), { n, ...vars });
}

// Dates, prix et mesures dans la langue des envois
const FORMATS = { fr: "fr-FR", en: "en-GB", de: "de-DE" };
const dateEcrite = (date, options) => {
  const texte = date.toLocaleDateString(FORMATS[active], options);
  return active === "fr" ? texte.replace(/\b1 (?=[a-zéû])/, "1er ") : texte;
};
const jourMois = (date) => dateEcrite(date, { day: "numeric", month: "long", timeZone: "UTC" });
const dateLongue = (date, timeZone = "UTC") => dateEcrite(date, { day: "numeric", month: "long", year: "numeric", timeZone });
const nomMois = (mois) => dateEcrite(new Date(Date.UTC(2000, mois - 1, 1)), { month: "long", timeZone: "UTC" });
const decimale = (n) => n.toFixed(1).replace(".", active === "en" ? "." : ","); // 4,8
const prix = (euros) => euros.toLocaleString(FORMATS[active], { style: "currency", currency: "EUR" }); // « 12,99 € », « €12.99 »
const pourcent = (n) => (active === "en" ? `${n}%` : `${n}\u00a0%`);
const enListe = (mots) => new Intl.ListFormat(FORMATS[active], { type: "conjunction" }).format(mots); // « lundi 1er, mardi 2 et jeudi 4 »

// Langue gardée dans le profil d'un compte (français par défaut)
async function langueDuCompte(supabase, userId) {
  const { data } = await supabase.from("profiles").select("langue:data->>langue").eq("user_id", userId).maybeSingle();
  return langueDe(data?.langue);
}

// Autre langue que le français : langue et mots justes demandés au modèle (Bob, diagnostic photo, recommandation du jour)
const REDACTION = {
  en: "ANGLAIS britannique (« you », ton simple et direct, « 3.5 cm », « 15 March »)",
  de: "ALLEMAND (tutoiement « du », ton simple et direct, « 3,5 cm », « 15. März »)",
};
const MOTS_JUSTES = {
  en: "lawn, grass, overseeding (regarnissage), sowing (semis), sowing window, aerating (aération), scarifying (scarification), light scarifying (verticut), thatch (feutre), starter fertiliser, moss killer, mower, robot mower, watering",
  de: "Rasen, Nachsaat (regarnissage), Aussaat (semis), Saatfenster, aerifizieren (aération), vertikutieren (scarification), leichtes Vertikutieren (verticut), Rasenfilz (feutre), Starterdünger, Moosvernichter, Rasenmäher, Mähroboter, Bewässerung",
};

module.exports = { aTraduire, dateEcrite, dateLongue, decimale, dictionnaire, enLangue, enListe, jourMois, LANGUES, langueActive, langueDe, langueDuCompte, MOTS_JUSTES,
  nomMois, pourcent, prix, REDACTION, t, tn };
