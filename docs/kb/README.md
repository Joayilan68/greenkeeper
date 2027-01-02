# Base de connaissances Mongazon360

`Knowledge_et_cas_test_ENRICHI.xlsx` est la référence agronomique de l'app : toute règle, date, seuil ou
conseil donné aux utilisateurs (plan d'entretien, notifications, Bob, diagnostic photo, parcours, kits,
articles Conseils) doit en venir, et ne jamais la contredire.

- Un besoin non couvert par la base : proposer l'ajout, le faire valider, l'ajouter à la base, puis coder.
- Une base mise à jour : remplacer ce fichier (même nom) et aligner le code dans le même changement.

Onglets les plus utilisés par le code :

| Onglet | Utilisé par |
|---|---|
| Zones x Mois | `src/lib/planEntretien.js` (mois des actions), `src/lib/kitSaison.js`, calendrier du site et calendrier à imprimer (`scripts/calendrierPelouse.mjs`, `scripts/calendrierImprimer.mjs`) |
| Fenêtres Semis par Zone | `api/parcoursEngine.cjs` et `src/lib/planEntretien.js` (via `src/lib/zonesGazon.json`), `api/bobContext.cjs` |
| Tonte Précise, Arrosage Précis | `src/lib/tonteGazon.json` (hauteurs, rythme, températures), `api/bobContext.cjs`, articles Conseils, `src/lib/arrosageSol.json` et `src/lib/heuresAppareils.json` (heures d'arrosage) |
| Gazons Spécifiques | mois des actions et repos par type de gazon : `src/lib/calendrierActions.json` ; tonte : `src/lib/tonteGazon.json` ; eau : `src/lib/lawn.js` ; graines : `src/lib/amazonProducts.js` ; consignes de Bob, de la recommandation du jour et du diagnostic photo : `src/lib/reglesGazon.json` |
| Objectifs Profil, Règles Objectifs | plan d'entretien, recommandations, diagnostic photo |
| Maladies & Nuisibles | `api/notificationEngine.cjs` (risques de maladie), diagnostic photo |
| pH & Amendements | notifications (pH), kits (chaulage), articles |
| Règles Notifications | `api/notificationEngine.cjs` (dont la ligue d'hiver) |
| Badges & Objectifs | `src/lib/useBadges.js`, badge de la ligue d'hiver (`src/lib/ligueHiver.json`) |
| Parcours Semis | `api/parcoursEngine.cjs`, `src/pages/Parcours.jsx` |
| Température Sol & ET0 | `src/lib/zonesGazon.json` (semis 10 °C, pousse 8 °C), `api/parcoursEngine.cjs`, `src/lib/capteurSol.json` (capteurs de sol du jardin), `src/lib/tonteGazon.json` (herbe au repos sous 5 °C) |
| Règles complémentaires | 1re tonte ajustée à la météo du jardin (`api/premiereTonte.cjs`, `src/lib/chaleurNormale.json`), reprise du printemps (`repriseDuPrintemps`, `src/lib/planEntretien.js`), notifications d'hiver, kits, relances, anti-fatigue, diagnostic de suivi (`src/lib/suiviDiagnostic.json`), robot lancé de jour seulement (`src/lib/heuresAppareils.json`), conseil après une action notée (`src/lib/conseilsApresAction.js`) |
| Sujets complémentaires | articles Conseils et Bob : champignons et ronds de sorcière, gazon en plaques, mulching, délais de germination par graminée |
| Pays et zones | zone d'un jardin selon le pays, la province et la position de sa commune, pays non couvert, altitude, liens Amazon : `src/lib/zonesClimat.json` et `src/lib/zoneClimat.mjs` (app et site), `api/parcoursEngine.cjs` (serveur) ; commune : `api/communes.cjs` ; anti-mousse par pays : `pays` de `src/lib/calendrierActions.json` ; à venir : zone « Continental », Irlande, Allemagne et Autriche |

L'onglet « Journal » trace chaque évolution de la base.
