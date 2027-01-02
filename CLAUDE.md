# Mongazon360 — règles de travail

## Environnements
- **PROD** = branche `main` (mongazon360.fr) · Supabase `kfagoxmwvxogciilbmze`
- **STA** = branche `Staging` (alias Vercel « Branch link Staging ») · Supabase `gwtsfjzzcivdymidlxwp` (Beta)
- **STA doit être identique à la PROD.** Seule exception : un développement en cours de test sur STA,
  qui peut alors être en avance sur la PROD jusqu'à sa validation et son passage en prod.
- Prêt sur STA mais pas encore ouvert en production (STA, 24/12/2026) : une seule liste, `src/lib/enAttente.json` (équipements en
  attente d'un accord ou des testeurs), et `src/lib/langues.json` pour les langues. Règle `ouvert(quoi,
  marque)` : `src/lib/ouverture.js` (app, textes légaux compris) et `api/ouverture.cjs` (serveur, consignes de Bob, articles du
  site). En production, ce qui est listé est caché, refusé par le serveur et absent des textes. Une mise en prod donne donc à
  `main` le contenu exact de `Staging`, sans rien reporter à la main ; ouvrir une fonction = la retirer de la liste, avec le go de
  Jordan. Toute nouvelle fonction pas encore validée pour la prod y entre dès sa construction.
- Après chaque passage en prod, vérifier l'alignement : `git diff --quiet origin/main origin/Staging`.
- **Mise en prod groupée de décembre (décision du 05/10/2026)** : du 5/10 au 14/12/2026, les évolutions sont restées sur
  STA, testées, et sont parties ensemble en prod le 14/12/2026 (go de Jordan du 12/12) ; exceptions passées avant : la
  refonte de l'app et les nouveaux prix (1/11/2026), la ligue d'hiver, les correctifs. Recette de cette mise en prod :
  `docs/recette/Recette_prod_decembre_2026.xlsx`. Depuis, une évolution est testée sur STA, puis part en prod avec le go
  de Jordan ; un correctif urgent de PROD se fait sur `main`, puis `main` est fusionné dans `Staging`.
  Exception permanente (décision du 10/10/2026) : les articles Conseils (`content/conseils/*.md` : titres, descriptions,
  contenu) partent en prod dès qu'ils sont prêts, sans toucher à l'app, pour le référencement de saison ; `main` est
  ensuite fusionné dans `Staging`. Accord permanent de Jordan (10/10/2026) : pas de nouvelle confirmation pour ces
  publications, mais Jordan est informé à chaque fois du contenu des articles publiés.
- Toute modification de schéma Supabase s'applique aux **deux** projets. Depuis le 30/10/2026, une nouvelle table du schéma
  `public` n'est plus ouverte automatiquement à l'API : la migration qui la crée retire les droits de `anon` et `authenticated`
  (`revoke all on public.<table> from anon, authenticated;` : le 20/12/2026, une table créée par une migration les recevait
  encore) et donne ses droits explicitement
  (`grant select, insert, update, delete on public.<table> to service_role;` pour une table serveur uniquement ; `anon` et
  `authenticated` seulement si l'app y accède directement, avec des politiques RLS). Les tables existantes gardent leurs droits.
- **Google Play** : l'app Android est une TWA (`fr.mongazon360.app`) qui charge mongazon360.fr en direct
  (service worker sans cache, `index.html` en no-store) → tout déploiement de `main` met à jour l'app
  Play Store au prochain lancement. Un nouvel `.aab` n'est nécessaire que si le paquet Android change
  (nom/icône du lanceur, `assetlinks.json`, version `targetSdk` exigée par Google, widget).
  Widget « Ma pelouse » sur l'écran d'accueil (décision de Jordan du 19/12/2026 : score santé, action du jour, alerte gel ou
  pluie, compte à rebours de la 1re tonte en hiver) : après le lancement de février, une fois mesuré le nombre de comptes qui
  utilisent l'app Android (avec la mesure par langue et par pays) ; code Android dans un nouveau paquet, lien sûr entre le
  widget et le compte, politique de confidentialité mise à jour ; impossible sur iPhone sans une app de l'App Store.
  Paiement de Premium dans l'app Android (Google Play) : en attente tant que les téléchargements ne décollent pas (décision de
  Jordan du 23/12/2026) ; nombre affiché sur la fiche publique lu dans le point du lundi (10+ le 23/12), Jordan prévenu à 100+.

## Plan de janvier à juin 2027
- 16 réponses de Jordan du 26/12/2026 ; plan : https://claude.ai/artifact/VRcZKFJ7CRMxEr6fyERkH9 (dates, qui fait quoi, budget, objectifs), à tenir à
  jour après chaque décision. Ces règles passent avant le texte des tâches programmées.
- Cap initial gardé : pas de gel (altitude, rapport mensuel de Bob, Homey et widget à leur date), 4 publications par semaine, inscription
  et hébergement inchangés, Premium vendu en allemand et en anglais dès l'ouverture (mi-mars), tous les revenus testés ensemble. Rien
  d'ajouté sur l'iPhone ni sous le diagnostic. La presse d'abord : 59 rédactions en 4 vagues, du 5/01 au 26/02 (les 22
  dernières le 26/12 : Belgique, Luxembourg, Alsace, Corse, maison, seniors, numérique).
- Une seule promesse partout : « Le bon geste, au bon moment, pour ta pelouse » (« votre pelouse » dans les textes en « vous ») ; le
  slogan déposé et le sous-titre « Votre expert gazon » restent.
- Cible de la communication (publications, vidéos, articles, emails, presse ; pas l'app) à partir du 15/01/2027 : ceux qui sèment ou
  regarnissent, pour 2 publications sur 4 au moins ; bilan le 30/04. Articles : calendrier du journal (26/12/2026).
- Pub : 50 € par mois au plus jusqu'à fin juin, une seule à la fois, 5 € par jour pendant 10 jours : campagne « soldes robots » en
  janvier (réponse de Jordan du 30/12/2026, à la place d'un influenceur payant), paysagistes (8/02), « Trouver un pro » autour de la
  zone pilote (8/03), semis (12/04), puis la meilleure ; jusqu'à 250 € le mois suivant si elle amène des abonnés. Les autres pubs
  attendent. Jordan donne 15 h par semaine en février et mars.
- Objectifs du 30/06/2027, à la place de ceux du 15/02 et du 1/03, comparés chaque lundi (alerte entre parenthèses) : 300 visites par semaine
  de mars à juin (150) ; 12 % des lectures mènent à l'app ou à un email laissé (6 %) ; 150 nouveaux comptes de mars à juin (75) ; 35 % de
  comptes revenus après une semaine (20 %) ; 40 comptes actifs par semaine (20) ; 5 abonnés Premium (2) ; 30 demandes « Trouver un
  pro » (10) ; 10 équipements connectés (3).

## Échanges avec Jordan
- Demande de Jordan du 12/12/2026 : toujours dire précisément ce qui est attendu de lui (quoi faire, où, ce qu'il doit voir,
  quoi répondre, si possible avec un modèle de réponse à compléter) et donner le lien complet de chaque page à vérifier
  (prod : `https://mongazon360.fr/…` ; STA : lien de branche Vercel « Staging » du projet, retrouvé avec les déploiements
  GitHub de la branche, jamais écrit dans le dépôt public : il est sur sa page d'actions).
- Marche à suivre complète (demande de Jordan du 23/12/2026, après une procédure Awin à laquelle il manquait des étapes) :
  avant d'écrire une procédure, lire l'aide officielle du service et relever les libellés exacts ; donner tous les clics dans
  l'ordre, une étape par ligne, l'appareil (téléphone ou ordinateur), ce qui doit s'afficher à chaque étape, quoi faire si ça
  bloque (avec le contact et le texte à envoyer), et dire si ça presse. Ce qui n'est pas vérifié est dit. Même forme sur sa
  page d'actions : étapes « 1. », lignes « Si ça bloque : » et « Réponse : » (mises en forme par la page, liens cliquables).
- Liste de Jordan réduite à l'indispensable (demande du 23/12/2026 : « Stop le travail inutile que tu me fais faire ») : ne
  lui demander que ce que Claude ne peut ni faire ni vérifier lui-même, et seulement si quelque chose se bloque ou se perd
  sans cela ; dire pourquoi en une phrase. Pas de réglage de confort, de contrôle de routine ni de chiffre qui ne mène à
  aucune décision. Décisions groupées, chacune avec un conseil, pour une seule réponse.

## Propreté du code
- Code et fichiers les plus propres possible, en PROD comme en STA : pas de code mort, de fichiers
  orphelins ni de commentaires périmés.
- Avant toute suppression, vérifier qu'il n'existe aucune dépendance (imports, routes, appels d'API,
  vercel.json, robots.txt ; en base : clés étrangères, vues, fonctions, triggers, cron).
- Un nom utilisé mais défini nulle part arrête le build (`scripts/noms-definis.mjs`, 25/12/2026 : une constante oubliée en déplaçant
  du code faisait planter la fenêtre de Bob sur la STA, sans gêner la construction). Après avoir déplacé du code d'un composant,
  rouvrir l'écran dans un navigateur avant d'envoyer.

## Données des utilisateurs
- Décision de Jordan du 10/11/2026 : aucune donnée d'un utilisateur ne doit être perdue ; tout est listé et tracé. Aucun
  historique tronqué ni écrasé (GreenPoints, notifications, actions, ligue…) ; seules les durées de conservation de la
  politique de confidentialité s'appliquent (purges prévues et documentées). Correctif du 10/11 : historiques des
  GreenPoints (coupés à 200 lignes) et des notifications (14 jours) gardés en entier.
- GreenPoints enregistrés un par un dans la base (go de Jordan du 10/11/2026, testé sur STA, en prod le 10/11) : plus
  aucun appareil n'écrase l'historique d'un autre. Chaque gain passe par la fonction `gagner_greenpoints` (règles :
  `greenpoints_regles()`, seule source ; plafond par période de Paris, délai, pause d'hiver de novembre à janvier, défi et
  quiz de la ligue réellement faits), qui l'écrit dans le journal `greenpoints_events` (serveur uniquement, une ligne par
  gain, jamais modifiée) et dans la ligne `greenpoints` du compte (total, historique), en lecture seule pour l'app
  (`src/lib/useGreenPoints.js`). Points restés dans le navigateur repris une fois et vérifiés (`reprendre_greenpoints`),
  jamais ceux d'un autre compte (l'ancienne version copiait les points du navigateur dans chaque compte connecté sur le même
  appareil : copies du passé gardées, rien supprimé) ; historiques coupés à 200 lignes : points manquants gardés en un
  solde « Points plus anciens ». Toute règle changée = migration sur les deux projets. Journal compris dans l'export
  et la suppression des données (`api/rgpd-data.js`).
- Copie de sauvegarde (go de Jordan et prod le 26/12/2026) : chaque nuit, toute la base de production, chiffrée puis déposée chez
  Cloudinary en fichier privé, relue et contrôlée aussitôt, gardée 30 jours (politique de confidentialité, 5.3) ; une nouvelle table y
  entre toute seule. `api/sauvegarde.cjs`, tâche pg_cron `mongazon360-sauvegarde` (PROD seulement ; à 2 h 40 UTC, puis à 4 h 40 si la
  première a échoué), contrôle par la tâche du matin, état dans Pilotage → Services. Remettre des lignes ou refaire la base :
  `docs/sauvegarde.md` ; avant une migration importante, en commander une. Clé tirée de `EQUIPEMENTS_SECRET` : la changer rend les
  copies illisibles.
- Suppression d'un compte : seulement depuis Paramètres → « Supprimer définitivement mon compte » (`api/rgpd-data.js` :
  abonnement Premium arrêté ; photos, base, compte Clerk). Section « Supprimer le compte » du profil Clerk masquée (`APPARENCE_CLERK`,
  `src/main.jsx`, go de Jordan du 22/11/2026) : elle effaçait le compte sans ses données. Un compte supprimé dans le tableau de bord de
  Clerk garde ses données dans la base : les effacer ensuite (toutes les tables qui portent son identifiant).

## Textes légaux
- Décision de Jordan du 10/11/2026 : plus de relecture par un avocat ; les textes (`src/pages/Legal.jsx` : mentions légales,
  confidentialité, CGU, CGV, cookies) sont tenus à jour par nous et ne disent que ce que l'app fait vraiment. Une correction
  part en prod avec le go de Jordan.
- Anglais et allemand (25/12/2026) : le français est la version de référence (CGU, article 18) ; traductions dans
  `src/lib/traductions/legal/<code>.json`, à corriger dans le même changement que le texte français. Pages chargées à la demande avec
  leur traduction (`texteLegal`, `src/App.jsx`), liées dans la langue par les pages du site et les emails d'abonnement (`?langue=`).
- Date de chaque texte : `src/lib/textesLegaux.json`, à changer avec le texte. La date des CGV est la version notée avec
  chaque abonnement : le serveur refuse le paiement sans les deux cases de « Choisir son niveau » (CGV acceptées ; démarrage
  immédiat demandé, article L. 221-25) et garde leur date dans les métadonnées Stripe de l'abonnement
  (`cgv_acceptees_le`, `cgv_version`, `demarrage_immediat_le` : `api/create-checkout.js`).
- Règles de chaque pays (décision de Jordan du 25/12/2026) : c'est à nous de nous adapter aux règles des pays où l'app est
  proposée, jamais l'inverse, et d'être le plus propre possible envers les utilisateurs ; Jordan est tenu informé ; un point trop
  lourd ou trop complexe pour nous : on choisit de ne pas le faire.
- Résiliation et rétractation sans connexion (en prod depuis le 29/12/2026 ; obligatoires en France, articles L. 215-1-1 et L. 221-21, et en
  Allemagne, § 312k et § 356a du BGB) : pages `/resilier` et `/renoncer` (`src/pages/Contrat.jsx`, 3 langues), liées en bas des pages du
  site, de l'accueil, de la connexion et de « Choisir son niveau » (`LiensContrat.jsx`), et dans Paramètres. Libellés demandés par la
  loi, à ne pas changer : « Résilier mon contrat » puis « Confirmer la résiliation » (« Verträge hier kündigen » puis « jetzt
  kündigen », sans étape entre les deux en allemand) ; « Renoncer au contrat ici » puis « Confirmer la rétractation » (« Vertrag
  widerrufen », « Widerruf bestätigen »). `POST /api/send?type=contrat` (`api/contratPremium.cjs`) : contrat du compte connecté, sinon
  cherché par l'email (Clerk, puis Stripe) ; sans connexion, l'écran ne dit jamais si un compte existe. Accusé de réception par email
  dans la langue de la page, copie à contact@ gardée 5 ans comme preuve (politique de confidentialité, 5.3). Fin de la période payée,
  ou de celle où tombe la date demandée. Motif légitime : « 📩 Demande à traiter » (email, Pilotage → Bugs : `signalerDemande`),
  avec la marche à suivre ; recherche du contrat en panne : erreur signalée ; dans les deux cas, réponse promise sous
  2 jours ouvrés. 30 déclarations sans connexion par heure au plus (`rate_limits`), alerte au-delà. Dans les 14 jours, le remboursement
  complet est proposé là où l'on résilie : écran, choix du motif et email (essai de Jordan du 29/12/2026, en prod le jour même).
  Portail de Stripe (Paramètres, `portail` du même fichier) : ouvert sur l'abonnement du compte connecté, même si son adresse a changé.
- 14 jours pour changer d'avis (réponse de Jordan du 25/12/2026 ; en prod depuis le 29/12/2026) : Premium est un service numérique (arrêt C-234/25 de la Cour
  de justice de l'UE, 9/07/2026), le démarrage immédiat ne fait donc plus perdre le droit de rétractation. Carte de Paramètres
  (`src/components/RenoncerContrat.jsx`) : dernier jour et lien vers `/renoncer`. Rétractation reçue à temps : accusé de réception par
  email, abonnement arrêté, remboursement complet (avoir Stripe), retour au compte gratuit ; une étape en échec n'arrête pas les
  autres, elle est signalée dans Pilotage → Bugs et se finit à la main ; reçue trop tard : un email le dit et propose la résiliation.
  Dernier jour : `src/lib/retractation.mjs` (14 jours après
  celui du paiement, reporté s'il tombe un samedi, un dimanche ou un jour férié d'un des pays couverts), noté dans le compte à
  l'abonnement (`publicMetadata.contrat`), affiché par l'app et par l'email de confirmation.
- Annuel hors de France (réponse de Jordan du 25/12/2026 ; en prod depuis le 29/12/2026) : jardin ou adresse de paiement dans un autre pays : l'abonnement
  annuel ne se renouvelle pas (reconduction d'un an interdite en Allemagne, § 309 n° 9 du BGB ; rappel obligatoire en Belgique à
  partir du 1/05/2027). Fin programmée dès le paiement, reprogrammée si le client la retire dans le portail Stripe ; au bout de
  l'année, un email propose de le reprendre (`api/contratPremium.cjs`). Mensuel et France : inchangés.
- Identité de l'éditeur (nom, forme, SIRET, adresse, email, téléphone) : source unique `src/lib/editeur.json` (textes légaux,
  email de confirmation). Réponses de Jordan du 16/11/2026 : téléphone ajouté, numéro d'immatriculation laissé tel quel,
  adhésion au médiateur CM2C signée. Téléphone corrigé le 8/12/2026 (go de Jordan), toujours écrit avec l'indicatif +33,
  ici comme dans les documents envoyés (présentations, emails).
- Résiliation sans préavis (décision de Jordan du 16/11/2026 : le portail Stripe ne sait pas appliquer un préavis) : mensuel
  sans engagement, annuel d'un an ; effet à la fin de la période payée (réglage « Annulations » du portail Stripe). Rappel
  par email avant chaque renouvellement annuel (article L. 215-1, CGV 5 c) : à construire avant le 1/08/2027 (premiers
  renouvellements annuels en novembre 2027).
- Email de confirmation d'abonnement (décision de Jordan du 16/11/2026, article L. 221-13) : `api/confirmationAbonnement.cjs`,
  envoyé par le webhook Stripe après le paiement (récapitulatif, résiliation, 14 jours pour changer d'avis et modèle
  de formulaire, version des CGV, identité de l'éditeur) ; un échec est signalé dans Pilotage → Bugs, à envoyer à la main.
  Même module, email de confirmation de la résiliation (article L. 215-1-1) : date de la demande, date de fin et effets ;
  envoyé quand le client programme la fin de son abonnement (portail Stripe réglé par Jordan le 16/11/2026 : annulation à
  la fin de la période de facturation), ou quand l'abonnement est arrêté tout de suite, à sa demande ou avec son compte. Même
  module aussi : accusés de réception des pages `/resilier` et `/renoncer`, fin d'un annuel hors de France.
- Meta Pixel et bandeau cookies retirés (décision de Jordan du 16/11/2026, en prod depuis le 22/11/2026) : le script était bloqué par la
  politique de sécurité du site depuis le 26/09. À remettre, réparé (`Content-Security-Policy` de `vercel.json` :
  connect.facebook.net et www.facebook.com), quand une publicité Meta mènera vers l'app
  (remise en place de janvier 2027 annulée : décision de Jordan du 23/12/2026) ; dernier état : commit `b3754e8`.
  La colonne `user_consents.cookies` garde les choix passés.
- Registre des traitements (article 30 du RGPD) : fichier Excel de l'avocate, tenu hors du dépôt (données internes) ; V8 du
  20/12/2026 envoyée à Jordan (avis sur l'application ; faite à partir de la V7 du 19/12, jamais téléchargée par Jordan) ;
  onglets « Registre RT » et « Suivi des modifications », ajouts notés « [MàJ JJ/MM/AAAA] » ; pas de copie gardée dans le
  dépôt : demander la dernière version à Jordan pour la suivante.
  À mettre à jour, avec la politique de confidentialité, à chaque nouveau traitement, sous-traitant, donnée ou durée.
- Durées ajoutées le 16/11/2026 (décision de Jordan, alignées sur les règles existantes ; en prod depuis le 22/11/2026, tâche créée sur les deux projets) : diagnostic d'essai
  sans compte (photo, résultat, identifiant de l'appareil) 90 jours comme les photos, adresse IP de l'anti-abus 48 h (la
  règle ne compte que le jour même), compteurs d'utilisation (`rate_limits`) 1 an comme les journaux techniques et supprimés
  avec le compte (`api/rgpd-data.js`) ; suppression chaque nuit par la tâche pg_cron `mongazon360-retention-anti-abus`.
  Claude (Anthropic) est déclaré dans la politique de confidentialité (6.1 et 7) : offre Pro de Jordan, entraînement
  désactivé le 16/11/2026 ; lectures en base limitées au nécessaire, jamais d'email ni de nom copiés.

## Monitoring des erreurs
- Toute erreur est stockée dans `error_events` (serveur uniquement) et alertée par email via `api/alerting.cjs`
  (dédoublonnage 6 h, 20 emails/h max) ; consultation : Pilotage → Bugs.
- Côté serveur : dans chaque `catch` critique d'une fonction `api/`, appeler `reportServerError(kind, err, details)`
  plutôt qu'un simple `console.error`.
- Côté app : erreurs globales et plantages d'écran remontés automatiquement (`usePilotage.js`, `src/components/ErrorBoundary.jsx`).
  Un plantage de la fenêtre de Bob retire son bouton rond sans toucher au reste de l'app (`repli`, `Layout.jsx`) ; l'écran de
  secours propose « Réessayer » (en prod depuis le 25/12/2026).
- Emails : toujours envoyés par `envoyerEmail` (`api/resend.cjs`), qui lève une erreur avec la raison donnée par Resend quand
  un envoi est refusé ; elle est signalée (`reportServerError`), et un email n'est noté « envoyé » qu'une fois accepté
  (en prod depuis le 23/12/2026). Tout point d'entrée de `api/` vérifie qui l'appelle (jeton Clerk, admin, secret d'une tâche) ; un
  formulaire public a ses anti-robots et son plafond (demandes d'email d'un visiteur : 500 en attente, section « Email du vendredi »).
- Décision de Jordan du 3/12/2026 : aucune alerte filtrée en plus, même une erreur probablement fausse (robot à l'identité
  falsifiée, par exemple) : Jordan veut tout voir, et être consulté ou informé à chaque fois.
- Diagnostic automatique (go de Jordan du 13/12/2026, en prod depuis le 14/12/2026) : une alerte de l'app venue d'un navigateur
  piloté par un programme (`navigator.webdriver`), à l'identité impossible (système annoncé différent de la plateforme de
  l'appareil, Chrome sur Mac sans « Mac OS X 10_15_7 », HeadlessChrome) ou d'un Chrome d'ordinateur de plus de 6 mois (131 le
  12/11/2024, puis environ une version par mois) porte « 🤖 Robot très probable » et sa raison, dans l'objet et en tête de
  l'email et dans Pilotage → Bugs (`diagnosticRobot`, `api/alerting.cjs` ; plateforme envoyée par `usePilotage.js`). Rien
  n'est filtré. Les alertes de la STA portent « [STA] » dans l'objet.
- Open-Meteo ne répond pas (en prod depuis le 27/12/2026) : l'app, les notifications et Bob se servent de la dernière météo reçue pour ce lieu
  (`weather_cache`, moins de 2 jours, ramenée à aujourd'hui ; date de la 1re tonte : moins de 7 jours) ; l'app l'écrit
  (`src/components/MeteoGardee.jsx`) et la panne est signalée (`api/weather.js`).
- Module de connexion (Clerk) pas chargé au bout de 10 s (connexion lente, bloqueur de publicités, panne) : message de
  secours avec « Réessayer » et un lien vers les Conseils au lieu de la roue seule (`LoadingScreen`, `src/App.jsx` ; go de
  Jordan du 3/12/2026, en prod depuis le 14/12/2026), compté dans `funnel_events` (étape `chargement_lent`).
  Accueil, lecture des conseils (`/lire`), diagnostic d'essai et textes légaux s'affichent sans attendre Clerk
  (`PAGES_VISITEUR`, composants `Visiteur` et `Connecte` de `src/App.jsx`), sauf sur un appareil où un compte est connecté
  (marque `mg360_connecte` posée par l'app, ou cookie `__client_uat` de Clerk), qui garde l'écran de chargement : jamais
  d'accueil visiteur montré à un connecté (go de Jordan du 13/12/2026, en prod depuis le 14/12/2026).
- Connexion et inscription (go de Jordan du 14/12/2026, en prod depuis le 14/12/2026) : formulaires de Clerk en français, textes
  principaux au « tu » (`src/lib/traductionsClerk.js`, paquet `@clerk/localizations`) ; champ « Nom » retiré de l'inscription
  (facultatif dans Clerk) et fenêtre de bienvenue au « tu » (go de Jordan du 23/12/2026, en prod le jour même) ; les pages réservées aux comptes renvoient
  vers nos pages `/login` et `/signup`, jamais vers celles hébergées par Clerk (accounts.mongazon360.fr, en anglais :
  `signInUrl` et `signUpUrl` de `src/main.jsx`). Avec les langues étrangères, formulaires dans la langue du pays de
  l'utilisateur (demande de Jordan du 14/12/2026).
- Page de création de compte courte (en prod depuis le 29/12/2026, go de Jordan du jour ; déroulé et champs inchangés, sa décision du
  26/12) : le bouton Google, l'email, le mot de passe et « Continuer » se voient sans défiler, au-dessus
  de la barre du bas, et une phrase rappelle ce que la personne venait chercher (`inscription` de chaque thème d'`argumentsApp.json`,
  d'après l'encart du lien, ou l'analyse à débloquer après le diagnostic d'essai). Titre et espaces de Clerk changés à sa première étape
  seulement (`COURTE`, `src/pages/Login.jsx` ; classe `cl-signUp-start`). Bouton d'un email : même rappel (`encart=<thème>-email`), et le
  plan de printemps sans compte pour les deux emails sur la date de la première tonte.

## Base de connaissances (agronomie)
- Référence unique : `docs/kb/Knowledge_et_cas_test_ENRICHI.xlsx` (voir `docs/kb/README.md`). Toute règle, date, seuil
  ou conseil donné aux utilisateurs (app, notifications, Bob, diagnostic, articles) en vient et ne la contredit jamais.
- Zone d'un jardin d'après sa position et son pays : règle unique `src/lib/zonesClimat.json` (onglets « Legende » et « Pays et
  zones »), lue par l'app et le site (`src/lib/zoneClimat.mjs`) et par le serveur (`api/parcoursEngine.cjs`). Toute la
  Champagne-Ardenne est en Nord-Est (décision de Jordan du 23/12/2026, en prod depuis le 24/12/2026 ; Reims, Troyes et Charleville
  étaient dans le Centre).
- 1re tonte (demande de Jordan du 23/12/2026 : le zonage est la base du calcul, jamais une date figée ; base, « Règles
  complémentaires » n° 22 ; en prod depuis le 24/12/2026) : la date de la zone (`src/lib/zonesGazon.json`) est celle d'une année
  normale. Du 1er février au 30 avril, `api/premiereTonte.cjs` l'avance ou la recule selon la chaleur reçue au jardin depuis le
  1er février, comparée à celle d'une année normale dans sa zone (`src/lib/chaleurNormale.json`, 35 stations de Météo-France,
  1997-2026) ; jardin = la commune du profil. Calculée une fois par jour et par lieu et servie avec la météo
  (`daily.premiere_tonte`) : la même date pour l'app, les notifications, Bob et l'accueil visiteur. La première tonte notée par
  l'utilisateur la remplace (son herbe a repris) : bouton « J'ai déjà tondu » d'Aujourd'hui. Tout ce qui en dépend (révision,
  scarification et verticut 2 semaines après, regarnissage dans la fenêtre de semis) : une seule règle, `repriseDuPrintemps`
  (`src/lib/planEntretien.js`). Sol mesuré sous 5 °C : pas de tonte. Calendrier du site et plan annuel : date d'une année normale,
  en le disant. Zone Continental (Est de l'Allemagne, Bavière, Autriche) : courbe de chaleur normale tirée de 31 stations du
  Deutscher Wetterdienst et de GeoSphere Austria, 1997-2026 (25/12/2026). Zone Allemagne du Nord (`nord_allemagne`, réponse de Jordan
  du 25/12/2026 ; fermée en production avec l'Allemagne) : vers le 5 avril une année normale, ajusté par la météo de l'année comme ailleurs (7 stations). Une nouvelle
  zone doit avoir sa courbe.
- Engrais de démarrage (réponse de Jordan du 25/12/2026 : mars « comme conseil général », « à adapter selon la météo réelle de
  l'année en cours » ; base, « Règles complémentaires » n° 23 ; en prod depuis le 27/12/2026) : mars une année normale, février et mars dans le Sud et le
  Sud-Ouest ; la période s'ouvre plus tôt ou se ferme plus tard, du même nombre de jours que la 1re tonte, 15 au plus
  (`suitLaSaison` de `calendrierActions.json`), jamais avant le 1er février. Règle commune à l'app, aux notifications, à Bob, au plan
  de printemps et au score (`periodeStarter`, `planEntretien.js` et `api/notificationEngine.cjs`).
- Gel possible (base, « Règles Notifications », règle du gel ; appliquée aussi à l'arrosage, en prod depuis le 27/12/2026) : minimum du jour sous 4 °C
  (`_gelPossible` de `calendrierActions.json`), ni engrais, ni semis, ni arrosage conseillés par l'app, les notifications (le soir, le
  minimum de demain), l'arrosage connecté et Bob. Un semis en cours s'arrose quand même chaque jour ; l'engrais d'hiver n'attend pas.
- Type de gazon (en prod depuis le 25/12/2026) : chaque type du profil suit ses règles de la base (onglets « Gazons Spécifiques » et « Tonte
  Précise » ; « Sec » = rustique, « Gazon chaud » = bermuda, « Je ne sais pas » = universel : `alias` de `tonteGazon.json`), les
  mêmes pour l'app, les notifications, Bob, le diagnostic et le score. Mois des actions et repos : `calendrierActions.json`
  (`gazons`, `_repos`, `pluieSuffit`) ; rythme, hauteurs et températures de tonte : `tonteGazon.json` ; dose d'eau : `LAWN_COEFF`
  (`src/lib/lawn.js`) ; graines : `gazons` de la catégorie `regarnissage` (`amazonProducts.js`) ; consignes données aux modèles :
  `src/lib/reglesGazon.json`. Gazon sec et objectif naturel : engrais organiques seulement, conseillés et notés comme les autres ;
  gazon sec : 2 par an, un au printemps et un en automne (réponse de Jordan du 25/12/2026 ; en prod depuis le 27/12/2026).
- Besoin non couvert : proposer l'ajout, le faire valider, l'ajouter à la base, puis coder. Base mise à jour :
  remplacer le fichier et aligner le code dans le même changement.

## Langues
- Plan (décisions de Jordan des 7/11 et 12/12/2026 ; doc « Mongazon360 en néerlandais, allemand et anglais : plan ») : l'app en
  anglais et en allemand au plus vite, Belgique et Luxembourg en février 2027 (avancés à janvier : décision du 1/01/2027), puis Allemagne, Autriche, Irlande et
  Suisse en mars si prêts ; néerlandais ensuite. Ton informel (« you », « du ») ; pas de relecture payante ; Mongazon360
  partout, avec un sous-titre dans chaque langue (« Votre expert gazon », « Your lawn expert », « Dein Rasenexperte » :
  validés par Jordan le 16/12/2026) ; pages publiques étrangères sur mongazon360.com/en et /de. Travaux sur STA
  depuis le 16/12/2026 ; rien de visible en prod avant le go de Jordan. Recette : `docs/recette/Recette_langues.xlsx`.
- Textes : le texte français du code sert de clé (`src/lib/langue.js` : `t`, `tn` pour un pluriel, `<T>` pour un texte avec
  balises, `aTraduire` pour un texte défini hors d'un écran, traduit par `t` à l'affichage ; logique commune à l'app et au
  serveur : `src/lib/traduire.mjs`) ; textes des fichiers JSON partagés avec le serveur et affichés par l'app, et noms
  du catalogue des produits : relevés par `scripts/traductions.mjs` (liste `JSON_A_TRADUIRE`) ; traductions dans `src/lib/traductions/<code>.json` ; sans traduction, le
  français reste : le français ne change jamais. Un mot qui a deux sens a une clé par sens, avec son contexte après « ¦ », jamais
  affiché (« Semis¦palier », le niveau de GreenPoints, à côté de « Semis »). Une donnée gardée en base (libellé d'une action de l'historique…) reste en
  français et n'est traduite qu'à l'affichage. Message d'erreur du serveur affiché par l'app : écrit en français dans `api/` avec
  `aTraduire` (`api/langue.cjs` : modèle et variables), affiché avec `tMessage` (`src/lib/langue.js`), qui retrouve sa traduction,
  même gardé en base (équipement en erreur). Décimale écrite dans une donnée (« 3,5-4,5 ») : `decimales` ;
  nombre calculé : `nombre` ; rang (« 1er ») : `rang` ; mois et date (« 1er avril ») : `nomMois`, `jourMois`, `jourSeul`, `dateEcrite`. Langues et ouverture en production : `src/lib/langues.json`
  (production : français seul tant que Jordan n'a pas donné son go). Écrans traduits sur STA (17/12/2026) : accueil connecté,
  Aujourd'hui, Mon gazon, Diagnostic, Paramètres ; la ligue d'hiver (France seulement) reste en français. Parcours visiteur
  traduit sur STA (19/12/2026) : accueil visiteur, diagnostic d'essai, inscription, profil, fenêtre d'accueil d'un nouveau
  compte, « Choisir son niveau », confirmation d'abonnement, plan de printemps. Traduits le 24/12/2026 (STA) : « Mes équipements »
  et les messages d'erreur des équipements, « Besoin d'un pro ? », parcours de semis et de regarnissage, Produits (noms du
  catalogue compris), kit de saison, dépenses, bilan de saison et son image, plan annuel et son PDF, raisons des actions du jour,
  recommandation du jour, classement, badges et niveaux, image du score, activation des notifications, fenêtre de Bob et ses
  réponses, lecture des conseils dans l'app, codes de parrainage et codes d'accès ; dans
  une autre langue, l'accueil visiteur cache la ligue d'hiver et « Devenir partenaire » (France seulement). Le slogan déposé reste
  en français partout. Reste en français pour l'instant : le texte des articles.
- Résultat du diagnostic photo rédigé dans la langue de l'app (`langue` envoyée avec la photo ; STA, 24/12/2026) : consignes
  gardées en français, une règle de langue ajoutée à la fin (`consigneLangue`, `api/analyze-lawn.js`), mots justes communs avec Bob
  (`MOTS_JUSTES`, `api/langue.cjs`). Les mots fixes (état, gravité, confiance) restent en français et sont traduits à l'affichage ;
  un problème trouvé dans une autre langue porte cette langue et un nom français de `src/lib/problemesDiagnostic.json` : suivi,
  travaux conseillés, relances et statistiques marchent donc dans toutes les langues (`src/lib/diagnosticPhoto.js`). Un ancien
  diagnostic reste dans la langue du jour où il a été fait. Travaux qu'un problème appelle : une seule liste, `travaux` du même fichier.
- Bob répond dans la langue de l'app (`langue` envoyée avec la question ; STA, 24/12/2026) : ses consignes et le dossier de
  l'utilisateur restent en français, comme la base de connaissances ; les noms d'écrans et de boutons, écrits entre « », y sont
  remplacés par ceux que l'app affiche dans cette langue (`nommer`, `api/bobConsignes.cjs`) : les écrire exactement comme dans l'app.
  Articles proposés : ceux de la langue, ouverts dans l'app (`/lire/<slug>` ; STA, 25/12/2026), choisis avec les mots vides et les
  synonymes de la recherche des guides (`recherche` de `src/lib/themesConseils.json`) ; un lien inventé perd son adresse.
- Notifications et emails aux comptes dans la langue du profil (`data.langue` ; STA, 24/12/2026) : textes écrits en français dans
  `api/` avec `t` et `tn` (`api/langue.cjs`), toujours à l'intérieur de `enLangue(langue, () => …)` ; traductions dans
  `src/lib/traductions/serveur/<code>.json` (jamais chargées par l'app), un texte commun avec l'app gardant la traduction de l'app.
  Emails aux comptes : un seul module et un seul cadre, `api/emailsCompte.cjs` ; abonnement et résiliation :
  `api/confirmationAbonnement.cjs` (CGV et CGU liées dans la langue du compte). Un problème du
  diagnostic n'est cité que s'il est écrit dans la langue du compte. Restent en français : ligue d'hiver, « Besoin d'un pro ? »,
  partenaires, emails aux abonnés sans compte, alertes à Jordan. Conseil de la semaine : l'article de la langue du compte, parmi
  ceux déjà traduits.
- Langue de l'utilisateur : celle du téléphone parmi les langues ouvertes, sinon le français (toujours le français pour un robot
  déclaré : Google lit les pages avec un navigateur en anglais) ; choix en bas des pages de
  connexion et dans Paramètres → Langue ; gardée sur l'appareil et dans le profil (`data.langue`, pour les notifications et
  les emails) ; formulaires de Clerk dans la même langue (`src/lib/traductionsClerk.js`, « du » pour les textes principaux).
  Traduction automatique du navigateur refusée (`translate="no"`, `choisirLangue`) quand l'app est dans une autre langue
  que le français ou dans la langue choisie sur l'appareil (constat de Jordan du 19/12/2026 : Chrome retraduisait l'app en
  français) ; possible quand l'app reste en français faute de la langue du téléphone. Un lien du site vers l'app porte la langue de
  la page (`?langue=en` : `demarrerLangue`), suivie et gardée pour un visiteur seulement : un compte garde la sienne.
- Articles en anglais et en allemand (décisions de Jordan du 19/12/2026 : tous les articles traduits, et désormais tout nouvel
  article écrit dans les 3 langues ; traductions des articles terminées avant celles de Bob ; domaine mongazon360.com à
  Jordan) : `content/en/guides/<slug-en>.md` et `content/de/ratgeber/<slug-de>.md` (adresse dans la langue), même en-tête que
  l'article français plus `fr: <slug français>` (obligatoire), sans `produits`. Publiés avec leur rubrique (`/en/guides`,
  `/de/ratgeber`) et lus dans l'app dans la langue de l'utilisateur, un article pas encore traduit y restant en français (STA,
  25/12/2026 ; prod avec le go de Jordan : point suivant). Pages du site dans les 3 langues avec les mêmes gabarits : `scripts/langueSite.mjs` (texte français = clé, dictionnaires `src/lib/traductions/site/<code>.json` puis ceux de
  l'app), chaque page écrite dans `enLangue(code, () => …)`. Adaptés, pas seulement traduits (onglet « Pays et zones » de
  la base) : anglais pour l'Irlande (zone Ouest), allemand pour l'Allemagne, l'Autriche, la Suisse et le Luxembourg (zones
  Nord, Nord-Est et Continental) ; aucune région française ; produit de traitement cité seulement s'il est autorisé aux
  jardiniers amateurs du pays, sinon le geste sans produit ; « you » (anglais britannique) et « du » ; mêmes blocs :
  « In short » / « Kurz gesagt » (citation en tête), « Frequently asked questions » / « Häufige Fragen » ; un lien vers un
  autre article garde son adresse française (`/conseils/<slug>`), remplacée au build par la version traduite si elle existe ;
  paragraphe Mongazon360 : fonctions disponibles dans la langue, toujours la dernière partie de l'article et le seul endroit où l'app
  est citée (contrôlé). Un article français modifié : ses versions traduites dans le
  même changement. Ordre des traductions (fin d'hiver et printemps d'abord, pour le lancement de mars, puis été, automne,
  hiver) et contrôle des versions traduites : `scripts/articles-traduits.mjs` (STA ; `--suivants 6` : prochains articles).
  Modèle : « Pelouse en février » (20/12/2026). Les 60 articles existants ont été
  traduits par la tâche « Traduction des articles (nuit) », du 21/12/2026 au 1/01/2027, puis la tâche a été arrêtée : un nouvel article
  s'écrit dans les 3 langues, un article modifié l'est dans les 3 aussi, dans le même changement.
- Site anglais et allemand sur mongazon360.com, qui peut ouvrir avant l'app (STA, 30/12/2026 ; prod avec le go de Jordan) : dans
  `langues.json`, `siteOuvert` ouvre les guides, le calendrier et les textes légaux (mentions, confidentialité, cookies, écrits à partir
  des écrans de l'app : `scripts/legalStatique.mjs`), `production` ouvre l'app. Tant que l'app est fermée dans la langue, sur la STA
  aussi, ces pages n'en parlent pas (`avecApp`, `scripts/langueSite.mjs`) : le calendrier prend la place des encarts et des boutons, la
  partie « Mongazon360 » des guides est retirée, ni Bob, ni compte, ni alerte. Règles du domaine dans `vercel.json` : accueil vers les
  guides dans la langue du navigateur, toute autre page renvoyée à la même adresse de mongazon360.fr, adresse inconnue sous `/en` ou
  `/de` = page « introuvable ». Plan du site : `sitemap-com.xml`.
  Ouverture : 1) Jordan retire dans Vercel la redirection du domaine mongazon360.com ; 2) seulement ensuite (sinon les deux sites se
  renvoient l'un à l'autre), mise en prod avec `siteOuvert` à vrai, `content/en` et `content/de` retirés de l'`ignoreCommand` et ajoutés
  aux `paths` d'`indexnow.yml`, et le renvoi de mongazon360.fr vers mongazon360.com, dont le build donne la ligne exacte (il refuse la
  prod sans elle) ; 3) `node scripts/indexnow.mjs content/en/guides/*.md content/de/ratgeber/*.md`, puis la Search Console.
- Règle : tout nouveau texte (écran, notification, email, formulaire de connexion) est écrit dans toutes les langues ouvertes.
  Contrôle à chaque build (`scripts/traductions.mjs`) : textes traduits par langue ; le build échoue si une traduction perd
  une variable ou une balise, ou s'il manque un texte dans une langue ouverte en production. Textes à traduire :
  `node scripts/traductions.mjs --manquants <code>` (`serveur` à la suite : notifications et emails ; `site` : pages Conseils ;
  `legal` : textes légaux).
- Pays : zones de l'onglet « Pays et zones » de la base de connaissances (validées par Jordan le 14/12/2026). Belgique
  (Ardennes en Nord-Est, le reste en Nord), Luxembourg et Suisse couverts par l'app (en prod depuis le 25/12/2026, sans annonce avant février). Pays non couvert et
  outre-mer : un message, sans calendrier, date ni score (`JardinCouvert`, `src/components/HorsCalendrier.jsx`) ; restent
  Bob, le diagnostic, les guides et les alertes météo. Altitude (décision de Jordan du 2/01/2027 ; base,
  « Pays et zones » n° 11 ; code sur la branche de travail depuis le 2/01, STA puis prod avec son go) : de 200 à 1 500 m, par 100 m, 1re tonte
  et fin des semis de printemps 3 jours plus tard, début 4 (6 dans le Sud, le Sud-Ouest et la Corse), semis d'automne 3 jours plus tôt ;
  réglages : `altitude` de `zonesClimat.json`, règle `zoneEnAltitude` (`zoneClimat.mjs` et `api/parcoursEngine.cjs`) ; au-dessus de
  1 500 m, l'app prévient que ses dates ne sont pas faites pour la haute montagne (France comprise). Commune du jardin choisie dans la fenêtre d'accueil ou dans Paramètres
  (`ChoixCommune.jsx`), par son nom ou son code postal ; recherche unique de l'app, de l'accueil visiteur et de la page
  calendrier : `GET /api/weather?commune=…` (`api/communes.cjs`, Open-Meteo avec notre abonnement, son accès gratuit étant
  réservé aux usages non commerciaux). Le profil garde le pays, le département ou la province et l'altitude, jamais la
  zone ; les anciens comptes sont complétés tout seuls (`useProfile.js`). Selon le pays : anti-mousse seulement là où il
  est autorisé aux particuliers (`calendrierActions.json` ; registres officiels contrôlés le 24/12/2026 : Belgique oui,
  Suisse non, Luxembourg à ne pas citer) et liens Amazon.fr (`zonesClimat.json` : Belgique et Luxembourg). Restent en
  France seulement : « Trouver un pro », les paysagistes partenaires et la ligue d'hiver 2026-2027, cachée pour un jardin
  dans un autre pays. Pilotage reste en français.
- Irlande, Allemagne et Autriche couvertes (25/12/2026 ; fermées en production : `pays` de `enAttente.json`, à ouvrir avec l'anglais
  et l'allemand) : zone du pays, ou celle de sa région (`regions` de `zonesClimat.json` : Land allemand, Ardennes belges) ; zones
  Continental et Allemagne du Nord de `zonesGazon.json` (`horsFrance` : absentes de la page calendrier, des calendriers à imprimer et
  de l'email du vendredi) ; `froid` : zones où l'engrais de démarrage attend 10 °C ; `humide` : zones où l'anti-mousse est conseillé
  plus tôt. Hors de France, la zone s'affiche sous le nom du lieu
  (`noms` : « Irlande », « en Irlande » ; `zoneEcrite`, `planEntretien.js` ; `nomDeZone`, `api/parcoursEngine.cjs`). Heure du jardin
  (`fuseau`, une heure de moins en Irlande) : robot, arrosage et heure choisie des notifications. Communes du pays de la langue
  d'abord (`api/communes.cjs`). Anti-mousse autorisé aux particuliers dans les trois pays (base, « Pays et zones » n° 13) ; aucun
  lien Amazon ni LawnMaster pour l'instant.
- TVA (décision de Jordan du 12/12/2026, sans comptable) : sous 10 000 € par an de ventes aux particuliers des autres pays de
  l'UE (tous pays confondus, année civile en cours et précédente), rien ne change (franchise de l'article 293 B) ; au-delà,
  étudier sur les sites officiels le régime européen des petites entreprises et le guichet unique (OSS) avant d'atteindre le
  seuil. Compteur (`api/ventesUE.cjs` ; en prod depuis le 25/12/2026) : paiements Stripe par pays de l'adresse de paiement, remboursements
  déduits ; carte de Pilotage → Finances ; relevé chaque matin dans `system_status` (`ventes_ue`, lu par le point du lundi) ;
  email d'alerte à 8 000 €, puis à 10 000 €. Hors de l'UE, ventes affichées à part : au Royaume-Uni, la TVA britannique est due
  dès la première vente (gov.uk, lu le 24/12/2026), à trancher avant l'ouverture de l'app en anglais.

## SEO et contenus
- Pages publiques (titre, description, canonique) : `src/lib/seoPages.json`, pré-générées au build par
  `scripts/seo-build.mjs` (+ `sitemap.xml`). Toute nouvelle page publique : l'ajouter au JSON **et** à la règle
  dédiée de `vercel.json` (le build échoue sinon).
- Accueil lisible par Google sans attendre l'app (décision de Jordan du 13/12/2026, en prod depuis le 24/12/2026) :
  `scripts/accueilStatique.mjs` écrit au build l'écran des visiteurs (`src/pages/AccueilVisiteur.jsx`, rendu tel quel, en
  français et sans commune : aucun texte en double) dans `dist/index.html` ; l'app le remplace en se chargeant, aux mêmes
  places. Jamais montré à un compte connecté (`src/lib/connecteProbable.js`, règle commune avec l'app) ni sur un appareil qui
  verra l'app dans une autre langue (règle commune : `langueAppareil`, `src/lib/langue.js`). Toutes les autres adresses de
  l'app reçoivent `dist/app.html`, la page sans contenu (règle générale de `vercel.json`). Dans cet écran et la barre du
  visiteur : de vrais liens (`src/components/Lien.jsx`), les articles vers `/conseils` pour Google et vers `/lire` dans l'app ;
  rien de propre au navigateur en dehors des effets et des clics.
- Rubrique « Conseils gazon » : un article = un fichier `content/conseils/<slug>.md` (en-tête title, description,
  saison, date). Les paragraphes « Mongazon360 » ne citent que des fonctions qui existent réellement dans l'app.
  La liste des articles est publiée dans `/conseils.json` : Bob (api/ai-assistant.js) y renvoie automatiquement.
  Espaces insécables (avant ? ! : ; », après «, dans « 2 500 », entre un nombre et son unité) ajoutées au build dans le texte affiché
  (`typo`, `scripts/conseils-template.mjs` ; titres, descriptions et balises de référencement inchangés) : ne pas en saisir
  dans les articles.
  Photo d'article facultative (en-tête `image` et `image_alt`, fichier dans `public/images/conseils`, 1200 × 800, sans
  métadonnées) ; « À lire aussi » = les articles les plus liés entre eux.
- Page « Qui sommes-nous » `/a-propos` (décision de Jordan du 12/12/2026 ; au style des articles, en prod depuis le
  25/12/2026) : texte dans `content/a-propos.md`, mise en page `aProposPage` (`scripts/conseils-template.mjs`), règle dans
  `vercel.json`. Seulement des faits vrais et publics, validés par Jordan (année 2026 en dates, engagements). Liens : bas des
  pages du site et de l'accueil visiteur, Paramètres → À propos (en français seulement). Partie « L'app fait le travail à votre
  place » (demande de Jordan du 24/12/2026 : mettre en avant la connexion des équipements, sur un ton vendeur ; même ton pour
  l'argument `equipements` d'`argumentsApp.json`) : marques citées = celles qui se connectent en prod ; caméras et box annoncées
  « Au printemps 2027 » (étiquettes et ligne de l'année à revoir à leur mise en prod) ; vraies images de l'app dans
  `public/images/app`, à refaire si les cartes robot ou arrosage changent.
- Page de la rubrique `/conseils` (refonte demandée par Jordan le 12/12/2026 : page d'entrée principale dans l'app, visuelle,
  avec une recherche ; en prod depuis le 14/12/2026) : `scripts/rubriqueConseils.mjs`. En-tête avec notre pelouse et Bob,
  recherche instantanée (titres, résumés, intertitres et questions fréquentes ; synonymes des visiteurs) qui ouvre l'article à
  l'intertitre qui répond (ancres posées au build : `ancres`, `scripts/conseils-template.mjs`), puces des thèmes ; de décembre
  à février, bloc « Préparez le printemps » en tête (go de Jordan du 22/12/2026, analyse de la position Google ; en prod
  depuis le 22/12/2026) : 6 guides de `GUIDES_PRINTEMPS` et lien vers
  le plan de printemps de l'app (`encart=printemps-rubrique`), clics comptés comme ceux de la recherche (filtre
  `bloc-printemps`) ; bloc
  « Ce que fait l'app Mongazon360 » (diagnostic d'exemple de Bob, tuiles du catalogue `argumentsApp.json`) ; « En ce moment »
  (articles du moment) ; tous les guides, filtrables par thème et saison (adresse partageable `/conseils?q=…&theme=…&saison=…`) ; « Demandez à Bob ».
  Thèmes et synonymes : `src/lib/themesConseils.json` (un article sans thème bloque le build). Vignette de chaque article :
  `public/images/conseils/vignettes/<slug>.webp` (480 × 300), une photo qui montre son sujet et sa saison (demande de Jordan
  du 12/12/2026 : notre pelouse, sinon une photo libre notée dans `docs/suivi/photos-libres.md`, jamais la même pour deux
  articles) ; à défaut, tirée de son épingle par `scripts/vignettes-conseils.py` (sinon l'icône de son thème). Clic sur un
  article trouvé par la recherche ou un filtre compté dans `funnel_events` (`conseils_recherche` : article, filtre, nombre de
  résultats ; jamais le texte tapé). Tout reste lisible sans JavaScript (Google).
- Articles au style de la page Conseils (demande de Jordan du 12/12/2026, après sa validation de la rubrique ; en prod
  depuis le 14/12/2026) : `articlePage` de `scripts/conseils-template.mjs`, styles communs avec la rubrique (`CSS_MAGAZINE`).
  En-tête photo : photo d'en-tête 1200 × 750 tirée de la même photo et du même cadrage que la vignette
  (`public/images/conseils/bandeaux/<slug>.webp`), fil d'Ariane, saison et thèmes qui ouvrent la rubrique filtrée, titre,
  résumé, date et temps de lecture, bandeau de l'app ; sommaire des intertitres (sur ordinateur, colonne collante avec la
  partie en cours surlignée et la carte de l'app ; sur téléphone, replié après « En bref ») ; « En bref », tableaux et
  questions fréquentes en cartes, texte inchangé ; barre de progression de la lecture ; « À lire aussi » en cartes avec
  vignettes ; loupe de l'en-tête vers la recherche de la rubrique (`/conseils#recherche`).
- Outil « Le calendrier de ma pelouse » `/calendrier-pelouse` (décision de Jordan du 12/12/2026, en prod depuis le 24/12/2026) :
  `scripts/calendrierPelouse.mjs`, page statique gratuite, sans compte. Le visiteur tape sa commune ou son
  code postal (sinon sa position ou sa région) : dates de sa zone (révision, première tonte, scarification, semis), année d'un
  coup d'œil, gestes mois par mois, invitation au plan de printemps (de décembre à février) ou au plan jour par jour. Les 7
  calendriers sont dans la page (lisibles sans JavaScript, par Google). Aucune règle propre à la page : dates et besoins en eau
  (`zonesGazon.json`), mois des actions (`calendrierActions.json`), hauteurs (`tonteGazon.json`) ; seuls les textes des gestes
  (`gestes`) sont à relire quand une règle change. Belgique, Luxembourg et Suisse couverts (section « Langues », « Pays »),
  dates décalées et message selon l'altitude, et pour un autre pays, anti-mousse retiré là où il n'est pas autorisé. La commune reste sur
  l'appareil (même clé que l'accueil visiteur) : notre serveur la cherche (`api/communes.cjs`) sans l'enregistrer, la mesure ne la
  reçoit jamais (lien partagé `#commune=…`). Mesure : `calendrier_pelouse` (zone, pays, moyen d'accès) et
  `partage_calendrier`, dans la carte « Parcours d'acquisition ». Bouton « Le recevoir à imprimer » (section « Email du
  vendredi »). Lien en bas des pages du site et bande de la page Conseils. Une page par langue (25/12/2026 ; fermées en production comme les articles
  traduits) : `/en/lawn-calendar` pour l'Irlande, une seule zone, calendrier affiché d'office, et `/de/rasenkalender` pour
  l'Allemagne, l'Autriche, le Luxembourg et la Suisse (`PAGES` de `scripts/calendrierPelouse.mjs` ; adresses : `calendrier` de
  `langues.json`), sans calendrier à imprimer. Lien d'un article traduit : l'adresse française, remplacée au build.
- Page « Télécharger l'app » `/telecharger` (demande de Jordan du 24/12/2026, en prod depuis le 25/12/2026) : une seule adresse pour tous
  les supports (emails, publications, prospectus, codes à scanner : `?utm_source=…`), `scripts/telechargerApp.mjs`. Elle s'adapte à
  l'appareil : Google Play sur Android, ajout à l'écran d'accueil en 3 gestes sur iPhone (Safari ; libellés de l'aide d'Apple),
  code à scanner sur ordinateur ; lisible sans JavaScript. Visites et clics comptés au premier geste (`app_telecharger`). Le code
  à scanner (`LIEN_QR`) est tracé dans la page : à refaire si son adresse change.
- Page « Presse » `/presse` (demande de Jordan du 13/12/2026, au style des articles, en prod depuis le 14/12/2026 ; une
  seule page : les pros ont déjà `/partenaires`) : `pressePage` de `scripts/conseils-template.mjs`, écrite par `scripts/seo-build.mjs` (règle dans
  `vercel.json`, lien « Presse » en bas des pages du site). Pour les journalistes et les marques d'équipements : chiffres,
  fonctions de l'app, visuels et kit presse (`public/presse`, sans métadonnées ; vignettes de la page dans
  `public/images/presse/vignettes` ; ZIP refait quand un visuel, un prix ou le contact change, son texte les reprenant ;
  son poids et le nombre d'articles écrits au build), contact ; email, téléphone et prix lus dans `editeur.json` et
  `offreSaison.json`. Marques citées : seulement celles qu'on peut citer (jamais Netatmo, Davis ni Rachio sans leur accord
  écrit). Vue et téléchargements comptés dans `funnel_events` au premier geste (`presse_vue`, `presse_kit`), robots exclus.
  Communiqué (`content/communique.md` ; prix et nombre de guides écrits au build) et sujets de saison (`SUJETS_PRESSE`) sur la même
  page (demande de Jordan du 25/12/2026 ; en prod depuis le 27/12/2026). Rédactions contactées à la main par Jordan, une par une, avec sa page privée « Emails à
  envoyer » (claude.ai : adresse publique ou formulaire de chaque rédaction, objet et texte à copier, suivi) : les deux quotidiens de
  notre région d'abord (demande de Jordan du 27/12/2026 : l'app est alsacienne) et les magazines de jardinage en janvier, presse locale
  et maison connectée début février, radios et journaux régionaux mi-février avec la date de la première tonte de leurs villes. Chaque
  message dit, dans cet ordre, qui écrit, pourquoi, le sujet, ce qu'on propose et la réponse attendue (même demande). Seulement des
  adresses lues sur les pages publiques des rédactions ; la liste reste hors du dépôt ; rien ne part sans l'accord de Jordan sur les
  textes. Photos de notre pelouse : l'« avant » est de septembre 2025, l'« après » d'avril 2026 ; « 6 semaines après » ne légende que les
  gros plans du regarnissage (`regarnissage-avant-apres.jpg`).
- L'app dans les pages Conseils (en prod depuis le 22/11/2026, décisions de Jordan des 28, 30 et 31/10/2026) : catalogue unique
  `src/lib/argumentsApp.json` (fonctions en prod seulement, textes en « vous », jamais de promesse fausse) ; dans chaque
  article, un bandeau sous le titre qui ne cache pas le texte, 3 encarts (après « En bref », au milieu, à la fin), un
  bouton fixe sur téléphone et, sur ordinateur, la carte de l'app sous le sommaire (`plan-sommaire`, `printemps-sommaire`) ; grille « Ce que fait l'app » sur la rubrique et Qui sommes-nous ; thèmes choisis par
  l'en-tête `app` de l'article, sinon par mots-clés ; liens balisés `encart=<thème>-<position>`, enregistré avec la
  page_view de l'app (`src/lib/mesure.js`).
- Promesse d'hiver (levier d'activation, décision de Jordan du 10/12/2026, en prod depuis le 14/12/2026) : thème
  « printemps » du catalogue (compte à rebours jusqu'à la 1re tonte et plan de printemps, `/printemps` ;
  `fin` au 28/02/2027, à prolonger chaque hiver) ; de décembre à février, à l'heure de Paris, le bandeau des articles et le
  bouton fixe le proposent à la place de « Ouvrir l'app » (éléments `data-hiver`, liens `printemps-bandeau` et
  `printemps-bouton`) ; sur l'accueil visiteur, sous la météo de la commune, la date de sa 1re tonte et le lien vers son
  plan (`encart=visiteur-printemps`).
- Plan de printemps sans compte (go de Jordan et prod le 29/12/2026) : « Voir mon plan de printemps » menait un visiteur à la création
  de compte, où il s'arrêtait. `/printemps` lui montre maintenant les dates et la liste d'achats de sa commune, ou de la région choisie
  sur la page calendrier (`?region=`) : `src/pages/PrintempsVisiteur.jsx`, mêmes règles que la page du compte (`src/lib/printemps.js`,
  `EtapesPrintemps.jsx`). Ensuite seulement : le compte gratuit (la page d'inscription rappelle alors ce plan, son déroulé ne change
  pas : décision de Jordan du 26/12/2026) ou l'alerte « première tonte ». Texte et lien d'un visiteur : `sansCompte` du thème
  « printemps » (`argumentsApp.json`, `themesApp.js`). Comptée comme une entrée dans l'app (`ENTREES_APP`, `api/stats.js`).
- Conseils en mode app (en prod depuis le 22/11/2026, demandes de Jordan des 29 et 30/10/2026) : liste et lecture des articles dans
  l'app, avec la barre du bas (`/lire`, `/lire/<slug>` : `src/pages/ConseilsApp.jsx`, chargée à la demande) ; contenu écrit
  au build dans `dist/conseils-app` (`scripts/seo-build.mjs`) ; encarts : visiteur, les 3 du site aux mêmes places (textes du
  catalogue, lien `encart=lire-<thème>-<position>`) ; compte connecté, un seul, à la fin de l'article, qui ouvre la page
  `appli` du thème principal (décision de Jordan du 9/11/2026) ; pages non indexées
  (`X-Robots-Tag` de `vercel.json`, canonique vers la page web : `usePageMeta`). Ouverts dans l'app : onglet Conseils de la
  barre visiteur, articles de l'accueil visiteur, carte « Le conseil de la semaine » de l'accueil connecté
  (`src/components/ConseilSemaine.jsx`, même article que la notification de la semaine), « Lire l'article » des actions d'Aujourd'hui (`src/lib/articlesActions.json`,
  vérifié au build) et articles liés de la ligue ; grille « Ce que fait l'app » aussi sur l'accueil visiteur. Pages web
  /conseils inchangées (Google, Pinterest, Facebook). Un article daté d'un mois (mois dans son adresse :
  `pelouse-en-fevrier`, `semer-gazon-novembre`), écrit en avance pour le référencement, n'est un conseil du moment que ce
  mois-là (`duMoment`, `src/lib/conseilsApp.js` : conseil de la semaine, tête de la liste, accueil visiteur).
- Bob : ses consignes (`api/bobConsignes.cjs`) listent les fonctions réelles de l'app ; toute nouvelle fonction doit y être ajoutée,
  en une ligne dans `FONCTIONS`, ses détails dans `DETAILS` (joints seulement quand la conversation en parle). Offre gratuite de
  Groq, par modèle et pour toute l'app (console.groq.com/docs/rate-limits, lu le 24/12/2026) : 10 questions et 8 000 jetons par
  minute, 100 questions et 200 000 jetons par jour. Ce qui est commun à tous est donc en tête, toujours dans le même ordre (Groq
  le garde en mémoire et ne le compte plus), et le dossier de l'utilisateur vient en dernier ; une conversation type reste sous
  8 000 jetons, réponse comprise (en prod depuis le 25/12/2026).
- Limites de Groq (alerte de la STA du 24/12/2026, venue des essais de Claude) : le diagnostic photo est limité, à lui seul, à 7 000
  jetons par minute à l'entrée, et une photo en prend environ 3 000 : deux diagnostics par minute pour toute l'app. Tout appel passe
  par `api/groq.cjs` (en prod depuis le 25/12/2026) : quand la limite de la minute est atteinte, il attend le temps indiqué par Groq (40 s au plus
  pour une photo, l'écran prévient après 12 s : `AttenteLongue.jsx` ; 12 s pour Bob et la recommandation du jour), puis l'app dit
  dans combien de minutes réessayer. Conversation trop longue à elle seule (413) : Bob repose la dernière question sans les
  précédentes (en prod depuis le 27/12/2026). Un diagnostic n'est compté dans les 3 du jour qu'une fois rendu. Limite du jour (environ 50
  diagnostics, soit près de 4 000 visites d'après octobre 2026) : attente annoncée en heures (en prod depuis le 30/12/2026). Au-delà : offre payante de
  Groq, facturée à l'usage sans abonnement (prix lus le 30/12/2026 : environ un demi-centime par diagnostic, plafond de dépense par mois
  réglable), à prendre si l'alerte « limite Groq atteinte » revient ; ses étapes sont dans l'alerte (`A_FAIRE`, `api/groq.cjs`).
- Recommandation du jour (« Aujourd'hui », Premium ; refaite le 24/12/2026, en prod depuis le 25/12/2026) : demande préparée par l'app
  (`src/lib/recommandationBob.js` : profil, météo, actions et blocages du jour, règles de la base pour son gazon et son sol), carte
  `src/components/RecommandationBob.jsx`, règles communes et langue de la réponse dans `api/ai-recommendations.js`. Une par jour, gardée
  sur l'appareil ; elle attend la météo (6 s au plus) ; 10 par jour et par compte avec ↻. Jamais de désherbant ni de fongicide
  chimiques, quel que soit l'objectif (base, « Règles complémentaires » n° 12).
- Search Console et Pinterest : ne pas retirer les balises `google-site-verification` et `p:domain_verify` de
  `index.html` (site revendiqué).
- Réseaux sociaux : profils officiels dans `src/lib/reseaux.js` (pied de page de l'accueil et des pages Conseils,
  profils déclarés à Google), même liste dans les données structurées de `index.html`.
- Partages en image (décisions de Jordan du 31/10/2026) : Facebook et Instagram ne reprennent pas le texte, le message
  est copié pour être collé (score, et quiz depuis le correctif du 1/11 : copié avant l'ouverture du menu de partage) ; images 1080 × 1350 (`src/lib/cartesPartage.js`, fond commun : notre pelouse et Bob)
  partagées par le menu de partage du téléphone quand il sait partager une image : score santé (Mon
  gazon → Partager : jauge, libellé, invitation au diagnostic gratuit) et résultat du quiz de la ligue d'hiver (bonnes
  réponses, jamais les réponses ; texte `partage.resultat` de `src/lib/ligueHiver.json`) ; chaque partage compté dans
  `funnel_events` (`partage_score` et `partage_quiz`, avec le canal) ; lien du message suivi (`utm_source=partage`, campagne
  `ligue-hiver` pour le quiz, `score-sante` pour le score : décision de Jordan du 7/12/2026, en prod depuis le 14/12/2026).
- Lots de comm (page Facebook et Instagram de Mongazon360, décisions de Jordan des 17 et 18/10/2026) : chaque samedi matin,
  la tâche programmée « Lot de comm du samedi » prépare la semaine qui commence 8 jours plus tard (du dimanche au samedi) :
  4 publications (dimanche 8 h, lundi, mercredi et vendredi 16 h 30, heure de Paris), texte Facebook avec un lien suivi
  (`utm_source=facebook`), légende Instagram (lien en bio, hashtags), visuel 1080 × 1350 sans métadonnées, dont la photo
  montre le sujet de la publication (demande de Jordan du 14/11/2026 : des feuilles pour les feuilles mortes, du givre pour
  le gel…) : photo de notre pelouse quand elle convient, sinon photo du domaine public (licence CC0 vérifiée sur la page
  d'origine et notée dans `docs/suivi/photos-libres.md`), ou Bob pour le quiz. Conseils tirés des articles et de la base,
  fonctions de l'app en prod uniquement. Bob dans les groupes
  Facebook reste géré par Jordan. Pendant la ligue d'hiver, la publication du dimanche reprend la 1re question du quiz de la
  semaine (`src/lib/ligueHiver.json`), avec le lien vers l'app ; depuis la décision de Jordan du 6/12/2026, en vidéo avec la
  voix de Bob (Reel, même fabrication que les vidéos du mercredi : document `quiz-semaine-<n>` de la page « Voix de Bob »),
  à la place de l'image. Analyse du 6/12 (journal) : les Reels font 5 fois plus de vues que les images, mais environ 2 fois
  moins de visites du site par publication (lien presque jamais cliqué dans un Reel) ; les publications image du lundi et du
  vendredi, avec leur lien, restent celles qui amènent les visites.
- Publication automatique des lots (`api/reseaux.cjs`, go prod de Jordan du 18/10/2026) : lot inséré dans la table
  `publications` de la PROD (serveur uniquement, RLS sans politique ; colonne `heure` = heure de Paris), visuels JPEG et
  vidéos déposés dans le stockage de fichiers de Supabase (bucket public `medias` de la PROD, dossier `reseaux/<lot>/`,
  `<lot>` = date du dimanche ; `scripts/medias.mjs` ; levier 3 du plan de stockage, en prod depuis le 21/12/2026), servis à
  `https://mongazon360.fr/images/reseaux/<lot>/…` (réécriture de `vercel.json` ; adresse gardée dans `publications`), lus
  par Meta à leur adresse directe dans le stockage (`adresseDirecte`, `api/medias.cjs`), retirés par la tâche du matin
  3 semaines après le lot, sauf un lot qui porte encore une publication à publier ; Jordan valide
  dans Pilotage → Réseaux. Statistiques (go de Jordan et prod le 20/12/2026) : avec la même clé, abonnés de la page et de
  l'Instagram (table `social_followers`, mois en cours ; autres réseaux saisis à la main) et résultats des publications des
  30 derniers jours (colonnes `stats` et `stats_le` de `publications` : vues, portée, clics, réactions, commentaires,
  partages, enregistrements) lus chaque soir après 21 h par le passage de pg_cron (PROD) et par « Relire les résultats »
  (Pilotage → Réseaux) ; état, autorisations de la clé et mesures refusées par Meta dans `system_status` (`stats_reseaux`) ;
  autorisations ajoutées par Jordan le 20/12/2026 : read_insights, pages_read_user_content, instagram_manage_insights (Meta
  les attache à l'utilisateur système : toutes ses clés les ont) ; Reels Facebook sans mesure de personnes touchées
  (vues seulement). Vidéo (demande de Jordan
  du 7/11/2026) : colonne `video` (MP4 1080 × 1920 au format des Reels de Meta, dans le dossier du lot), `visuel` =
  couverture ;
  publiée en Reel sur Facebook et Instagram ; pendant le traitement de la vidéo par Meta, statut `traitement`, publication
  terminée à un passage suivant (un passage s'arrête de lui-même avant la limite de 60 s de la fonction : correctif du
  29/11/2026, après le Reel du 25/11 resté sans Instagram ; une publication restée en cours est signalée dans Pilotage →
  Bugs). Un Reel déjà publié sur Facebook (`facebook_id` rempli) part sur Instagram seulement. Instagram (visuel ou Reel) :
  conteneur noté dès sa création (`instagram_conteneur`) et publié une seule fois ; Meta sans réponse pendant l'étape
  Instagram : alerte, puis vérification au passage suivant, un conteneur déjà publié n'étant jamais republié ; sans réponse
  pendant l'envoi à Facebook : erreur, vérifier la page avant « Réessayer » (correctif du 9/12/2026, après le Reel du 9/12
  publié sur Instagram malgré un délai dépassé). Vidéo à voix de synthèse (go de Jordan du 14/11/2026) : colonne `ia` à
  vrai, la vidéo est
  alors déclarée à Meta à la publication (`is_ai_generated`) et porte l'étiquette « Infos sur l'IA », demandée par Meta pour
  une voix de synthèse réaliste ; mention « Voix de synthèse » à la fin du texte. Publication qui met en avant une marque qui nous
  rémunère, liens d'affiliation compris (demande de Jordan du 29/12/2026 : LawnMaster en avant, 5 % par vente ; en prod le
  jour même) : « Collaboration commerciale » écrite du début à la fin de la vidéo (champ `mention` du texte) et en tête des deux textes, précédée de
  « Publicité · » depuis le 1/01/2027 (en Belgique, « collaboration » seule est jugée trop vague : bruxelles-j.be, lu le jour même),
  et colonne `collaboration` à vrai : la mention d'Instagram est posée à la publication (`is_paid_partnership`, avec l'autorisation
  `instagram_basic` de notre clé ; refusée : la publication part quand même, alerte). Pour un Reel Facebook, l'API de Meta n'a pas ce
  réglage. Seulement des faits lus sur la fiche du fabricant, jamais un prix ni une remise. « Tester la connexion Meta » essaie aussi
  la vidéo du prochain Reel (brouillon Facebook supprimé, conteneur Instagram jamais publié). Publication à l'heure prévue par `POST /api/send?type=publications`, appelé toutes les 15 min par
  pg_cron (Supabase PROD, tâche `mongazon360-publications-reseaux`, extension pg_net), tâches planifiées de Vercel en
  secours ; jour passé : plus publiée ; une publication n'est jamais publiée deux fois (statut `en_cours`). Graph API v26.0.
  Clé dans la variable Vercel `META_PAGE_TOKEN` (Sensitive, Production et Preview) : jeton sans expiration de l'utilisateur système
  « Publications Mongazon360 » du portefeuille business « Ayfer Ozkan Krebs » (propriétaire de la page et de l'Instagram),
  qui donne le jeton de la page à chaque passage ; pas de jeton lié à une session Facebook (invalidé à la déconnexion).
  Saisie par Jordan : jamais dans la conversation ni dans le dépôt ; contrôle dans Pilotage → Services. App Meta
  « Mongazon360 Publications » (administrateurs : Jordan et Ayfer), à garder publiée : sinon les publications ne sont
  visibles que par ses administrateurs.
- Vidéos explicatives avec Bob (décision de Jordan du 11/11/2026, test de 4 semaines : 18/11 mousse, 25/11 feuilles mortes,
  2/12 pelouse gelée, 9/12 tondre en hiver ; continuées par décision de Jordan du 5/12/2026, « tests ultra positifs » ;
  bilan du 14/12, décision de Jordan : organisation gardée, les vues ne faisant gagner aucun abonné pour l'instant ; travail à
  poursuivre sur ce qui fait gagner des abonnés) : chaque mercredi à
  16 h 30, à la place de la publication image du lot. Texte de 6 phrases (environ 45 s, en « tu », tiré de l'article et de la base) et description des images de
  chaque scène dans la collection `textes` de la page privée « Voix de Bob » (claude.ai), le samedi avec le lot. Voix de
  synthèse « A », choisie par Jordan le 14/11/2026 parmi 5 (il ne s'enregistre plus) : `scripts/video-bob/voix.sh` (moteur
  Kyutai TTS ; voix française donnée par un volontaire, libre de droits ; 3 prises par phrase, la mieux prononcée gardée ;
  champ `dit` d'une scène = ce qui est prononcé quand il diffère du texte affiché : pH, nombres). Montage :
  `scripts/video-bob/monter.sh` (blancs réduits, sous-titres calés mot à mot, Bob animé, format des Reels ; en bas de
  l'image, notre pelouse ou la photo qui montre le sujet : champ `decor` du texte, `scripts/video-bob/decors`, demande de
  Jordan du 14/11/2026 ; Bob devant la pelouse, pas dessus, quand la vidéo dit de ne pas y marcher : champ `bob_devant`) ;
  vidéo et couverture déposées comme les visuels des lots (une vidéo montée en avance est déposée tout de suite dans le
  dossier de son lot), ligne du mercredi : `video`, `visuel`, `ia` à vrai
  (étiquette « Infos sur l'IA » de Meta), lien suivi `utm_medium=reel&utm_campaign=video-<sujet>`, « 🎙️ Voix de synthèse
  (Kyutai TTS). » à la fin du texte (licence du moteur), statut « à valider » : rien ne part sans la validation de Jordan
  dans Pilotage → Réseaux.
- Réponses dans les groupes Facebook (décision de Jordan du 31/10/2026) : Jordan publie lui-même, avec sa page privée
  « Réponses de groupe » (claude.ai) : réponse en « tu » tirée du « En bref » de l'article qui répond le mieux, lien
  suivi `?utm_source=facebook&utm_medium=groupe&utm_campaign=groupe-<nom du groupe>` (Pilotage → Activité, par
  campagne), 2 liens par groupe sur 7 jours au plus (moins si le groupe le demande), mention « je m'occupe de
  Mongazon360 » avec chaque lien, ni lien ni nom du site dans un groupe qui interdit les liens, jamais deux fois le même
  texte dans un groupe, sujets de saison d'abord ; « Copier » note la réponse comme publiée (go de Jordan du 10/11/2026 ;
  « Retirer » dans l'historique si elle n'est finalement pas publiée) ; rappel le mardi et le vendredi soir (tâche
  « Réponses de groupe — rappel »). Pause décidée par Jordan le 20/12/2026 : groupes presque à l'arrêt en hiver, partages
  et réponses suspendus jusqu'à la reprise de leur activité, sauf situation exceptionnelle (il aime les publications pour
  continuer à les voir) ; rappel suspendu, à réactiver à la reprise. Catalogue de la page : `node scripts/reponses-groupe.mjs > catalogue.json`, à republier avec la page après
  un nouvel article ou un « En bref » modifié.
- Pinterest : une épingle par article (1000 × 1500 : photo de notre pelouse, saison, titre), fichier
  `medias/pinterest/<slug>.jpg` du dépôt (hors du site), déposé dans le stockage de Supabase (`pinterest/<slug>.jpg`,
  `scripts/medias.mjs` ; levier 9 du plan de stockage, en prod depuis le 21/12/2026) et servi à
  `https://mongazon360.fr/images/pinterest/<slug>.jpg`, l'adresse lue par Pinterest : ne jamais le supprimer ni le renommer.
  Nouvel article : créer son épingle (`scripts/epingle-conseils.py <slug> <photo> [cadrage]` : titre et saison lus dans
  l'article ; jamais deux fois la même photo), la déposer et vérifier son adresse, puis sa vignette et sa photo
  d'en-tête (photo du sujet et de la saison, sinon `/usr/bin/python3 scripts/vignettes-conseils.py`), et importer l'épingle
  dans Pinterest (fichier .csv), lien vers l'article suivi de
  `?utm_source=pinterest&utm_medium=social&utm_campaign=<slug>` (source « pinterest » dans Pilotage → Activité).
- Indexation : à chaque mise en prod qui touche `content/conseils`, `.github/workflows/indexnow.yml` signale les articles
  modifiés à Bing par IndexNow (`scripts/indexnow.mjs`, clé publique `public/<clé>.txt`) et renvoie le plan du site à Google
  (`scripts/gsc-stats.mjs plan`, secret GitHub `GSC_SERVICE_ACCOUNT_JSON`) ; Google lit la date `maj` de l'article et décide
  seul de l'indexation. Demande d'indexation à la main dans la Search Console en complément (une dizaine par jour) :
  adresse de l'article collée dans la barre « Inspecter n'importe quelle URL » (les liens directs vers l'outil d'inspection
  donnent une erreur 404 chez Jordan) ; un article déjà indexé n'est redemandé que s'il a changé depuis la dernière
  exploration de Google et qu'il est de saison.
- Robots des moteurs et des assistants IA (décision de Jordan du 8/12/2026, en prod depuis le 14/12/2026) : chaque article
  porte des données structurées FAQPage tirées de sa section « Questions fréquentes » (`faqArticle`,
  `scripts/conseils-template.mjs` : le texte de la page, rien d'autre) ; `/llms.txt` (présentation du site et articles par
  saison, format llmstxt.org) est refait à chaque build par `scripts/seo-build.mjs`, rien à tenir à la main. Visites et
  inscriptions venues d'un assistant IA (ChatGPT, Perplexity, Copilot, Gemini, Claude, Mistral) réunies sous la source
  « ia » : liste unique `src/lib/origineVisite.json` (app, pages du site, Pilotage ; visites passées comprises).
- Stats Google : `scripts/gsc-stats.mjs` lit la Search Console, clics et positions, ou état d'indexation des pages avec
  `index` (compte de service `mongazon360-stats`, autorisation « Complète » pour l'envoi du plan du site) ; jeton et position
  moyenne par mois dans `api/searchConsole.cjs`, aussi utilisé par Pilotage → Activité (`/api/stats?type=seo`). Sa clé est
  dans la variable `GSC_SERVICE_ACCOUNT_JSON` (Vercel Production et Preview, secret GitHub, environnement cloud de Claude),
  jamais dans le dépôt ni affichée. Sert au point des stats tous les 15 jours et au choix des articles à améliorer.
- Tableau de pilotage des articles (go de Jordan du 17/11/2026) : page privée « Articles Conseils : pilotage » (claude.ai,
  triable, export CSV) ; par article : clics, affichages et position Google, lectures (dont Google et Facebook), puis, dans la
  même visite, passages vers l'app, diagnostics d'essai et inscriptions ; installations non rattachables à un article. Mis à
  jour par le point des stats du 10 et du 25 (`scripts/tableau-articles` : requête sur la PROD en lecture seule, Search Console).
- Liens Amazon (programme Partenaires ; nouveau compte créé par Jordan le 30/12/2026, l'ancien n'étant plus actif ; identifiant de suivi
  `mongazon36002-21`, écrit une seule fois : `src/lib/tagAmazon.js`, lu par le catalogue et par les liens permis de Bob) : encadré « Le matériel conseillé » des articles (depuis le 26/09/2026,
  39 articles : catégories de l'en-tête `produits`, conformes à la base de connaissances, pas de produit qu'un article
  déconseille ; bouton « Voir sur Amazon › » sur chaque produit ; `rel="sponsored"` ; l'encart du kit
  de saison de l'app y porte 📋, 🛒 restant aux liens Amazon), boutons « Voir sur Amazon » de l'app, liens de Bob. Chaque clic
  est compté (go de Jordan du 17/11/2026 : « on doit pouvoir tout mesurer » ; en prod depuis le 22/11/2026) : étape `amazon_clic` de
  `funnel_events`, `meta.origine` « article » (article et catégorie : colonne « Clics boutiques » du tableau de pilotage),
  « app » (catégorie, écran) ou « bob ». Règles d'Amazon relues le 30/12/2026 (partenaires.amazon.fr) : ni prix ni disponibilité écrits à
  la main à côté d'un produit Amazon (en prod depuis le 31/12/2026 : les prix du catalogue sont des repères, jamais affichés ni donnés par Bob ; l'app
  montre seulement une fourchette pour une liste d'au moins deux produits, `budgetAPrevoir`, et l'utilisateur saisit le prix payé,
  `PrixPaye.jsx`) ; phrase exacte demandée par Amazon dans chaque langue (`MentionAmazon.jsx`, encadré des articles) ; compte fermé sans 3 ventes en 180 jours ; jamais une commande de Jordan, de sa famille ou de ses amis
  par nos liens ; un réseau social ne se déclare qu'à partir de 500 abonnés environ : aucun lien Amazon n'y est publié, il mène à notre site ;
  commission hors taxes de 3 %, 5 % pour le bricolage et l'outillage. Awin (plateforme d'affiliation d'autres marchands) : compte éditeur de Jordan validé le
  20/12/2026 (site mongazon360.fr, canal Content, secteur Maison & Jardin ; décision du jour : on la garde) ; liens Awin seulement après l'acceptation des programmes de jardinage, sur STA,
  avec les textes légaux à jour (CGU, confidentialité, cookies, comme pour Amazon) et le go de Jordan.
- Boutique LawnMaster (fabricant Cleva, 1er programme Awin accepté, 23/12/2026 ; en prod depuis le 25/12/2026, go
  de Jordan du 25/12, avec les textes légaux du même jour) : 6 tondeuses de `src/lib/boutiques.json` (prix, hauteurs et surfaces relevés sur
  eu.cleva.com : à relire à chaque printemps), dans la page Produits (`LigneBoutique.jsx` ; France, Belgique et Luxembourg : livraison
  gratuite, sans douane) et dans l'encadré des articles sur la tonte (`scripts/materielArticle.mjs` ; en-tête facultatif
  `tondeuses` : `mulching` ou `robot` ; tondeuses des deux boutiques ensemble, marque écrite, lien direct `#materiel` : en
  prod depuis le 29/12/2026 ; classées par surface, prix de LawnMaster seul affiché, avec la date du relevé, `prixLe` de
  `boutiques.json` à changer à chaque relecture : en prod depuis le 31/12/2026, avec l'accord permanent de Jordan du même go pour corriger un
  prix qui change, Jordan informé). Cookie d'Awin demandé au premier clic (exigé par Awin et par la CNIL) : deux boutons de même
  poids, choix gardé 6 mois sur l'appareil, modifiable dans Paramètres et sur la page Cookies (`src/lib/cookieBoutique.mjs`, commun à
  l'app et au site). Accepté : lien suivi d'Awin ; refusé : adresse directe de la boutique, rien n'est transmis à Awin. Ces liens
  gardent l'origine du site (jamais `noreferrer` : Awin interdit de la cacher). Clics comptés : étape `partenaire_clic` (origine,
  produit, cookie accepté ou non). ManoMano a refusé le 30/12/2026 (ne travaille pas avec notre type d'éditeur), My Bleen n'a pas
  répondu ; autre marchand d'Awin : même fenêtre et mêmes textes légaux, à compléter. Collaboration de contenu : robot prêté contre un test, proposé par Jordan le 26/12/2026 ; réponses transmises les 29 et 31/12 : pas de prêt pour l'instant, à revoir
  après les premières ventes, mais oui aux contenus avec nos liens Awin. Ni publication payée ni
  exclusivité ; mention « Collaboration commerciale » sur tout contenu fait pour une marque, contrat écrit à partir de 1 000 € par an,
  avantages en nature compris ; les conseils de l'app ne changent pas.
- Code et photos LawnMaster (accord écrit de la marque transmis par Jordan le 31/12/2026 ; en prod depuis le 31/12/2026) : le code MON10OFF donne 10 % sur
  toute la commande, sans date de fin, même sur un prix déjà réduit, jamais avec un autre code. Il ne marche que pour une livraison en France
  (essayé le jour même : refusé pour la Belgique, le Luxembourg, l'Allemagne et l'Autriche) : l'écrire à chaque fois. Nos liens ouvrent la
  boutique française avec le code déjà appliqué, avec ou sans Awin (`code` de `boutiques.json`, `offreBoutique` de
  `src/lib/cookieBoutique.mjs`) ; un jardin en Belgique ou au Luxembourg garde le prix et l'adresse sans code. Pages du site (en prod
  depuis le 1/01/2027) : les deux versions y sont écrites, et un visiteur dont le pays est connu et n'est pas la France ne voit que le prix et l'adresse
  sans code (`horsCode`, `scripts/materielArticle.mjs`). Prix écrits avec et sans le code,
  jamais un prix barré ni « au lieu de ». Code retiré par la marque : `"pays": []` dans son bloc de `boutiques.json` suffit, partout. Photos publiques de eu.cleva.com telles quelles : entières, servies à leur taille par leur site,
  ni retouche ni rien d'écrit dessus (`public/images/boutiques`). Contrôle des prix, du stock et du code dans un panier, sans rien commander :
  `node scripts/controle-boutique.mjs`, avant toute publication qui les cite et chaque semaine pendant les soldes.
- Campagne « soldes robots » (demande de Jordan du 30/12/2026 : priorité 1, 1er levier financier de l'année) : du 6/01 au 9/02/2027, dates
  des soldes d'hiver, une publication par jour sur les robots tondeuses, en plus des 4 de la semaine et validée comme elles. Lien vers la
  page d'offre du robot ou notre guide (points suivants), jamais un lien Amazon ou Awin direct sur un réseau ; mention « Collaboration commerciale ». Seuls se connectent à l'app
  les Husqvarna Automower reliés au Wi-Fi ou au réseau mobile et les Gardena « smart » ; l'app propose, l'utilisateur valide d'un geste :
  jamais « sans intervention » tant que le mode automatique n'existe pas (prévu au 1er robot de testeur). LawnMaster et Ecovacs ne s'y
  connectent pas : le dire. Coupe au plus haut : Gardena smart SILENO free 4,5 cm (notice), la plupart des Husqvarna 6 cm, LawnMaster 8 cm ;
  un robot qui coupe trop court pour un gazon est présenté comme tel (base, « Tonte Précise »). Ni prix, ni promotion, ni « en soldes »
  pour un produit sans l'avoir vérifié le jour même. Pub : les 50 € de janvier, à partir du 11/01, 5 € par jour pendant 5 jours si 5 clics
  vers une boutique sont là, 25 € de plus après une vente ou 15 clics, arrêt à 50 € sans vente.
- Publications qui vendent (demande de Jordan du 1/01/2027, après 11 refus : « déclencher l'achat par le biais d'un parcours le plus simple
  et efficace possible ») : un robot LawnMaster, Husqvarna ou Gardena, son prix, le code MON10OFF pour LawnMaster, et un lien qui mène à l'offre.
  La même publication peut repasser plusieurs fois (même jour). Ces posts citent donc un prix, par exception à la règle d'avant : vérifié dans la
  boutique officielle, « relevé en janvier 2027 », jamais barré.
- Pages d'offre `/lawnmaster`, `/husqvarna` et `/gardena` (en prod depuis le 1/01/2027 ; `scripts/offreRobot.mjs`, `src/lib/offresRobots.json`) : prix en grand, puis
  l'offre en un toucher ; un robot précis : `/husqvarna#aspire-r6v` ; non indexées. Awin laisse publier sur les réseaux, mais c'est à nous de
  demander l'accord pour son cookie (help.awin.com, lu le 1/01/2027) : les deux boutons de LawnMaster le font. Husqvarna et Gardena : leur boutique
  officielle de France, sans commission tant que leur programme n'est pas accepté (Husqvarna : réseau CJ, 5 % sur toutes les ventes, 30 jours,
  réseaux sociaux permis, pas de pub payante sur leur nom ; Gardena : à demander en même temps) ; ensuite, lien suivi, accord pour le cookie et
  textes légaux à jour avant la prod. Amazon n'y est pas : nos pages sociales sont sous les 500 abonnés qu'il demande. Prix de ces pages
  comparés aux boutiques chaque matin par GitHub (`controle-prix.yml`) : un écart arrive dans Pilotage → Bugs avant la
  publication de midi.
- Ventes de robots et de tondeuses par pays (demande de Jordan du 2/01/2027 ; en prod le jour même) : carte de Pilotage → Finances, `api/ventesMarques.cjs`.
  Clics vers les boutiques par pays du visiteur (`meta.pays` de `partenaire_clic` et `amazon_clic`), ventes et commissions LawnMaster par
  pays lues chez Awin (clé `AWIN_API_TOKEN` de Vercel, saisie par Jordan, avec une date de fin choisie à sa création ; gardées dans
  `system_status`, `ventes_awin`, sans rien sur l'acheteur). « Possibles » est une estimation, écrite comme telle : 3 ventes pour 60 clics
  suivis. Seules les commissions validées entrent dans « Produits et charges ». Husqvarna : à brancher quand son programme est accepté ;
  Amazon ne donne pas ses ventes.
- Guide « Quel robot tondeuse choisir ? » (en prod depuis le 31/12/2026 ; critères : base, « Règles complémentaires » n° 24) : « Trouvez votre robot en 2 questions » (surface, gazon), à la place de
  l'encadré du matériel (`tondeuses: comparateur`, `scripts/choixRobot.mjs`), avec les robots du catalogue, de LawnMaster et ceux qui se
  relient à l'app (`ROBOTS_RELIES`, `amazonProducts.js` : jamais choisis d'eux-mêmes par l'app, ils coupent court). Avis tiré des hauteurs de
  la base, calculé au build ; ordre écrit sur la page : assez haut pour le gazon, puis la surface la plus proche, jamais la commission. Lien
  direct : `#materiel` ; seulement les robots reliés : `?relie=1#materiel` ; adresse courte pour Instagram et les visuels :
  `mongazon360.fr/robot`. Le 10/02/2027 : retirer sa partie « Soldes d'hiver » et la ligne de son « En bref ».
- Tondeuses conseillées (constat du 24/12/2026 : la seule tondeuse des petits budgets, manuelle, coupait à 3,8 cm au plus, sous le
  minimum de la base pour un gazon universel ; corrigé, en prod depuis le 25/12/2026) : une seule règle pour l'app, les articles et Bob,
  `src/lib/tondeuses.mjs`. Un modèle conseillé atteint les hauteurs de la base (« Tonte Précise ») du printemps à l'automne pour le
  gazon de l'utilisateur, puis convient à sa surface et à son budget ; hauteurs de coupe et surfaces relevées sur les fiches des
  fabricants (`amazonProducts.js`), affichées avec le produit.
- Bannières de pub payantes (AdSense ou autre régie) : écartées le 20/12/2026 (décision de Jordan : moins de 2 € par mois à
  l'audience du moment, pour un bandeau de consentement, des pages plus lentes, des visiteurs perdus pour l'app et un usage
  commercial interdit en Hobby par Vercel). Alerte demandée par Jordan, dans le point du lundi : préparation à 24 000
  articles lus sur 30 jours (`conseils_vue` des pages `/conseils/…`), seuil à 30 000 ; jamais de pub dans l'app. Piste
  proposée, sans décision : bannière vendue en direct à une marque au printemps (image chez nous, lien simple, sans cookie).
- Articles (décision de Jordan du 17/11/2026, tâche « Articles d'hiver ») : le mardi, un article existant amélioré (pages vues
  mais peu cliquées dans Google d'abord, dans l'ordre des saisons) ; le vendredi, un nouvel article. Veille des forums à chaque
  passage (go de Jordan du 20/12/2026, pendant que les groupes Facebook dorment) : une recherche des questions de pelouse des
  30 derniers jours sur les forums publics de jardinage ; seulement les sujets, jamais un nom, un pseudo ni une phrase copiée,
  rien dans le dépôt ; sujet fréquent → article du vendredi, question couverte par la base → ajoutée le mardi, sujet non
  couvert → signalé à Jordan.

## Email du vendredi
- Décision de Jordan du 1/12/2026 (construit sur STA le 3/12, en prod depuis le 14/12/2026) : email gratuit
  « Le conseil de la semaine », chaque vendredi à 8 h (heure de Paris), pour les visiteurs sans compte. Encart en bas de chaque
  article Conseils (après « Le matériel conseillé ») et de la lecture d'un article dans l'app par un visiteur : email et case
  d'accord non cochée, sans code postal (décision de Jordan) ; textes uniques `src/lib/emailSemaine.json`. Abonné seulement
  après le clic dans l'email de confirmation ; désinscription en un clic (lien de chaque email vers la page `/email`, non
  indexée, et bouton des messageries : en-têtes `List-Unsubscribe`). Les emails de « Besoin d'un pro ? » ne sont jamais réutilisés.
- Programme d'emails aux abonnés (demande de Jordan du 24/12/2026 : chaque email propose de télécharger l'app, et les adresses
  servent à recontacter les personnes ; en prod depuis le 25/12/2026) : `api/emailsProgramme.cjs`, textes et dates dans
  `src/lib/emailsProgramme.json`, cadre commun des emails (`api/cadreEmail.cjs` : bloc « Télécharger l'app », pied, désinscription
  en un clic). La case d'accord couvre le conseil de la semaine, les nouveautés et les offres ; un abonné d'avant (accord « email
  hebdomadaire » seul, texte gardé dans la colonne `accord`) ne reçoit que l'email du vendredi (`avecAccordLarge`).
  1) Bienvenue, 3 emails automatiques après la confirmation : diagnostic offert (2 jours), compte gratuit (6 jours), Premium et
  équipements connectés (12 jours, avec l'offre de saison pendant ses dates) ; entre 9 h et 18 h, jamais la veille, le jour ni le
  lendemain d'un email envoyé à tous, 2 jours au moins après le précédent, 40 par jour au plus, chacun une seule fois (colonne
  `bienvenue`). 2) Emails de saison, le mardi (février à novembre) : écrits d'avance, inscrits « à valider » 10 jours avant par la
  tâche du matin (2 abonnés au moins), partis seulement si Jordan les valide ; `attente` = texte à écrire d'abord. Prix et dates
  des offres lus dans `offreSaison.json`, jamais écrits dans un texte. Pilotage → Réseaux, carte « 📬 Email du vendredi » : aperçus,
  envois et visites de chacun. Conseils tirés de la base et des articles : à relire quand une règle change, dates à refaire chaque
  hiver.
- `api/emailSemaine.cjs` (`POST /api/send?type=email`) ; tables `email_abonnes` et `emails_semaine` (serveur uniquement, RLS
  sans politique, les deux bases) ; durées de la politique de confidentialité (5.7), appliquées par la tâche du matin : demande
  non confirmée 30 jours, abonnement 3 ans au plus après la confirmation, adresse effacée 30 jours après la désinscription (la
  ligne reste, sans donnée personnelle, pour les chiffres).
- En pause depuis le 23/12/2026 : le seul abonné est le test de Jordan ; la tâche du jeudi compte les abonnés et s'arrête, elle
  reprend au 2e abonné confirmé.
- Calendrier de la pelouse à imprimer, offert avec l'inscription (décision de Jordan du 12/12/2026, en prod depuis le
  24/12/2026) : une feuille A4 recto verso par zone, les 12 mois et leurs gestes à cocher, puis chaque geste expliqué
  (`public/calendrier` : 7 PDF et leur aperçu). Créée par `scripts/calendrierImprimer.mjs` avec les règles de la page « Le
  calendrier de ma pelouse », donc de la base ; textes de l'offre, année et adresses : bloc `calendrier` de
  `src/lib/emailSemaine.json`. À refaire (`NODE_PATH=$(npm root -g) node scripts/calendrierImprimer.mjs`) quand une date, un geste
  ou un texte change (le build refuse un calendrier périmé) et chaque mois de novembre avec l'année suivante (sans cela, l'offre
  s'arrête d'elle-même au 31/12) ; textes du verso (`modeEmploi`) à relire quand une règle change. Envoyé par email après la
  confirmation et montré sur la page `/email` ; renvoyé à un abonné qui le redemande, une fois par 24 h au plus. La région trouvée
  sur la page calendrier passe par le lien de confirmation, jamais par la base ; sinon, les 7 au choix. Visites venues du papier
  et du PDF : `utm_source=calendrier`.
- Contenu préparé le jeudi (tâche programmée « Email du vendredi : le préparer », chaque jeudi à 10 h 34, depuis le 14/12/2026) : geste de la
  semaine tiré de la base de connaissances et des articles de saison (sans dates par région), article de la semaine, quiz
  d'hiver pendant la ligue (jamais une réponse), lien vers l'app ; ligne « à valider » de `emails_semaine` (PROD). Rien ne part
  sans la validation de Jordan dans Pilotage → Réseaux (carte « 📬 Email du vendredi » : chiffres des abonnés, jamais
  d'adresse ; aperçu ; visites venues de chaque email). Envoi au passage de pg_cron des publications (toutes les 15 min),
  tâches de Vercel en secours ; jour passé : plus envoyé ; jamais deux fois au même abonné (`dernier_envoi`). Jour passé, comme
  les publications (correctif en prod le 19/12/2026, go de Jordan ; constat de Jordan : l'email du 18/12, jamais validé, restait « À
  valider » sans bouton) : email pas validé à temps → « Refusé » (« Pas validé avant le jour prévu ») ; validé mais pas parti,
  ou envoi resté en cours → « Erreur », signalée dans Pilotage → Bugs (`expirer`, `api/emailSemaine.cjs`). Hors production,
  un email validé part tout de suite (test). Liens suivis `utm_source=email&utm_medium=hebdo&utm_campaign=email-<date>`.
- Offre gratuite de Resend : 100 emails par jour (de minuit à minuit, UTC) et 3 000 par mois, tous envois confondus ; la carte prévient
  à partir de 80 abonnés.
- Jour d'affluence, article de presse par exemple (en prod depuis le 30/12/2026, go de Jordan du jour) : aucune adresse perdue
  (`api/confirmations.cjs`, pour l'email du vendredi et l'alerte « première tonte »). Les emails des visiteurs s'arrêtent à 80 par jour, le
  reste étant gardé pour les abonnements, les notifications et les alertes ; nombre du jour donné par Resend à chaque envoi
  (`system_status`, `emails_du_jour`). Au-delà, ou si Resend refuse, la demande est enregistrée, le visiteur lit que son email arrive plus
  tard, et il part de 8 h à 22 h au passage de pg_cron, la plus ancienne demande d'abord, jamais deux fois (clé d'idempotence). Jordan
  est prévenu à 50 demandes en une heure et à la première qui attend ; 500 en attente : demandes refusées (robot). Avec l'offre payante de
  Resend (20 $ par mois), la limite se lève d'elle-même.

## Alerte « première tonte »
- Décision de Jordan du 26/12/2026 (en prod depuis le 29/12/2026, son go du jour, un mois plus tôt que prévu : deux visiteurs de la page
  calendrier s'étaient arrêtés la veille devant la création de compte) : sans compte, une personne laisse son adresse et sa commune,
  confirme d'un clic, puis reçoit 3 emails au plus dans le printemps, chacun à son moment d'après la météo de sa commune : 3 semaines avant la 1re tonte (révision de la tondeuse), quand
  l'herbe est prête et qu'un jour favorable arrive, quand le sol est assez chaud pour semer (vers le parcours de semis guidé).
  Français, anglais, allemand. Règles de la base, celles de l'app : textes des emails à relire quand une règle change.
- `api/alerteTonte.cjs` (`POST /api/send?type=premiere-tonte`), table `alertes_tonte` (serveur uniquement, les deux bases). Envois par le
  passage de pg_cron des publications (PROD seulement : sur STA, rien ne part, sauf la confirmation et les aperçus), du 1/02 au 30/06, de
  9 h à 18 h, 40 par jour au plus, 2 jours entre deux emails. Adresse et commune effacées dès le dernier email ou l'arrêt, au plus tard le
  30/06 (politique de confidentialité 5.9) ; comprise dans l'export et la suppression du compte qui porte la même adresse. Case facultative
  de l'email du vendredi, en français seulement : inscrit avec la même confirmation.
- Où la demander : page « Le calendrier de ma pelouse » en français et en allemand, sous les dates de la commune (`scripts/alerteTonte.mjs`) ;
  accueil visiteur de l'app (`src/components/AlerteTonte.jsx` ; même formulaire que l'email du vendredi : `FormulaireEmail.jsx`). Région
  choisie sans donner sa commune : l'encart la demande d'abord (`avecRegion`). « Les dates
  de votre commune » mène à cette page depuis 14 articles, de novembre à avril (`ARTICLES_DATES`, `scripts/conseils-template.mjs`), à la
  place du 1er encart (décision de Jordan du 29/12/2026). Jamais pour un jardin au-dessus de 1 500 m ni hors des pays couverts. Confirmation et arrêt
  en un clic : page `/alerte` (`/en/alerte`, `/de/alerte`), non indexée.
- Mesure : `alerte_demande`, comme `email_demande`, est écrite par la page avec la visite, jamais avec l'adresse ; `alerte_confirmee`, par le
  serveur. Pilotage → Activité : part des lectures qui mènent à l'app ou à un email laissé (objectif du 30/06 : 12 %) ; Pilotage → Réseaux,
  carte « 📬 Email du vendredi » : chiffres, exemples des emails et aperçus.

## Ligue d'hiver
- Décision de Jordan du 19/10/2026 : du dimanche 1er novembre 2026 au samedi 30 janvier 2027, 13 semaines du dimanche au
  samedi (heure de Paris), un défi et un quiz de 3 questions par semaine, sans classement ; mise en prod en avance, seule,
  par exception à la règle de décembre. Contenu unique `src/lib/ligueHiver.json` (gestes, questions, réponses et explications
  tirés de la base de connaissances, articles liés), partagé par l'app (`src/lib/ligueHiver.js` ; écran de la page
  Classement, ouverte pendant la ligue par un 5e onglet « Quiz » de la barre du bas (décisions de Jordan du 26/10), carte de
  « Aujourd'hui » et annonce :
  `src/components/LigueHiver.jsx`) et le serveur (`api/ligueHiver.cjs`, `POST /api/send?type=ligue`). Hors production (STA,
  préversions), la ligue démarre à `debutTest` pour être testée.
- Table `ligue_hiver` (serveur uniquement, RLS sans politique) : une ligne par utilisateur, saison et semaine ; supprimée le
  1er août qui suit la saison par la tâche du matin. Un défi ou un quiz manqué ne se rattrape pas.
- Quiz (anti-triche, décision de Jordan du 26/10) : une seule tentative, 1 minute pour les 3 questions à partir de
  « Commencer » (`dureeQuiz`, chrono tenu par le serveur, colonne `quiz_debut`) ; le quiz compte comme fait dès qu'il est
  commencé, une question sans réponse dans la minute est fausse, des réponses envoyées hors délai ne comptent pas. Règle
  citée dans le règlement (CGU 6 g), l'annonce et la notification du quiz.
- Défi 50 GreenPoints, quiz 30 (aussi pendant la pause d'hiver) ; badge « Gardien de l'hiver 2026-2027 » à 10 semaines
  complètes (défi et quiz). Notifications au même rythme (une le matin au plus) : quiz (dimanche, sinon les jours suivants)
  et défi (à partir du mercredi), chacun une fois par semaine s'il n'est pas fait ; le quiz passe avant toute autre
  notification du matin, alerte urgente comprise (elle part alors le soir), et le défi avant les conseils de saison
  (décision de Jordan du 7/11/2026 : sinon ils ne partaient jamais) ; tous deux partent aussi aux comptes sans visite
  depuis 7 jours, sans anti-fatigue (décision de Jordan du 13/12/2026 : le rappel du défi ne partait presque jamais) ;
  astuces « Le savais-tu ? » tirées des quiz passés.
- Dotation (règlement : CGU, article 6 g) : 1 an de Premium au plus de points d'assiduité (1 par défi, 1 par quiz) le
  30/01/2027 à 23 h 59 ; égalité (décision de Jordan du 20/10) : accès Premium (abonnement, essai ou Premium offert)
  devant compte gratuit, puis compte le plus ancien ; gagnant désigné au plus tard le 7/02 et prévenu par email au plus
  tard le 10/02 ; comptes de test et admins exclus (`compteExclu`, `api/auth.cjs`). Suivi et plus assidus : Pilotage → Activité. Remise :
  Premium offert 12 mois (Pilotage → Finances), ou, s'il est déjà abonné, coupon Stripe à 100 % sur ses 12 prochains mois.
- Quiz retiré du site (décision de Jordan du 29/12/2026, en prod le jour même) : la question de la semaine, posée dans les articles et sur
  la page Conseils depuis le 7/11, a reçu 10 réponses en 9 semaines et n'a amené aucun joueur ; encart et tuile « Quiz d'hiver »
  retirés du catalogue `argumentsApp.json`. Dernier état : commit `ab71c53`. La ligue continue dans l'app jusqu'au 30/01. Même
  jour, second go : carte du quiz retirée sous le diagnostic d'essai ; carte de la ligue de l'accueil visiteur montrée seulement à qui
  vient d'une publication de la ligue ou d'un résultat partagé (campagne `ligue-hiver` du lien : `campagneDeLaVisite`,
  `src/lib/useUTMCapture.js`).

## Offres et Premium offerts
- Premium offert (famille, bêta…) : règle unique `api/premium.cjs` (date de fin incluse, vide = à vie), gestion
  dans Pilotage → Finances ; retrait automatique par la tâche du matin.
- Prix de Premium (décision de Jordan du 26/10/2026) : 2,99 € par mois, 24,99 € par an ; offre saisonnière (annuel à 12,99 €
  la 1re année, 1/11→25/02 depuis la décision de Jordan du 28/10/2026, et 1/07→15/08). Source unique
  `src/lib/offreSaison.json`, partagée par l'app et le serveur ; prix Stripe dans les variables Vercel `STRIPE_PRICE_MONTHLY`
  et `STRIPE_PRICE_YEARLY` (prix de test en Preview, réels en Production), vérifiés à chaque abonnement (montant différent
  → abonnement bloqué et alerte). Paiement (en prod depuis le 29/12/2026) : jamais sans compte reconnu ; toujours en euros
  (`adaptive_pricing` coupé, sinon Stripe propose la monnaie du pays avec des frais de change) ; produit nommé « Mongazon360
  Premium » dans Stripe (`PRODUIT`, `api/create-checkout.js` : renommé au premier abonnement s'il porte un autre nom).
- Niveaux (refonte, décisions de Jordan du 26/10/2026) : Visiteur, Gratuit, Premium ; contenu unique `src/lib/niveaux.json`
  (page « Choisir son niveau » `/subscribe`, carte « Avec Premium », consignes de Bob), une ligne par fonction réelle ; Premium
  présenté en 3 piliers sous une accroche (`accroche`, `piliers` : résultats, suivi, équipements ; argumentaire du 20/12/2026,
  en prod le jour même, go de Jordan ; en français seul en prod), sans fonction ajoutée ce jour-là ; rapport de Bob chaque mois
  ajouté le 30/12/2026 (go de Jordan). Plan annuel inclus dans Premium, plus vendu à l'unité (plans déjà achetés gardés :
  `publicMetadata.plansAnnuels`).
  Accueil visiteur (`src/pages/AccueilVisiteur.jsx`, remplace la présentation et la démo, `/demo` redirigée vers `/`) :
  météo du jour de sa commune, conseil de Bob du jour (`src/lib/conseilsBob.json`, partagé avec les notifications),
  diagnostic d'essai (avec une photo d'exemple : notre pelouse et sa vraie analyse par Bob, `src/lib/diagnosticExemple.json`,
  sans diagnostic gratuit utilisé, étape `anon_diag_exemple` ; décision de Jordan du 7/11/2026, en prod depuis le 22/11/2026), articles de saison ; barre visiteur Accueil, Conseils, Diagnostic, Compte (aussi sur l'essai du
  diagnostic, la création de compte et la connexion).
- Parrainage et codes créateurs : `api/parrainage.cjs` (tables `codes` et `parrainages`, serveur uniquement), conditions
  dans les CGV (article 7 ter) ; filleul 1 mois offert, parrain 1 mois par filleul actif (tâche du matin) ; codes
  créateurs et commissions dans Pilotage → Finances. Lien : `https://mongazon360.fr/?p=CODE`. Le code de l'utilisateur
  accompagne ses partages du score et du quiz (lien, texte et image ; `src/lib/useMonCode.js`, décision de Jordan du
  31/10/2026).

## Score santé
- Calculé dans l'app (`src/lib/lawnScore.js`, seule source : accueil, Mon gazon, évolution, Bob) : entretien de la saison,
  météo du jour, nutriments, sol, puis diagnostic photo des 7 derniers jours ; plafonné à 88 sans photo récente. Bob reçoit
  les diagnostics photo comme l'accueil (lus à son ouverture ; correctif en prod le 20/12/2026, go de Jordan ; constat sur une capture :
  Bob affichait 52 quand l'accueil affichait 53). Seule exception : le « score calculé » de la page Diagnostic, comparé au
  score de la photo, ne compte pas les photos.
- Repos d'hiver (décision de Jordan du 1/12/2026, correctif en prod le jour même) : quand aucune action n'est au calendrier
  de la zone (décembre, janvier, et février au Nord et au Nord-Est), le score reste celui du 30/11, calculé sans la météo
  du jour (`finDeSaison`) ; seul un diagnostic photo l'ajuste ; mention « Repos d'hiver : score figé au 30/11 » sur
  l'accueil et Mon gazon. Sans ce gel, le score bondissait le 1er décembre (plus rien d'« en retard »).

## Série
- Décision de Jordan du 1/11/2026 : la série compte les jours d'utilisation consécutifs, calculés par la base
  (`compter_jour_serie()`, date de Paris, colonne `streaks.dernier_jour`), la même sur tous les appareils, jamais gardée dans le
  navigateur ; comptée à l'ouverture de l'Accueil ou d'Aujourd'hui (`src/lib/useStreak.js`) ; quotidienne toute l'année, sans
  protection d'hiver : un jour manqué la remet à zéro. L'app lit seulement sa ligne `streaks` ; seule la fonction l'écrit.
  En prod le 7/11/2026 (correctif, go de Jordan du 7/11).

## Notifications
- Moteur unique `api/notificationEngine.cjs` (règles de la base, onglet « Règles Notifications ») appelé par la tâche du matin
  et du soir (`api/send.js`) ; sans notification autorisée, le même conseil part par email.
- Contenu qui change d'un matin à l'autre (décision de Jordan du 10/12/2026, en prod depuis le 14/12/2026 ; constat : du 25/11
  au 9/12, 101 alertes gel par email pour 11 comptes, presque une par jour chacun) : en repos d'hiver (aucune action au
  calendrier de la zone) sans parcours de semis, alerte gel au plus une fois tous les 7 jours (base : règle du gel et règle
  complémentaire 19) ; « Le conseil de la semaine » une fois par semaine, à partir du mardi (niveau 4, après les travaux
  d'hiver) : même article que la carte de l'accueil (`src/lib/conseilSemaine.mjs`, liste lue sur `/conseils-app/index.json` de
  la prod), jamais un article du défi ou du quiz d'hiver de la semaine ou de la suivante, ouvert dans l'app (`/lire/<slug>`) ;
  la série (niveau 5) jamais deux jours de suite, en alternance avec l'astuce du jour (niveau 6). Série lue dans la table
  `streaks` par la tâche du matin (2 jours au moins, comptée jusqu'à hier ; sans objet si l'app a été ouverte avant l'heure
  choisie) : en prod depuis le 24/12/2026 (avant, ce rappel ne partait jamais).

## Personnalisation
- Décision de Jordan du 10/12/2026 (« Lance 1 2 3 4 5 », en prod depuis le 14/12/2026 ; refusé : « pas pour moi » sur une
  action, qui ne reviendrait plus alors qu'elle peut l'intéresser plus tard). Aucun conseil nouveau : la forme et l'envoi
  seulement (base : règle complémentaire 20).
- Notifications qui parlent de sa pelouse (`api/notificationEngine.cjs`) : en « tu », sa commune, la mesure du jour, la durée
  d'arrosage pour le débit de son arroseur et le volume pour sa surface, sa dernière tonte, son dernier engrais ou sa dernière
  aération notés.
- Accueil connecté : « La pelouse de <prénom> » (`src/components/MaPelouse.jsx`) : photo de son dernier diagnostic de moins de
  90 jours (supprimée ensuite) et score ; sans photo, gazon, surface, commune et invitation au diagnostic (Premium) ou à
  Premium (jamais dans l'app Android).
- Expérience au jardin (`src/lib/experienceJardinier.json`, champ `experience` du profil ; mot choisi pour ne pas confondre avec
  les niveaux Visiteur, Gratuit, Premium) : question facultative à l'inscription, posée une fois sur l'accueil, modifiable dans
  Paramètres. Bob adapte la forme (`api/bobContext.cjs`) ; débutant : « 💡 L'essentiel » (bloc « En bref » de l'article) sous
  les actions d'Aujourd'hui, le pourquoi tiré de la base dans les notifications, rappels d'engrais, d'aération et de désherbage
  ouverts sur l'article ; passionné : hauteur de tonte de la saison et mesures du jour (notifications, météo Premium d'Aujourd'hui).
- Préférences des notifications (Paramètres → Mes notifications ; `src/lib/preferencesNotifs.json`, champ `notifs` du profil ;
  mêmes règles pour l'email qui remplace la notification, l'astuce du jour et les relances) : thèmes coupés ; rythme (chaque
  jour, 3 par semaine au plus, alertes seulement) ; heure des conseils du matin (7 h, 9 h, midi). Alertes urgentes jamais
  retardées ni comptées dans le rythme ; suivi du semis toujours envoyé. Heure plus tardive : la tâche du matin met la
  notification de côté (`reminders.notif_log.attente`), le passage de pg_cron des publications l'envoie à son heure, la tâche du
  soir en secours ; réservée avant l'envoi (jamais deux fois) ; celle d'un jour passé n'est plus envoyée.
- Actions notées dans l'app (table `histories`, 7 derniers mois) lues par les tâches du matin et du soir (en prod depuis le
  24/12/2026) : rappel seulement quand l'intervalle est écoulé depuis la dernière action notée, et qui la cite.
- Bilan du mois (`api/bilanMois.cjs`) : du 1er au 3 du mois, une fois, « 📅 Ta pelouse en <mois> » (actions notées, défis et
  quiz, diagnostics, GreenPoints du mois précédent), ouvre Mon gazon ; rien si rien n'a été fait ; thème « Nouveautés et
  bilans ». Types d'action communs avec le bilan de saison : `src/lib/typesActions.json`.
- Rapport du mois de Bob, « Ce qui a changé » (Premium ; décision de Jordan du 26/12/2026 ; en prod depuis le 30/12/2026, son go du jour) :
  page `/rapport` (`src/pages/RapportMois.jsx`), calcul dans `src/lib/rapportMois.js`, sans IA et sans règle propre. Score du dernier jour
  du mois d'avant et du mois, calculé sans la météo du jour ; ce que chaque geste noté lui a apporté (écart avec le score sans ce geste) ;
  deux dernières photos comparées ; 3 priorités du mois qui commence : travaux du plan annuel, écartés par les mêmes règles
  qu'« Aujourd'hui », d'abord ce que montre la dernière photo, puis ce qui pèse le plus dans le score (regarnissage et anti-mousse
  seulement si la dernière photo les appelle, ou sans photo de moins de 90 jours) ; mois calme : prochains travaux, « À préparer ». Un
  rapport par mois entier depuis l'inscription, 12 au plus. Accès (`AccesRapport.jsx`) : carte de l'accueil du 1er au 10 tant qu'il n'est
  pas ouvert, ligne de Mon gazon (compte gratuit : « inclus dans Premium », jamais dans l'app Android), notification du bilan du mois, qui
  ouvre alors le rapport ; ligne « Rapport de Bob chaque mois » de `niveaux.json`.
- Avis sur l'app (go de Jordan et prod le 20/12/2026) : carte « Mongazon360 t'aide-t-il ? » de l'accueil, après 14 jours
  d'utilisation et la question de l'expérience (`src/components/AvisApp.jsx`) : note de 1 à 5 et ce qui manque (facultatif),
  « Plus tard » 30 jours après, 3 fois au plus (champ `avis` du profil) ; `POST /api/send?type=avis` (`api/avis.cjs`) : table
  `avis_utilisateurs` (serveur uniquement, une réponse par compte, accès Premium, ancienneté et compte de test notés) ; 2 ans
  (tâche du matin), compris dans l'export et la suppression du compte ; Pilotage → Activité, carte « Avis des utilisateurs »
  (moyenne sans les comptes de test, Premium et gratuit, commentaires ; jamais d'email ni de nom). Politique de
  confidentialité 5.1, 5.2, 5.3 et 5.8 complétée (en prod le 20/12/2026, texte validé par Jordan) ; registre des traitements
  V8 du 20/12/2026 (ligne 32).
- Noter l'app sur Google Play (accord de Jordan du 26/12/2026 ; en prod depuis le 29/12/2026, son go du jour) : carte de
  l'accueil (`src/components/NoterApp.jsx`), la même pour tous, dans l'app du Google Play seulement (elle seule permet de noter), après
  14 jours et 3 actions notées ; « Plus tard » : 60 jours après, 2 fois au plus. Règles de Google : jamais de question avant (la carte de
  l'avis est passée depuis 7 jours, sa réponse n'est pas regardée), rien en échange, pas d'insistance. Hors production, montrée à tous
  pour être essayée. Adresse de la fiche : `LIEN_PLAY` (`src/lib/platform.js`), pour l'app et le site.
- Politique de confidentialité, 5.2 « Données de profil gazon » : expérience au jardin et préférences de notification ajoutées
  (go de Jordan du 10/12/2026, en prod depuis le 14/12/2026, texte daté de ce jour).

## Paysagistes partenaires
- Décision de Jordan du 31/10/2026 (prod le jour même, exception au gel) : page « Devenir partenaire » `/partenaires`, pour les
  pros, avec un lien « Paysagistes, jardiniers : devenez partenaire » en bas des pages du site (pages statiques et accueil
  visiteur ; go de Jordan du 31/10), aucun dans l'app d'un compte connecté (`partenairesPage` de `scripts/conseils-template.mjs`, sans la mesure de l'app ; au style
  des articles en prod depuis le 25/12/2026 : étapes, travaux qui se cochent dans le formulaire, questions fréquentes ; vue
  comptée dans `funnel_events`, étape `partenaires_vue`, avec la source et la campagne). Formulaire → `POST /api/send?type=partenaire`
  (`api/partenaires.cjs`, services dans `src/lib/servicesPartenaires.json`) : table `partenaires_demandes` (serveur uniquement,
  RLS sans politique ; 3 ans, sauf partenariat conclu : politique de confidentialité 5.5), email à contact@mongazon360.fr
  (« répondre » va à l'entreprise) et accusé de réception (réponse promise sous 2 jours ouvrés, avec conditions et tarifs).
- Modèle (décision de Jordan du 25/12/2026) : aucune gratuité pour les pros, qui paient seulement chaque contact accepté, par carte,
  remboursé si la personne est injoignable ; pas de commission au départ ; tarifs envoyés avec la réponse, jamais sur la page ni dans
  le dépôt public (grille validée par Jordan le 31/10/2026). « Trouver un pro » annoncé aux pros pour le printemps 2027, pour tous les comptes.
- Liste d'attente « Trouver un pro » (go de Jordan du 31/10/2026, en prod depuis le 22/11/2026) : encart « Besoin d'un pro ? »
  dans les articles listés dans `src/lib/trouverUnPro.json` (travaux de l'article cochés ; date d'ouverture annoncée) et sous le
  résultat du diagnostic d'un compte connecté qui trouve des problèmes (`src/components/BesoinPro.jsx`, travaux cochés d'après
  les problèmes) ; `POST /api/send?type=pro-attente` (`api/trouverUnPro.cjs`) : table `pros_attente` (serveur uniquement, RLS
  sans politique, une ligne par email, département calculé ; 12 mois au plus : politique de confidentialité 5.6) et email de
  confirmation ; comprise dans l'export et la suppression du compte (ligne du compte connecté ou de son email :
  `api/rgpd-data.js`, correctif en prod le 19/12/2026, go de Jordan ; point 8 du registre V7). Coordonnées jamais transmises à un pro : à l'ouverture, chacun est prévenu par email et fait sa demande sur
  la page ; l'encart et la liste laissent alors leur place au service.
- Service « Trouver un pro » (go de Jordan du 25/12/2026, construit le jour même ; STA, fermé en production : `trouverUnPro` de
  `enAttente.json`) : pages du site `/trouver-un-pro` (demande d'un particulier), `/pro` (suivi d'une demande, ou espace d'une
  entreprise : ouvert par le lien de ses emails, jeton après le « # », non indexé) et `/conditions-partenaires`
  (`scripts/trouverUnPro.mjs`, `scripts/espacePro.js`, `content/conditions-partenaires.md`, date et version : `partenaires` de
  `textesLegaux.json`) ; serveur `api/pros.cjs` (`POST /api/send?type=pro` ; relances, bilans et durées de conservation : `entretien`,
  tâche du matin), emails `api/prosEmails.cjs`. Règles communes : `src/lib/trouverUnPro.json`. Tables `pros_demandes` et
  `pros_contacts` (serveur uniquement, les deux bases).
  Parcours : demande confirmée par email, proposée sans coordonnées aux entreprises du secteur ; 3 au plus l'acceptent, chacune en payant
  le contact par carte (Stripe, facture dans son espace), et reçoivent alors le numéro ; l'appel, attendu sous 2 jours ouvrés, est confirmé
  par l'entreprise ou par la personne : un an de Premium offert (demande envoyée du 1/03 au 30/06/2027, une fois par foyer) ; personne
  injoignable : contact remboursé (avoir Stripe) ; aucune entreprise après 5 jours ouvrés : un mois offert et la demande reste ouverte.
  Ordre des entreprises : le plus de travaux demandés, puis le moins de demandes sur 30 jours, puis la plus proche ; personne ne paie
  pour passer devant : règle écrite sur les pages, dans les conditions et dans les CGU (6 h), à changer partout ensemble. Le montant des
  travaux n'est jamais demandé : une plateforme qui le connaît doit déclarer chaque entreprise aux impôts. Accord pour être appelé : case
  non cochée, texte et dates gardés 12 mois. Suspension d'une entreprise : motif envoyé par écrit ; conditions modifiées : partenaires
  prévenus 15 jours avant (règlement européen 2019/1150). Crédit d'impôt cité seulement pour les travaux qui y donnent droit
  (`creditImpot` : petits travaux de jardinage, jamais une création) et une entreprise déclarée « services à la personne ».
  Parcours complet essayé pour de vrai sur la STA le 25/12/2026 (accord de Jordan ; emails vers contact@, carte de test) : jamais
  en production, et pas d'autre essai qui envoie des emails sans son accord.
- Pilotage → Activité, carte « Trouver un pro » (`api/prosPilotage.cjs`, `src/components/TrouverUnProCard.jsx`) : prix d'un contact
  « entretien » ou « projet », gardés dans la base seulement (sans eux, rien n'est proposé, et une alerte part), envoi des
  conditions, SIRET vérifié dans l'annuaire officiel des entreprises, assurance, agrément, ouverture, suspension, chiffres par département
  avec la liste d'attente. Lien qu'une entreprise offre à ses clients : code `PRO…`, un an de Premium, 50 clients par an
  (`api/parrainage.cjs`). Entrées dans l'app (`src/lib/lienPro.js`, France métropolitaine) : carte d'accueil, « Mes outils », résultat du
  diagnostic ; annonce du 1er au 14/03, email aux abonnés du 23/03. Ouverture : 5 partenaires au moins, prix saisis, conditions et textes
  légaux validés par Jordan, puis `trouverUnPro` retiré de la liste.
- Recrutement (décision de Jordan du 25/12/2026 : contacter les entreprises autrement que par un prospectus) : 1) email personnel,
  un par un, à 300 entreprises d'une zone pilote (département de Jordan et ses voisins), envoyé par Jordan depuis sa messagerie,
  15 par jour ouvré à partir du 1/02/2027 ; 2) message privé à la main sur les réseaux de celles qui ne publient pas d'email, 5 par
  jour au plus : aucun réseau n'autorise un premier message automatique (Meta, LinkedIn, WhatsApp : règles lues le 25/12/2026),
  l'automatique sert seulement à répondre ; 3) pub Facebook et Instagram ciblée sur le métier, toute la France, à partir du 8/02 ;
  plus les organisations du métier et les groupes de pros de Jordan (lien suivi `utm_campaign=groupe-<nom>`). Jamais d'envoi en
  nombre (interdit par Resend et par la messagerie, même par un autre service si l'email cite notre domaine), jamais d'adresse
  devinée ni aspirée (CNIL) ; adresse générique lue sur le site de l'entreprise, son origine et une phrase de refus dans chaque
  email, un refus gardé pour toujours, arrêt au premier avertissement de la messagerie. Rien n'est envoyé sans l'accord de Jordan
  sur la liste et les textes (29/01) ; la liste reste hors du dépôt ; politique de confidentialité (5.10, « Professionnels et rédactions que
  nous contactons », en prod depuis le 31/12/2026) et registre complétés avant. Lien à mettre dans chaque email : `/confidentialite#professionnels`.
- Plan de mars 2027 (demande de Jordan du 24/12/2026, ses 4 décisions du 25/12) : https://claude.ai/artifact/Eqfy3JTLAwrhhxHDthAbAF
  (parcours, calendrier, budget de 100 € en février et mars, règles, sources). Ouverture visée le 1/03/2027 avec 5 partenaires au moins ;
  formulaire ouvert à toute la France ; contact direct des entreprises dans une zone pilote.
- Feuille A5 recto verso des paysagistes (ni postée ni déposée : jointe à une réponse, ou visuel pour les groupes) :
  `scripts/prospectus.mjs` l'écrit dans `medias/prospectus` (hors du site : un PDF à lire, un PDF pour l'imprimeur) avec les textes de
  la page (`PARTENAIRES`, `scripts/conseils-template.mjs`) ; à refaire quand ils changent, jamais de tarif.

## Équipements connectés
- Table `equipements` (serveur uniquement, RLS sans politique) via `api/objets.js` ; logique et connecteurs dans
  `api/equipements.cjs`. Clés d'accès des utilisateurs chiffrées (AES-256-GCM) avec la variable Vercel
  `EQUIPEMENTS_SECRET` (Production et Preview) : ne jamais la changer sans reconnecter les équipements.
- Équipements connectés inclus dans Premium (niveaux.json ; constat de Jordan du 29/10/2026) : un compte gratuit voit
  « Inclus dans Premium » dans « Mes équipements », sans connexion possible (un équipement déjà connecté s'y déconnecte
  seulement) ; connexions et commandes refusées par `api/objets.js` sans Premium (abonnement, essai, Premium offert ou
  admin) ; robot, arrosage et station ne sont utilisés par l'app qu'avec Premium.
- Toute décision prise avec un équipement suit le calendrier unique et la base de connaissances.
- Équipements demandés (comptes Premium, décision de Jordan du 29/10/2026) : formulaire « Ton équipement n'est pas dans
  la liste ? » en bas de « Mes équipements » (type, marque, modèle), demandes anonymes dans la table
  `equipements_demandes` (serveur uniquement, RLS sans politique), synthèse dans Pilotage → Activité : choix des
  prochains connecteurs et chiffres à présenter aux marques.
- Stations en attente de l'accord écrit de leur marque pour une app payante : Netatmo (ses conditions l'exigent) et Davis (son
  support renvoie, le 29/12/2026, vers l'équipe de l'API, sur un Discord où plus personne de Davis ne répond ; question à
  transmettre en interne demandée à ce support ; s'il ne donne aucun contact, on s'arrête là) ; décision de Jordan du 12/12/2026 (choix B) : cachées dans « Mes équipements », refusées par `api/objets.js` et
  absentes des consignes de Bob et de la politique de confidentialité (6.3) en production, testables sur STA (`station` de
  `src/lib/enAttente.json`). Une marque qui donne son accord sort de la liste.
- Netatmo (station) : connexion OAuth (accès en lecture `read_station`), adresse de retour `https://<domaine>/api/objets`
  à déclarer dans l'application Netatmo (dev.netatmo.com) ; variables Vercel `NETATMO_CLIENT_ID` et `NETATMO_CLIENT_SECRET`
  (Production et Preview). Mesures : module extérieur, pluviomètre (pluie depuis minuit), anémomètre ; ignorées au-delà de 3 h.
  Limite de l'API Netatmo à partir du 1/03/2027 : 100 appels par utilisateur et par heure (500 avant ; email de Netatmo du
  1/12/2026) ; l'app en fait 7 au plus (mesure relue au plus toutes les 10 minutes, `FRAICHEUR_MS` ; jeton renouvelé toutes
  les 3 h) : à garder sous cette limite si la fréquence change. Webhooks de Netatmo non utilisés (lecture de la station).
- Davis (station) : « API Key v2 » et secret créés par l'utilisateur sur weatherlink.com (API WeatherLink v2), chiffrés ;
  relevé des capteurs extérieurs (ISS) d'un WeatherLink Live ou d'une console WeatherLink, toutes les 15 min avec l'offre
  gratuite ; relu au plus toutes les 15 min aussi (`FRAICHEUR_DAVIS_MS`), comme écrit à Davis ; ignoré au-delà de 3 h.
- Ecowitt (station, capteur de sol) : « Application Key » et « API Key » créées par l'utilisateur sur son compte Ecowitt
  (API v3 ; sur le site seulement, page de profil par l'icône du compte, d'après l'aide d'Ecowitt), collées dans « Mes
  équipements », chiffrées ; aucune clé de Mongazon360. Accord écrit du support Ecowitt du 8/12/2026, en réponse à notre demande sur l'usage dans une app
  payante : l'app peut lire la station dès que l'utilisateur saisit ses propres clés (email gardé par Jordan) ; vannes et
  caméra Ecowitt : mêmes clés, même API publique, pas de nouvelle demande à faire. Rachio : même
  demande envoyée le 7/12/2026, relancée le 20/12, réponse attendue.
- Étude des marques du 23/12/2026 (demande de Jordan : le plus de connexions possible, quelle que soit la taille de la
  marque) : page privée « Marques connectables » (claude.ai : état et source officielle de chaque marque). Go de Jordan du
  23/12 pour tous les types d'automatisation, construits sur STA le jour même (4 points suivants) ; en prod après les essais
  des testeurs et son go, avec le registre des traitements à jour (nouveaux destinataires) : fermés en production par
  `enAttente.json`, « Mes équipements » annonçant caméra et box « Au printemps 2027 ». Commande d'un appareil toujours
  validée par l'utilisateur ; contrat développeur de la marque lu avant chaque connecteur. Accès à demander : Navimow (demande
  déposée le 24/12, avec l'accord de Jordan, par le formulaire de leur équipe coopération, seule voie acceptée :
  navimow.com/pages/cooperate), LawnMaster (réponse transmise le 29/12 : ni API
  ni accès d'une autre app à l'application OcuMow pour l'instant), AL-KO, SOLEM, Shelly (ses conditions interdisent à l'utilisateur de donner sa clé), Homey (identifiant développeur
  gratuit, à créer par Jordan en février avec les testeurs).
- Arrosages avec les clés de l'utilisateur (STA, 23/12/2026) : vannes Ecowitt WFC01 et WFC02, LinkTap, Netro, OpenSprinkler
  (`src/lib/arrosages.json`, `api/arrosages.cjs`) ; une zone à la fois, passages du jour comptés par zone, arrêt possible à
  tout moment. Vanne ouverte sans durée (Ecowitt, box domotique) : arrêt noté dans la table `arrets_arrosage` (serveur
  uniquement, les deux bases) avant d'ouvrir l'eau, puis envoyé par la tâche pg_cron `mongazon360-arrets-arrosage`, créée à la
  demande, lancée chaque minute et retirée quand tout est fermé (`POST /api/send?type=arrosages` ; adresse de l'app dans le
  secret Vault `adresse_app` de chaque base) ; fermeture non confirmée au bout de 5 minutes : utilisateur prévenu, erreur
  signalée dans Pilotage → Bugs.
- Box domotiques Home Assistant et Jeedom (STA, 23/12/2026 ; `src/lib/boxes.json`, `api/boxes.cjs`) : adresse et clé de
  l'utilisateur ; une ligne `equipements` par type d'appareil choisi (robot, vannes, capteur de sol, caméra), quelle que soit
  la marque ; le planning du robot reste dans l'app de sa marque. Robot lancé de jour seulement, de 9 h à 20 h (base,
  « Règles complémentaires » n° 21, go de Jordan du 23/12/2026). Toute adresse donnée par un utilisateur ou par une marque
  passe par `api/requete.cjs` : https, jamais une adresse privée ou locale, pas de redirection, taille et temps limités.
- Caméras Ecowitt, UniFi Protect et Imou avec les clés de l'utilisateur, ou caméra d'une box Home Assistant (STA, 23/12/2026 ;
  `src/lib/cameras.json`, `api/cameras.cjs`) : bouton « Photo de ma caméra » du Diagnostic ; une photo seulement quand
  l'utilisateur la demande, montrée avant l'analyse (plein jour, personne dessus), jamais de vidéo ; analysée comme une vue
  d'ensemble (confiance moyenne au plus, aucune maladie nommée). Avant la prod, relire les conditions d'UniFi (usage
  personnel). Suite possible au printemps : une photo par semaine, avec l'accord de l'utilisateur.
- Robots pas encore connectables (STA, 23/12/2026) : « Mes équipements » prépare l'email par lequel l'utilisateur demande à sa
  marque de partager les données de son robot avec l'app (règlement européen 2023/2854, « Data Act », article 5 ; lecture
  seule ; ni image, ni carte, ni position) : `src/lib/demandeMarque.js`, adresses des notices officielles dans
  `src/lib/marquesSurDemande.json` (Worx, Kress, STIHL iMOW, Navimow, Roborock, TerraMow, eufy). L'app n'envoie rien ; marque
  et modèle comptés avec les équipements demandés. Droit de l'Union européenne seulement (`src/lib/paysUE.json`) : pas d'email à
  préparer pour un jardin en Suisse ou à Monaco ; Arcep citée pour un jardin en France. Une marque qui accepte peut facturer ses coûts à l'app (article 9) : ses
  conditions sont lues avant toute signature. Honda : demande à faire par nous, sur son portail.
- Testeurs équipés (décision de Jordan du 20/12/2026) : Premium offert 12 mois (Pilotage → Finances) à qui teste un
  équipement en conditions réelles ; appel publié par Jordan dans ses groupes début février 2027 (décision du 23/12 : rien à
  tester pendant le repos d'hiver), stations d'abord, robots et arrosage à la reprise.
- Husqvarna (robot) : connexion OAuth, adresse de retour `https://<domaine>/api/objets` à déclarer dans l'application
  Husqvarna (PROD et alias Staging) ; variables Vercel `HUSQVARNA_CLIENT_ID` (Application key) et
  `HUSQVARNA_CLIENT_SECRET`. Mode Proposition : aucune commande envoyée au robot sans validation de l'utilisateur.
- Hauteur de coupe Automower : niveaux 1-9 de l'API convertis en cm selon `src/lib/automowerHauteurs.json` (fiches
  Husqvarna) ; proposition = milieu de la hauteur de la saison (Tonte Précise, +1 cm en objectif naturel), bornée à la
  plage du modèle ; modèles à réglage manuel ou absents de la liste : pas de proposition.
- Robot Gardena SILENO : même connexion Husqvarna Group (une connexion Gardena enregistre l'arrosage et le robot du
  compte, jetons partagés : renouvelés et révoqués ensemble). Gardena n'a pas de repos d'une durée donnée : « repos jusqu'à
  demain matin » = repos jusqu'à nouvel ordre puis planning relancé par la tâche du matin (`reprendreRobotsGardena`) ; relance
  refusée : nouvel essai matin et soir, utilisateur prévenu au premier échec, puis quand le robot est relancé (en prod depuis le 27/12/2026).
- Robot Mammotion : usage commercial refusé par Mammotion le 13/11/2026 (produits et services réservés à l'usage
  personnel et résidentiel) ; connecteur retiré de la STA le 13/11 (go de Jordan), jamais parti en prod. Ne pas le
  remettre sans leur autorisation écrite ; son code se retrouve dans l'historique (dernier état : commit `7f8ce04`).
  Proposition de collaboration (contenus contre un robot de test) envoyée le 8/12/2026, sans réponse : abandonnée le 20/12.
- Hydrawise (Hunter) : pas de nouvelle connexion API commerciale acceptée (conditions d'utilisation de leur API, chat du
  17/11/2026) ; décision de Jordan du 17/11/2026 : on s'arrête là. Aucun connecteur Hydrawise sans leur autorisation écrite.
- Arrosage : Gardena par la même connexion Husqvarna Group (l'API « GARDENA smart system » doit être rattachée à
  l'application Husqvarna ; 700 requêtes/semaine pour toute l'app : lecture au plus toutes les 10 min) ; Rachio par la clé
  API de l'utilisateur. Lancement d'une zone seulement le matin (heures de la base, src/lib/arrosageConnecte.js).
- Heures de lancement (en prod depuis le 25/12/2026) : tonte de 9 h à 20 h, arrosage de 5 h à 8 h, à l'heure du jardin (Paris ; en Irlande,
  une heure de moins) et non du téléphone ; source unique `src/lib/heuresAppareils.json`, lue par
  l'app (`heureJardin`, `src/lib/heureJardin.js`) et par le serveur, qui refuse un lancement en dehors (`verifierHeure`,
  `api/equipements.cjs`). Arrêt et retour à la base : à toute heure.
- Capteurs de sol : Gardena smart Sensor (lu avec l'arrosage Gardena) ou capteur Ecowitt de la station ; règle de la base
  (« Température Sol & ET0 ») et seuils par type de sol dans `src/lib/capteurSol.json`, partagés par l'app (calcul
  d'arrosage) et le serveur (notification du soir, Bob). Sol humide → pas d'arrosage, sol sec → arrosage conseillé,
  ignorés pendant un parcours de semis ; température du sol mesurée → jour 0 de la météo et fenêtre de semis du jour.
  Sans capteur, la température du sol est une estimation d'Open-Meteo : jamais « réelle » ni « mesurée » dans un texte.

## Fichier de suivi (roadmap)
- Google Sheet « MG360_Suivi_Projet » (premier onglet), lu en direct par Pilotage → Roadmap.
- Mis à jour **une seule fois par semaine**, le dimanche vers 18 h (heure de Paris), par la tâche programmée
  « Fichier de suivi — mise à jour du dimanche », qui envoie ensuite un résumé à Jordan. Jamais de mise à jour du fichier
  à chaque évolution (crédits Claude).
- La tâche lit l'historique du code (`main` = PROD, `Staging` = STA) : messages de commit clairs, en français. Ce qui ne se
  voit pas dans le code (décision, ligne demandée par Jordan, validation sur STA) est noté le jour même dans
  `docs/suivi/journal.md`.

## Mesure de la refonte (décisions de Jordan du 28/10/2026)
- 4 indicateurs, en volume et en taux, avant (2/10→31/10) et après le 1/11 : visites (visiteurs non connectés, 1 par appareil
  et par jour, `site_visits`, sans les fichiers techniques ni les pages légales ouvertes en arrivant : robots, retirés aussi de
  l'historique le 6/11/2026, puis le 7/12/2026 avec leurs étapes de l'entonnoir, décision de Jordan : visites directes sur
  ordinateur du 30/11 au 7/12, rafales et visites de nuit sans action depuis septembre ; contrôle des robots en tête du
  point du lundi ; depuis le 7/12/2026, comptées au premier geste d'une personne sur la page : molette, doigt,
  clic ou touche, jamais le simple mouvement de souris que le navigateur envoie seul, `src/lib/gesteHumain.js`, même
  règle pour les lectures d'articles, la page partenaires et toutes les étapes de l'entonnoir ; décision de Jordan du
  7/12/2026, après les pics de robots non déclarés du 30/11 au 7/12) → entrées dans l'app (diagnostic d'essai, création de compte, plan de printemps sans compte
  depuis le 29/12/2026, démo avant le 1/11 : `page_view`
  des visiteurs dans `funnel_events`, mesuré depuis le 9/10) → inscriptions gratuites (date de création du
  compte, admins exclus ; un ancien compte qui revient n'en est pas une : décision de Jordan du 22/11/2026) → abonnements Premium payants (`premium_souscrit`, écrit dans `funnel_events` par le
  webhook Stripe depuis la mise en prod de la refonte ; avant : chiffre de Pilotage → Finances ; `premium_retracte` : remboursé
  dans les 14 jours). En plus : vues de « Choisir
  son niveau », abonnements annuels pris avec l'offre, et articles qui mènent à l'app (`conseils_vue`, écrit par les pages
  Conseils avec l'identifiant de visite de l'app : lecture d'un article puis entrée dans l'app au cours de la même visite).
- Pilotage → Activité, carte « Parcours d'acquisition » (refaite le 31/10/2026, constat de Jordan) : les 4 indicateurs sur les
  30 derniers jours comparés aux 30 d'avant, mêmes définitions que le point du lundi (`parcoursAcquisition`, `api/stats.js`),
  taux entre étapes (objectif visite → inscription : 3 %), articles qui mènent à l'app, vues de « Choisir son niveau » ;
  depuis le 22/11/2026, aussi les mesures de la mise en prod (`nouveautes2211`) : clics des encarts de l'app par thème et
  position, articles lus dans l'app (visiteurs, comptes), liste d'attente « Besoin d'un pro ? » par source, photo d'exemple
  du diagnostic d'essai et ce qu'elle donne, partages en image par canal, clics vers Amazon par origine ; page « Télécharger
  l'app » (en prod depuis le 25/12/2026) : visites par appareil et par origine, clics vers Google Play, app ouverte.
- Étapes de l'inscription (go de Jordan du 21/12/2026, après 4 semaines sans inscription ; refaites le 22/12 après son test sur STA,
  en prod depuis le 22/12/2026) : écran d'inscription (`auth_screen_view`, mode signup), formulaire de Clerk affiché
  (`inscription_formulaire`), formulaire envoyé (« Continuer » ou touche Entrée) ou bouton Google cliqué (`inscription_envoi`,
  méthode email ou google), contrôle anti-robot de Clerk à l'écran (`inscription_controle` ; en prod depuis le 29/12/2026), page du code envoyé
  par email (`inscription_code`), premier message d'erreur (`inscription_erreur`, champ en cause), compte créé
  (`signup_completed`) ; une fois par visite, jamais rien de ce qui est saisi, navigateur intégré noté (`inapp`) :
  `EtapesInscription` de `src/pages/Login.jsx`, qui lit le formulaire affiché, car Clerk ne prévient pas l'app de ce qui s'y
  passe ; bloc « Étapes de l'inscription » de la carte « Parcours d'acquisition » (`etapesInscription`, `api/stats.js`, comptées
  depuis le début de la mesure) et point du lundi.
- Réglages d'inscription de Clerk (page « User & authentication », propres à chaque instance, à garder identiques entre
  Development, la STA, et Production ; décisions de Jordan du 22/12/2026) : nom d'utilisateur retiré de l'inscription, gardé
  pour la connexion des comptes existants ; adresse vérifiée par un code envoyé par email (« Verify at sign-up »), en prod
  comme sur STA (allumé en Production par Jordan le 22/12). Les comptes créés avant sans code se connectent toujours : Clerk
  a réservé leur adresse. Modèles d'emails de Clerk non modifiables en production avec l'offre Hobby.
- Point chaque lundi matin (tâche programmée « Point KPI du lundi ») pour Jordan, noté dans `docs/suivi/journal.md`.
- Origine, pays et langue des visites (en prod depuis le 25/12/2026) : règles uniques `src/lib/origineVisite.json` et `origineVisite.mjs`,
  écrites aussi dans les pages du site. Source : lien suivi, sinon site ou app Android d'origine (messageries, Gmail compris :
  « email » ; notre app : « google play »). Pays : celui du visiteur, écrit par Vercel dans chaque réponse d'après son adresse IP
  (en-tête `Server-Timing`, `vercel.json`), l'adresse n'étant jamais lue ni enregistrée ; langue : celle de la page.
  Gardés dans `site_visits` (`pays`, `langue`), dans `funnel_events` pour les pages vues d'un visiteur et les abonnements (pays de
  l'adresse de paiement) ; `play` de `daily_active_users` : app du Google Play. Pilotage → Activité : visites, entrées,
  inscriptions (pays du jardin) et Premium par pays et par langue (`parcoursParLieu`, `api/stats.js`), comptes qui ouvrent l'app
  du Google Play (chiffre attendu pour décider du widget).
- Ce que la mesure garde sur l'appareil (go de Jordan et prod le 31/12/2026, avant la Belgique et le site anglais et allemand) : en France, outre-mer
  compris, les marques « déjà compté » et l'identifiant de la visite, sans accord à demander (exemption de la CNIL) ; ailleurs, où
  un accord est exigé (autorités belge, irlandaise et allemande, chambre économique autrichienne : textes lus le 30/12/2026) ou pas
  vérifié, rien : une visite est comptée à chaque arrivée et la suite d'un article lu n'est pas suivie. Pays inconnu : comme hors de
  France. Une seule règle,
  `mesureVisite` (`src/lib/origineVisite.mjs`), pour l'app (`MESURE`, `src/lib/mesureAudience.js`) et pour les pages du site (objet
  `mesure`, `scripts/conseils-template.mjs`) : toute nouvelle mesure passe par elle, jamais par `localStorage` ni `sessionStorage`
  directement. Choix de l'utilisateur (langue, commune, carte fermée…) : gardés partout.
- Pilotage → Activité, tableau « Visites du site par mois » (demande de Jordan du 7/12/2026) : visites des visiteurs non
  connectés par mois depuis le début du comptage (9/9/2026), moyenne par jour (seule comparaison juste entre mois incomplets),
  Google, Facebook, assistants IA et autres origines (`fetchVisitesParMois`, `api/stats.js`).
- Gel du 31/10 au 21/11/2026 inclus (terminé : mise en prod groupée du 22/11, go de Jordan) : en prod, aucun changement visible des utilisateurs hors correctifs (les articles
  Conseils, les lots de comm et les mesures invisibles continuent ; les évolutions restent sur STA).
- Retour arrière en quelques minutes : déploiement précédent remis en production dans Vercel (Instant Rollback) ou revert
  sur `main`, avec les anciens identifiants de prix Stripe remis dans Vercel Production.
- Annonce de la nouvelle version (décision de Jordan du 31/10/2026, pendant le gel) : notification unique « Mongazon360
  fait peau neuve » du 3 au 8/11, aux comptes créés avant le 31/10 qui acceptent les conseils (notification, sinon
  email), avec l'offre de saison pour un compte sans Premium. Annonces dans `src/lib/annonces.json` (moteur des
  notifications, niveau 4, une seule fois par compte) ; une annonce passée est retirée du fichier.
- Carte « Nouveautés » de l'accueil (`src/components/CarteNouveautes.jsx`) : version de la mise en prod de décembre
  (parrainage, conseil de la semaine, diagnostic photo, robots connectés de Premium avec le texte de Jordan du 12/12/2026
  « Tes robots connectés à l'app font le job pour toi. Plus de contraintes ! », ligne des CGV et de la politique de
  confidentialité mises à jour), aux comptes créés avant cette mise en prod, jusqu'à ce qu'ils la ferment, 30 jours au plus ;
  ouverte par l'annonce « 🆕 Du nouveau dans Mongazon360 » (`src/lib/annonces.json`, demande de Jordan du 10/12/2026 : une
  notification sur la nouvelle version). En prod depuis le 14/12/2026 : `MISE_EN_PROD` de la carte, `debut` et `comptesAvant`
  de l'annonce à cette date (annonce jusqu'au 31/12/2026).

## Contraintes
- Vercel Hobby : 12 fonctions maximum dans `api/` — pas de nouvel endpoint sans en libérer un.
- Vercel Hobby : 10 Go de stockage des déploiements (plafond atteint le 2/11/2026 ; au-delà, nouveaux déploiements bloqués).
  Plan de stockage sur 3 ans (décisions de Jordan du 21/12/2026 : https://claude.ai/artifact/HZTeJQmLS7iUq6z7s5PrUT).
  `vercel.json` : les branches `claude/…` ne sont pas déployées (`git.deploymentEnabled`) et un envoi qui ne touche que
  `docs/`, `CLAUDE.md`, `.github/`, `medias/` ou les articles traduits (`content/en`, `content/de`) n'est pas construit
  (`ignoreCommand`, comparé au dernier déploiement réussi de la branche : la STA prend les nouvelles traductions à sa construction
  suivante) ; le jour où une langue s'ouvre en production, retirer `content/en` et `content/de` de cette liste (le build de prod
  échoue sinon). Conservation réglée dans Vercel par Jordan
  (projet → Settings → Deployment Retention Policy, 21/12/2026) : préversions et production 1 semaine, annulées et en
  erreur 1 jour ; retour arrière par Vercel sur 7 jours, au-delà revert sur `main`. Fichiers lourds hors du site : visuels et
  vidéos des réseaux, épingles Pinterest dans le stockage de Supabase (`scripts/medias.mjs`, `api/medias.cjs`), jamais dans
  `public/images/reseaux` ni `public/images/pinterest` (le build refuse). Journal des tâches pg_cron
  (`cron.job_run_details`) gardé 1 an, comme les erreurs (tâche `mongazon360-retention-journal-taches`, levier 7, décision
  de Jordan du 21/12/2026). Site de STA réduit (préversions, `VERCEL_ENV`
  « preview ») : 4 articles de test par langue (`ARTICLES_STA` de `scripts/seo-build.mjs`), sans le kit presse ; l'app de STA reste
  identique à la prod ; sortie de prod inchangée. Contrôle après chaque mise en prod (`.github/workflows/controle-prod.yml`,
  `scripts/controle-prod.mjs`) : pages clés, app, articles, épingles, calendrier à imprimer et lien de l'app Android ; une
  adresse en erreur : alerte (Pilotage → Bugs, email) et tâche GitHub en échec.
- Tâches planifiées : `GET /api/send` réservé aux tâches de Vercel (en-tête `Authorization: Bearer CRON_SECRET`, variable
  Vercel Sensitive, Production et Preview, saisie par Jordan ; refus d'une tâche de Vercel signalé dans Pilotage → Bugs) ;
  `POST /api/send?type=publications` réservé à la tâche pg_cron (secret Supabase Vault `tache_publications`, lu par la
  fonction `secret_tache_publications`, service_role uniquement).
- Dépôt GitHub public : jamais de clé, ni de valeur par défaut d'une clé, dans le code (une ancienne valeur de secours de
  `CRON_SECRET` est restée dans l'historique : valeur remplacée le 18/10/2026).
