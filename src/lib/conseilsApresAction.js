// src/lib/conseilsApresAction.js
// Conseil montré avec les GreenPoints quand une action d'« Aujourd'hui » est notée : règles de la base de connaissances (mois des
// actions, hauteurs de tonte, fenêtres de semis, délais entre deux apports) ; rien quand il n'y a rien d'utile à ajouter.
import ZONES from "./zonesGazon.json";
import { hauteurSaison, moisCalendrier, zoneClimatique } from "./planEntretien";
import { jourMois, t } from "./langue";

function apresTonte(month, profile) {
  const zone = zoneClimatique(profile), hauteur = hauteurSaison(profile, month);
  if (moisCalendrier("scarification", zone, profile).includes(month)) return month < 9
    ? t("De la mousse ? Elle s'enlève en scarifiant, environ 2 semaines après la 1re tonte.")
    : t("Ton gazon est feutré ou moussu ? Septembre est un bon mois pour le scarifier.");
  if (month === 6 || month === 7) return t("En été, garde l'herbe à {hauteur} cm : plus haute, elle résiste mieux à la chaleur.", { hauteur });
  if (month === 8) {
    const [debut, fin] = [ZONES[zone].automne.debutPossible, ZONES[zone].automne.finOptimal].map(([mois, jour]) => jourMois(new Date(new Date().getFullYear(), mois - 1, jour)));
    return t("Des zones clairsemées ? Dans ta zone, la fenêtre de semis va du {debut} au {fin}.", { debut, fin });
  }
  return month === 10 ? t("Continue tant que l'herbe pousse, toujours un jour sec : {hauteur} cm, la bonne hauteur avant l'hiver.", { hauteur }) : null;
}

export function conseilApresAction(id, month, profile) {
  switch (id) {
    case "tonte": return apresTonte(month, profile);
    case "arrosage": return month >= 6 && month <= 8 ? t("Arrose à fond et moins souvent, entre 5 h et 8 h : les racines descendent chercher l'eau.") : null;
    case "engrais_starter": case "engrais_ete": return t("Prochain engrais dans 3 mois au plus tôt.");
    case "engrais_automne": return t("Prochain engrais : celui d'hiver, en novembre, 45 jours après celui-ci au plus tôt.");
    case "aeration": return t("L'air, l'eau et l'engrais descendent mieux dans un sol aéré.");
    case "scarification": case "verticut": return t("Ramasse tout ce que la machine a sorti : l'herbe repart mieux.");
    case "regarnissage": return t("Garde la surface humide jusqu'à la levée. Premier engrais 45 à 60 jours après le semis.");
    case "antimousse": return t("Quand la mousse a noirci, ratisse-la.");
    case "biostimulant": return t("Prochaine application dans 30 jours au plus tôt.");
    default: return null;
  }
}
