// api/medias.cjs — fichiers lourds hors du site (plan de stockage, décisions de Jordan du 21/12/2026, leviers 3 et 9) :
// visuels et vidéos des réseaux (reseaux/<lot>/…, <lot> = date du dimanche du lot) et épingles Pinterest
// (pinterest/<slug>.jpg), rangés dans le bucket public « medias » du stockage de Supabase de la PROD (src/lib/medias.json)
// et servis à leur adresse habituelle (https://mongazon360.fr/images/reseaux/… et /images/pinterest/…) par les réécritures
// de vercel.json. Dépôt : scripts/medias.mjs (autorisation de 30 minutes par fichier, sans clé secrète).
const MEDIAS = require("../src/lib/medias.json");

const SITE_RESEAUX = "https://mongazon360.fr/images/reseaux/";
const STATUTS_FINAUX = "(publiee,refusee,erreur)";
const jourParis = (ms = Date.now()) => new Date(ms).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });

// Adresse donnée à Meta : le fichier dans le stockage, sans passer par la réécriture du site
const adresseDirecte = (url) => (typeof url === "string" && url.startsWith(SITE_RESEAUX)
  ? `${MEDIAS.base}/reseaux/${url.slice(SITE_RESEAUX.length)}` : url);

// Ménage de la tâche du matin (api/send.js) : un lot de plus de MEDIAS.joursReseaux jours est retiré du stockage, sauf s'il
// porte encore une publication à publier ; les épingles Pinterest ne sont jamais retirées
async function menageReseaux(supabase, ms = Date.now()) {
  const limite = jourParis(ms - MEDIAS.joursReseaux * 864e5);
  const stockage = supabase.storage.from("medias");
  const { data: dossiers, error } = await stockage.list("reseaux", { limit: 1000 });
  if (error) throw error;
  let retires = 0;
  for (const { name: lot } of dossiers || []) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(lot) || lot >= limite) continue;
    const { count, error: e1 } = await supabase.from("publications").select("id", { count: "exact", head: true })
      .not("statut", "in", STATUTS_FINAUX).or(`visuel.like.*/reseaux/${lot}/*,video.like.*/reseaux/${lot}/*`);
    if (e1) throw e1;
    if (count) continue;
    const { data: fichiers, error: e2 } = await stockage.list(`reseaux/${lot}`, { limit: 1000 });
    if (e2) throw e2;
    const chemins = (fichiers || []).filter((f) => f.id).map((f) => `reseaux/${lot}/${f.name}`);
    if (!chemins.length) continue;
    const { error: e3 } = await stockage.remove(chemins);
    if (e3) throw e3;
    retires += chemins.length;
  }
  return retires;
}

module.exports = { adresseDirecte, menageReseaux };
