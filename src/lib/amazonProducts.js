// ─────────────────────────────────────────────────────────────────────────────
// amazonProducts.js — Catalogue Amazon Affilié Mongazon360
// Tag: mongazon360-21 | Généré depuis MG360_Amazon_Catalogue.xlsx
//
// ✅ Option 1 active : tous les liens pointent vers une recherche Amazon (jamais obsolètes)
// 📌 Les ASINs sont conservés en référence pour la future migration vers PA API (Amazon Product API)
// ─────────────────────────────────────────────────────────────────────────────

const TAG = 'mongazon360-21';

/**
 * Construit l'URL Amazon affiliée.
 * Si l'ASIN est null ou invalide, redirige vers une recherche Amazon.
 */
// Option 1 — Liens de recherche uniquement (jamais obsolètes, zero maintenance ASIN)
// Quand la PA API sera activée (50+ abonnés Premium), basculer sur les ASINs.
const url = (asin, searchTerms) => {
  return `https://www.amazon.fr/s?k=${encodeURIComponent(searchTerms)}&tag=${TAG}`;
};

// Tondeuses (un même modèle sert à plusieurs gammes). coupe : hauteurs [min, max] en cm, relevées chez les fabricants et les
// vendeurs le 24/12/2026. Un gazon universel se tond à 5-6 cm au printemps et à 7-8 cm en canicule (base, « Tonte Précise ») :
// elles y arrivent toutes, sauf la tondeuse manuelle (3,7 cm au plus), gardée pour les gazons d'ornement.
const TONDEUSES = {
  manuelle: {
    asin: null, type: 'manuelle', label: 'Tondeuse manuelle hélicoïdale, 30 cm', marque: 'Einhell', prix: 61.9, commission: 0.07,
    url: url(null, 'Einhell GC-HM 300 tondeuse manuelle'), coupe: [1.3, 3.7], surfaceMax: 150,
  },
  filaire: {
    asin: null, type: 'filaire', label: 'Tondeuse électrique filaire 1300 W, 34 cm', marque: 'Bosch UniversalRotak', prix: 129.9, commission: 0.07,
    url: url(null, 'Bosch UniversalRotak 34-405'), coupe: [2.5, 7], surfaceMax: 400,
  },
  batterie: {
    asin: 'B06WW7CLX3', type: 'batterie', label: 'Tondeuse à batterie 40 V, 35 cm', marque: 'Greenworks', prix: 219.9, commission: 0.07,
    url: url('B06WW7CLX3', 'Greenworks G40LM35 tondeuse batterie 40V'), coupe: [2, 7], surfaceMax: 500, mulching: true,
  },
  tractee: {
    asin: null, type: 'batterie', label: 'Tondeuse autotractée à batterie 40 V, 46 cm', marque: 'Greenworks', prix: 499, commission: 0.07,
    url: url(null, 'Greenworks GD40LM46SP tondeuse autotractée 40V'), coupe: [2.5, 8], surfaceMin: 200, surfaceMax: 650, mulching: true,
  },
  robot: {
    asin: null, type: 'robot', label: 'Robot tondeuse sans fil périphérique', marque: 'Ecovacs GOAT O800', prix: 699, commission: 0.07,
    url: url(null, 'Ecovacs GOAT O800 RTK robot tondeuse'), coupe: [3, 8], surfaceMax: 800, mulching: true,
  },
  robotGrand: {
    asin: null, type: 'robot', label: 'Robot tondeuse sans fil périphérique', marque: 'Ecovacs GOAT A1600', prix: 1499, commission: 0.07,
    url: url(null, 'Ecovacs GOAT A1600 LiDAR robot tondeuse'), coupe: [3, 9], surfaceMin: 800, surfaceMax: 1600, mulching: true,
  },
  robotTresGrand: {
    asin: null, type: 'robot', label: 'Robot tondeuse sans fil périphérique', marque: 'Ecovacs GOAT A3000', prix: 2299, commission: 0.07,
    url: url(null, 'Ecovacs GOAT A3000 LiDAR robot tondeuse'), coupe: [3, 9], surfaceMin: 1600, surfaceMax: 3000, mulching: true,
  },
};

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
        asin: 'B01MUDP7UQ',
        label: 'Engrais universel NPK basique',
        marque: 'Botanic',
        prix: 14.9,
        commission: 0.04,
        url: url('B01MUDP7UQ', 'engrais starter gazon NPK'),
      },
      standard: {
        asin: 'B071YM1LRH',
        label: 'Engrais NPK 12-5-5 organo-minéral',
        marque: 'Vilmorin',
        prix: 21.9,
        commission: 0.04,
        url: url('B071YM1LRH', 'engrais NPK 12-5-5 gazon'),
      },
      qualite: {
        asin: 'B07PRJYN8S',
        label: 'Engrais organique libération lente',
        marque: 'Oscorna',
        prix: 19.9,
        commission: 0.04,
        url: url('B07PRJYN8S', 'engrais organique gazon printemps'),
      },
      premium: {
        asin: 'B0DWWXL8NT',
        label: 'Engrais professionnel bio-stimulé NPK+oligo',
        marque: 'ICL',
        prix: 54.9,
        commission: 0.04,
        url: url('B0DWWXL8NT', 'engrais professionnel gazon'),
      },
    },
    accessoires: {
      epandeur: {
        asin: 'B07S2C4THM',
        label: 'Épandeur à gazon réglable',
        marque: 'Terre Jardin',
        prix: 24.9,
        commission: 0.07,
        url: url('B07S2C4THM', 'épandeur gazon réglable'),
        ctaSi: 'pas_epandeur', // afficher si profile.materiel?.epandeur !== true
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
        asin: 'B0F4XM96P7',
        label: 'Engrais été gazon longue durée',
        marque: 'Botanic',
        prix: 13.9,
        commission: 0.04,
        url: url('B0F4XM96P7', 'engrais été gazon NPK'),
      },
      standard: {
        asin: 'B071YM1LRH',
        label: 'Engrais NPK 15-5-10 longue durée',
        marque: 'Vilmorin',
        prix: 21.9,
        commission: 0.04,
        url: url('B071YM1LRH', 'engrais longue durée gazon été'),
      },
      qualite: {
        asin: 'B0GGGXMLZP',
        label: 'Engrais summer organique résistance chaleur',
        marque: 'Fuxtec',
        prix: 31.9,
        commission: 0.04,
        url: url('B0GGGXMLZP', 'engrais summer bio gazon'),
      },
      premium: {
        asin: 'B0BWNN57YY',
        label: 'Engrais professionnel summer résistance sécheresse',
        marque: 'Barenbrug',
        prix: 59.9,
        commission: 0.04,
        url: url('B0BWNN57YY', 'engrais professionnel été gazon'),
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
        asin: 'B09Q6GDGXF',
        label: 'Engrais automne-hiver riche en potassium',
        marque: 'Lerava',
        prix: 12.9,
        commission: 0.04,
        url: url('B09Q6GDGXF', 'engrais automne gazon potassium'),
      },
      standard: {
        asin: 'B0GGGXMLZP',
        label: 'Engrais NPK 5-10-25 automne',
        marque: 'Fuxtec',
        prix: 19.9,
        commission: 0.04,
        url: url('B0GGGXMLZP', 'engrais NPK 5-10-25 automne'),
      },
      qualite: {
        asin: 'B071YM1LRH',
        label: 'Engrais organique automne longue durée',
        marque: 'Versando',
        prix: 29.9,
        commission: 0.04,
        url: url('B071YM1LRH', 'engrais organique automne gazon'),
      },
      premium: {
        asin: 'B0CVQDL3KP',
        label: 'Engrais professionnel automne-hiver',
        marque: 'Plantemus',
        prix: 55.9,
        commission: 0.04,
        url: url('B0CVQDL3KP', 'engrais professionnel automne gazon'),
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
        asin: 'B0CWPGDJ9Z',
        label: 'Chaux magnésienne jardin',
        marque: 'Dolomitkalk',
        prix: 9.9,
        commission: 0.04,
        url: url('B0CWPGDJ9Z', 'chaux magnésienne jardin gazon'),
      },
      standard: {
        asin: 'B07QLJMTFS',
        label: 'Chaux magnésienne enrichie oligo-éléments',
        marque: 'Solabiol',
        prix: 14.9,
        commission: 0.04,
        url: url('B07QLJMTFS', 'chaux magnésienne gazon hiver'),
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
        asin: 'B07CHGZ9PQ',
        label: 'Anti-mousse liquide concentré',
        marque: 'Gamm Vert',
        prix: 11.9,
        commission: 0.04,
        url: url('B07CHGZ9PQ', 'anti mousse gazon liquide'),
      },
      standard: {
        asin: 'B08XN51Z83',
        label: "Anti-mousse prêt à l'emploi",
        marque: 'Roundup',
        prix: 18.9,
        commission: 0.04,
        url: url('B08XN51Z83', 'anti-mousse gazon ready to use'),
      },
      qualite: {
        asin: 'B085WQ7Q62',
        label: 'Anti-mousse professionnel sulfate de fer',
        marque: 'Solabiol',
        prix: 29.9,
        commission: 0.04,
        url: url('B085WQ7Q62', 'anti mousse professionnel gazon fer'),
      },
      premium: {
        asin: 'B0DK5T1QL1',
        label: 'Anti-mousse professionnel longue durée',
        marque: 'Croqmousse',
        prix: 49.9,
        commission: 0.04,
        url: url('B0DK5T1QL1', 'anti-mousse professionnel longue durée'),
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
        asin: null,
        label: 'Couteau désherbeur inox',
        marque: 'Gardena',
        prix: 9.9,
        commission: 0.07,
        url: url(null, 'couteau désherbeur gazon inox'),
      },
      standard: {
        asin: null,
        label: 'Gouge à désherber (pissenlits, plantains)',
        marque: 'Fiskars',
        prix: 14.9,
        commission: 0.07,
        url: url(null, 'gouge désherbeuse pissenlit'),
      },
      qualite: {
        asin: null,
        label: 'Extracteur de racines à pédale',
        marque: 'Fiskars',
        prix: 39.9,
        commission: 0.07,
        url: url(null, 'extracteur racines mauvaises herbes pédale'),
      },
      premium: {
        asin: null,
        label: 'Extracteur de racines Xact à long manche',
        marque: 'Fiskars',
        prix: 54.9,
        commission: 0.07,
        url: url(null, 'Fiskars Xact extracteur racines'),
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
        asin: 'B08TRGHK16',
        label: 'Biostimulant acides aminés',
        marque: 'MGI Developpement',
        prix: 12.9,
        commission: 0.04,
        url: url('B08TRGHK16', 'biostimulant gazon acides aminés'),
      },
      standard: {
        asin: null, // 🔵 À remplir — Algoplus algues + acides aminés
        label: 'Biostimulant racinaire algues + acides aminés',
        marque: 'Algoplus',
        prix: 22.9,
        commission: 0.04,
        url: url(null, 'biostimulant racinaire algues gazon'),
      },
      qualite: {
        asin: null, // 🔵 À remplir — Compo Expert stress hydrique
        label: 'Biostimulant professionnel stress hydrique',
        marque: 'Compo Expert',
        prix: 34.9,
        commission: 0.04,
        url: url(null, 'biostimulant pro stress hydrique gazon'),
      },
      premium: {
        asin: 'B0854KJDS1',
        label: 'Biostimulant professionnel acides aminés+NPK',
        marque: 'Symbioethical',
        prix: 52.9,
        commission: 0.04,
        url: url('B0854KJDS1', 'biostimulant professionnel gazon premium'),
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
    tiers: {
      eco: {
        asin: 'B0721LYLZK',
        label: 'Semences regarnissage universel',
        marque: 'Vilmorin',
        prix: 8.9,
        commission: 0.04,
        url: url('B0721LYLZK', 'semences regarnissage gazon universel'),
      },
      standard: {
        asin: 'B0721LYLZK',
        label: 'Semences gazon universel résistant',
        marque: 'Vilmorin',
        prix: 14.9,
        commission: 0.04,
        url: url('B0721LYLZK', 'semences gazon universel résistant'),
      },
      // Variantes qualité selon profil — sélectionnées par selectionProduits.js
      qualite: {
        sport: {
          asin: 'B06WW7CLX3',
          label: 'Semences gazon sport résistant au piétinement',
          marque: 'DLF',
          prix: 29.9,
          commission: 0.04,
          url: url('B06WW7CLX3', 'semences gazon sport résistant'),
        },
        ombre: {
          asin: 'B07RHTN6P3',
          label: 'Semences gazon ombre et mi-ombre',
          marque: 'Vilmorin',
          prix: 24.9,
          commission: 0.04,
          url: url('B07RHTN6P3', 'semences gazon ombre fétuque'),
        },
        secheresse: {
          asin: 'B0DLKQJ4YJ',
          label: 'Semences gazon résistant à la sécheresse',
          marque: 'Lerava',
          prix: 27.9,
          commission: 0.04,
          url: url('B0DLKQJ4YJ', 'semences gazon sécheresse résistant'),
        },
        universel: {
          asin: 'B07RHTN6P3',
          label: 'Semences gazon qualité résistant',
          marque: 'Vilmorin',
          prix: 24.9,
          commission: 0.04,
          url: url('B07RHTN6P3', 'semences gazon résistant qualité'),
        },
      },
      premium: {
        asin: 'B08BS198BR',
        label: 'Semences gazon pro germination rapide',
        marque: 'BHS',
        prix: 44.9,
        commission: 0.04,
        url: url('B08BS198BR', 'semences gazon professionnel germination'),
      },
    },
    accessoires: {
      rateauEco: {
        asin: 'B0DZ27Z7BW',
        label: 'Râteau à gazon acier',
        marque: 'Vevor',
        prix: 14.9,
        commission: 0.06,
        url: url('B0DZ27Z7BW', 'râteau gazon acier dents souples'),
      },
      rateauStandard: {
        asin: 'B0GDFQ1156',
        label: 'Râteau éventail ergonomique',
        marque: 'HFHOME',
        prix: 24.9,
        commission: 0.06,
        url: url('B0GDFQ1156', 'râteau éventail gazon ergonomique'),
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
        asin: 'B094D67G76',
        label: 'Aérateur manuel sandales à pointes',
        marque: 'Ohuhu',
        prix: 22.9,
        commission: 0.06,
        url: url('B094D67G76', 'aerateur gazon sandales pointes'),
      },
      standard: {
        asin: 'B0D9885W95',
        label: 'Aérateur rotatif gazon',
        marque: 'Wiltec',
        prix: 89.9,
        commission: 0.07,
        url: url('B0D9885W95', 'aerateur electrique gazon'),
      },
      qualite: {
        asin: 'B0D9885W95',
        label: 'Aérateur rotatif gazon',
        marque: 'Wiltec',
        prix: 89.9,
        commission: 0.07,
        url: url('B0D9885W95', 'aerateur electrique gazon'),
      },
      premium: {
        asin: 'B0DHG2RYK1',
        label: 'Aérateur acier inoxydable professionnel',
        marque: 'Benelabel',
        prix: 249.9,
        commission: 0.07,
        url: url('B0DHG2RYK1', 'aérateur thermique professionnel gazon'),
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
        asin: 'B001UHO8O6',
        label: 'Scarificateur manuel gazon',
        marque: 'Fiskars',
        prix: 29.9,
        commission: 0.06,
        url: url('B001UHO8O6', 'scarificateur manuel gazon'),
      },
      standard: {
        asin: 'B001RB2LCG',
        label: 'Scarificateur électrique gazon',
        marque: 'Einhell',
        prix: 99.9,
        commission: 0.07,
        url: url('B001RB2LCG', 'scarificateur electrique gazon'),
      },
      qualite: {
        asin: 'B07L3JZD6D',
        label: 'Scarificateur électrique pro',
        marque: 'Gardena',
        prix: 159.9,
        commission: 0.07,
        url: url('B07L3JZD6D', 'scarificateur professionnel gazon électrique'),
      },
      premium: {
        asin: 'B01BBYYV3K',
        label: 'Scarificateur thermique professionnel',
        marque: 'Husqvarna',
        prix: 349.9,
        commission: 0.07,
        url: url('B01BBYYV3K', 'scarificateur thermique pro gazon'),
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
    accessoires: {
      raclette: {
        asin: null, // 🔵 À remplir — Relaxdays/Wolf raclette caoutchouc
        label: 'Raclette gazon caoutchouc résidus tonte',
        marque: 'Relaxdays',
        prix: 19.9,
        commission: 0.06,
        url: url(null, 'raclette gazon caoutchouc résidus tonte'),
      },
      ramasse: {
        asin: null, // 🔵 À remplir — Wolf/Gardena ramasse-gazon rouleaux
        label: 'Ramasse-gazon à rouleaux',
        marque: 'Wolf',
        prix: 39.9,
        commission: 0.06,
        url: url(null, 'ramasse gazon rouleaux résidus'),
      },
      souffleur: {
        standard: {
          asin: 'B07MY66F7W',
          label: 'Souffleur/aspirateur feuilles électrique',
          marque: 'Black+Decker',
          prix: 90.15,
          commission: 0.07,
          url: url('B07MY66F7W', 'souffleur aspirateur gazon feuilles electrique'),
        },
        premium: {
          asin: 'B0CGRN2KSQ',
          label: 'Souffleur thermique professionnel',
          marque: 'Fuxtec',
          prix: 199.9,
          commission: 0.07,
          url: url('B0CGRN2KSQ', 'souffleur thermique pro gazon feuilles'),
        },
      },
    },
  },
};

export default AMAZON_PRODUCTS;
