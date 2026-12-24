// src/lib/robot.js
// Robot tondeuse connecté (Husqvarna Automower, Gardena SILENO, robot d'une box domotique) : état lisible et proposition
// du mode « Proposition ».
// La proposition suit la tonte telle que la calcule « Aujourd'hui » (calendrier unique, météo, 1re tonte de la
// zone, parcours de semis) : le robot n'est jamais invité à tondre quand l'app le déconseille. Les jours où il peut
// tondre, l'app propose d'ajuster sa hauteur de coupe à celle de la saison (base, « Tonte Précise »).
import HAUTEURS from "./automowerHauteurs.json";
import { tondre as JOUR } from "./heuresAppareils.json";
import { heureJardin } from "./heureJardin";
import { hauteurSaison } from "./planEntretien";
import { nombre } from "./arrosageConnecte";
import { aTraduire, t } from "./langue";

const ACTIVITES = {
  mowing: aTraduire("tond"), going_home: aTraduire("rentre à sa base"), charging: aTraduire("en charge à sa base"), leaving: aTraduire("part tondre"),
  parked_in_cs: aTraduire("garé à sa base"), stopped_in_garden: aTraduire("arrêté sur la pelouse"), hors_base: aTraduire("hors de sa base"),
};

export function etatRobot(r) {
  if (!r.connecte) return t("hors ligne (pas de réseau)");
  if (r.erreur || ["error", "fatal_error", "error_at_power_up"].includes(r.etat)) return r.commandes ? t("⚠️ en erreur : voir l'app de sa marque")
    : t("⚠️ en erreur (code {code}) : voir l'app {app}", { code: r.erreur, app: r.marque === "gardena" ? "Gardena smart" : "Husqvarna" });
  if (r.etat === "off") return t("éteint");
  if (r.etat === "paused") return t("en pause");
  return t(ACTIVITES[r.activite] || aTraduire("état inconnu"));
}

const auRepos = (r) => r.force === "force_park" || r.restriction === "park_override";

// Plage de hauteur du modèle (cm) pour un Automower à réglage électrique, sinon null (automowerHauteurs.json)
export function plageRobot(r) {
  const modele = String(r?.modele || "").toUpperCase();
  if (r?.marque === "gardena" || !modele || new RegExp(HAUTEURS.manuels).test(modele)) return null;
  return HAUTEURS.modeles.find(m => new RegExp(m.motif).test(modele)) || null;
}
// Niveau de coupe 1-9 de l'API ↔ centimètres, réparti sur la plage du modèle, arrondi au demi-centimètre
export const cmDuNiveau = (niveau, p) => Math.round((p.min + (p.max - p.min) * (niveau - 1) / 8) * 2) / 2;
const niveauPourCm = (cm, p) => Math.min(9, Math.max(1, Math.round((cm - p.min) / ((p.max - p.min) / 8)) + 1));

// Réglage proposé : milieu de la hauteur de la saison (+1 cm en objectif naturel), borné à la plage du robot
function propositionHauteur(r, profile, month) {
  const p = plageRobot(r);
  if (!p || typeof r.hauteur !== "number") return null;
  const saison = hauteurSaison(profile, month);
  const [bas, haut = bas] = saison.split("-").map(v => parseFloat(v.replace(",", ".")));
  const naturel = profile?.objectif === "naturel";
  const vise = (bas + haut) / 2 + (naturel ? 1 : 0);
  const niveau = niveauPourCm(vise, p);
  if (niveau === r.hauteur) return null;
  const cm = cmDuNiveau(niveau, p);
  const nomSaison = month >= 6 && month <= 8 ? t("en été") : month >= 9 ? t("en automne") : t("au printemps");
  const borne = vise > p.max ? t(" Ton robot ne monte pas au-delà de {max} cm.", { max: nombre(p.max) }) : vise < p.min ? t(" Ton robot ne descend pas sous {min} cm.", { min: nombre(p.min) }) : "";
  return {
    commande: "hauteur", niveau,
    bouton: t("📏 Régler la coupe sur {cm} cm", { cm: nombre(cm) }),
    raison: t("Hauteur conseillée {nomSaison} pour ton gazon : {saison} cm{naturel}. Ton robot coupe à {hauteur} cm.{borne}", { nomSaison, saison, naturel: naturel ? t(" (+1 cm, objectif naturel)") : "", hauteur: nombre(cmDuNiveau(r.hauteur, p)), borne }),
  };
}

// Robot d'une box domotique (r.commandes) : retour à la base quand la tonte est déconseillée, tonte lancée quand elle est
// conseillée, de jour seulement (base, « Règles complémentaires » n° 21) ; son planning n'est pas accessible, il reste dans
// l'app de sa marque
function propositionBox(r, tonte, interdite, heure) {
  const dehors = r.etat === "paused" || ["mowing", "stopped_in_garden", "hors_base"].includes(r.activite);
  if (interdite) return dehors && r.commandes.includes("rentrer") ? {
    commande: "rentrer", bouton: t("🏠 Le renvoyer à sa base"),
    raison: t("{raison}. Son planning continue : suspends-le dans l'app de sa marque.", { raison: tonte.blockedReason || t("Hors saison de tonte dans ta zone") }),
  } : null;
  const pret = ["parked_in_cs", "charging"].includes(r.activite) && tonte.status === "recommended" && heure >= JOUR.debut && heure < JOUR.fin;
  return pret && r.commandes.includes("tondre") ? {
    commande: "tondre", bouton: t("▶️ Lancer la tonte"),
    raison: t("Bonnes conditions pour tondre. Vérifie d'abord qu'il n'y a ni enfant, ni animal, ni objet sur la pelouse."),
  } : null;
}

// tonte = statut de l'action « tonte » de buildActions (après adaptation au parcours dans Today) ;
// repos ou relance d'abord, sinon réglage de la hauteur de coupe
export function propositionRobot(r, tonte, { profile, month, heure = heureJardin() } = {}) {
  if (!r || !tonte || !r.connecte || r.erreur || ["off", "error"].includes(r.etat)) return null;
  const interdite = tonte.status === "off_season" || tonte.status === "blocked";
  if (r.commandes) return propositionBox(r, tonte, interdite, heure);
  if (interdite && !auRepos(r)) {
    const long = tonte.status === "off_season" || tonte.parcoursBloque || tonte.tropTot;
    return {
      commande: long ? "repos_long" : "repos_journee",
      bouton: long ? t("⏸️ Mettre au repos jusqu'à nouvel ordre") : r.marque === "gardena" ? t("⏸️ Mettre au repos jusqu'à demain matin") : t("⏸️ Mettre au repos jusqu'à demain 7 h"),
      raison: tonte.blockedReason || t("Hors saison de tonte dans ta zone"),
    };
  }
  if (!interdite && auRepos(r)) return { commande: "reprendre", bouton: t("▶️ Relancer son planning"), raison: t("Rien n'empêche la tonte aujourd'hui") };
  return interdite ? null : propositionHauteur(r, profile, month);
}
