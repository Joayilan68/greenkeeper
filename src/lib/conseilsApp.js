// src/lib/conseilsApp.js
// Conseils en mode app (chantier du 22/11, demandes de Jordan des 29 et 30/10/2026) : les articles de content/conseils lus
// dans l'app, chargés à la demande (dist/conseils-app, écrit par scripts/seo-build.mjs), sans poids en plus au premier
// chargement ; les pages web /conseils restent celles de Google, Pinterest et Facebook. Dans une autre langue, les articles
// traduits (dossier de la langue, même nom que l'article français), sinon l'article en français. Aussi : le conseil de la
// semaine de l'accueil connecté (choix commun avec la notification de la semaine : ./conseilSemaine.mjs) et l'article de
// chaque action du plan (« Lire l'article » d'Aujourd'hui).
import ARTICLES_ACTIONS from "./articlesActions.json";
import { aTraduire, dateEcrite, langueActive } from "./langue";
import { jourParis, saisonDe, duMoment } from "./conseilSemaine.mjs";

export { jourParis, saisonDe, duMoment, estNouveau, conseilDeLaSemaine, articlesDuQuiz } from "./conseilSemaine.mjs";

const memoire = new Map();
function charger(url) {
  if (!memoire.has(url)) {
    memoire.set(url, fetch(url)
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .catch(e => { memoire.delete(url); throw e; }));
  }
  return memoire.get(url);
}
const dossier = () => langueActive() === "fr" ? "" : `${langueActive()}/`;
export const chargerListe = () => charger(`/conseils-app/${dossier()}index.json`);
export const chargerArticle = (slug) => {
  const fichier = `${encodeURIComponent(slug)}.json`;
  return charger(`/conseils-app/${dossier()}${fichier}`).catch((e) => { if (!dossier()) throw e; return charger(`/conseils-app/${fichier}`); });
};

export const NOMS_SAISONS = { hiver: aTraduire("Hiver"), printemps: aTraduire("Printemps"), ete: aTraduire("Été"), automne: aTraduire("Automne") };
export const dateLongue = (jour) => dateEcrite(new Date(`${jour}T12:00:00`), { day: "numeric", month: "long", year: "numeric" });

// Titre lu dans /conseils.json (texte simple) : espace insécable avant ? ! : ; » et après «, pour qu'un signe ne passe
// pas seul à la ligne (les articles et leurs fiches la reçoivent au build : typo, scripts/conseils-template.mjs)
export const insecables = (texte) => String(texte).replace(/ ([?!:;»])/g, "\u00a0$1").replace(/« /g, "«\u00a0");

// Liste : articles de la saison d'abord (ceux du moment en tête), puis les autres ; les plus récemment mis à jour d'abord
export function trier(liste, jour = jourParis()) {
  const saison = saisonDe(jour);
  return [...liste].sort((a, b) => (b.saison === saison) - (a.saison === saison) || duMoment(b, jour) - duMoment(a, jour)
    || b.maj.localeCompare(a.maj));
}

// Accueil d'un visiteur : les 3 articles du moment les plus récents (ceux de la saison, sans les articles datés d'un autre
// mois) ; liste : /conseils.json, rangée du plus ancien au plus récent
export const articlesVisiteur = (liste) => liste.filter((a) => duMoment(a)).reverse().slice(0, 3);

// Article d'une action du plan d'entretien (mois de 1 à 12), d'après src/lib/articlesActions.json
export function articleDeLAction(actionId, mois) {
  const r = ARTICLES_ACTIONS.actions[actionId];
  return r ? r.mois?.[String(mois)] || r.article : null;
}
