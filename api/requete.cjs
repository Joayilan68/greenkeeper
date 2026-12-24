// api/requete.cjs
// Requête à une adresse qui ne vient pas de nous : box domotique saisie par l'utilisateur (api/boxes.cjs), photo donnée par
// la marque de sa caméra (api/cameras.cjs). En https seulement, jamais vers une adresse privée ou locale (vérifiée à la
// connexion : un nom de domaine peut changer d'adresse), sans suivre de redirection, réponse limitée en taille et en temps.

const https = require("https");
const dns = require("dns");
const net = require("net");
const zlib = require("zlib");
const { pipeline } = require("stream");
const { aTraduire } = require("./langue.cjs");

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

// Messages montrés à l'utilisateur ; une box a les siens
const MESSAGES = {
  locale: (nom) => aTraduire("Adresse donnée par {nom} refusée", { nom }),
  introuvable: (nom) => aTraduire("{nom} est introuvable, réessaie dans quelques minutes", { nom }),
  certificat: (nom) => aTraduire("Connexion sécurisée à {nom} refusée", { nom }),
  muet: (nom) => aTraduire("{nom} ne répond pas, réessaie dans quelques minutes", { nom }),
};

// { statut, type, octets } ; « incertain » : la commande est peut-être passée malgré l'erreur (pas de réponse)
async function requete(nom, adresse, { json, entetes = {}, max = 8e6, delai = 5000, messages = MESSAGES } = {}) {
  const url = new URL(adresse);
  if (url.protocol !== "https:" || adresseLocale(url)) throw new Error(messages.locale(nom));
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
    return { statut: r.statusCode, octets: Buffer.concat(morceaux) };
  } catch (e) {
    const code = String(e.code || "");
    if (code === "ADRESSE_LOCALE") throw new Error(messages.locale(nom));
    if (code === "ENOTFOUND") throw new Error(messages.introuvable(nom));
    if (code === "TROP_LONGUE") throw new Error(aTraduire("Réponse de {nom} trop lourde", { nom }));
    if (/CERT|SIGNATURE|SSL|EPROTO/.test(code)) throw new Error(messages.certificat(nom));
    throw Object.assign(new Error(messages.muet(nom)), { incertain: true });
  }
}

const lireJson = (octets) => { try { return JSON.parse(octets.toString("utf8")); } catch { return null; } };

// Photo d'une caméra : reconnue à ses premiers octets (JPEG, PNG ou WebP), quel que soit le type annoncé
const PHOTO_MAX = 4e6; // une réponse de l'app ne dépasse pas 4,5 Mo (Vercel)
function lirePhoto(octets) {
  const type = octets[0] === 0xff && octets[1] === 0xd8 ? "image/jpeg"
    : octets.toString("latin1", 1, 4) === "PNG" ? "image/png"
    : octets.toString("latin1", 8, 12) === "WEBP" ? "image/webp" : null;
  return type && { type, octets };
}

module.exports = { requete, adresseLocale, lireJson, PHOTO_MAX, lirePhoto };
