// src/lib/diagnosticPhoto.js
// Diagnostic photo : mots fixes gardés en français, sans accent, par l'analyse (api/analyze-lawn.js), avec leur libellé dans la
// langue de l'app et leur couleur ; mots français d'un problème et travaux qu'il appelle, quelle que soit la langue du diagnostic
import { aTraduire, t } from "./langue";
import PROBLEMES from "./problemesDiagnostic.json";

const ETATS = { // libellés traduits par t() à l'affichage
  excellent: [aTraduire("excellent"), "#43a047"],
  bon:       [aTraduire("bon"),       "#66bb6a"],
  moyen:     [aTraduire("moyen"),     "#ffa726"],
  mauvais:   [aTraduire("mauvais"),   "#ef5350"],
  critique:  [aTraduire("critique"),  "#c62828"],
};
export const libelleEtat = (etat) => t(ETATS[etat]?.[0] || etat || "");
export const couleurEtat = (etat) => ETATS[etat]?.[1] || "#a5d6a7";

const SEVERITES = { faible: aTraduire("faible"), moyenne: aTraduire("moyenne"), elevee: aTraduire("élevée"), critique: aTraduire("critique") };
export const libelleSeverite = (severite) => t(SEVERITES[severite] || severite || "");

// Un problème trouvé dans une autre langue porte cette langue et un id français de la liste ; en français, id et nom sont libres
export const motsDuProbleme = (p) => p.langue ? `${p.id} ${PROBLEMES.noms[p.id] || ""}` : `${p.id || ""} ${p.nom || ""}`;

// Mousse vue sur la dernière photo et pas encore traitée (base, « Règles complémentaires » n° 25) : l'anti-mousse est alors conseillé à la
// prochaine période, six mois après au plus. diagnostics : du plus récent au plus ancien ; history : actions notées (« JJ/MM/AAAA »)
export function mousseVue(diagnostics, history, ref = Date.now()) {
  const photo = diagnostics?.[0], le = new Date(photo?.date);
  if (!photo?.analysis?.problemes?.some?.((p) => /mousse/i.test(motsDuProbleme(p))) || !(ref - le < 200 * 864e5)) return false;
  const jour = new Date(le.getFullYear(), le.getMonth(), le.getDate());
  return !(history || []).some((h) => { const [j, m, an] = String(h.date || "").split("/"); return /mousse/i.test(h.action || "") && new Date(an, m - 1, j) >= jour; });
}

const TRAVAUX = Object.entries(PROBLEMES.travaux).map(([travaux, motif]) => [travaux, new RegExp(motif, "i")]);
export const travauxDetectes = (problemes = []) =>
  TRAVAUX.filter(([, motif]) => problemes.some((p) => motif.test(motsDuProbleme(p)))).map(([travaux]) => travaux);
