// api/langue.cjs
// Messages du serveur affichés par l'app : écrits en français, traduits à l'affichage d'après leur modèle (« {nom} ne répond
// pas… », tMessage de src/lib/langue.js). aTraduire remplit les variables et marque le texte pour le contrôle des traductions
// (scripts/traductions.mjs).

const aTraduire = (texte, vars = {}) => texte.replace(/\{(\w+)\}/g, (tout, nom) => (nom in vars ? String(vars[nom]) : tout));

module.exports = { aTraduire };
