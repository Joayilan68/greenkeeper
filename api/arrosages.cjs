// api/arrosages.cjs
// Arrosages connectés avec les accès de l'utilisateur (src/lib/arrosages.json) : Rachio, vannes Ecowitt, LinkTap, Netro et
// OpenSprinkler. Une marque = { preparer (accès gardés, facultatif), programmateurs (appareils du compte et leurs zones),
// arroser, arreter, suspendre, veille, reprendre, ferme (vanne fermée : oui, non ou inconnu, marques sans durée) }.
// Utilisé par api/equipements.cjs ; notices officielles relues le 23/12/2026. Rien n'est envoyé sans la validation de
// l'utilisateur, et une marque sans durée n'ouvre jamais une vanne avant que son arrêt soit programmé (equipements.cjs).

const crypto = require("crypto");
const { aTraduire } = require("./langue.cjs");

const empreinte = (texte) => crypto.createHash("sha256").update(texte).digest("hex").slice(0, 16);

// Requête à un service : { statut, corps }, avec les erreurs communes à toutes les marques. « incertain » : la commande est
// peut-être passée malgré l'erreur (pas de réponse)
async function appel(nom, url, { json, entetes = {}, methode } = {}) {
  let r;
  try {
    r = await fetch(url, {
      method: methode || (json ? "POST" : "GET"), signal: AbortSignal.timeout(8000), redirect: "error",
      headers: { Accept: "application/json", ...(json ? { "Content-Type": "application/json" } : {}), ...entetes },
      ...(json ? { body: JSON.stringify(json) } : {}),
    });
  } catch { throw Object.assign(new Error(aTraduire("{nom} ne répond pas, réessaie dans quelques minutes", { nom })), { incertain: true }); }
  if (r.status === 429) throw new Error(aTraduire("Trop de demandes envoyées à {nom}, réessaie plus tard", { nom }));
  return { statut: r.status, corps: await r.json().catch(() => null) };
}

// ── Rachio (rachio.readme.io) : clé API du compte ────────────────────────────────────────────
async function rachio({ apiKey }, chemin, corps) {
  const { statut, corps: d } = await appel("Rachio", `https://api.rach.io/1/public/${chemin}`,
    { json: corps, methode: corps ? "PUT" : "GET", entetes: { Authorization: `Bearer ${apiKey}` } });
  if (statut === 401 || statut === 403) throw new Error(aTraduire("Clé API Rachio refusée"));
  if (statut >= 400) throw new Error(aTraduire("{marque} : erreur {code}", { marque: "Rachio", code: statut }));
  return d;
}

// ── Ecowitt (doc.ecowitt.net, « Switch Control API ») : vannes WFC01 et WFC02 reliées à une passerelle ───────────────
// L'API ouvre (1) ou ferme (0) une vanne, sans durée ; état et débit relus dans les mesures de la passerelle.
const ERREURS_ECOWITT = {
  40010: aTraduire("Application Key invalide"), 40011: aTraduire("API Key invalide"), 40012: aTraduire("Station introuvable sur ce compte"),
  45001: aTraduire("Limite de requêtes Ecowitt atteinte, réessaie dans quelques minutes"), 48001: aTraduire("Accès refusé par Ecowitt"),
};
const tours = new Map(); // une requête par seconde et par API Key : les suivantes attendent leur tour
async function ecowitt({ applicationKey, apiKey }, chemin, params) { // aussi pour la station (equipements.cjs)
  const tour = Math.max(Date.now(), tours.get(apiKey) || 0);
  tours.set(apiKey, tour + 1100);
  if (tour > Date.now()) await new Promise((suite) => setTimeout(suite, tour - Date.now()));
  const { corps: d } = await appel("Ecowitt",
    `https://api.ecowitt.net/api/v3/device/${chemin}?${new URLSearchParams({ application_key: applicationKey, api_key: apiKey, ...params })}`);
  if (!d) throw Object.assign(new Error(aTraduire("Réponse Ecowitt illisible")), { incertain: true });
  if (d.code !== 0) throw new Error(ERREURS_ECOWITT[d.code] || `Ecowitt : ${d.msg || "erreur"}`);
  return d.data;
}

