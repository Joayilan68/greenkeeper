// Heure au jardin, et non celle du téléphone, qui peut être en voyage : heure de Paris, la même dans tous les pays couverts
// sauf l'Irlande (une heure de moins : « fuseau » de src/lib/zonesClimat.json)
import CLIMAT from "./zonesClimat.json";

const PARIS = "Europe/Paris";
const fuseau = (lieu) => CLIMAT.pays[lieu?.pays]?.fuseau || PARIS;
export const heureJardin = (lieu, date = new Date()) => parseInt(date.toLocaleTimeString("sv-SE", { timeZone: fuseau(lieu) }), 10);
export const heureDeParis = (lieu) => fuseau(lieu) === PARIS;
