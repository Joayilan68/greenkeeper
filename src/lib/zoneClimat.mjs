// src/lib/zoneClimat.mjs
// Zone climatique d'un lieu, d'après les règles de la base de connaissances (src/lib/zonesClimat.json, passé en paramètre).
// Module sans dépendance : importé par l'app, et ses fonctions sont écrites telles quelles dans la page « Le calendrier de ma
// pelouse » (scripts/calendrierPelouse.mjs). Le serveur applique les mêmes règles (zoneDuJardin, api/parcoursEngine.cjs).

// France : première règle qui convient (une borne absente n'écarte aucun lieu : comparer à undefined donne toujours faux)
export function zoneDe(climat, lat, lon) {
  const regle = climat.france.find((r) => !(lat < r.latMin || lat > r.latMax || lat >= r.latSous || lat <= r.latSur
    || lon < r.lonMin || lon > r.lonMax || lon >= r.lonSous || lon <= r.lonSur));
  return regle ? regle.zone : climat.defaut;
}

// Lieu trouvé par la recherche de communes : { lat, lon, pays (code à 2 lettres), departement } ; null = pays non couvert.
// Hors de France : zone du pays, ou celle de sa région quand elle en suit une autre (Länder ; Ardennes belges, sous une latitude)
export function zoneDuLieu(climat, lieu) {
  const pays = climat.pays[lieu.pays];
  if (!pays) return null;
  if (!pays.zone) return zoneDe(climat, lieu.lat, lieu.lon);
  const [zone, latSous] = (pays.regions || {})[lieu.departement] || [];
  return zone && !(lieu.lat >= latSous) ? zone : pays.zone;
}

// Dates d'une zone à l'altitude du jardin (base, « Pays et zones » n° 11) : jours de décalage par tranche de 100 m au-dessus de
// 200 m, arrondis au jour ; au-delà de 1 500 m, celles de 1 500 m (l'app prévient). retard : jours dont la 1re tonte est retardée.
export function zoneEnAltitude(climat, zone, cle, alt) {
  const a = climat.altitude, tranches = Math.max(0, Math.min(alt || 0, a.max) - a.de) / 100;
  const decale = ([mois, jour], parTranche) => {
    const d = new Date(2001, mois - 1, jour + Math.round(parTranche * tranches));
    return [d.getMonth() + 1, d.getDate()];
  };
  const saison = (f, debut, fin) => ({ debutPossible: decale(f.debutPossible, debut), debutOptimal: decale(f.debutOptimal, debut), finOptimal: decale(f.finOptimal, fin) });
  return { ...zone, retard: Math.round(a.tonte * tranches), premiereTonte: decale(zone.premiereTonte, a.tonte),
    printemps: saison(zone.printemps, a.sud.includes(cle) ? a.debutPrintempsSud : a.debutPrintemps, a.finPrintemps),
    automne: saison(zone.automne, a.automne, a.automne) };
}

// Jardin d'un compte : pays inconnu (commune pas encore complétée) ou pas couvert (l'app cache alors ses dates) → règle de la France
export const zoneDuJardin = (climat, lieu) => zoneDuLieu(climat, lieu) || zoneDe(climat, lieu.lat, lieu.lon);
