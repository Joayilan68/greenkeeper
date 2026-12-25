// src/lib/tondeuses.mjs
// Tondeuse conseillée pour une pelouse : elle atteint les hauteurs de tonte du gazon à chaque saison (base de connaissances,
// onglet « Tonte Précise » : src/lib/tonteGazon.json, passé en paramètre), convient à la surface, puis au budget.
// Une seule règle pour le catalogue Amazon (amazonProducts.js) et la boutique LawnMaster (boutiques.json), dans l'app
// (selectionProduits.js) et sur le site (scripts/materielArticle.mjs). Module sans dépendance.

// Le modèle atteint-il la hauteur conseillée à cette saison ? coupe = ses hauteurs [min, max] en cm ; +1 cm en objectif naturel
export function atteint(coupe, saison, tonte, profile) {
  const [bas, haut] = tonte.types[tonte.alias[profile?.pelouse] || "universel"][saison].split("-").map((n) => Number(n.replace(",", ".")));
  const plus = profile?.objectif === "naturel" ? 1 : 0;
  return coupe[1] >= bas + plus && coupe[0] <= haut + plus;
}

// Prix à ne pas dépasser dans une gamme (budget annuel de l'utilisateur, getBudgetTier)
const prixMax = (gamme, budget) => ({ eco: 50, standard: 150, qualite: 300 })[gamme] || (budget === "300-600" ? 600 : Infinity);

// Meilleur modèle d'une liste : hauteurs du printemps à l'automne d'abord, puis budget, puis hauteurs de canicule ; à égalité,
// le plus complet dans le budget, sinon le moins cher. Aucun modèle pour cette surface : celui qui va le plus loin, ou rien
// (strict : une boutique qui n'a pas de modèle pour une grande pelouse n'est pas proposée)
export function choisirTondeuse(liste, tonte, { gamme, profile, strict = false }) {
  const surface = profile?.surface || 100, max = prixMax(gamme, profile?.budget);
  const pour = liste.filter((p) => surface >= (p.surfaceMin || 0) && surface <= (p.surfaceMax || Infinity));
  if (!pour.length) return strict ? null : [...liste].sort((a, b) => (b.surfaceMax || 0) - (a.surfaceMax || 0))[0];
  const note = (p) => [["printemps", "ete", "automne"].filter((s) => atteint(p.coupe, s, tonte, profile)).length,
    Number(p.prix <= max), Number(atteint(p.coupe, "canicule", tonte, profile)), p.prix <= max ? p.prix : -p.prix];
  return pour.map((p) => ({ p, n: note(p) })).sort((a, b) => a.n.reduce((d, x, i) => d || b.n[i] - x, 0))[0].p;
}
