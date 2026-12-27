// Droit de changer d'avis après un abonnement Premium (CGV, article 8 ; réponses de Jordan du 25/12/2026) : 14 jours après le jour
// du paiement, remboursement en entier. Règle commune à l'app et au serveur, la même dans tous les pays : le dernier jour ne tombe
// jamais un samedi, un dimanche ou un jour férié de l'un des pays couverts, il est reporté au jour suivant (article L. 221-19 du
// Code de la consommation et règles voisines) ; personne n'a donc moins de temps que la loi de son pays.
const JOURS = 14;
export const ajouter = (jour, n) => new Date(Date.parse(`${jour}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10); // « AAAA-MM-JJ »

const FERIES = ["01-01", "01-02", "01-06", "03-17", "05-01", "05-08", "06-23", "07-14", "07-21", "08-01", "08-15", "10-03", "10-26",
  "11-01", "11-11", "12-08", "12-25", "12-26"]; // France, Belgique, Luxembourg, Suisse, Allemagne, Autriche, Irlande
const AUTOUR_DE_PAQUES = [-2, 1, 39, 50, 60]; // Vendredi saint, lundi de Pâques, Ascension, lundi de Pentecôte, Fête-Dieu
export function paques(an) { // calendrier grégorien (algorithme de Meeus)
  const a = an % 19, b = Math.floor(an / 100), c = an % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return `${an}-${String(Math.floor(n / 31)).padStart(2, "0")}-${String((n % 31) + 1).padStart(2, "0")}`;
}
function chome(jour) {
  const an = Number(jour.slice(0, 4)), semaine = new Date(`${jour}T12:00:00Z`).getUTCDay(), quantieme = Number(jour.slice(8));
  const mois = jour.slice(5, 7), dernier = ajouter(jour, 7).slice(5, 7) !== mois; // dernier de ce jour de la semaine dans le mois
  return semaine === 0 || semaine === 6 || FERIES.includes(jour.slice(5)) || AUTOUR_DE_PAQUES.some((n) => ajouter(paques(an), n) === jour)
    || (semaine === 1 && ((["02", "05", "06", "08"].includes(mois) && quantieme <= 7) || (mois === "10" && dernier))); // Irlande : lundis fériés
}

// Dernier jour pour renoncer, d'après la date du paiement (jour de Paris)
export function dernierJour(paiement) {
  let jour = ajouter(new Date(paiement).toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" }), JOURS);
  while (chome(jour)) jour = ajouter(jour, 1);
  return jour;
}

// Encore possible ? Jusqu'à la fin de ce jour, à l'heure de l'utilisateur, où qu'il soit (outre-mer compris)
export const encorePossible = (jour, maintenant = Date.now()) => !!jour && maintenant < Date.parse(`${jour}T23:59:59-11:00`);
