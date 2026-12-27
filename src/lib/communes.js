// src/lib/communes.js
// Commune du jardin : recherche par son nom ou son code postal (notre serveur, api/communes.cjs), commune d'une position, et
// champs gardés dans le profil. Une commune : { nom, detail, lat, lon, alt (mètres), pays (2 lettres), departement } ; pays,
// département et altitude décident de sa zone et de ses dates (src/lib/zonesClimat.json).
import CLIMAT from "./zonesClimat.json";
import { langueActive, t } from "./langue";
import { paysCouvert } from "./planEntretien";

// Communes trouvées, la meilleure en tête ; lève une erreur quand le service ne répond pas
export async function chercherCommunes(texte) {
  const r = await fetch(`/api/weather?commune=${encodeURIComponent(texte.trim())}&langue=${langueActive()}`);
  if (!r.ok) throw new Error(`Recherche de commune : HTTP ${r.status}`);
  return r.json();
}

// Commune voulue sans hésitation : la seule trouvée, ou la seule à porter ce nom dans un pays couvert (« Nantes », pas
// « Nantes-en-Ratier ») ; null s'il faut choisir. Même règle que la page « Le calendrier de ma pelouse »
const simple = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export function communeEvidente(saisie, trouvees) {
  const nom = simple(saisie).replace(/^.*\d{4,5} /, "");
  const memes = trouvees.length === 1 ? trouvees : trouvees.filter((c) => paysCouvert(c) && simple(c.nom) === nom);
  return memes.length === 1 ? memes[0] : null;
}

// Commune de ce nom la plus proche d'un point, à 30 km au plus
export async function communeDuPoint(nom, lat, lon) {
  const km = (c) => 111 * Math.hypot(c.lat - lat, (c.lon - lon) * Math.cos(lat * Math.PI / 180));
  return (await chercherCommunes(nom)).filter((c) => km(c) <= 30).sort((a, b) => km(a) - km(b))[0] || null;
}

// Commune de la position du téléphone, dont les coordonnées sont gardées : nom donné par OpenStreetMap, puis la recherche.
// Service qui ne répond pas : la position suffit pour la météo, le reste est complété à une prochaine ouverture (useProfile)
export async function communeDeLaPosition({ latitude: lat, longitude: lon }) {
  let a = {};
  try {
    a = (await (await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json`)).json()).address || {};
  } catch { /* nom générique */ }
  const nom = a.city || a.town || a.village || a.municipality || a.county || "";
  const position = { nom: nom || t("Ma position"), detail: "", lat, lon };
  try {
    const trouvee = nom && await communeDuPoint(nom, lat, lon);
    if (trouvee) return { ...trouvee, lat, lon };
    const pays = a.country_code?.toUpperCase() || null, regions = CLIMAT.pays[pays]?.regions || {};
    return { ...position, alt: null, pays, departement: [a.county, a.state].find((r) => r in regions) || a.county || "" };
  } catch { return position; }
}

// Commune choisie par un visiteur, gardée sur son appareil : retrouvée à sa prochaine visite, et par la fenêtre d'accueil quand
// il crée son compte (même clé que la page « Le calendrier de ma pelouse »)
const CLE_VISITEUR = "mg360_visiteur_commune";
export const communeVisiteur = () => { try { return JSON.parse(localStorage.getItem(CLE_VISITEUR)) || null; } catch { return null; } };
export const garderCommuneVisiteur = (c) => { try { localStorage.setItem(CLE_VISITEUR, JSON.stringify(c)); } catch { /* navigation privée */ } };

// Champs du profil pour une commune trouvée
export const lieuDuProfil = ({ nom, detail, lat, lon, alt, pays, departement }) => ({
  ville: [nom, detail].filter(Boolean).join(", "), lat, lon, alt, pays, departement, cityVerified: true, cityNotFound: false,
});