// ── LinkTap (link-tap.com, « API for Developers » V1.6) : identifiant et clé API ; une passerelle et ses vannes ──────
// Un appel toutes les 15 secondes au plus par commande, liste des appareils toutes les 5 minutes.
async function linktap(cles, chemin, corps = {}) {
  const { corps: d } = await appel("LinkTap", `https://www.link-tap.com/api/${chemin}`, { json: { username: cles.username, apiKey: cles.apiKey, ...corps } });
  if (d?.result !== "ok") {
    const m = String(d?.message || "erreur");
    throw new Error(/username/i.test(m) ? aTraduire("Identifiant LinkTap inconnu : saisis ton nom d'utilisateur, pas ton email")
      : /api ?key/i.test(m) ? aTraduire("Clé API LinkTap refusée")
      : /interval|frequen|rate limit|too many/i.test(m) ? aTraduire("LinkTap demande d'attendre un peu entre deux demandes : réessaie dans quelques minutes")
      : `LinkTap : ${m.slice(0, 120)}`);
  }
  return d;
}

// Passerelles de la réponse de listDevices, dont la notice ne donne pas la forme exacte : tout objet qui porte un
// gatewayId est une passerelle, tout objet qui porte un taplinkerId (ou deviceId) est une vanne de la passerelle au-dessus
function passerellesLinktap(d) {
  const trouvees = new Map();
  const identifiant = (v) => String(v || "").replace(/-/g, "").replace(/^(\w{16})(?!_)\w*$/, "$1"); // 16 caractères, 18 (« …_1 ») pour une vanne multiple
  const parcourir = (x, passerelle) => {
    if (Array.isArray(x)) return x.forEach((y) => parcourir(y, passerelle));
    if (!x || typeof x !== "object") return;
    const vanne = identifiant(x.taplinkerId || x.deviceId);
    const id = identifiant(x.gatewayId) || passerelle;
    if (id && !trouvees.has(id)) trouvees.set(id, { id, nom: "", zones: [] });
    if (vanne && id) {
      const p = trouvees.get(id);
      if (!p.zones.some((z) => z.id === vanne)) p.zones.push({ id: vanne, nom: String(x.taplinkerName || x.deviceName || x.name || `Vanne ${p.zones.length + 1}`) });
    } else if (x.gatewayId) {
      const p = trouvees.get(id);
      p.nom = String(x.gatewayName || x.name || "Passerelle LinkTap");
      p.enLigne = !/disconnected|offline/i.test(String(x.status || ""));
    }
    Object.values(x).forEach((y) => parcourir(y, id));
  };
  let liste = d.devices || d.message;
  if (typeof liste === "string") try { liste = JSON.parse(liste); } catch { liste = null; }
  parcourir(liste);
  const passerelles = [...trouvees.values()].map((p) => ({ ...p, nom: p.nom || "Passerelle LinkTap" })).filter((p) => p.zones.length);
  if (!passerelles.length && liste && JSON.stringify(liste).length > 4) {
    // Forme inattendue : signalée avec les noms des champs seulement, jamais leurs valeurs
    const champs = [...new Set([...JSON.stringify(liste).matchAll(/"(\w+)":/g)].map((m) => m[1]))].slice(0, 40).join(", ");
    throw Object.assign(new Error(aTraduire("La liste de tes appareils LinkTap n'a pas pu être lue : c'est signalé, nous la corrigeons vite")), { aSignaler: `Champs reçus : ${champs}` });
  }
  return passerelles;
}

// ── Netro (netrohome.com, « Netro Public API ») : numéro de série du programmateur ; 2 000 appels par jour ───────────
async function netro({ cle }, chemin, corps) {
  const base = `https://api.netrohome.com/npa/v1/${chemin}.json`;
  const { corps: d } = await appel("Netro", corps ? base : `${base}?${new URLSearchParams({ key: cle })}`, corps ? { json: { key: cle, ...corps } } : {});
  if (d?.status !== "OK") {
    const code = d?.errors?.[0]?.code;
    throw new Error(code === 1 || code === 4 ? aTraduire("Numéro de série Netro inconnu") : code === 3 ? aTraduire("Limite de requêtes Netro atteinte, réessaie demain")
      : `Netro : ${String(d?.errors?.[0]?.message || "erreur").slice(0, 120)}`);
  }
  return d.data;
}

