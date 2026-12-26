// api/sauvegarde.cjs — copie chiffrée de la base, chaque nuit, gardée 30 jours (go de Jordan du 26/12/2026). Marche à suivre pour
// remettre des données ou refaire une base : docs/sauvegarde.md.
//
// La copie (toutes les lignes du schéma public, structure de la base) est lue par les fonctions copie_donnees et copie_structure,
// compressée, chiffrée, puis déposée hors de Supabase, chez Cloudinary, en fichier privé. Elle est ensuite relue chez Cloudinary,
// déchiffrée, comparée à l'original et rejouée à blanc (copie_remettre) : seule une copie relue et contrôlée compte.
//
// Tâche pg_cron « mongazon360-sauvegarde » (PROD), deux passages par nuit : le second ne fait rien si la copie du jour est là.
// POST /api/send?type=sauvegarde   en-tête Authorization: Bearer <secret Supabase Vault « tache_publications »>
//   {}                                  copie du jour, si elle n'est pas déjà faite
//   { "action": "copier" }              copie tout de suite (avant une migration importante)
//   { "action": "liste" }               copies gardées
//   { "action": "structure", "copie" }  tables, fonctions et droits en SQL, pour refaire une base vide
//   { "action": "controler", "copie" }  copie rejouée à blanc : ce qui manque aujourd'hui dans la base, rien n'est écrit
//   { "action": "remettre", "copie" }   lignes manquantes remises ; rien n'est modifié ni supprimé, sauf comptes supprimés depuis
const crypto = require("crypto");
const zlib = require("zlib");

const JOURS = 30;                   // politique de confidentialité, 5.3
const ALERTE_OCTETS = 8 * 1048576;  // 10 Mo par fichier au plus avec l'offre gratuite de Cloudinary : prévenir avant
const DOSSIER = `mg360-sauvegardes/${process.env.VERCEL_ENV === "production" ? "prod" : "sta"}/`;
const NOM = /^\d{4}-\d{2}-\d{2}T\d{2}h\d{2}\.mg360$/;
const jourParis = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });

// ── Fichier : « MG1 », vecteur (12 octets), sceau (16 octets), contenu compressé puis chiffré (AES-256-GCM) ─────────────────
// Clé propre aux copies, tirée de EQUIPEMENTS_SECRET : changer ce secret rend les copies illisibles
const ENTETE = Buffer.from("MG1");
function cle() {
  if (!process.env.EQUIPEMENTS_SECRET) throw new Error("EQUIPEMENTS_SECRET non configuré");
  return Buffer.from(crypto.hkdfSync("sha256", process.env.EQUIPEMENTS_SECRET, "", "mongazon360 sauvegarde", 32));
}

function fermer(texte) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", cle(), iv);
  const contenu = Buffer.concat([c.update(zlib.gzipSync(texte, { level: 9 })), c.final()]);
  return Buffer.concat([ENTETE, iv, c.getAuthTag(), contenu]);
}

function ouvrir(fichier) {
  if (!fichier.subarray(0, 3).equals(ENTETE)) throw new Error("ce fichier n'est pas une copie de sauvegarde");
  const d = crypto.createDecipheriv("aes-256-gcm", cle(), fichier.subarray(3, 15));
  d.setAuthTag(fichier.subarray(15, 31));
  return zlib.gunzipSync(Buffer.concat([d.update(fichier.subarray(31)), d.final()])).toString("utf8");
}

// Contenu : trois lignes de JSON, l'en-tête, la structure (SQL) et les données. Les données restent le texte écrit par la base, sans
// passer par JSON.parse, qui arrondirait les grands nombres
const composer = (entete, structure, donnees) => [JSON.stringify(entete), structure, donnees].join("\n");
function decomposer(texte) {
  const [entete, structure, donnees] = texte.split("\n");
  return { entete: JSON.parse(entete), structure: JSON.parse(structure), donnees };
}

// ── Base : fonctions de la migration « copie_de_sauvegarde », réponse gardée en texte ───────────────────────────────────────
async function base(fonction, corps = "{}") {
  const cleBase = process.env.SUPABASE_SERVICE_KEY;
  const r = await fetch(`${process.env.SUPABASE_URL}/rest/v1/rpc/${fonction}`, { method: "POST", body: corps,
    headers: { apikey: cleBase, Authorization: `Bearer ${cleBase}`, "Content-Type": "application/json" } });
  const texte = await r.text();
  if (r.ok) return texte;
  let message = "";
  try { message = JSON.parse(texte).message; } catch { /* réponse sans JSON : le statut suffit */ }
  throw new Error(`Base, ${fonction} : ${r.status} ${message}`); // jamais « details », qui peut citer une ligne
}

