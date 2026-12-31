// scripts/langueSite.mjs — langue des pages du site écrites au build (articles et rubrique : scripts/conseils-template.mjs,
// scripts/rubriqueConseils.mjs). Le texte français des gabarits sert de clé, comme dans l'app : t("Dans ce guide"). Traductions :
// src/lib/traductions/site/<code>.json, sinon celles de l'app (src/lib/traductions/<code>.json) ; contrôle : scripts/traductions.mjs.
// Une page est écrite dans une autre langue par enLangue(code, () => page), fonction synchrone.
// Adresses de chaque langue : src/lib/langues.json (« site », « guides », « calendrier », « legal »). L'app reste sur mongazon360.fr.
import { readFileSync } from "node:fs";
import { traduire, traduirePluriel } from "../src/lib/traduire.mjs";

const lire = (chemin) => JSON.parse(readFileSync(new URL(chemin, import.meta.url), "utf8"));
const EN_PRODUCTION = process.env.VERCEL_ENV === "production";
// L'app est ouverte ici dans cette langue
export const appOuverte = (l) => l.production || !EN_PRODUCTION;
// Langues publiées par cette construction : en production, celles de l'app, et celles dont le site ouvre avant elle
export const LANGUES_SITE = lire("../src/lib/langues.json").langues.filter((l) => l.siteOuvert || appOuverte(l));
const DICOS = Object.fromEntries(LANGUES_SITE.filter((l) => l.code !== "fr").map(({ code }) => [code,
  { ...lire(`../src/lib/traductions/${code}.json`), ...lire(`../src/lib/traductions/site/${code}.json`) }]));

// Articles traduits (CLAUDE.md, « Articles en anglais et en allemand ») : dossier, et titres des blocs de chaque article
export const ARTICLES = {
  fr: { dossier: "content/conseils", bref: "En bref", faq: "Questions fréquentes" },
  en: { dossier: "content/en/guides", bref: "In short", faq: "Frequently asked questions" },
  de: { dossier: "content/de/ratgeber", bref: "Kurz gesagt", faq: "Häufige Fragen" },
};

let active = LANGUES_SITE[0];
export function enLangue(code, ecrire) {
  const avant = active;
  active = LANGUES_SITE.find((l) => l.code === code);
  try { return ecrire(); } finally { active = avant; }
}
export const langueSite = () => active; // { code, locale, site, guides, calendrier, legal }
export const enFrancais = () => active.code === "fr";
// Les pages d'une langue parlent de l'app une fois celle-ci ouverte en production dans cette langue ; avant, sur la STA aussi, elles se
// lisent sans elle : ni lien ni encart, le calendrier à la place
export const avecApp = () => active.production;
export const aTraduire = (texte) => texte; // texte défini hors d'une page, traduit par t() à l'affichage
export const t = (texte, vars) => traduire(DICOS[active.code], texte, vars);
export const tn = (un, plusieurs, n, vars) => traduirePluriel(DICOS[active.code], active.code, un, plusieurs, n, vars);

// Adresse d'une page dans une langue : complète quand elle est sur l'autre domaine (en production), sinon relative (les
// préversions servent toutes les langues au même endroit)
export const adresse = (langue, chemin) => EN_PRODUCTION && langue.site !== active.site ? langue.site + chemin : chemin;
// Adresse d'un écran de l'app (mongazon360.fr), ouvert dans la langue de la page
const FRANCAIS = LANGUES_SITE[0];
export const ecranApp = (chemin) => enFrancais() ? `${chemin}?` : `${adresse(FRANCAIS, chemin)}?langue=${active.code}&amp;`;
