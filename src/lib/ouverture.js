// src/lib/ouverture.js
// Fonction ou marque ouverte ici ? Tout l'est sur la STA ; en production, pas ce que liste src/lib/enAttente.json. Même règle
// pour le serveur et les pages du site : api/ouverture.cjs.
import EN_ATTENTE from "./enAttente.json";
import { enProduction } from "./platform";

export const ouvert = (quoi, marque) => !enProduction() || !(EN_ATTENTE[quoi] === true || EN_ATTENTE[quoi]?.includes(marque));
