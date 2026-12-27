// Langue de l'app (plan des langues, décisions de Jordan des 7/11 et 12/12/2026) : celle du téléphone parmi les langues
// ouvertes (src/lib/langues.json), sinon le français. Changée dans Paramètres → Langue ou en bas des pages de connexion,
// gardée sur l'appareil et dans le profil du compte (data.langue : notifications et emails dans la bonne langue).
// Textes : t("texte français", { variables }), tn(singulier, pluriel, n) et <T texte="… <0>…</0> …" balises={[…]} /> pour
// un texte avec des balises. Le dictionnaire d'une langue n'est chargé que pour elle : rien de plus pour le français ; celui des
// textes légaux, seulement avec leurs pages.
import { cloneElement, createElement, Fragment, useSyncExternalStore } from "react";
import LANGUES from "./langues.json";
import { traduire, traduireMessage, traduirePluriel } from "./traduire.mjs";
import { connecteProbable } from "./connecteProbable";
import { enProduction, ROBOT_UA } from "./platform";
import { chargerTraductionClerk } from "./traductionsClerk";

const CLE = "mg360_langue";
const DICTIONNAIRES = import.meta.glob("./traductions/*.json", { import: "default" });
const TEXTES_LEGAUX = import.meta.glob("./traductions/legal/*.json", { import: "default" });

export const LANGUES_OUVERTES = LANGUES.langues.filter((l) => l.production || !enProduction());
export const langueOuverte = (code) => LANGUES_OUVERTES.some((l) => l.code === code);
const ouverte = langueOuverte;

let langue = "fr";
let dico = null;
let legaux = false; // page de textes légaux déjà ouverte
const abonnes = new Set();

// Langue de cet appareil : celle qui y a été choisie (Paramètres, pages de connexion), sinon celle de la page anglaise ou
// allemande du site qui ouvre l'app (demandee), sinon la première du téléphone parmi les langues ouvertes, sinon le français.
// Google et les autres robots déclarés lisent les pages avec un navigateur en anglais : ce site reste en français pour eux.
// Copiée telle quelle dans l'accueil écrit dans la page au build (scripts/accueilStatique.mjs) : ni import, ni constante du module.
export function langueAppareil(ouvertes, robots, demandee) {
  try { const choisie = localStorage.getItem("mg360_langue"); if (ouvertes.includes(choisie)) return choisie; } catch { /* stockage indisponible */ }
  if (robots.test(navigator.userAgent || "")) return "fr";
  if (ouvertes.includes(demandee)) return demandee;
  const preferees = navigator.languages?.length ? navigator.languages : [navigator.language];
  return preferees.map((p) => String(p || "").slice(0, 2).toLowerCase()).find((code) => ouvertes.includes(code)) || "fr";
}

export async function choisirLangue(code, { garder = true } = {}) {
  const choisie = ouverte(code) ? code : "fr";
  const [nouveau] = await Promise.all([
    choisie === "fr" ? null : DICTIONNAIRES[`./traductions/${choisie}.json`](),
    chargerTraductionClerk(choisie), // formulaires de connexion dans la même langue
  ]);
  langue = choisie;
  dico = nouveau;
  if (legaux) await chargerTextesLegaux().catch(() => {}); // sans elle, ces textes restent en français
  if (garder) try { localStorage.setItem(CLE, choisie); } catch { /* stockage indisponible : langue du téléphone */ }
  document.documentElement.lang = choisie;
  // Traduction automatique du navigateur (Chrome…) coupée quand l'app est déjà dans la langue voulue (autre que le français,
  // ou choisie sur l'appareil) : elle retraduisait les écrans en français (constat de Jordan du 19/12/2026, « English »
  // choisi, écrans en français) ; laissée possible quand l'app reste en français faute de la langue du téléphone
  if (choisie !== "fr" || langueChoisieSurAppareil()) document.documentElement.setAttribute("translate", "no");
  else document.documentElement.removeAttribute("translate");
  abonnes.forEach((f) => f());
}

// Traduction des textes légaux : chargée avec leurs pages (src/App.jsx), puis à chaque changement de langue
export async function chargerTextesLegaux() {
  legaux = true;
  const code = langue;
  if (code === "fr") return;
  const textes = await TEXTES_LEGAUX[`./traductions/legal/${code}.json`]();
  if (code === langue) dico = { ...dico, ...textes };
}

// Langue choisie sur cet appareil (Paramètres ou pages de connexion), sinon null
export function langueChoisieSurAppareil() {
  try { const gardee = localStorage.getItem(CLE); return ouverte(gardee) ? gardee : null; } catch { return null; }
}

