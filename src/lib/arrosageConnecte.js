// src/lib/arrosageConnecte.js
// Arrosage connecté (marques de arrosages.json) : propositions du mode « Proposition », toutes issues du calcul d'arrosage
// du jour (lawn.js calcArrosage : dose, durée, pluie déduite) et du calendrier unique. Lancement manuel seulement le
// matin, dans les heures de la base pour son sol, une zone à la fois ; une zone déjà arrosée n'est plus proposée de la journée.
import ARROSAGE from "./arrosageSol.json";
import { marques as MARQUES } from "./arrosages.json";
import { arroser as MATIN } from "./heuresAppareils.json";
import { heureJardin } from "./heureJardin";
import { nombre, t } from "./langue";

// Heures d'arrosage de la base (onglet « Arrosage Précis ») selon le sol ; sol inconnu : 5 h-8 h
export function heuresArrosage(sol) {
  const [, debut, fin] = ARROSAGE[sol]?.match(/(\d+)h-(\d+)h/) || [null, MATIN.debut, MATIN.fin];
  return { debut: Number(debut), fin: Number(fin) };
}

// eq = état de l'arrosage (api/objets.js) ; arros / arrosSkip = calcArrosage du jour ; gelDemain = gel possible demain matin ;
// horsSaison = hors des mois d'arrosage
export function propositionsArrosage(eq, { arros, arrosSkip, gelDemain, horsSaison, profile, heure = heureJardin(profile) }) {
  if (!eq?.zones?.length || eq.en_cours || eq.vannes_ouvertes?.length) return null; // arrêt proposé par la carte
  const { commandes, pause, arretAuto } = MARQUES[eq.marque];
  const programmes = commandes.includes("suspendre"); // programmes de la marque pilotables par l'app
  const pluie = ["precip", "precip_partial", "pluie_suffit"].includes(arrosSkip?.reason); // pluie du jour, ou gazon rustique
  const solHumide = arrosSkip?.reason === "sol_humide"; // capteur de sol (base, « Température Sol & ET0 »)
  const gel = arrosSkip?.reason === "gel";
  if (horsSaison) return !programmes || eq.suspendu === "veille" ? null
    : { message: t("Hors saison d'arrosage dans ta zone."), boutons: [{ commande: "veille", label: t("💤 Mettre l'arrosage en veille pour l'hiver") }] };
  if (eq.suspendu === "veille" || (eq.suspendu && !eq.pause_fin && !pluie && !solHumide && !gel)) return {
    message: eq.suspendu === "veille" ? t("La saison d'arrosage a repris.") : t("Plus rien ne justifie la pause : les programmes peuvent reprendre."),
    boutons: [{ commande: "reprendre", label: t("▶️ Reprendre les programmes") }],
  };
  if (pluie || solHumide || gel) {
    if (eq.suspendu) return null;
    const raison = solHumide ? t("Sol encore humide ({humidite} % mesurés)", { humidite: nombre(arrosSkip.capteur.humidite) }) : t("La pluie suffit aujourd'hui");
    if (!programmes) return { message: gel ? t("Gel possible : pas d'arrosage aujourd'hui.") : t("{raison} : inutile d'arroser.", { raison }), boutons: [] };
    return {
      message: gel ? t("Gel possible : les programmes ne devraient pas arroser aujourd'hui.") : t("{raison} : inutile que les programmes arrosent.", { raison }),
      boutons: [{ commande: "suspendre", label: pause === "24 h" ? t("⏸️ Suspendre 24 h") : pause === "jour" ? t("⏸️ Suspendre pour aujourd'hui") : t("⏸️ Suspendre les programmes") }],
    };
  }
  if (!arros?.minutes) return null;
  const { debut, fin } = heuresArrosage(profile?.sol);
  // Au-delà d'une heure par zone, la dose est donnée en 2 passages (aussi la règle des sols argileux et compactés)
  const passages = arros.minutes > 60 || ["argileux", "compacte"].includes(profile?.sol) ? 2 : 1;
  const minutes = Math.min(60, Math.ceil(arros.minutes / passages));
  const mm = nombre(arros.mm);
  const dose = passages > 1 ? t("{mm} mm, soit 2 passages de {minutes} min par zone", { mm, minutes }) : t("{mm} mm, soit {minutes} min par zone", { mm, minutes });
  const lances = (z) => eq.lances?.zones?.[z.id] || 0;
  const aArroser = eq.zones.filter(z => lances(z) < passages);
  if (!aArroser.length) return { message: t("Arrosage du jour fait sur toutes tes zones : note-le dans « Journaliser » pour que l'app en tienne compte."), boutons: [] };
  if (heure >= fin && gelDemain) return { message: t("Gel possible demain matin : attends un matin plus doux pour arroser."), boutons: [] };
  if (heure < debut || heure >= fin) return {
    message: programmes ? t("Arrosage conseillé demain matin entre {debut} h et {fin} h : {dose}. Ton programmateur peut s'en charger, ou valide-le ici à ce moment-là.", { debut, fin, dose })
      : t("Arrosage conseillé demain matin entre {debut} h et {fin} h : {dose}. Valide-le ici à ce moment-là.", { debut, fin, dose }),
    boutons: [],
  };
  return {
    message: [
      ARROSAGE[profile?.sol] ? t("Besoin du jour : {dose} (repère pour ton sol : {repere}).", { dose, repere: t(ARROSAGE[profile.sol].split(",")[0]) }) : t("Besoin du jour : {dose}.", { dose }),
      passages > 1 ? t("Lance une zone à la fois, puis relance-la une 2e fois avant {fin} h.", { fin }) : t("Lance une zone à la fois."),
      arretAuto && t("Cette vanne s'ouvre sans durée : l'app programme son arrêt avant d'ouvrir l'eau et te prévient si elle ne confirme pas sa fermeture."),
    ].filter(Boolean).join(" "),
    boutons: aArroser.map(z => ({ commande: "arroser", zone: z.id, minutes,
      label: lances(z) ? t("▶️ {zone} : {minutes} min (2e passage)", { zone: z.nom, minutes }) : t("▶️ {zone} : {minutes} min", { zone: z.nom, minutes }) })),
  };
}
