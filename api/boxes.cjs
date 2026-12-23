// api/boxes.cjs
// Box domotiques de l'utilisateur (src/lib/boxes.json) : Home Assistant et Jeedom. Une connexion (adresse de la box, clé
// créée par l'utilisateur) donne le robot, les vannes d'arrosage, le capteur de sol et la caméra que sa box connaît, quelle
// que soit leur marque. Une box = { contenu (appareils utilisables), robot, commanderRobot, vanne (fermée : oui, non ou
// inconnu), ouvrir, fermer, mesure (capteur), photo } ; arrosage : même forme que les marques de api/arrosages.cjs.
// Utilisé par api/equipements.cjs ; notices officielles relues le 23/12/2026. Rien n'est envoyé sans la validation de
// l'utilisateur, et une vanne n'est jamais ouverte avant que son arrêt soit programmé (equipements.cjs).

const https = require("https");
const dns = require("dns");
const net = require("net");
const zlib = require("zlib");
const { pipeline } = require("stream");

// ── Requête à une adresse saisie par l'utilisateur ──────────────────────────────────────────────
// En https seulement, jamais vers une adresse privée ou locale (vérifiée à la connexion : un nom de domaine peut changer
// d'adresse), sans suivre de redirection, réponse limitée en taille et en temps.
const PRIVEES = new net.BlockList();
for (const [ip, taille] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]]) PRIVEES.addSubnet(ip, taille, "ipv4");
const INTERNET_V6 = new net.BlockList();
INTERNET_V6.addSubnet("2000::", 3, "ipv6");
const TUNNELS_V6 = new net.BlockList(); // Teredo et 6to4 : une adresse IPv4 y est cachée
TUNNELS_V6.addSubnet("2001::", 32, "ipv6");
TUNNELS_V6.addSubnet("2002::", 16, "ipv6");
const publique = (ip) => net.isIPv4(ip) ? !PRIVEES.check(ip, "ipv4") : INTERNET_V6.check(ip, "ipv6") && !TUNNELS_V6.check(ip, "ipv6");

function resoudre(hote, options, suite) {
  dns.lookup(hote, { ...options, all: true }, (e, adresses) => {
    if (e) return suite(e);
    const sures = adresses.filter((a) => publique(a.address));
    if (!sures.length) return suite(Object.assign(new Error("adresse privée"), { code: "ADRESSE_LOCALE" }));
    return options.all ? suite(null, sures) : suite(null, sures[0].address, sures[0].family);
  });
}

// Adresse IP écrite telle quelle : jamais résolue, donc vérifiée ici
function adresseLocale(url) {
  const hote = url.hostname.replace(/^\[|\]$/g, "");
  return Boolean(net.isIP(hote)) && !publique(hote);
}

const LOCALE = "Cette adresse ne marche que chez toi : il faut celle qui ouvre ta box depuis l'extérieur (essaie-la sur ton téléphone, Wi-Fi coupé)";

// { statut, type, octets } ; « incertain » : la commande est peut-être passée malgré l'erreur (pas de réponse)
async function requete(nom, adresse, { json, entetes = {}, max = 8e6, delai = 5000 } = {}) {
  const url = new URL(adresse);
  if (url.protocol !== "https:" || adresseLocale(url)) throw new Error(LOCALE);
  const corps = json && JSON.stringify(json);
  try {
    const r = await new Promise((suite, echec) => {
      https.request(url, {
        method: corps ? "POST" : "GET", lookup: resoudre, signal: AbortSignal.timeout(delai),
        headers: { "Accept-Encoding": "gzip", ...(corps ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(corps) } : {}), ...entetes },
      }, suite).on("error", echec).end(corps);
    });
    const morceaux = [];
    let taille = 0;
    for await (const m of r.headers["content-encoding"] === "gzip" ? pipeline(r, zlib.createGunzip(), () => {}) : r) {
      taille += m.length;
      if (taille > max) throw Object.assign(new Error("réponse trop longue"), { code: "TROP_LONGUE" });
      morceaux.push(m);
    }
    return { statut: r.statusCode, type: String(r.headers["content-type"] || ""), octets: Buffer.concat(morceaux) };
  } catch (e) {
    const code = String(e.code || "");
    if (code === "ADRESSE_LOCALE") throw new Error(LOCALE);
    if (code === "ENOTFOUND") throw new Error("Adresse introuvable : vérifie l'adresse de ta box");
    if (code === "TROP_LONGUE") throw new Error(`Réponse de ${nom} trop lourde`);
    if (/CERT|SIGNATURE|SSL|EPROTO/.test(code)) throw new Error("Connexion sécurisée refusée : l'adresse doit être en https, avec un certificat valide");
    throw Object.assign(new Error(`${nom} ne répond pas : vérifie que ta box est allumée et joignable, puis réessaie`), { incertain: true });
  }
}