// Au démarrage (src/main.jsx, avant le premier affichage). Langue de la page du site qui ouvre l'app (« ?langue=en » :
// scripts/langueSite.mjs) : gardée sur l'appareil d'un visiteur ; un compte garde la sienne
export function demarrerLangue() {
  const demandee = connecteProbable() ? null : new URLSearchParams(window.location.search).get("langue");
  const code = langueAppareil(LANGUES_OUVERTES.map((l) => l.code), ROBOT_UA, demandee);
  return choisirLangue(code, { garder: code === demandee }).catch(() => {});
}

const abonner = (f) => { abonnes.add(f); return () => abonnes.delete(f); };
export const langueActive = () => langue;
export const useLangue = () => useSyncExternalStore(abonner, langueActive);

export const t = (texte, vars) => traduire(dico, texte, vars);
export const tn = (un, plusieurs, n, vars) => traduirePluriel(dico, langue, un, plusieurs, n, vars);
// Message du serveur affiché tel quel (d.error, équipement en erreur) : modèles marqués par aTraduire dans api/
export const tMessage = (message) => traduireMessage(dico, message);
// Texte défini hors d'un écran (constante d'un module, données) : marqué pour le contrôle des traductions, traduit par t()
// au moment de l'affichage (une constante de module est calculée avant le choix de la langue)
export const aTraduire = (texte) => texte;
// Format des dates et des nombres de la langue (toLocaleDateString, toLocaleString)
const FORMATS = { fr: "fr-FR", en: "en-GB", de: "de-DE" };
export const localeActive = () => FORMATS[langue] || "fr-FR";
// Texte des données avec des décimales (« 3,5-4,5 ») : un point en anglais
export const decimales = (texte) => langue === "en" ? texte.replace(/(\d),(\d)/g, "$1.$2") : texte;
// Date dans la langue choisie, avec « 1er » en français (l'ordinal manque aux dates du navigateur) : « jeudi 1er avril 2027 »
export const dateEcrite = (date, options) => {
  const texte = date.toLocaleDateString(localeActive(), options);
  return langue === "fr" ? texte.replace(/\b1 (?=[a-zéû])/, "1er ") : texte;
};
export const jourMois = (date, mois = "long") => dateEcrite(date, { day: "numeric", month: mois });
// Jour du mois sans son mois : « du 1er au 8 juin », « from 1 to 8 June », « vom 1. bis 8. Juni »
export const jourSeul = (n) => langue === "de" ? `${n}.` : langue === "fr" && n === 1 ? "1er" : `${n}`;

// Nom du mois (1 à 12) : « janvier » ; nombre avec une décimale au plus : « 1,5 » en français et en allemand, « 1.5 » en anglais
export const nomMois = (mois) => new Date(2000, mois - 1, 1).toLocaleDateString(localeActive(), { month: "long" });
export const nombre = (v) => Number(v).toLocaleString(localeActive(), { maximumFractionDigits: 1 });
// Rang dans un classement : « 1er », « 2e » en français, « 1st », « 2nd », « 3rd » en anglais, « 1. » en allemand
const SUFFIXES = { one: "st", two: "nd", few: "rd", other: "th" };
export const rang = (n) => langue === "fr" ? `${n}${n === 1 ? "er" : "e"}`
  : langue === "en" ? n + SUFFIXES[new Intl.PluralRules("en", { type: "ordinal" }).select(n)] : `${n}.`;

// Texte avec balises : « <0>…</0> » prend l'élément balises[0] avec ce texte dedans, « <1/> » l'élément balises[1] seul ;
// une balise peut en contenir d'autres (« <0>Mongazon360<1>®</1> Premium</0> »)
function decouper(texte, balises) {
  const morceaux = [];
  const motif = /<(\d+)\/>|<(\d+)>(.*?)<\/\2>/gs;
  let suite = 0;
  for (const m of texte.matchAll(motif)) {
    if (m.index > suite) morceaux.push(texte.slice(suite, m.index));
    const balise = balises[Number(m[1] ?? m[2])];
    const dedans = m[1] ? [] : m[3] ? decouper(m[3], balises) : [""];
    if (balise) morceaux.push(cloneElement(balise, { key: morceaux.length }, ...dedans));
    else morceaux.push(...dedans);
    suite = m.index + m[0].length;
  }
  if (suite < texte.length) morceaux.push(texte.slice(suite));
  return morceaux;
}
export function T({ texte, vars, balises = [] }) {
  return createElement(Fragment, null, ...decouper(t(texte, vars), balises));
}
