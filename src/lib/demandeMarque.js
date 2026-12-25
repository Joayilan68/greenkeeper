// src/lib/demandeMarque.js
// Email d'un utilisateur à la marque de son robot, pour qu'elle partage les données du robot avec l'app : droit donné par
// l'article 5 du règlement européen 2023/2854 (« Data Act »). Il l'envoie lui-même, en français puis en anglais (les
// services des marques sont à l'étranger). Seulement les données utiles aux conseils : ni image, ni carte, ni position.
// Adresses : src/lib/marquesSurDemande.json (notice officielle de chaque marque, lues le 23/12/2026).
import EDITEUR from "./editeur.json";
import PAYS_UE from "./paysUE.json"; // les autres pays de l'Union européenne
import { enFrance } from "./planEntretien";

// Droit donné par un règlement européen : pas de demande à préparer pour un jardin hors de l'Union (Suisse, Monaco…)
export const dataActApplicable = (lieu) => enFrance(lieu) || PAYS_UE.includes(lieu.pays);

export function emailMarque({ marque, modele, serie, compte, nom }) {
  const app = `Mongazon360 (https://mongazon360.fr), ${EDITEUR.nom}`;
  return {
    objet: `Data Act : partage des données de mon robot ${marque} / data sharing request (${serie})`,
    texte: `Bonjour,

J'utilise un robot tondeuse ${marque}, modèle ${modele}, numéro de série ${serie}, relié au compte ${compte}.

En application de l'article 5 du règlement (UE) 2023/2854 (Data Act), je vous demande de mettre ses données à la disposition de l'application Mongazon360, sans frais pour moi et, si c'est techniquement possible, en continu.

- Données : état (tonte, charge, base, erreur), batterie, heures de tonte, planning, hauteur de coupe, alertes d'entretien. Ni image, ni carte, ni position.
- Destinataire : ${app}, ${EDITEUR.forme}, SIRET ${EDITEUR.siret}, ${EDITEUR.email}.
- Usage : adapter les conseils d'entretien de ma pelouse, rien d'autre.
- Durée : jusqu'à ce que j'y mette fin.

Merci de me confirmer la prise en compte de ma demande et d'écrire à Mongazon360 pour la mise en place.

Cordialement,
${nom}

----- English -----

Hello,

I use a ${marque} robot mower, model ${modele}, serial number ${serie}, linked to the account ${compte}.

Under Article 5 of Regulation (EU) 2023/2854 (Data Act), I ask you to make its data available to the Mongazon360 app, free of charge for me and, where technically feasible, continuously.

- Data: status (mowing, charging, docked, error), battery, mowing times, schedule, cutting height, maintenance alerts. No images, map or location.
- Recipient: ${app}, sole proprietorship (France), SIRET ${EDITEUR.siret}, ${EDITEUR.email}.
- Purpose: to adapt my lawn care advice, nothing else.
- Duration: until I end it.

Please confirm that you have received my request and write to Mongazon360 to set it up.

Kind regards,
${nom}`,
  };
}