// ── OpenSprinkler (opensprinkler.github.io, API du firmware 2.2.1) par l'accès à distance OTC (cloud.openthings.io) ──
async function opensprinkler({ jeton, mdp }, commande, params = {}, acceptes = []) {
  const { statut, corps: d } = await appel("OpenSprinkler",
    `https://cloud.openthings.io/forward/v1/${encodeURIComponent(jeton)}/${commande}?${new URLSearchParams({ pw: mdp, ...params })}`);
  if (statut === 404) throw new Error(aTraduire("Programmateur introuvable : vérifie le jeton OTC et que l'accès OTC est « Connected » sur ton programmateur"));
  if (!d || statut >= 400) throw new Error(aTraduire("{marque} : erreur {code}", { marque: "OpenSprinkler", code: statut }));
  if (d.result === 2) throw new Error(aTraduire("Mot de passe OpenSprinkler refusé"));
  if (d.result === 48) throw new Error(aTraduire("OpenSprinkler refuse cette zone : elle est déjà en route ou en attente"));
  if (d.result && d.result !== 1 && !acceptes.includes(d.result)) throw new Error(aTraduire("{marque} : erreur {code}", { marque: "OpenSprinkler", code: d.result }));
  return d;
}
const bit = (octets, i) => ((octets?.[i >> 3] || 0) >> (i & 7)) & 1;

