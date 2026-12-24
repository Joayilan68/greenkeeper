// api/langue.cjs
// Langue de l'utilisateur côté serveur : envoyée par l'app ou gardée dans le profil (data.langue) ; français si elle est inconnue.
// Messages du serveur affichés par l'app : écrits en français, traduits à l'affichage d'après leur modèle (« {nom} ne répond
// pas… », tMessage de src/lib/langue.js). aTraduire remplit les variables et marque le texte pour le contrôle des traductions
// (scripts/traductions.mjs).
const LANGUES = require("../src/lib/langues.json").langues.map((l) => l.code);
const DICTIONNAIRES = { en: () => require("../src/lib/traductions/en.json"), de: () => require("../src/lib/traductions/de.json") };

const langueDe = (code) => (LANGUES.includes(code) ? code : "fr");
const dictionnaire = (langue) => DICTIONNAIRES[langue]?.(); // texte français → traduction ; rien en français

const aTraduire = (texte, vars = {}) => texte.replace(/\{(\w+)\}/g, (tout, nom) => (nom in vars ? String(vars[nom]) : tout));

// Mots justes demandés au modèle quand il écrit dans une autre langue (Bob, diagnostic photo)
const MOTS_JUSTES = {
  en: "lawn, grass, overseeding (regarnissage), sowing (semis), sowing window, aerating (aération), scarifying (scarification), light scarifying (verticut), thatch (feutre), starter fertiliser, moss killer, mower, robot mower, watering",
  de: "Rasen, Nachsaat (regarnissage), Aussaat (semis), Saatfenster, aerifizieren (aération), vertikutieren (scarification), leichtes Vertikutieren (verticut), Rasenfilz (feutre), Starterdünger, Moosvernichter, Rasenmäher, Mähroboter, Bewässerung",
};

module.exports = { aTraduire, dictionnaire, langueDe, MOTS_JUSTES };
