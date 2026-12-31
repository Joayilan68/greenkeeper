// src/lib/amazonProducts.js
// Produits conseillés, avec un lien vers la recherche Amazon correspondante (jamais périmé) et notre identifiant de suivi (tagAmazon.js).
// prix : repère de 2026, pour choisir la gamme et estimer le budget d'une liste (budgetAPrevoir, src/lib/depenses.js). Il n'est jamais
// affiché ni donné par Bob : le programme Partenaires interdit d'écrire à la main le prix ou la disponibilité d'un produit Amazon
// (partenaires.amazon.fr, lu le 30/12/2026).
import { TAG_AMAZON } from './tagAmazon.js';

const url = (recherche) => `https://www.amazon.fr/s?k=${encodeURIComponent(recherche)}&tag=${TAG_AMAZON}`;

// Tondeuses (un même modèle sert à plusieurs gammes). coupe : hauteurs [min, max] en cm, relevées chez les fabricants et les
// vendeurs le 24/12/2026. Un gazon universel se tond à 5-6 cm au printemps et à 7-8 cm en canicule (base, « Tonte Précise ») :
// elles y arrivent toutes, sauf la tondeuse manuelle (3,7 cm au plus), gardée pour les gazons d'ornement.
const TONDEUSES = {
  manuelle: {
    type: 'manuelle', label: 'Tondeuse manuelle hélicoïdale, 30 cm', marque: 'Einhell', prix: 61.9,
    url: url('Einhell GC-HM 300 tondeuse manuelle'), coupe: [1.3, 3.7], surfaceMax: 150,
  },
  filaire: {
    type: 'filaire', label: 'Tondeuse électrique filaire 1300 W, 34 cm', marque: 'Bosch UniversalRotak', prix: 129.9,
    url: url('Bosch UniversalRotak 34-405'), coupe: [2.5, 7], surfaceMax: 400,
  },
  batterie: {
    type: 'batterie', label: 'Tondeuse à batterie 40 V, 35 cm', marque: 'Greenworks', prix: 219.9,
    url: url('Greenworks G40LM35 tondeuse batterie 40V'), coupe: [2, 7], surfaceMax: 500, mulching: true,
  },
  tractee: {
    type: 'batterie', label: 'Tondeuse autotractée à batterie 40 V, 46 cm', marque: 'Greenworks', prix: 499,
    url: url('Greenworks GD40LM46SP tondeuse autotractée 40V'), coupe: [2.5, 8], surfaceMin: 200, surfaceMax: 650, mulching: true,
  },
  robot: {
    type: 'robot', label: 'Robot tondeuse sans fil périphérique', marque: 'Ecovacs GOAT O800', prix: 699,
    url: url('Ecovacs GOAT O800 RTK robot tondeuse'), coupe: [3, 8], surfaceMax: 800, mulching: true, guidage: 'satellite_laser',
  },
  robotGrand: {
    type: 'robot', label: 'Robot tondeuse sans fil périphérique', marque: 'Ecovacs GOAT A1600', prix: 1499,
    url: url('Ecovacs GOAT A1600 LiDAR robot tondeuse'), coupe: [3, 9], surfaceMin: 800, surfaceMax: 1600, mulching: true, guidage: 'laser',
  },
  robotTresGrand: {
    type: 'robot', label: 'Robot tondeuse sans fil périphérique', marque: 'Ecovacs GOAT A3000', prix: 2299,
    url: url('Ecovacs GOAT A3000 LiDAR robot tondeuse'), coupe: [3, 9], surfaceMin: 1600, surfaceMax: 3000, mulching: true, guidage: 'laser',
  },
};

// Robots qui se relient à l'app (équipements connectés, Premium), proposés par le seul guide « Quel robot tondeuse choisir ? »
// (scripts/choixRobot.mjs) : ils coupent court, l'app ne les choisit donc jamais d'elle-même. Fiches de husqvarna.com/fr et de
// gardena.com/fr lues le 30/12/2026.
export const ROBOTS_RELIES = [
  { marque: 'Husqvarna Automower Aspire R4', url: url('Husqvarna Automower Aspire R4'), coupe: [2, 4.5], surfaceMax: 400, guidage: 'cable' },
  { marque: 'GARDENA smart SILENO free', url: url('GARDENA smart SILENO free'), coupe: [2.5, 4.5], surfaceMax: 1200, surfaces: 'de 600 à 1 200 m² selon le modèle', guidage: 'satellite' },
  { marque: 'Husqvarna Automower 320 NERA', url: url('Husqvarna Automower 320 NERA'), coupe: [2, 6], surfaceMax: 3300, guidage: 'satellite' },
];