const MARQUES = {
  rachio: {
    async programmateurs(cles) {
      const { id } = await rachio(cles, "person/info");
      return ((await rachio(cles, `person/${id}`))?.devices || []).map((d) => ({
        id: d.id, nom: d.name || "Rachio", enLigne: d.status === "ONLINE",
        zones: (d.zones || []).filter((z) => z.enabled).sort((a, b) => a.zoneNumber - b.zoneNumber).map((z) => ({ id: z.id, nom: z.name || `Zone ${z.zoneNumber}` })),
      }));
    },
    arroser: (cles, eq, zone, minutes) => rachio(cles, "zone/start", { id: zone, duration: minutes * 60 }),
    arreter: (cles, eq) => rachio(cles, "device/stop_water", { id: eq.appareil }), // arrête toutes les zones
    suspendre: (cles, eq) => rachio(cles, "device/rain_delay", { id: eq.appareil, duration: 86400 }),
    veille: (cles, eq) => rachio(cles, "device/off", { id: eq.appareil }),
    reprendre: (cles, eq) => rachio(cles, "device/on", { id: eq.appareil }),
  },

  ecowitt: {
    async programmateurs(cles) {
      const passerelles = [];
      for (let page = 1, pages = 1; page <= Math.min(pages, 5); page++) {
        const d = await ecowitt(cles, "list", { limit: 50, page });
        pages = Number(d?.totalPage) || 1;
        for (const p of d?.list || []) {
          const zones = (p.iotdevice_list || []).filter((v) => /^WFC0\d/i.test(v.default_title || ""))
            .map((v) => ({ id: v.device_id, nom: v.name || v.default_title, titre: v.default_title }));
          if (zones.length) passerelles.push({ id: p.mac || p.imei, nom: p.name || "Passerelle Ecowitt", zones });
        }
      }
      return passerelles;
    },
    arroser: (cles, eq, zone) => ecowitt(cles, "switch_control", { device_id: zone, switch: "1" }),
    arreter: (cles, eq, zone) => ecowitt(cles, "switch_control", { device_id: zone, switch: "0" }),
    // Mesures relevées depuis « depuis » : débit encore mesuré = ouverte, status 0 = fermée, aucune mesure = inconnu
    async ferme(cles, eq, zone, depuis) {
      const titre = eq.mesures?.zones?.find((z) => z.id === zone)?.titre;
      if (!titre) return null;
      const d = await ecowitt(cles, "real_time", { [/^\d{15}$/.test(eq.appareil) ? "imei" : "mac"]: eq.appareil, call_back: titre });
      const v = d?.[titre] || Object.values(d || {}).find((x) => x?.status || x?.flow_rate);
      const recent = (m) => m && Number(m.time) * 1000 >= depuis;
      if (recent(v?.flow_rate) && parseFloat(v.flow_rate.value) > 0) return false;
      if (recent(v?.status)) return String(v.status.value) === "0";
      return null;
    },
  },

  linktap: {
    programmateurs: async (cles) => passerellesLinktap(await linktap(cles, "listDevices")),
    // autoBack : le programme de l'utilisateur reprend après l'arrosage lancé par l'app
    arroser: (cles, eq, zone, minutes) => linktap(cles, "activateInstantMode", { gatewayId: eq.appareil, taplinkerId: zone, action: true, duration: minutes, autoBack: true }),
    arreter: (cles, eq, zone) => linktap(cles, "activateInstantMode", { gatewayId: eq.appareil, taplinkerId: zone, action: false, duration: 0, autoBack: true }),
    suspendre: (cles, eq) => linktap(cles, "pauseWateringPlan", { gatewayId: eq.appareil, allDevice: true, pauseDuration: 24, overwrite: "always" }),
    veille: (cles, eq) => linktap(cles, "pauseWateringPlan", { gatewayId: eq.appareil, allDevice: true, pauseDuration: -1, overwrite: "always" }),
    // Pas de commande de reprise chez LinkTap : une pause de 6 minutes (la plus courte) remplace la pause sans fin
    reprendre: (cles, eq) => linktap(cles, "pauseWateringPlan", { gatewayId: eq.appareil, allDevice: true, pauseDuration: 0.1, overwrite: "always" }),
  },

  netro: {
    async programmateurs(cles) {
      const { device: d } = await netro(cles, "info");
      return [{
        id: empreinte(cles.cle), nom: d.name || "Netro", enLigne: !["OFFLINE", "POWEROFF"].includes(d.status), // jamais le numéro de série : c'est la clé
        zones: (d.zones || []).filter((z) => z.enabled).map((z) => ({ id: String(z.ith), nom: z.name || `Zone ${z.ith}` })),
      }];
    },
    arroser: (cles, eq, zone, minutes) => netro(cles, "water", { zones: [Number(zone)], duration: minutes }),
    arreter: (cles) => netro(cles, "stop_water", {}), // arrête les arrosages lancés à la main
    suspendre: (cles) => netro(cles, "no_water", { days: 1 }),
    veille: (cles) => netro(cles, "set_status", { status: 0 }),
    reprendre: (cles) => netro(cles, "set_status", { status: 1 }),
  },

  opensprinkler: {
    preparer: ({ jeton, motDePasse }) => ({ jeton, mdp: crypto.createHash("md5").update(motDePasse).digest("hex") }), // forme demandée par l'API
    async programmateurs(cles) {
      const [noms, etat, options] = [await opensprinkler(cles, "jn"), await opensprinkler(cles, "jc"), await opensprinkler(cles, "jo")];
      const maitres = [options.mas, options.mas2, options.mas3, options.mas4]; // vannes générales : ne s'ouvrent pas seules
      return [{
        id: empreinte(cles.jeton), nom: etat.dname || "OpenSprinkler",
        zones: (noms.snames || []).map((nom, i) => ({ id: String(i), nom: nom || `Zone ${i + 1}` }))
          .filter((z, i) => !bit(noms.stn_dis, i) && !maitres.includes(i + 1)),
      }];
    },
    arroser: (cles, eq, zone, minutes) => opensprinkler(cles, "cm", { sid: zone, en: 1, t: minutes * 60 }),
    arreter: (cles, eq, zone) => opensprinkler(cles, "cm", { sid: zone, en: 0 }, [17]), // 17 : zone déjà arrêtée
    suspendre: (cles) => opensprinkler(cles, "cv", { rd: 24 }),
    veille: (cles) => opensprinkler(cles, "cv", { en: 0 }),
    reprendre: (cles) => opensprinkler(cles, "cv", { en: 1, rd: 0 }),
  },
};

module.exports = { MARQUES, ecowitt };
