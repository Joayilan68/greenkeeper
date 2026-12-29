// src/lib/themesApp.js
// Arguments de l'app (src/lib/argumentsApp.json) pour les écrans du visiteur : le plan de printemps s'ouvre sans compte une fois
// cette fonction ouverte (« sansCompte »). Même règle pour les pages du site : scripts/conseils-template.mjs.
import ARGUMENTS from "./argumentsApp.json";
import { ouvert } from "./ouverture";

export const THEMES = ARGUMENTS.themes.map((theme) => (theme.sansCompte && ouvert("planVisiteur") ? { ...theme, ...theme.sansCompte } : theme));
