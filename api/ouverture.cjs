// api/ouverture.cjs
// Fonction ou marque ouverte ici ? Tout l'est sur la STA ; en production, pas ce que liste src/lib/enAttente.json. Même règle
// pour l'app : src/lib/ouverture.js ; aussi lue à la construction des pages du site (scripts/materielArticle.mjs).
const EN_ATTENTE = require("../src/lib/enAttente.json");

const ouvert = (quoi, marque) => process.env.VERCEL_ENV !== "production" || !(EN_ATTENTE[quoi] === true || EN_ATTENTE[quoi]?.includes(marque));

module.exports = { ouvert };
