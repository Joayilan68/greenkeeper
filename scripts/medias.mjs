// scripts/medias.mjs — dépôt des fichiers lourds dans le stockage de Supabase (plan de stockage, décisions de Jordan du
// 21/12/2026, leviers 3 et 9 ; api/medias.cjs) : visuels et vidéos des réseaux (reseaux/<lot>/, <lot> = date du dimanche
// du lot) et épingles Pinterest (pinterest/), dans le bucket public « medias » de la PROD, servis à leur adresse habituelle
// (https://mongazon360.fr/images/reseaux/… et /images/pinterest/…) par les réécritures de vercel.json.
// Sans clé secrète : chaque fichier est d'abord autorisé 30 minutes (requête SQL affichée par « autoriser », à lancer sur
// la PROD avec l'outil SQL de Supabase), puis envoyé avec la clé publique (anon) de la PROD, donnée par l'outil
// get_publishable_keys de Supabase, en variable SUPABASE_ANON_KEY (jamais écrite dans le dépôt). Un fichier en ligne n'est
// ni remplacé ni supprimé avec cette clé : un visuel corrigé prend un autre nom. Les lots de plus de 3 semaines sont retirés
// par la tâche du matin.
//   node scripts/medias.mjs autoriser <fichiers ou dossier> <dossier distant>   → requête SQL d'autorisation
//   SUPABASE_ANON_KEY=… NODE_USE_ENV_PROXY=1 node scripts/medias.mjs envoyer <fichiers ou dossier> <dossier distant>
//   NODE_USE_ENV_PROXY=1 node scripts/medias.mjs verifier <fichiers ou dossier> <dossier distant>
// <dossier distant> : reseaux/<AAAA-MM-JJ> ou pinterest
import { readFileSync, readdirSync, statSync } from "node:fs";
import { basename, join } from "node:path";

const MEDIAS = JSON.parse(readFileSync(new URL("../src/lib/medias.json", import.meta.url), "utf8"));
const PROJET = MEDIAS.base.replace(/\/storage\/v1\/object\/public\/medias$/, "");
const TYPES = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", mp4: "video/mp4" };
const NOM = /^[a-z0-9][a-z0-9-]*\.(jpg|png|webp|mp4)$/;
const DOSSIER = /^(reseaux\/\d{4}-\d{2}-\d{2}|pinterest)$/;

const [action, ...args] = process.argv.slice(2);
const distant = args.pop();
if (!["autoriser", "envoyer", "verifier"].includes(action) || !args.length || !DOSSIER.test(distant || "")) {
  console.error("Usage : node scripts/medias.mjs autoriser|envoyer|verifier <fichiers ou dossier> <reseaux/AAAA-MM-JJ|pinterest>");
  process.exit(1);
}
const fichiers = args.flatMap((a) => (statSync(a).isDirectory()
  ? readdirSync(a).filter((f) => NOM.test(f)).sort().map((f) => join(a, f)) : [a]));
for (const f of fichiers) if (!NOM.test(basename(f))) throw new Error(`Nom refusé : ${basename(f)} (minuscules, chiffres et tirets ; jpg, png, webp ou mp4)`);
if (!fichiers.length) throw new Error("Aucun fichier à traiter");
const chemin = (f) => `${distant}/${basename(f)}`;
const tailleEnLigne = async (f) => {
  const r = await fetch(`${MEDIAS.base}/${chemin(f)}`, { method: "HEAD" });
  return r.ok ? Number(r.headers.get("content-length")) : null;
};

if (action === "autoriser") {
  console.log([
    "delete from prive.medias_autorisations where expire_le < now();",
    "insert into prive.medias_autorisations (chemin) values",
    fichiers.map((f) => `  ('${chemin(f)}')`).join(",\n"),
    "on conflict (chemin) do update set expire_le = excluded.expire_le;",
  ].join("\n"));
} else if (action === "envoyer") {
  const cle = process.env.SUPABASE_ANON_KEY;
  if (!cle) throw new Error("Variable SUPABASE_ANON_KEY absente : clé publique (anon) de la PROD");
  const entetes = { apikey: cle, ...(cle.startsWith("sb_") ? {} : { Authorization: `Bearer ${cle}` }) };
  let refuses = 0;
  for (const f of fichiers) {
    const taille = statSync(f).size;
    if (await tailleEnLigne(f) === taille) { console.log(`déjà en ligne : ${chemin(f)}`); continue; }
    const r = await fetch(`${PROJET}/storage/v1/object/medias/${chemin(f)}`, {
      method: "POST", body: readFileSync(f),
      headers: { ...entetes, "Content-Type": TYPES[f.split(".").pop()], "cache-control": "max-age=86400", "x-upsert": "false" },
    });
    if (!r.ok) { refuses++; console.error(`refusé : ${chemin(f)} (HTTP ${r.status} ${(await r.text()).slice(0, 200)})`); continue; }
    console.log(`envoyé : ${chemin(f)} (${Math.round(taille / 1024)} Ko)`);
  }
  if (refuses) { console.error(`${refuses} fichier(s) refusé(s) : autorisation absente ou expirée ?`); process.exit(1); }
} else {
  let ecarts = 0;
  for (const f of fichiers) {
    const taille = statSync(f).size, enLigne = await tailleEnLigne(f);
    if (enLigne !== taille) { ecarts++; console.error(`absent ou différent : ${chemin(f)} (${enLigne ?? "absent"} au lieu de ${taille} octets)`); }
  }
  console.log(ecarts ? `${ecarts} fichier(s) à revoir sur ${fichiers.length}` : `${fichiers.length} fichier(s) en ligne`);
  if (ecarts) process.exit(1);
}
