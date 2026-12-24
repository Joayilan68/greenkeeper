// src/lib/recommandationBob.js
// Demande de la recommandation du jour (src/components/RecommandationBob.jsx), envoyée à Bob avec les règles communes et la
// langue de la réponse (api/ai-recommendations.js). Écrite en français, comme la base de connaissances dont ses règles sont
// tirées ; les noms des actions et les raisons de blocage sont ceux que l'app affiche, dans sa langue.
import { MONTHLY_PLAN } from "./lawn";
import { permisDansLePays, typesGazon, ZONE_LABELS } from "./planEntretien";
import { t } from "./langue";

export function demandeDuJour({ profile, weather, month, zone, score, arrosRaw, recommended, actionStatuses }) {
  const p = profile || {}, types = typesGazon(p), gazon = (type) => types.includes(type);
  const regles = [
    gazon("bermuda") && [11, 12, 1, 2].includes(month) && "BERMUDA EN DORMANCE (nov-fév) : gazon brun normal. Aucune intervention. Ne pas tondre, ne pas engraisser, ne pas arroser.",
    gazon("bermuda") && month === 3 && "BERMUDA : encore brun en mars, c'est normal (reprise mars-avril). Pas de tonte sous 12°C.",
    gazon("ombre") && "GAZON OMBRE : jamais <5cm. Pas de scarification. Tonte tous les 10-14j.",
    permisDansLePays("antimousse", p) ? gazon("ombre") && "MOUSSE : fréquente à l'ombre, anti-mousse au printemps et en septembre."
      : "MOUSSE : aucun produit anti-mousse ; scarifier (sauf gazon d'ombre), aérer, laisser entrer la lumière.",
    gazon("rustique") && "GAZON RUSTIQUE : tonte haute, tous les 14-21j, jamais ras. Pas de désherbant (trèfle protégé). Engrais minimal, organique uniquement, 2x/an au plus. La pluie suffit, sauf canicule.",
    gazon("sport") && "GAZON SPORT : jamais <2.5cm. Engrais azoté fréquent. Arrosage intensif 25-30mm/sem. Très sensible Helminthosporiose par chaleur.",
    p.objectif === "naturel" && "OBJECTIF NATUREL : pas d'engrais NPK chimique (→ bio : farine de corne, guano, compost). Pas de désherbant chimique (→ manuel). Pas de fongicide chimique (→ soufre, bicarbonate).",
    p.sol === "argileux" && "SOL ARGILEUX : arrosage fractionné 2 passages (8-12mm total). Aération prioritaire. Risque compaction élevé.",
    p.sol === "sableux" && "SOL SABLEUX : arrosage 15-20mm tous les 2-3j. Dessèchement rapide. Attention canicule.",
    p.sol === "calcaire" && "SOL CALCAIRE : pas d'engrais acides. Engrais chélatés uniquement. Risque chlorose (carence fer).",
  ].filter(Boolean);
  const arrosage = !arrosRaw ? null
    : !arrosRaw.skip ? `Arrosage calculé: ${arrosRaw.mm}mm/session ${arrosRaw.minutes}min ${arrosRaw.freq}x/sem.`
    : arrosRaw.reason === "recency" ? `Arrosage non nécessaire aujourd'hui (arrosage récent — prochain dans ${arrosRaw.joursRestants ?? 1}j).`
    : ["precip", "precip_partial"].includes(arrosRaw.reason) ? "Pas d'arrosage aujourd'hui — précipitations suffisantes." : null;
  const actions = recommended.map(({ action }) => t(action.label));
  const bloquees = actionStatuses.filter(({ status }) => status === "blocked" || status === "too_soon")
    .map((a) => `${t(a.action.label)} (${a.blockedReason || `dans ${a.daysLeft}j`})`);

  return [
    "Tu es un expert agronome gazon pour Mongazon360.",
    `Profil: type=${types.join("+") || "?"} sol=${p.sol || "?"} expo=${p.exposition || "?"} surface=${p.surface || "?"}m² score=${score}/100 zone=${ZONE_LABELS[zone] || zone} objectif=${p.objectif || "?"}`,
    regles.length > 0 && `RÈGLES KB OBLIGATOIRES: ${regles.join(" | ")}`,
    `Date: ${new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })} — ${MONTHLY_PLAN[month].label}.`,
    weather ? `Météo: ${weather.temp_max}°C/${weather.temp_min}°C ${weather.precip}mm pluie humidité ${weather.humidity}% vent ${weather.wind}km/h.`
      : "Pas de météo locale — conseille selon le profil.",
    arrosage,
    actions.length > 0 ? `ACTIONS DU JOUR: ${actions.join(", ")}. Enrichis ces actions uniquement (timing, dosage, technique). Ne propose pas d'autres actions.`
      : "Aucune action prioritaire. Donne 2-3 conseils de vigilance adaptés au profil.",
    bloquees.length > 0 && `BLOQUÉES - NE PAS RECOMMANDER: ${bloquees.join(", ")}.`,
    "4-5 points max, emojis, adapté au profil exact.",
  ].filter(Boolean).join(" ");
}
