// src/lib/origineVisite.mjs
// D'où vient une visite et de quel pays est le visiteur, sans rien qui l'identifie (règles : src/lib/origineVisite.json).
// Partagé par l'app et par les pages du site, où ces fonctions sont copiées telles quelles (scripts/conseils-template.mjs) :
// ni import, ni constante du module.

// Source d'une visite : étiquette du lien suivi (utm_source), sinon site ou app Android d'origine (document.referrer),
// sinon « direct » (aussi pour une page ouverte depuis notre site)
export function sourceVisite(regles, etiquette, origine) {
  var source = String(etiquette || "").toLowerCase().trim(), i;
  if (source) {
    for (i in regles.etiquettes) if (regles.etiquettes[i].indexOf(source) >= 0) return i;
    return source;
  }
  if (!origine || /^https?:\/\/([^/]+\.)?mongazon360\./i.test(origine)) return "direct";
  for (i = 0; i < regles.sites.length; i++) if (new RegExp(regles.sites[i][1], "i").test(origine)) return regles.sites[i][0];
  return "autre";
}

// Pays (code à 2 lettres, « OM » pour l'outre-mer, sinon « autre ») d'après le fuseau horaire de l'appareil, et langue de la
// page affichée : ce que les compteurs de visites gardent du visiteur (plan des langues : mesure par pays et par langue)
export function lieuVisiteur(regles) {
  var pays = null;
  try { pays = regles.fuseaux[Intl.DateTimeFormat().resolvedOptions().timeZone] || "autre"; } catch (e) { /* appareil trop ancien : pays inconnu */ }
  return { pays: pays, langue: document.documentElement.lang.slice(0, 2) || "fr" };
}
