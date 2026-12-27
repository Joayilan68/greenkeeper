// src/lib/lienPro.js
// Page « Trouver un pro » du site (/trouver-un-pro), ouverte depuis l'app : jardin en France métropolitaine, service ouvert
// (src/lib/enAttente.json). Règles et offre : src/lib/trouverUnPro.json.
import REGLES from "./trouverUnPro.json";
import { ouvert } from "./ouverture";

export const proOuvert = (jardin) => ouvert("trouverUnPro", "demandes") && (!jardin?.pays || jardin.pays === "FR");
// Un an de Premium offert à la personne qu'un paysagiste a appelée
export const anneeOfferte = () => new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" }) <= REGLES.offre.fin;
// origine : écran de départ, compté avec la visite ; travaux : cochés d'avance
export const lienPro = (origine, travaux = []) =>
  `/trouver-un-pro?utm_source=app&utm_medium=${origine}&utm_campaign=trouver-un-pro&page=${origine}${travaux.length ? `#travaux=${travaux.join(",")}` : ""}`;
