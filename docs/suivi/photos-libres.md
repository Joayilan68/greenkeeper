# Photos du domaine public utilisées dans les publications

Règle (demande de Jordan du 14/11/2026) : la photo d'un visuel ou d'une vidéo montre le sujet abordé. Quand aucune photo de
notre pelouse ne le montre, on prend une photo du domaine public : licence CC0 lue sur la page d'origine (usage commercial
permis, sans mention obligatoire), image enregistrée sans métadonnées. Chaque photo utilisée est notée ici.

Recherche : `https://api.openverse.org/v1/images/?q=<mots en anglais>&license=cc0,pdm&source=wordpress` (banque de photos de
WordPress, toutes en CC0 ; la page de chaque photo affiche « CC0 licensed photo »). Les pages de StockSnap, de rawpixel, de
Pexels et de Pixabay refusent la lecture automatique : licence invérifiable d'ici, à éviter.

Sujet absent de WordPress (ex. gazon en rouleaux) : Wikimedia Commons, catégorie du sujet ou recherche ; licence CC0 ou domaine public lue sur la page du fichier (« Licensing »). Les serveurs de Wikimedia refusent les téléchargements automatiques sans contact : image récupérée par la lecture web de Claude.

Maladies et ravageurs : iNaturalist (photos d'observations identifiées par la communauté). La page d'une photo refuse la
lecture automatique, mais l'API du site donne la licence de chaque photo : recherche
`https://api.inaturalist.org/v1/observations?photo_license=cc0&taxon_name=<nom latin>`, puis
`https://api.inaturalist.org/v1/observations/<n°>` : `license_code` = `cc0` (« no rights reserved ») pour la photo choisie,
observation au niveau « research » (identification confirmée).

| Date | Utilisée pour | Fichier | Licence | Page d'origine |
|---|---|---|---|---|
| 15/11/2026 | Vidéo de Bob « Feuilles mortes » du 25/11 (bas de l'image et couverture) | `scripts/video-bob/decors/feuilles-mortes.jpg` | CC0 1.0 | https://wordpress.org/photos/photo/271621e1b5/ |
| 15/11/2026 | Vidéo de Bob « Pelouse gelée » du 2/12 (bas de l'image et couverture) | `scripts/video-bob/decors/pelouse-gelee.jpg` | CC0 1.0 | https://wordpress.org/photos/photo/88261c2f4b/ |
| 15/11/2026 | Vidéo de Bob « Tondre en hiver » du 9/12 (bas de l'image et couverture) | `scripts/video-bob/decors/pelouse-hiver.jpg` | CC0 1.0 | https://wordpress.org/photos/photo/56561d3179/ |
| 16/11/2026 | Publication du 27/11 « En décembre, laisse ta pelouse tranquille » (herbe sous une première neige, feuilles mortes) | `public/images/reseaux/2026-11-22/4-pelouse-decembre-hiver.jpg` (main) | CC0 1.0 | https://wordpress.org/photos/photo/219620276e/ |
| 21/11/2026 | Publication du 4/12 « Des plaques rondes beige-rosé ? C'est la fusariose » (plaques de fusariose, *Microdochium nivale*, observation iNaturalist 71176850 confirmée) | `public/images/reseaux/2026-11-29/4-fusariose.jpg` (main) | CC0 1.0 (lue par l'API d'iNaturalist) | https://www.inaturalist.org/photos/116013358 |
| 28/11/2026 | Publication du 11/12 « Une pelouse neuve au printemps ? Pense au gazon en plaques » (rouleaux de gazon sur une palette, recadrés sans personne ni enseigne) | `public/images/reseaux/2026-12-06/4-gazon-en-plaques.jpg` (main) | CC0 1.0 (lue sur la page Wikimedia Commons) | https://commons.wikimedia.org/wiki/File:K%C3%B6nigsallee,_D%C3%BCsseldorf,_frischer_Rollrasen_M%C3%A4rz_2020_(1).jpg |
| 12/12/2026 | Vidéo de Bob « Taupinières : que faire ? » du 23/12 (bas de l'image et couverture : une taupinière sur une pelouse, *Talpa europaea*, observation iNaturalist 245452059 confirmée ; recadrée en bande, sans personne ni enseigne) | `scripts/video-bob/decors/taupinieres.jpg` | CC0 1.0 (lue par l'API d'iNaturalist) | https://www.inaturalist.org/photos/437943232 |
| 19/12/2026 | Vidéo de Bob « Neige sur la pelouse : le bon réflexe » du 30/12 (bas de l'image et couverture : jardin enneigé avec un tas de neige déblayée, recadré en bande, sans personne ni enseigne) | `scripts/video-bob/decors/neige.jpg` | CC0 1.0 | https://wordpress.org/photos/photo/3956939e34/ |
| 19/12/2026 | Publication du 28/12 « En janvier, ta pelouse se repose » (perce-neige sur une pelouse de parc, même photo que la vignette `pelouse-en-janvier` ci-dessous) | `public/images/reseaux/2026-12-27/2-pelouse-en-janvier.jpg` (main) | CC0 1.0 | https://wordpress.org/photos/photo/24466d9a84/ |
| 26/12/2026 | Vidéo de Bob « Chien et taches jaunes » du 13/01 (bas de l'image et couverture ; labrador couché dans l'herbe d'un jardin) | `scripts/video-bob/decors/chien.jpg` | CC0 1.0 | https://wordpress.org/photos/photo/2316734aba/ |

Repérée pour la suite (CC0, mêmes vérifications) : tapis de feuilles https://wordpress.org/photos/photo/41061f40e8/.

## En-tête de la page « Devenir partenaire »

23/12/2026 : `public/images/partenaires/bandeau.webp` (1200 × 750) = les rouleaux de gazon sur palette du 28/11/2026 ci-dessus
(CC0 1.0), même cadrage que l'en-tête de l'article `gazon-en-plaques`.
24/12/2026 : `scripts/prospectus/photo.jpg` = la même photo, pour le prospectus A5 des paysagistes.

## Vignettes de la page Conseils

Demande de Jordan du 12/12/2026 : la vignette de chaque article montre son sujet et sa saison. Fichiers
`public/images/conseils/vignettes/<slug>.webp` (480 × 300). Vignettes tirées de photos déjà notées ci-dessus :
`gel-pelouse` (pelouse gelée), `feuilles-mortes-pelouse`, `taupes-pelouse`, `pelouse-en-decembre`, `fusariose-gazon` et
`gazon-en-plaques` ; de nos photos : `regarnir-gazon-automne`, `renover-pelouse`, `temps-pousse-gazon`, `quand-semer-gazon`,
`semer-gazon-novembre` ; les autres viennent toujours de l'épingle de l'article.

| Date | Vignette de l'article | Ce qu'elle montre | Licence | Page d'origine |
|---|---|---|---|---|
| 12/12/2026 | `calendrier-entretien-pelouse` | herbe couverte de givre | CC0 1.0 | https://wordpress.org/photos/photo/729659fff6/ |
| 12/12/2026 | `champignons-pelouse` | deux petits champignons dans une pelouse | CC0 1.0 | https://wordpress.org/photos/photo/655698dfe7/ |
| 12/12/2026 | `chaulage-ph-pelouse` | mains gantées qui tiennent une motte de terre | CC0 1.0 | https://wordpress.org/photos/photo/739699184e/ |
| 12/12/2026 | `chaux-mousse-gazon` | mousse dans le gazon (*Rhytidiadelphus squarrosus*, observation iNaturalist 104724053 confirmée) | CC0 1.0 (lue par l'API d'iNaturalist) | https://www.inaturalist.org/photos/175519141 |
| 12/12/2026 | `combien-arroser-pelouse` | tuyau d'arrosage enroulé sur l'herbe | CC0 1.0 | https://wordpress.org/photos/photo/86365c6126/ |
| 12/12/2026 | `creer-pelouse` | motobineuse sur une terre à préparer | CC0 1.0 | https://wordpress.org/photos/photo/9376b01346/ |
| 12/12/2026 | `derniere-tonte-pelouse` | pelouse et arbres d'automne | CC0 1.0 | https://wordpress.org/photos/photo/9506b10a9d/ |
| 12/12/2026 | `desherber-pelouse-sans-chimie` | pissenlit en graines | CC0 1.0 | https://wordpress.org/photos/photo/8496a5b113/ |
| 12/12/2026 | `engrais-gazon-automne` | pelouse couverte de feuilles sous un arbre d'automne (recadrée sans panneau) | CC0 1.0 | https://wordpress.org/photos/photo/1646a6109e/ |
| 12/12/2026 | `engrais-gazon-printemps` | jonquilles au printemps | CC0 1.0 | https://wordpress.org/photos/photo/2026407a90/ |
| 12/12/2026 | `fourmis-pelouse` | fourmilière dans l'herbe (*Lasius flavus*, observation iNaturalist 161451272 confirmée) | CC0 1.0 (lue par l'API d'iNaturalist) | https://www.inaturalist.org/photos/279063894 |
| 12/12/2026 | `gazon-ombre` | grands arbres qui ombragent une pelouse | CC0 1.0 | https://wordpress.org/photos/photo/4556afcf8b/ |
| 12/12/2026 | `hiverner-tondeuse-robot-arrosage` | vieille tondeuse sur l'herbe (recadrée sans marque ni panneau) | CC0 1.0 | https://wordpress.org/photos/photo/766620d0ff/ |
| 12/12/2026 | `maladies-gazon` | rouille sur une feuille de graminée (*Puccinia coronata*, observation iNaturalist 317787067 confirmée) | CC0 1.0 (lue par l'API d'iNaturalist) | https://www.inaturalist.org/photos/574267375 |
| 12/12/2026 | `mousse-pelouse` | mousse dans une pelouse (*Rhytidiadelphus squarrosus*, observation iNaturalist 38291672 confirmée) | CC0 1.0 (lue par l'API d'iNaturalist) | https://www.inaturalist.org/photos/60835427 |
| 12/12/2026 | `oiseaux-picorent-pelouse` | merle sur une pelouse | CC0 1.0 | https://wordpress.org/photos/photo/39467ef598/ |
| 12/12/2026 | `pelouse-canicule` | herbe sèche et jaunie en été | CC0 1.0 | https://wordpress.org/photos/photo/5556b16405/ |
| 12/12/2026 | `pelouse-detrempee-flaques` | terrain herbeux détrempé, flaques de boue (recadré sans déchet) | CC0 1.0 | https://wordpress.org/photos/photo/3676ac66cd/ |
| 12/12/2026 | `pelouse-en-avril` | tulipes blanches dans l'herbe | CC0 1.0 | https://wordpress.org/photos/photo/6062789790/ |
| 12/12/2026 | `pelouse-en-fevrier` | crocus blancs dans l'herbe | CC0 1.0 | https://wordpress.org/photos/photo/978626e3bc/ |
| 12/12/2026 | `pelouse-en-janvier` | perce-neige sur une pelouse de parc | CC0 1.0 | https://wordpress.org/photos/photo/24466d9a84/ |
| 12/12/2026 | `pelouse-en-mars` | jonquilles en fleurs | CC0 1.0 | https://wordpress.org/photos/photo/1726321dac/ |
| 18/12/2026 | `pelouse-en-mai` | lilas en fleurs dans un pré (vignette et photo d'en-tête) | CC0 1.0 | https://wordpress.org/photos/photo/5896a586d3/ |
| 25/12/2026 | `pelouse-en-juin` | coquelicot et bleuets (vignette et photo d'en-tête) | CC0 1.0 | https://wordpress.org/photos/photo/433682d007/ |
| 1/01/2027 | `pelouse-en-juillet` | un hamac dans un jardin fleuri, sur une pelouse à l'ombre (vignette, photo d'en-tête et épingle) | CC0 1.0 | https://wordpress.org/photos/photo/78769d78cb/ |
| 12/12/2026 | `pelouse-jaune-hiver` | herbe sèche et arbres nus en hiver | CC0 1.0 | https://wordpress.org/photos/photo/9316a216e5/ |
| 12/12/2026 | `pelouse-naturelle-sans-chimie` | pâquerettes dans une pelouse | CC0 1.0 | https://wordpress.org/photos/photo/252684044c/ |
| 12/12/2026 | `preparer-gazon-hiver` | feuille d'érable givrée sur l'herbe (même photo que le décor « Tondre en hiver » ci-dessus) | CC0 1.0 | https://wordpress.org/photos/photo/56561d3179/ |
| 12/12/2026 | `preparer-pelouse-printemps` | crocus violets | CC0 1.0 | https://wordpress.org/photos/photo/72865ddd23/ |
| 12/12/2026 | `scarifier-pelouse` | mousse et feutre (*Rhytidiadelphus squarrosus*, observation iNaturalist 264689146 confirmée) | CC0 1.0 (lue par l'API d'iNaturalist) | https://www.inaturalist.org/photos/475314007 |
| 12/12/2026 | `sulfate-de-fer-pelouse` | mousse et trèfle dans une pelouse (*Rhytidiadelphus squarrosus*, observation iNaturalist 236473016 confirmée) | CC0 1.0 (lue par l'API d'iNaturalist) | https://www.inaturalist.org/photos/420705493 |
| 12/12/2026 | `vers-blancs-pelouse` | ver blanc, larve de hanneton (*Melolontha melolontha*, observation iNaturalist 269314173 confirmée) | CC0 1.0 (lue par l'API d'iNaturalist) | https://www.inaturalist.org/photos/484213654 |
| 29/12/2026 | `vers-blancs-pelouse` (dans le texte) | ver blanc sur la terre d'une pelouse (*Melolontha melolontha*, observation iNaturalist 134574129) | CC0 1.0 (lue par l'API d'iNaturalist) | https://www.inaturalist.org/photos/229407274 |
| 29/12/2026 | Vidéo de Bob « Soldes : quel robot tondeuse choisir ? » du 6/01 (bas de l'image et couverture : notre pelouse et un robot dessiné par nous, sans marque) | `scripts/video-bob/decors/robot-tondeuse.jpg` | à nous | aucune : photo `public/gazon-apres.jpg` et dessin original |
| 29/12/2026 | `vers-blancs-pelouse` (dans le texte) | larve de tipule (*Tipula*, observation iNaturalist 148881455 confirmée) | CC0 1.0 (lue par l'API d'iNaturalist) | https://www.inaturalist.org/photos/256463467 |
| 30/12/2026 | `dose-semis-gazon` (vignette, photo d'en-tête et épingle) | illustration : graines de gazon dessinées par nous, à leur taille réelle, sur une terre photographiée (aucune photo libre de graines de gazon trouvée) | CC0 1.0 pour la photo de terre | https://wordpress.org/photos/photo/40692f0747/ |
| 30/12/2026 | `arroser-semis-gazon` (vignette, photo d'en-tête et épingle) | illustration : jeunes brins de gazon et gouttes d'eau dessinés par nous, à leur taille réelle, sur une terre photographiée (aucune photo libre d'un semis de gazon trouvée) | CC0 1.0 pour la photo de terre | https://wordpress.org/photos/photo/40692f0747/ |
| 30/12/2026 | `semis-gazon-ne-pousse-pas` (vignette, photo d'en-tête et épingle) | illustration : graines et rares brins de gazon dessinés par nous, à leur taille réelle, sur une terre photographiée (aucune photo libre d'un semis qui lève mal trouvée) | CC0 1.0 pour la photo de terre | https://wordpress.org/photos/photo/40692f0747/ |
| 30/12/2026 | Vidéo de Bob « Combien de graines pour 100 m² ? » du 10/01 (bas de l'image et couverture : la même terre semée que le guide `dose-semis-gazon`, graines dessinées par nous à leur taille réelle) | `scripts/video-bob/decors/graines.jpg` | CC0 1.0 pour la photo de terre | https://wordpress.org/photos/photo/40692f0747/ |
| 30/12/2026 | `regarnir-pelouse-printemps` (vignette, photo d'en-tête et épingle) | notre pelouse clairsemée, terre visible entre les jeunes brins (septembre 2025), voile de contre-jour réduit, sans la terrasse | à nous | aucune : photo `public/gazon-avant.jpg` |
| 31/12/2026 | `quel-robot-tondeuse-choisir` (vignette, photo d'en-tête et épingle) | notre pelouse (avril 2026) et le robot dessiné par nous, sans marque (aucune photo libre d'un robot tondeuse trouvée) | à nous | aucune : photo `public/gazon-apres.jpg` et dessin original |
| 31/12/2026 | Publication « Vrai ou faux : tondre la nuit ? » du 15/01 (campagne robots) | un hérisson d'Europe sur une pelouse, en plein jour | CC0 1.0 | https://www.inaturalist.org/observations/162842161 (photo 281602497) |
| 31/12/2026 | Vidéo de Bob « Il pleut ? Ton robot se repose » du 8/01 et visuel « La météo change ? » du 12/01 (campagne robots) | notre pelouse (avril 2026) sous une pluie dessinée par nous, et le robot dessiné par nous, sans marque : `scripts/video-bob/decors/robot-pluie.jpg` | à nous | aucune : photo `public/gazon-apres.jpg` et dessins originaux |
| 31/12/2026 | Vidéo de Bob « Ton gazon ne pousse pas ? » du 17/01 (bas de l'image et couverture : la même terre au semis clairsemé que le guide `semis-gazon-ne-pousse-pas`, graines et brins dessinés par nous) | `scripts/video-bob/decors/semis-clairseme.jpg` | CC0 1.0 pour la photo de terre | https://wordpress.org/photos/photo/40692f0747/ |
| 31/12/2026 | Vidéo de Bob « Nouvelle pelouse : par quoi commencer ? » du 20/01 (bas de l'image et couverture : terre à préparer, râteau et sillons dessinés par nous ; aucune photo libre d'une terre ratissée trouvée) | `scripts/video-bob/decors/terre-preparee.jpg` | CC0 1.0 pour la photo de terre | https://wordpress.org/photos/photo/40692f0747/ |
| 02/01/2027 | Vidéo de Bob « Pelouse abîmée : réparer ou tout refaire ? » du 27/01 (bas de l'image et couverture) | notre pelouse clairsemée, avant le regarnissage : `scripts/video-bob/decors/pelouse-abimee.jpg` | à nous | aucune : photo `public/gazon-avant.jpg` |
| 02/01/2027 | Publication « Gazon à l'ombre : change de graines » du 25/01 | grands arbres qui ombragent une pelouse (la photo du guide `gazon-ombre`) | CC0 1.0 | https://wordpress.org/photos/photo/4556afcf8b/ |
