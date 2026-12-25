// Traduction des textes (plan des langues, décisions de Jordan des 7/11 et 12/12/2026), commune à l'app (src/lib/langue.js)
// et au serveur. Le texte français du code sert de clé : sa traduction est cherchée dans le dictionnaire de la langue
// (src/lib/traductions/<code>.json) ; sans traduction, le texte français reste. Le français ne change donc jamais.
// Variables entre accolades : traduire(dico, "Bonjour {prenom}", { prenom }) → « Bonjour Jordan ». Comme dans le JSX, une
// valeur vide ou un booléen n'affiche rien ; une accolade sans variable fournie reste telle quelle.
// Un mot français à deux sens a une clé par sens, avec son contexte après « ¦ », jamais affiché : « Semis¦palier » (niveau
// des GreenPoints) à côté de « Semis » (les semis).

export function remplir(texte, vars) {
  if (!vars) return texte;
  return texte.replace(/\{(\w+)\}/g, (tout, nom) => {
    if (!(nom in vars)) return tout;
    const v = vars[nom];
    return v == null || typeof v === "boolean" ? "" : String(v);
  });
}

export function traduire(dico, texte, vars) {
  if (typeof texte !== "string") return texte; // libellé absent (donnée incomplète) : rien à traduire, comme avant
  const traduction = dico?.[texte];
  return remplir(typeof traduction === "string" ? traduction : texte.split("¦")[0], vars);
}

// Message du serveur (erreur, équipement en erreur), écrit en français avec ses variables déjà remplies : traduit d'après son
// modèle, celui du dictionnaire qui lui correspond avec le plus de texte (« Netro ne répond pas, réessaie… » d'après
// « {nom} ne répond pas, réessaie… »). Modèles marqués par aTraduire dans api/ (api/langue.cjs)
const VARIABLE = /\{\w+\}/g;
export function traduireMessage(dico, message) {
  if (!dico || typeof message !== "string" || dico[message]) return traduire(dico, message);
  let trouve = null, longueur = 7; // assez de texte pour ne pas confondre deux modèles
  for (const modele of Object.keys(dico)) {
    const fixe = modele.replace(VARIABLE, "").length;
    if (fixe <= longueur || fixe === modele.length || typeof dico[modele] !== "string") continue;
    const motif = modele.split(VARIABLE).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("([\\s\\S]*?)");
    const valeurs = message.match(new RegExp(`^${motif}$`));
    if (valeurs) { trouve = { modele, valeurs: valeurs.slice(1) }; longueur = fixe; }
  }
  if (!trouve) return message;
  const noms = trouve.modele.match(VARIABLE).map((v) => v.slice(1, -1));
  return traduire(dico, trouve.modele, Object.fromEntries(noms.map((nom, i) => [nom, traduire(dico, trouve.valeurs[i])])));
}

// Pluriel selon la langue : en français, 0 et 1 au singulier ; en anglais et en allemand, 1 seulement. Clé : le singulier
// français ; dans le dictionnaire, { "one": …, "other": … }. La variable {n} vaut le nombre.
export function traduirePluriel(dico, langue, un, plusieurs, n, vars) {
  const forme = new Intl.PluralRules(langue).select(n) === "one" ? "one" : "other";
  const traduction = dico?.[un];
  const texte = traduction && typeof traduction === "object" ? traduction[forme] : forme === "one" ? un : plusieurs;
  return remplir(texte, { n, ...vars });
}