// ── Cloudinary : fichiers « raw » privés (authenticated), lisibles seulement avec une adresse signée par notre clé secrète ───
const adresse = (chemin) => `https://api.cloudinary.com/v1_1/${process.env.CLOUDINARY_CLOUD_NAME}/${chemin}`;
const signer = (champs) => {
  const texte = Object.keys(champs).sort().map((k) => `${k}=${champs[k]}`).join("&");
  return { ...champs, api_key: process.env.CLOUDINARY_API_KEY,
    signature: crypto.createHash("sha1").update(texte + process.env.CLOUDINARY_API_SECRET).digest("hex") };
};
const seconde = () => Math.floor(Date.now() / 1000);

async function cloudinary(quoi, chemin, options = {}) {
  const jeton = Buffer.from(`${process.env.CLOUDINARY_API_KEY}:${process.env.CLOUDINARY_API_SECRET}`).toString("base64");
  const r = await fetch(adresse(chemin), { ...options, headers: { Authorization: `Basic ${jeton}`, ...options.headers } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.error) throw new Error(`Cloudinary, ${quoi} : ${d.error?.message || r.status}`);
  return d;
}

async function deposer(nom, fichier) {
  const corps = new FormData();
  corps.append("file", new Blob([fichier]), nom);
  for (const [k, v] of Object.entries(signer({ overwrite: false, public_id: DOSSIER + nom, timestamp: seconde(), type: "authenticated" }))) corps.append(k, String(v));
  await cloudinary("dépôt", "raw/upload", { method: "POST", body: corps });
}

async function relire(nom) {
  const r = await fetch(`${adresse("raw/download")}?${new URLSearchParams(signer({ public_id: DOSSIER + nom, timestamp: seconde(), type: "authenticated" }))}`);
  if (!r.ok) throw new Error(`Cloudinary, lecture : ${r.status} ${r.headers.get("x-cld-error") || ""}`);
  return Buffer.from(await r.arrayBuffer());
}

// Copies gardées, de la plus récente à la plus ancienne
async function lister() {
  const { resources = [] } = await cloudinary("liste", `resources/raw/authenticated?${new URLSearchParams({ prefix: DOSSIER, max_results: 500 })}`);
  return resources.map((f) => ({ copie: f.public_id.slice(DOSSIER.length), octets: f.bytes, le: f.created_at }))
    .filter((f) => NOM.test(f.copie)).sort((a, b) => b.copie.localeCompare(a.copie));
}

const retirer = (noms) => cloudinary("ménage", "resources/raw/authenticated", { method: "DELETE",
  headers: { "Content-Type": "application/json" }, body: JSON.stringify({ public_ids: noms.map((n) => DOSSIER + n) }) });

// Une copie est effacée au passage de son 30e jour ; la plus récente est toujours gardée. Rend le nombre de copies gardées
async function menage() {
  const limite = Date.now() - (JOURS - 0.5) * 864e5, copies = await lister();
  const vieilles = copies.slice(1).filter((c) => new Date(c.le).getTime() < limite).map((c) => c.copie);
  if (vieilles.length) await retirer(vieilles);
  return copies.length - vieilles.length;
}

// ── Copie du jour ───────────────────────────────────────────────────────────────────────────────────────────────────────────
// Contrôle sur le fichier relu chez Cloudinary : même contenu, et chaque ligne revient à l'identique dans sa table
async function controler(nom, texte, donnees) {
  if (ouvrir(await relire(nom)) !== texte) throw new Error("la copie relue est différente de l'original");
  const bilan = JSON.parse(await base("copie_remettre", `{"copie":${donnees}}`));
  const fausses = bilan.filter((t) => !t.fidele).map((t) => t.table);
  if (!bilan.length || fausses.length) throw new Error(`copie infidèle : ${fausses.join(", ") || "aucune table"}`);
  return bilan;
}

async function sauvegarder(toutDeSuite = false) {
  const { getStatus, setStatus, reportServerError } = require("./alerting.cjs");
  const date = jourParis(), etat = await getStatus("sauvegarde");
  if (!toutDeSuite && etat?.value?.date === date) return { deja: true, ...etat.value };

  const at = new Date().toISOString();
  const [donnees, structure] = await Promise.all([base("copie_donnees"), base("copie_structure")]);
  const texte = composer({ version: 1, at }, structure, donnees);
  const fichier = fermer(texte), nom = `${at.slice(0, 16).replace(":", "h")}.mg360`;
  await deposer(nom, fichier);
  const bilan = await controler(nom, texte, donnees).catch(async (e) => { // une copie qui échoue au contrôle n'est pas gardée
    await retirer([nom]).catch(() => {});
    throw e;
  });
  const parTable = Object.fromEntries(bilan.map((t) => [t.table, t.copie]));
  const valeur = { date, at, copie: nom, octets: fichier.length, lignes: bilan.reduce((s, t) => s + t.copie, 0), copies: await menage(), parTable };
  await setStatus("sauvegarde", valeur);

  // Lignes disparues depuis la copie précédente : à regarder tant que les copies d'avant existent encore
  const pertes = Object.entries(etat?.value?.parTable || {}).filter(([t, avant]) => avant >= 10 && (parTable[t] || 0) < avant * 0.8);
  if (pertes.length) await reportServerError("Sauvegarde de la base — une table a perdu plus de 20 % de ses lignes",
    new Error(pertes.map(([t, avant]) => `${t} : ${avant} → ${parTable[t] || 0}`).join(", ")), { "Copie d'avant": etat.value.copie });
  if (fichier.length > ALERTE_OCTETS) await reportServerError("Sauvegarde de la base — fichier bientôt trop lourd",
    new Error("La copie approche des 10 Mo que Cloudinary accepte : la couper en deux ou retirer les vieilles mesures d'audience"), { "Octets": fichier.length });
  return valeur;
}

// ── Remise en place ─────────────────────────────────────────────────────────────────────────────────────────────────────────
// Comptes de la copie supprimés depuis (absents de Clerk) : leurs lignes ne reviennent pas
async function comptesSupprimes(donnees) {
  const comptes = new Set(Object.values(JSON.parse(donnees)).flat().flatMap((l) => [l.user_id, l.filleul_id])
    .filter((id) => typeof id === "string" && id.startsWith("user_")));
  let nombre = 0;
  for (let offset = 0; ; offset += 500) {
    const r = await fetch(`https://api.clerk.com/v1/users?limit=500&offset=${offset}`, { headers: { Authorization: `Bearer ${process.env.CLERK_SECRET_KEY}` } });
    if (!r.ok) throw new Error(`Clerk, liste des comptes : ${r.status}`);
    const page = await r.json();
    page.forEach((u) => comptes.delete(u.id));
    nombre += page.length;
    if (page.length < 500) break;
  }
  if (!nombre) throw new Error("Clerk ne renvoie aucun compte : remise en place arrêtée");
  return [...comptes];
}

async function lireCopie(nom) {
  if (!NOM.test(nom || "")) throw new Error("nom de copie attendu : voir { action: \"liste\" }");
  return decomposer(ouvrir(await relire(nom)));
}

async function remettre(nom, essai) {
  const { entete, donnees } = await lireCopie(nom);
  const sauf = await comptesSupprimes(donnees);
  const bilan = JSON.parse(await base("copie_remettre", `{"copie":${donnees},"essai":${essai},"sauf":${JSON.stringify(sauf)}}`));
  return { copie_du: entete.at, comptes_supprimes_depuis: sauf.length, tables: bilan };
}

async function executer({ action, copie } = {}) {
  if (action === "liste") return { copies: await lister() };
  if (action === "structure") return { structure: (await lireCopie(copie)).structure };
  if (action === "controler" || action === "remettre") return remettre(copie, action === "controler");
  return sauvegarder(action === "copier");
}

// Tâche du matin (api/send.js) : la copie de la nuit doit être là, même si la tâche pg_cron n'est jamais partie
async function verifierNuit() {
  const etat = await require("./alerting.cjs").getStatus("sauvegarde");
  if (!(Date.now() - Date.parse(etat?.value?.at) < 24 * 3600e3)) throw new Error(`Dernière copie : ${etat?.value?.at || "aucune"}`);
}

module.exports = { executer, verifierNuit };
