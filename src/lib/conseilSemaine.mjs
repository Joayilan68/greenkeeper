// src/lib/conseilSemaine.mjs
// Le conseil de la semaine, même article pour la carte de l'accueil connecté (src/components/ConseilSemaine.jsx) et pour la
// notification de la semaine (api/notificationEngine.cjs, choisi par api/send.js) : un article du moment, le dernier sorti
// s'il a 7 jours au plus (« Nouveau »), sinon un article qui change chaque lundi. Pendant la ligue d'hiver, jamais un
// article lié au défi ou au quiz de la semaine ou de la suivante : il en donnerait les réponses (décision de Jordan du
// 10/12/2026). Module sans dépendance, importé par l'app (src/lib/conseilsApp.js) et par le serveur (import dynamique).

// Date du jour à Paris (AAAA-MM-JJ) et saison de cette date
export const jourParis = (d = new Date()) => d.toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
export function saisonDe(jour) {
  const m = Number(jour.slice(5, 7));
  return m === 12 || m <= 2 ? "hiver" : m <= 5 ? "printemps" : m <= 8 ? "ete" : "automne";
}

// Article daté d'un mois (« Pelouse en février », « Semer du gazon en novembre ») : le mois est dans son adresse. Écrit en
// avance pour le référencement, il n'est un conseil du moment que ce mois-là.
const MOIS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];
export const moisDe = (slug) => MOIS.findIndex(m => slug.split("-").includes(m)) + 1 || null;
export const duMoment = (article, jour = jourParis()) =>
  article.saison === saisonDe(jour) && (!moisDe(article.slug) || moisDe(article.slug) === Number(jour.slice(5, 7)));

// « Nouveau » : article publié depuis 7 jours au plus
const jours = (de, a) => Math.round((Date.parse(a) - Date.parse(de)) / 864e5);
export const estNouveau = (article, jour = jourParis()) => article.date <= jour && jours(article.date, jour) <= 7;

// Articles liés au défi et au quiz des semaines n et n + 1 de la ligue d'hiver (programme de src/lib/ligueHiver.json)
export function articlesDuQuiz(programme, n) {
  if (!n) return [];
  return [n, n + 1].flatMap(k => {
    const s = programme[k - 1];
    return s ? [s.defi?.article, ...(s.quiz || []).map(q => q.article)] : [];
  }).filter(Boolean);
}

// Le conseil de la semaine parmi les articles du moment, sans les articles exclus ; null s'il n'y en a aucun. L'article de
// la semaine suit une rotation sur tous les articles du moment ; s'il est exclu, on prend celui d'en face dans la rotation
// (puis les suivants), pour ne reprendre ni celui de la semaine d'avant ni celui de la suivante
export function conseilDeLaSemaine(liste, jour = jourParis(), exclus = []) {
  const deSaison = liste.filter(a => duMoment(a, jour)).sort((a, b) => a.slug.localeCompare(b.slug));
  const permis = (a) => !exclus.includes(a.slug);
  const recent = deSaison.filter(permis).sort((a, b) => b.date.localeCompare(a.date)).find(a => estNouveau(a, jour));
  if (recent) return { article: recent, nouveau: true };
  const n = deSaison.length;
  if (!n) return null;
  const i = Math.floor((Date.parse(jour) / 864e5 + 3) / 7) % n; // le 1/1/1970 était un jeudi : +3 fait changer le lundi
  const j = [i, ...Array.from({ length: n }, (_, k) => (i + Math.floor(n / 2) + k) % n)].find(k => permis(deSaison[k]));
  return j === undefined ? null : { article: deSaison[j], nouveau: false };
}