// ─────────────────────────────────────────────────────────────────────────────
// CATALOGUE
// Structure : AMAZON_PRODUCTS[actionKey].tiers[tier]
// actionKey doit correspondre aux clés de planEntretien.js
// ─────────────────────────────────────────────────────────────────────────────

const AMAZON_PRODUCTS = {

  // ══════════════════════════════════════════════════════════════
  // ENGRAIS STARTER — Fév/Mars
  // ratioGM2 : grammes par m²  |  conditionnement : g par sac
  // ══════════════════════════════════════════════════════════════
  engraisStarter: {
    label: 'Engrais Starter',
    ratioGM2: 35,
    conditionnement: 5000,
    tiers: {
      eco: {
        label: 'Engrais universel NPK basique',
        marque: 'Botanic',
        prix: 14.9,
        url: url('engrais starter gazon NPK'),
      },
      standard: {
        label: 'Engrais NPK 12-5-5 organo-minéral',
        marque: 'Vilmorin',
        prix: 21.9,
        url: url('engrais NPK 12-5-5 gazon'),
      },
      qualite: {
        label: 'Engrais organique libération lente',
        marque: 'Oscorna',
        prix: 19.9,
        url: url('engrais organique gazon printemps'),
      },
      premium: {
        label: 'Engrais professionnel bio-stimulé NPK+oligo',
        marque: 'ICL',
        prix: 54.9,
        url: url('engrais professionnel gazon'),
      },
    },
    accessoires: {
      epandeur: {
        label: 'Épandeur à gazon réglable',
        marque: 'Terre Jardin',
        prix: 24.9,
        url: url('épandeur gazon réglable'),
      },
    },
  },

  // ══════════════════════════════════════════════════════════════
  // ENGRAIS ÉTÉ — Mai/Juin
  // ══════════════════════════════════════════════════════════════
  engraisEte: {
    label: 'Engrais Été',
    ratioGM2: 30,
    conditionnement: 5000,
    tiers: {
      eco: {
        label: 'Engrais été gazon longue durée',
        marque: 'Botanic',
        prix: 13.9,
        url: url('engrais été gazon NPK'),
      },
      standard: {
        label: 'Engrais NPK 15-5-10 longue durée',
        marque: 'Vilmorin',
        prix: 21.9,
        url: url('engrais longue durée gazon été'),
      },
      qualite: {
        label: 'Engrais summer organique résistance chaleur',
        marque: 'Fuxtec',
        prix: 31.9,
        url: url('engrais summer bio gazon'),
      },
      premium: {
        label: 'Engrais professionnel summer résistance sécheresse',
        marque: 'Barenbrug',
        prix: 59.9,
        url: url('engrais professionnel été gazon'),
      },
    },
  },

  // ══════════════════════════════════════════════════════════════
  // ENGRAIS AUTOMNE — Sept/Oct
  // ══════════════════════════════════════════════════════════════
  engraisAutomne: {
    label: 'Engrais Automne',
    ratioGM2: 40,
    conditionnement: 5000,
    tiers: {
      eco: {
        label: 'Engrais automne-hiver riche en potassium',
        marque: 'Lerava',
        prix: 12.9,
        url: url('engrais automne gazon potassium'),
      },
      standard: {
        label: 'Engrais NPK 5-10-25 automne',
        marque: 'Fuxtec',
        prix: 19.9,
        url: url('engrais NPK 5-10-25 automne'),
      },
      qualite: {
        label: 'Engrais organique automne longue durée',
        marque: 'Versando',
        prix: 29.9,
        url: url('engrais organique automne gazon'),
      },
      premium: {
        label: 'Engrais professionnel automne-hiver',
        marque: 'Plantemus',
        prix: 55.9,
        url: url('engrais professionnel automne gazon'),
      },
    },
  },

  // ══════════════════════════════════════════════════════════════
  // CHAULAGE — à l'automne, seulement si le pH est sous 6 (base : pH & Amendements)
  // chaux dolomitique 40-60 g/m² entre pH 5 et 6 · conditionnement : 10kg
  // ══════════════════════════════════════════════════════════════
  chaulage: {
    label: 'Chaulage (sol acide)',
    ratioGM2: 50,
    conditionnement: 10000,
    tiers: {
      eco: {
        label: 'Chaux magnésienne jardin',
        marque: 'Dolomitkalk',
        prix: 9.9,
        url: url('chaux magnésienne jardin gazon'),
      },
      standard: {
        label: 'Chaux magnésienne enrichie oligo-éléments',
        marque: 'Solabiol',
        prix: 14.9,
        url: url('chaux magnésienne gazon hiver'),
      },
      // Pas de gamme qualité ni premium identifiée → standard
    },
  },

  // ══════════════════════════════════════════════════════════════
  // ANTI-MOUSSE — Mars/Avr/Sept
  // ratioMlM2 : ml par m²  |  conditionnement : ml par bidon
  // ══════════════════════════════════════════════════════════════
  antiMousse: {
    label: 'Anti-mousse',
    ratioMlM2: 20,
    conditionnement: 1000,
    tiers: {
      eco: {
        label: 'Anti-mousse liquide concentré',
        marque: 'Gamm Vert',
        prix: 11.9,
        url: url('anti mousse gazon liquide'),
      },
      standard: {
        label: "Anti-mousse prêt à l'emploi",
        marque: 'Roundup',
        prix: 18.9,
        url: url('anti-mousse gazon ready to use'),
      },
      qualite: {
        label: 'Anti-mousse professionnel sulfate de fer',
        marque: 'Solabiol',
        prix: 29.9,
        url: url('anti mousse professionnel gazon fer'),
      },
      premium: {
        label: 'Anti-mousse professionnel longue durée',
        marque: 'Croqmousse',
        prix: 49.9,
        url: url('anti-mousse professionnel longue durée'),
      },
    },
  },

  // ══════════════════════════════════════════════════════════════
  // DÉSHERBAGE MANUEL — Avr→Oct
  // Outils uniquement : les désherbants chimiques de synthèse sont interdits
  // aux particuliers depuis le 01/01/2019 (loi Labbé)
  // ══════════════════════════════════════════════════════════════
  desherbage: {
    label: 'Désherbage manuel',
    tiers: {
      eco: {
        label: 'Couteau désherbeur inox',
        marque: 'Gardena',
        prix: 9.9,
        url: url('couteau désherbeur gazon inox'),
      },
      standard: {
        label: 'Gouge à désherber (pissenlits, plantains)',
        marque: 'Fiskars',
        prix: 14.9,
        url: url('gouge désherbeuse pissenlit'),
      },
      qualite: {
        label: 'Extracteur de racines à pédale',
        marque: 'Fiskars',
        prix: 39.9,
        url: url('extracteur racines mauvaises herbes pédale'),
      },
      premium: {
        label: 'Extracteur de racines Xact à long manche',
        marque: 'Fiskars',
        prix: 54.9,
        url: url('Fiskars Xact extracteur racines'),
      },
    },
  },

  // ══════════════════════════════════════════════════════════════
  // BIOSTIMULANT — Mars-Oct
  // ══════════════════════════════════════════════════════════════
  biostimulant: {
    label: 'Biostimulant',
    ratioMlM2: 5,
    conditionnement: 1000,
    tiers: {
      eco: {
        label: 'Biostimulant acides aminés',
        marque: 'MGI Developpement',
        prix: 12.9,
        url: url('biostimulant gazon acides aminés'),
      },
      standard: {
        // 🔵 À remplir — Algoplus algues + acides aminés
        label: 'Biostimulant racinaire algues + acides aminés',
        marque: 'Algoplus',
        prix: 22.9,
        url: url('biostimulant racinaire algues gazon'),
      },
      qualite: {
        // 🔵 À remplir — Compo Expert stress hydrique
        label: 'Biostimulant professionnel stress hydrique',
        marque: 'Compo Expert',
        prix: 34.9,
        url: url('biostimulant pro stress hydrique gazon'),
      },
      premium: {
        label: 'Biostimulant professionnel acides aminés+NPK',
        marque: 'Symbioethical',
        prix: 52.9,
        url: url('biostimulant professionnel gazon premium'),
      },
    },
  },

  // ══════════════════════════════════════════════════════════════
  // REGARNISSAGE — Mars-Mai / Août-Sept
  // tiers.qualite est un objet de variantes (sélection selon profil)
  // ══════════════════════════════════════════════════════════════
  regarnissage: {
    label: 'Semences regarnissage',
    ratioGM2: 35,
    conditionnement: 1000,
    // Graines du gazon en place, quel que soit le budget (base de connaissances, « Gazons Spécifiques ») : variante de la gamme
    // qualité ; aucune semence de bermuda au catalogue
    gazons: { sport: 'sport', ombre: 'ombre', rustique: 'secheresse', bermuda: null },
    tiers: {
      eco: {
        label: 'Semences regarnissage universel',
        marque: 'Vilmorin',
        prix: 8.9,
        url: url('semences regarnissage gazon universel'),
      },
      standard: {
        label: 'Semences gazon universel résistant',
        marque: 'Vilmorin',
        prix: 14.9,
        url: url('semences gazon universel résistant'),
      },
      // Variantes qualité selon profil — sélectionnées par selectionProduits.js
      qualite: {
        sport: {
          label: 'Semences gazon sport résistant au piétinement',
          marque: 'DLF',
          prix: 29.9,
          url: url('semences gazon sport résistant'),
        },
        ombre: {
          label: 'Semences gazon ombre et mi-ombre',
          marque: 'Vilmorin',
          prix: 24.9,
          url: url('semences gazon ombre fétuque'),
        },
        secheresse: {
          label: 'Semences gazon résistant à la sécheresse',
          marque: 'Lerava',
          prix: 27.9,
          url: url('semences gazon sécheresse résistant'),
        },
        universel: {
          label: 'Semences gazon qualité résistant',
          marque: 'Vilmorin',
          prix: 24.9,
          url: url('semences gazon résistant qualité'),
        },
      },
      premium: {
        label: 'Semences gazon pro germination rapide',
        marque: 'BHS',
        prix: 44.9,
        url: url('semences gazon professionnel germination'),
      },
    },
    accessoires: {
      rateauEco: {
        label: 'Râteau à gazon acier',
        marque: 'Vevor',
        prix: 14.9,
        url: url('râteau gazon acier dents souples'),
      },
      rateauStandard: {
        label: 'Râteau éventail ergonomique',
        marque: 'HFHOME',
        prix: 24.9,
        url: url('râteau éventail gazon ergonomique'),
      },
    },
  },

  // ══════════════════════════════════════════════════════════════
  // AÉRATION — Mars/Sept
  // ══════════════════════════════════════════════════════════════
  aeration: {
    label: 'Aération',
    type: 'materiel',
    tiers: {
      eco: {
        label: 'Aérateur manuel sandales à pointes',
        marque: 'Ohuhu',
        prix: 22.9,
        url: url('aerateur gazon sandales pointes'),
      },
      standard: {
        label: 'Aérateur rotatif gazon',
        marque: 'Wiltec',
        prix: 89.9,
        url: url('aerateur electrique gazon'),
      },
      qualite: {
        label: 'Aérateur rotatif gazon',
        marque: 'Wiltec',
        prix: 89.9,
        url: url('aerateur electrique gazon'),
      },
      premium: {
        label: 'Aérateur acier inoxydable professionnel',
        marque: 'Benelabel',
        prix: 249.9,
        url: url('aérateur thermique professionnel gazon'),
      },
    },
  },

  // ══════════════════════════════════════════════════════════════
  // VERTICUT / SCARIFICATION — Avr-Juin
  // ══════════════════════════════════════════════════════════════
  verticut: {
    label: 'Scarificateur',
    type: 'materiel',
    tiers: {
      eco: {
        label: 'Scarificateur manuel gazon',
        marque: 'Fiskars',
        prix: 29.9,
        url: url('scarificateur manuel gazon'),
      },
      standard: {
        label: 'Scarificateur électrique gazon',
        marque: 'Einhell',
        prix: 99.9,
        url: url('scarificateur electrique gazon'),
      },
      qualite: {
        label: 'Scarificateur électrique pro',
        marque: 'Gardena',
        prix: 159.9,
        url: url('scarificateur professionnel gazon électrique'),
      },
      premium: {
        label: 'Scarificateur thermique professionnel',
        marque: 'Husqvarna',
        prix: 349.9,
        url: url('scarificateur thermique pro gazon'),
      },
    },
  },

  // ══════════════════════════════════════════════════════════════
  // TONTE — Toute saison
  // Plusieurs modèles par gamme : hauteurs du gazon, surface et budget (choisirTondeuse, src/lib/tondeuses.mjs)
  // ══════════════════════════════════════════════════════════════
  tonte: {
    label: 'Tondeuse',
    type: 'materiel',
    tiers: {
      eco: [TONDEUSES.manuelle, TONDEUSES.filaire],
      standard: [TONDEUSES.filaire, TONDEUSES.batterie],
      qualite: [TONDEUSES.batterie, TONDEUSES.tractee],
      premium: [TONDEUSES.robot, TONDEUSES.robotGrand, TONDEUSES.robotTresGrand, TONDEUSES.tractee, TONDEUSES.batterie],
    },
  },
};

export default AMAZON_PRODUCTS;
