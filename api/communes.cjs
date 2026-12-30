// api/communes.cjs
// Recherche de la commune d'un jardin par son nom ou son code postal (GET /api/weather?commune=…&langue=…), la même dans toute
// l'app et sur la page « Le calendrier de ma pelouse ». Service d'Open-Meteo avec la clé de notre abonnement : son accès sans
// clé est réservé aux usages non commerciaux. Chaque commune garde ce qui décide des dates du jardin (base de connaissances,
// onglet « Pays et zones » ; src/lib/zonesClimat.json) : pays, département ou province, altitude.

const PAYS = require("../src/lib/zonesClimat.json").pays;
const { PAYS_COUVERTS } = require("./parcoursEngine.cjs");

// Pays où l'on parle la langue de l'utilisateur : ses communes d'abord (un code postal ou un nom existe souvent dans deux pays),
// un code postal suivant l'ordre de la liste (« 1010 » en allemand : Vienne, puis Lausanne)
const LANGUES = { fr: ["FR", "BE", "LU", "CH", "MC"], en: ["IE"], de: ["DE", "AT", "CH", "LU"], nl: ["BE"] };

// « St Malo », « st-malo » → « Saint-Malo » ; en allemand « Sankt Vith », en néerlandais « Sint-Truiden »
const SAINT = { de: () => "Sankt ", nl: () => "Sint-", fr: (mot) => (/^sa?i?n?te/i.test(mot) ? "Sainte-" : "Saint-") };
const enToutesLettres = (nom, langue) => nom.replace(/\b(ste?|sainte?)[ .-]+(?=\S)/gi, (m, mot) => (SAINT[langue] || SAINT.fr)(mot));

// Code postal, avec ou sans la lettre du pays, seul ou suivi de la commune (« 51100 Reims ») ; 4 chiffres : Autriche, Belgique,
// Suisse, ou Luxembourg (« L-9990 » chez Open-Meteo)
function codePostal(texte) {
  const [, pays = "", code, nom] = texte.match(/^(?:(A|AT|B|BE|CH|D|DE|F|FR|L|LU)[- ]?)?(\d{4,5})(?:[ ,]+(\D.*))?$/i) || [];
  if (!code) return { nom: texte };
  return { nom, codes: /^L/i.test(pays) ? [`L-${code}`] : code.length === 4 && !pays ? [code, `L-${code}`] : [code] };
}

const REGION = ["FR", "BE", "IE"]; // précisées par leur département, leur province ou leur comté ; ailleurs, région, canton ou Land
function commune(x, langue) {
  const region = REGION.includes(x.country_code) && x.admin2 || x.admin1;
  return {
    nom: x.name,
    detail: [region !== x.name && region, (langue !== "fr" || x.country_code !== "FR") && x.country].filter(Boolean).join(", "),
    lat: x.latitude, lon: x.longitude, alt: x.elevation > -500 ? x.elevation : null, // -9999 : altitude inconnue
    pays: x.country_code, departement: [x.admin1_id, x.admin2_id].map((id) => PAYS[x.country_code]?.geonames?.[id]).find(Boolean) || x.admin2 || "",
  };
}

async function chercherCommunes(texte, langue, apiKey) {
  if (!(langue in LANGUES)) langue = "fr";
  // Pays couverts par l'app, et pays de la langue : le calendrier anglais ou allemand du site peut ouvrir avant l'app
  const couverte = (x) => PAYS_COUVERTS.includes(x.country_code) || LANGUES[langue].includes(x.country_code);
  const lire = async (nom, l) => {
    const r = await fetch(`https://customer-geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(nom)}&count=20&language=${l}`
      + `&format=json&apikey=${encodeURIComponent(apiKey)}`, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new Error(`Open-Meteo : HTTP ${r.status}`);
    return ((await r.json()).results || []).filter((x) => /^PPL/.test(x.feature_code)); // lieux habités seulement
  };
  const { nom, codes } = codePostal(texte.trim());
  const trouvees = nom ? await lire(enToutesLettres(nom, langue), langue) : [];
  // « Bruxelles » n'existe qu'en français chez Open-Meteo : nom français essayé quand la langue ne donne rien dans un pays couvert
  if (nom && langue !== "fr" && !trouvees.some(couverte)) trouvees.push(...await lire(enToutesLettres(nom, "fr"), "fr"));
  if (codes && !trouvees.some(couverte)) trouvees.push(...(await Promise.all(codes.map((code) => lire(code, langue)))).flat());

  // Pays couverts d'abord, code postal exact en tête ; un autre pays s'il répond le mieux au nom (« Montréal », « Londres »)
  const exact = (x) => Boolean(codes?.some((c) => x.postcodes?.includes(c))), sien = (x) => LANGUES[langue].includes(x.country_code);
  const rang = (x) => codes ? LANGUES[langue].indexOf(x.country_code) : 0;
  const couvertes = trouvees.filter(couverte).sort((a, b) => exact(b) - exact(a) || sien(b) - sien(a) || rang(a) - rang(b));
  const autres = !couvertes.length || (!codes && !couverte(trouvees[0])) ? trouvees.filter((x) => !couverte(x)).slice(0, 2) : [];
  const vues = new Set();
  const uniques = (l) => l.map((x) => commune(x, langue)).filter((c) => !vues.has(c.nom + c.detail) && vues.add(c.nom + c.detail));
  return [...uniques(couvertes).slice(0, (codes ? 12 : 6) - autres.length), ...uniques(autres)];
}

module.exports = { chercherCommunes };