// Adresse saisie → adresse de la box, sans page ni paramètre (dossier : complément de l'adresse, chez Jeedom)
function adresseBox(texte, dossier = false) {
  const brut = String(texte || "").trim();
  let u = null;
  try { u = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(brut) ? brut : `https://${brut}`); } catch { /* illisible */ }
  if (!u || !/[.:]/.test(u.hostname)) throw new Error("Adresse de la box illisible : copie-la en entier, elle commence par https://");
  if (/\.(local|lan|home|internal|localdomain)$/i.test(u.hostname) || adresseLocale(u)) throw new Error(LOCALE);
  if (u.protocol !== "https:") throw new Error("L'adresse doit commencer par https:// : en http, ta clé circulerait sans protection");
  return u.origin + (dossier ? u.pathname.replace(/\/(index\.php|core\/).*$/i, "").replace(/\/+$/, "") : "");
}

const lireJson = (octets) => { try { return JSON.parse(octets.toString("utf8")); } catch { return null; } };
const sansAccent = (texte) => String(texte ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const SOL = /\b(soil|sol|terre|pelouse|gazon|lawn|moisture)\b/; // capteur planté dans la pelouse, d'après son nom sans accent
const MUET_MS = 24 * 3600 * 1000; // un capteur qui n'envoie plus rien depuis 24 h ne compte plus

// Liste triée par nom ; deux appareils du même nom sont distingués par leur identifiant
function nommer(liste) {
  const noms = liste.map((x) => x.nom);
  return liste.map((x) => ({ ...x, nom: noms.filter((n) => n === x.nom).length > 1 ? `${x.nom} (${x.id})` : x.nom }))
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr")).slice(0, 300);
}

// ── Home Assistant (developers.home-assistant.io, « REST API ») : jeton d'accès longue durée de l'utilisateur ─────────
const PHOTO_MAX = 4e6; // une réponse de l'app ne dépasse pas 4,5 Mo (Vercel)

async function homeassistant({ adresse, cle }, chemin, { photo = false, ...options } = {}) {
  const { statut, type, octets } = await requete("Home Assistant", `${adresse}/api/${chemin}`,
    { ...options, ...(photo ? { max: PHOTO_MAX, delai: 15000 } : {}), entetes: { Authorization: `Bearer ${cle}` } });
  if (statut === 401 || statut === 403) throw new Error("Home Assistant refuse ce jeton : crées-en un nouveau, puis reconnecte ta box");
  if (statut >= 500) throw Object.assign(new Error(`Home Assistant : erreur ${statut}, réessaie dans quelques minutes`), { incertain: true });
  if (statut === 400 && options.json) throw new Error("Home Assistant a refusé cette commande : essaie-la d'abord dans Home Assistant");
  if (statut === 404 && chemin !== "states") throw new Error("Appareil introuvable dans Home Assistant : choisis-le à nouveau dans « Mes équipements »");
  if (photo && statut === 200 && type.startsWith("image/")) return { type, octets };
  const d = !photo && statut < 300 ? lireJson(octets) : null;
  if (!d) throw new Error("Cette adresse ne répond pas comme Home Assistant : vérifie-la");
  return d;
}

const etatHa = (acces, id) => homeassistant(acces, `states/${encodeURIComponent(id)}`);
const actionHa = (acces, action, id) => homeassistant(acces, `services/${action}`, { json: { entity_id: id }, delai: 12000 });
const ACTIVITES_HA = { mowing: "mowing", docked: "parked_in_cs", returning: "going_home", idle: "stopped_in_garden" };
const FERMEE_HA = { closed: true, off: true, open: false, on: false, opening: false, closing: false };

// ── Jeedom (doc.jeedom.com, « API JSON-RPC ») : clé de l'utilisateur ; équipements et commandes, sans caméra ──────────
async function jeedom({ adresse, cle }, method, params = {}, delai) {
  const { statut, octets } = await requete("Jeedom", `${adresse}/core/api/jeeApi.php`,
    { delai, json: { jsonrpc: "2.0", id: "1", method, params: { apikey: cle, ...params } } });
  if (statut >= 500) throw Object.assign(new Error(`Jeedom : erreur ${statut}, réessaie dans quelques minutes`), { incertain: true });
  const d = statut < 300 ? lireJson(octets) : null;
  if (d?.error) {
    const m = String(d.error.message || "erreur");
    throw new Error(/api|acces|autoris|droit/.test(sansAccent(m))
      ? "Jeedom refuse cette clé : vérifie-la, et que l'API JSON-RPC est sur « Activé » (Réglages → Système → Configuration → API)" : `Jeedom : ${m.slice(0, 120)}`);
  }
  if (!d || !("result" in d)) throw new Error("Cette adresse ne répond pas comme Jeedom : vérifie-la, avec son complément (/jeedom) s'il y en a un");
  return d.result;
}

const liste = (x) => Array.isArray(x) ? x : x && typeof x === "object" ? Object.values(x) : [];
// Valeur d'une commande « info », avec sa date de relevé quand Jeedom la donne
async function valeurJeedom(acces, id) {
  const r = await jeedom(acces, "cmd::execCmd", { id });
  return r && typeof r === "object" ? { valeur: r.value ?? r.currentValue ?? r.state ?? null, date: r.collectDate } : { valeur: r ?? null };
}

const nombre = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
// Robot ramené aux valeurs du robot Automower (src/lib/robot.js) ; son planning reste dans l'app de sa marque
const robotBox = (lu) => ({ modele: null, activite: null, etat: null, batterie: null, erreur: 0, force: null, restriction: null,
  prochaine_tonte: null, hauteur: null, connecte: true, ...lu });

const BOXES = {
  homeassistant: {
    acces: ({ adresse, cle }) => ({ adresse: adresseBox(adresse), cle }),
    async contenu(acces) {
      const etats = liste(await homeassistant(acces, "states", { delai: 15000 }));
      const nom = (e) => String(e.attributes?.friendly_name || e.entity_id);
      const unite = (e) => String(e.attributes?.unit_of_measurement || "");
      const duSol = (e) => SOL.test(sansAccent(`${e.entity_id.replace(/[._]/g, " ")} ${nom(e)}`));
      const de = (domaine, garder = () => true) => nommer(etats.filter((e) => String(e?.entity_id).startsWith(`${domaine}.`) && garder(e))
        .map((e) => ({ id: e.entity_id, nom: nom(e) })));
      return {
        robots: de("lawn_mower"),
        vannes: de("valve", (e) => e.attributes?.device_class !== "gas"),
        interrupteurs: de("switch"),
        capteurs: de("sensor", (e) => unite(e) === "%" && (e.attributes?.device_class === "moisture" || duSol(e))),
        temperatures: de("sensor", (e) => /^°[CF]$/.test(unite(e)) && duSol(e)),
        cameras: de("camera"),
      };
    },
    async robot(acces, eq) {
      const { state, attributes: a } = await etatHa(acces, eq.appareil);
      return robotBox({ activite: ACTIVITES_HA[state] || null, etat: ["paused", "error"].includes(state) ? state : null,
        batterie: nombre(a?.battery_level), connecte: state !== "unavailable", commandes: ["rentrer", "tondre"] });
    },
    commanderRobot: (acces, eq, commande) => actionHa(acces, commande === "tondre" ? "lawn_mower/start_mowing" : "lawn_mower/dock", eq.appareil),
    vanne: async (acces, z) => FERMEE_HA[(await etatHa(acces, z.id)).state] ?? null,
    ouvrir: (acces, z) => actionHa(acces, z.id.startsWith("valve.") ? "valve/open_valve" : "switch/turn_on", z.id),
    fermer: (acces, z) => actionHa(acces, z.id.startsWith("valve.") ? "valve/close_valve" : "switch/turn_off", z.id),
    async mesure(acces, id) {
      const e = await etatHa(acces, id), v = nombre(e.state);
      if (!(Date.now() - Date.parse(e.last_reported || e.last_updated) < MUET_MS)) return null;
      return v !== null && e.attributes?.unit_of_measurement === "°F" ? (v - 32) * 5 / 9 : v;
    },
    photo: (acces, id) => homeassistant(acces, `camera_proxy/${encodeURIComponent(id)}`, { photo: true }),
  },

  jeedom: {
    acces: ({ adresse, cle }) => ({ adresse: adresseBox(adresse, true), cle }),
    async contenu(acces) {
      const [equipements, commandes] = (await Promise.all([jeedom(acces, "eqLogic::all", {}, 15000), jeedom(acces, "cmd::all", {}, 15000)])).map(liste);
      if (!equipements.length) throw new Error("Cette clé ne voit aucun équipement : donne à cet utilisateur des droits sur tes équipements dans Jeedom");
      if (!commandes.some((c) => c?.eqLogic_id && c?.type)) {
        // Forme inattendue : signalée avec les noms des champs seulement, jamais leurs valeurs
        throw Object.assign(new Error("Le contenu de ta box n'a pas pu être lu : c'est signalé, nous corrigeons vite"), { aSignaler: `Champs reçus : ${Object.keys(commandes[0] || {}).slice(0, 40).join(", ") || "aucun"}` });
      }
      const trouves = { robots: [], vannes: [], interrupteurs: [], capteurs: [], temperatures: [], cameras: [] };
      for (const e of equipements.filter((x) => !["0", "false"].includes(String(x?.isEnable)))) {
        const id = String(e.id), nom = String(e.name || `Équipement ${id}`), texte = sansAccent(`${nom} ${e.eqType_name || ""}`);
        const siennes = commandes.filter((c) => String(c?.eqLogic_id) === id);
        // Commande trouvée par son type générique, sinon par son nom quand l'utilisateur n'a pas réglé de type
        const commande = (type, generique, motif) => {
          const c = siennes.find((x) => x.type === type && generique && x.generic_type === generique)
            || (motif && siennes.find((x) => x.type === type && /^(GENERIC.*)?$/.test(x.generic_type || "") && motif.test(sansAccent(x.name))));
          return c ? String(c.id) : null;
        };
        const rentrer = commande("action", "DOCK", /tond|mower|landroid/.test(texte) ? /^(retour|rentrer|base|dock|park|home)/ : null);
        const ouvrir = commande("action", "ENERGY_ON", /^(on|ouvrir|ouverture|open|marche|allumer|activer)$/);
        const fermer = commande("action", "ENERGY_OFF", /^(off|fermer|fermeture|close|arret|eteindre|desactiver)$/);
        const etat = commande("info", "ENERGY_STATE", /^(etat|state|statut|status)$/);
        if (rentrer) trouves.robots.push({ id, nom, cmds: { rentrer, tondre: commande("action", null, /^(tondre|demarrer|start|lancer|mow)/),
          base: commande("info", "DOCK_STATE"), etat: commande("info", null, /^(etat|state|statut|status|activite)/), batterie: commande("info", "BATTERY", /^batter/) } });
        else if (ouvrir && fermer && etat) trouves[/vanne|valve|arros|irrig|goutte|pelouse|gazon/.test(texte) ? "vannes" : "interrupteurs"].push({ id, nom, cmds: { ouvrir, fermer, etat } });
        for (const c of siennes.filter((x) => x.type === "info" && SOL.test(sansAccent(`${texte} ${x.name}`)))) {
          const mesure = { id: String(c.id), nom: `${nom} · ${c.name}` };
          if (c.generic_type === "HUMIDITY" || (c.unite === "%" && /humid|moist/.test(sansAccent(c.name)))) trouves.capteurs.push(mesure);
          else if (c.generic_type === "TEMPERATURE" || /^temperature/.test(sansAccent(c.name))) trouves.temperatures.push(mesure);
        }
      }
      return Object.fromEntries(Object.entries(trouves).map(([quoi, l]) => [quoi, nommer(l)]));
    },
    async robot(acces, eq) {
      const { cmds } = eq.mesures;
      const [base, etat, batterie] = await Promise.all([cmds.base, cmds.etat, cmds.batterie].map(async (id) => id ? (await valeurJeedom(acces, id)).valeur : null));
      const mots = sansAccent(etat);
      return robotBox({
        activite: /retour|return|going/.test(mots) ? "going_home" : /charg/.test(mots) ? "charging" : Number(base) > 0 ? "parked_in_cs"
          : /ton[dt]|mow|cut|coupe/.test(mots) ? "mowing" : /base|dock|park|gare/.test(mots) ? "parked_in_cs" : nombre(base) === 0 ? "hors_base" : null,
        etat: /err|bloqu|fault|trap/.test(mots) ? "error" : /paus/.test(mots) ? "paused" : null, batterie: nombre(batterie),
        commandes: ["rentrer", ...(cmds.tondre ? ["tondre"] : [])], cmds,
      });
    },
    commanderRobot: (acces, eq, commande) => jeedom(acces, "cmd::execCmd", { id: eq.mesures.cmds[commande] }, 12000),
    async vanne(acces, z) {
      const { valeur: v } = await valeurJeedom(acces, z.cmds.etat);
      if (nombre(v) !== null || typeof v === "boolean") return Number(v) === 0;
      return /^(off|clos|ferm)/.test(sansAccent(v)) ? true : /^(on|open|ouv)/.test(sansAccent(v)) ? false : null;
    },
    ouvrir: (acces, z) => jeedom(acces, "cmd::execCmd", { id: z.cmds.ouvrir }, 12000),
    fermer: (acces, z) => jeedom(acces, "cmd::execCmd", { id: z.cmds.fermer }, 12000),
    async mesure(acces, id) {
      const { valeur, date } = await valeurJeedom(acces, id);
      return Date.now() - Date.parse(date) > MUET_MS ? null : nombre(valeur);
    },
  },
};

// ── Arrosage d'une box : vannes et capteur de sol choisis par l'utilisateur, gardés dans les mesures de l'équipement ────
for (const box of Object.values(BOXES)) {
  const vanne = (eq, zone) => eq.mesures.zones.find((z) => z.id === zone);
  box.arrosage = {
    async programmateurs(acces, eq) {
      const { zones, capteurs } = eq.mesures;
      const [etats, humidite, temperature] = await Promise.all([
        Promise.all(zones.map((z) => box.vanne(acces, z))),
        capteurs?.humidite ? box.mesure(acces, capteurs.humidite) : null,
        capteurs?.temperature ? box.mesure(acces, capteurs.temperature).catch(() => null) : null,
      ]);
      const arrondi = (v) => v === null ? null : Math.round(v * 10) / 10;
      return [{ id: eq.appareil, nom: eq.nom, zones, capteurs, enLigne: !zones.length || etats.some((e) => e !== null),
        capteur: humidite === null ? null : { humidite: arrondi(humidite), temperature: arrondi(temperature), at: new Date().toISOString() } }];
    },
    // Box et vanne jointes avant d'ouvrir l'eau : une panne s'arrête là, sans rien d'ouvert à vérifier ensuite
    async arroser(acces, eq, zone) {
      let fermee;
      try { fermee = await box.vanne(acces, vanne(eq, zone)); } catch (e) { throw new Error(e.message); }
      if (fermee === null) throw new Error("Ta box ne voit pas cette vanne en ce moment : l'app ne l'ouvre pas, faute de pouvoir vérifier sa fermeture");
      await box.ouvrir(acces, vanne(eq, zone));
    },
    arreter: (acces, eq, zone) => box.fermer(acces, vanne(eq, zone)),
    ferme: (acces, eq, zone) => box.vanne(acces, vanne(eq, zone)),
  };
}

module.exports = { BOXES };
