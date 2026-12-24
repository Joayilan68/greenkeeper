// api/cameras.cjs
// Caméras connectées avec les accès de l'utilisateur (src/lib/cameras.json) : Ecowitt, UniFi Protect et Imou ; celle d'une box
// domotique est dans api/boxes.cjs. Une marque = { cameras (caméras du compte), photo (type, octets et, si la marque la donne,
// date de la prise) }. Utilisé par api/equipements.cjs ; notices officielles relues le 23/12/2026. Une photo n'est prise que
// quand l'utilisateur la demande, et rien n'en est gardé ici.

const crypto = require("crypto");
const { requete, lireJson, PHOTO_MAX, lirePhoto } = require("./requete.cjs");
const { ecowitt } = require("./arrosages.cjs");
const { aTraduire } = require("./langue.cjs");

const attendre = (ms) => new Promise((suite) => setTimeout(suite, ms));

// Photo à l'adresse donnée par la marque ; essais : la photo peut arriver quelques secondes après la demande
async function telecharger(nom, adresse, essais = 1) {
  for (let n = 1; ; n++) {
    const { statut, octets } = await requete(nom, adresse, { max: PHOTO_MAX, delai: 8000 });
    const photo = statut === 200 && lirePhoto(octets);
    if (photo) return photo;
    if (n >= essais) throw new Error(aTraduire("{nom} n'a pas donné de photo, réessaie dans quelques minutes", { nom }));
    await attendre(1500);
  }
}

// ── UniFi Protect (developer.ui.com, « Site Manager API » et « Cloud Connector ») : clé API du compte ─────────────────
// Consoles du compte, puis caméras de chacune ; une caméra = « console|caméra ». 100 demandes par minute et par console.
async function unifi({ cle }, chemin, options) {
  const { statut, octets } = await requete("UniFi", `https://api.ui.com/v1/${chemin}`, { delai: 12000, ...options, entetes: { "X-API-Key": cle } });
  if (statut === 401 || statut === 403) throw new Error(aTraduire("UniFi refuse cette clé : crées-en une nouvelle sur unifi.ui.com"));
  if (statut === 429) throw new Error(aTraduire("Trop de demandes envoyées à UniFi, réessaie dans une minute"));
  return statut === 200 ? octets : null;
}
const protect = (cles, console, chemin, options) => unifi(cles, `connector/consoles/${console}/proxy/protect/integration/v1/cameras${chemin}`, options);

// ── Imou (open.imoulife.com) : AppId et AppSecret de l'utilisateur, centre de données européen ────────────────────────
// Demande signée : HMAC-SHA256 de l'heure, d'un numéro unique et du secret, avec l'empreinte du secret pour clé.
const ERREURS_IMOU = {
  SN1001: aTraduire("AppSecret refusé par Imou"), SN1004: aTraduire("AppId inconnu chez Imou en Europe"), OP1009: aTraduire("Imou refuse l'accès à cette caméra"),
  OP1011: aTraduire("Limite de demandes Imou atteinte, réessaie plus tard"), OP1013: aTraduire("Limite de demandes Imou atteinte, réessaie plus tard"),
  OP1014: aTraduire("Limite de demandes Imou atteinte, réessaie demain"), DV1007: aTraduire("Ta caméra est hors ligne"), DV1020: aTraduire("Ta caméra est hors ligne"),
};
async function imou({ appId, appSecret }, methode, params = {}) {
  const time = Math.floor(Date.now() / 1000), nonce = crypto.randomUUID();
  const sign = crypto.createHmac("sha256", crypto.createHash("sha256").update(appSecret).digest("hex"))
    .update(`time:${time},nonce:${nonce},appSecret:${appSecret}`).digest("base64");
  const { octets } = await requete("Imou", `https://openapi-fk.easy4ip.com/openapi/${methode}`,
    { delai: 8000, json: { system: { ver: "1.0", appId, sign, time, nonce }, id: crypto.randomUUID(), params } });
  const r = lireJson(octets)?.result;
  if (!r) throw new Error(aTraduire("Réponse Imou illisible, réessaie dans quelques minutes"));
  if (String(r.code) !== "0") throw new Error(ERREURS_IMOU[r.code] || aTraduire("{marque} : erreur {code}", { marque: "Imou", code: String(r.code).slice(0, 20) }));
  return r.data || {};
}
const jetonImou = async (cles) => (await imou(cles, "accessToken")).accessToken;

const CAMERAS = {
  ecowitt: {
    // Appareils de type 2 du compte ; la dernière photo des 24 dernières heures, envoyée par la caméra
    async cameras(cles) {
      return ((await ecowitt(cles, "list", { limit: 50 }))?.list || []).filter((a) => a.type === 2 && (a.mac || a.imei))
        .map((a) => ({ id: a.mac || a.imei, nom: a.name || "Caméra Ecowitt" }));
    },
    async photo(cles, id) {
      const derniere = (await ecowitt(cles, "real_time", { [id.includes(":") ? "mac" : "imei"]: id, call_back: "camera" }))?.camera?.photo;
      if (!derniere?.url) throw new Error(aTraduire("Ta caméra n'a envoyé aucune photo depuis 24 h : vérifie qu'elle est allumée et reliée à internet"));
      return { ...await telecharger("Ecowitt", derniere.url), prise: Number(derniere.time) * 1000 || null };
    },
  },

  unifi: {
    async cameras(cles) {
      const consoles = lireJson(await unifi(cles, "hosts") || Buffer.alloc(0))?.data;
      if (!Array.isArray(consoles)) throw new Error(aTraduire("Réponse UniFi illisible, réessaie dans quelques minutes"));
      const listes = await Promise.all(consoles.filter((c) => /^[\w:-]+$/.test(c?.id)).slice(0, 5).map(async (c) => {
        const lues = lireJson(await protect(cles, c.id, "").catch(() => null) || Buffer.alloc(0)); // console éteinte ou sans Protect : aucune
        return (Array.isArray(lues) ? lues : []).filter((k) => k?.id).map((k) => ({ id: `${c.id}|${k.id}`, nom: k.name || "Caméra UniFi" }));
      }));
      return listes.flat();
    },
    async photo(cles, id) {
      const [console, camera] = id.split("|");
      const octets = await protect(cles, console, `/${encodeURIComponent(camera)}/snapshot?highQuality=true`, { max: PHOTO_MAX, delai: 20000 });
      const photo = octets && lirePhoto(octets);
      if (!photo) throw new Error(aTraduire("Ta caméra UniFi n'a pas donné de photo : vérifie qu'elle est en ligne"));
      return photo;
    },
  },

  imou: {
    async cameras(cles) {
      const { deviceList } = await imou(cles, "v2/device.detail.page", { token: await jetonImou(cles), page: 1, pageSize: 50, source: "bindAndShare" });
      return (deviceList || []).flatMap((a) => (a.channelList || []).map((voie, _, voies) => ({
        id: `${a.deviceId}|${voie.channelId}`, nom: [a.deviceName || "Caméra Imou", voies.length > 1 && voie.channelName].filter(Boolean).join(" · "),
      })));
    },
    async photo(cles, id) {
      const [deviceId, channelId] = id.split("|");
      const { url } = await imou(cles, "setDeviceSnapEnhanced", { token: await jetonImou(cles), deviceId, channelId });
      if (!url) throw new Error(aTraduire("Imou n'a pas donné de photo, réessaie dans quelques minutes"));
      return telecharger("Imou", url, 4);
    },
  },
};

module.exports = { CAMERAS };
