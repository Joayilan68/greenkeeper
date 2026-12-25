// Heure au jardin, et non celle du téléphone, qui peut être en voyage : heure de Paris, la même dans tous les pays couverts
// sauf l'Irlande (une heure de moins)
export const heureJardin = (date = new Date()) => parseInt(date.toLocaleTimeString("sv-SE", { timeZone: "Europe/Paris" }), 10);
