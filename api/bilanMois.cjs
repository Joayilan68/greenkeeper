// api/bilanMois.cjs
// Bilan du mois (décision de Jordan du 10/12/2026, personnalisation) : le matin des 1er, 2 et 3 du mois, ce que chaque
// compte a fait le mois précédent (mois de Paris) : actions notées dans l'app (table histories, mêmes types que le bilan de
// saison : src/lib/typesActions.json), défis et quiz de la ligue d'hiver, diagnostics photo, GreenPoints gagnés (journal
// greenpoints_events). Rien pour un compte qui n'a rien fait. Lu par la tâche du matin (api/send.js), envoyé par le moteur
// des notifications (checkBilanMois, thème « Nouveautés et bilans »).

const TYPES = require("../src/lib/typesActions.json").types.map(t => ({ ...t, motif: new RegExp(t.motif) }));
const { instantParis } = require("./notificationEngine.cjs");

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

// Mois précédent le jour « AAAA-MM-JJ » : bornes (instants UTC des minuits de Paris) et nom
function periode(jour) {
  const [a, m] = jour.split("-").map(Number);
  const pa = m === 1 ? a - 1 : a, pm = m === 1 ? 12 : m - 1;
  const debut = `${pa}-${String(pm).padStart(2, "0")}-01`, fin = `${a}-${String(m).padStart(2, "0")}-01`;
  return { debut: instantParis(debut, 0), fin: instantParis(fin, 0), nom: MOIS[pm - 1] };
}

// Toutes les lignes d'une requête (pages de 1000)
async function toutes(requete) {
  const lignes = [];
  for (let de = 0; de < 100000; de += 1000) {
    const { data, error } = await requete().range(de, de + 999);
    if (error) throw new Error(error.message);
    lignes.push(...data);
    if (data.length < 1000) break;
  }
  return lignes;
}

const pluriel = (n, un, plusieurs = `${un}s`) => `${n} ${n > 1 ? plusieurs : un}`;
const liste = (parties) => parties.length > 1 ? `${parties.slice(0, -1).join(", ")} et ${parties.at(-1)}` : parties[0];

// Texte du bilan d'un compte, ou null s'il n'a rien fait
function texteBilan({ actions = [], defis = 0, quiz = 0, diagnostics = 0, points = 0 }) {
  const parties = [];
  if (actions.length) {
    const compte = {};
    for (const a of actions) {
      const t = TYPES.find(x => x.motif.test(String(a || "").toLowerCase()));
      if (t) compte[t.cle] = (compte[t.cle] || 0) + 1;
    }
    const detail = TYPES.filter(t => compte[t.cle]).sort((x, y) => compte[y.cle] - compte[x.cle]).slice(0, 2)
      .map(t => pluriel(compte[t.cle], t.un, t.label));
    parties.push(`${pluriel(actions.length, "action notée", "actions notées")}${detail.length ? ` (${detail.join(", ")})` : ""}`);
  }
  const ligue = [quiz && pluriel(quiz, "quiz", "quiz"), defis && pluriel(defis, "défi")].filter(Boolean);
  if (ligue.length) parties.push(`${liste(ligue)} de la ligue d'hiver`);
  if (diagnostics) parties.push(pluriel(diagnostics, "diagnostic photo", "diagnostics photo"));
  const gagnes = points > 0 ? `+${points} GreenPoints` : "";
  if (!parties.length && !gagnes) return null;
  return `${parties.length ? parties.join(", ") + (gagnes ? ` : ${gagnes}` : "") : `${gagnes} gagnés`}. Le détail est dans Mon gazon.`;
}

// Bilans du mois précédent, par compte : { [user_id]: { nom, texte } }
async function bilansDuMois(supabase, jour) {
  const { debut, fin, nom } = periode(jour);
  const [actions, points, defis, quiz, diagnostics] = await Promise.all([
    toutes(() => supabase.from("histories").select("user_id, action").gte("created_at", debut).lt("created_at", fin).order("created_at")),
    toutes(() => supabase.from("greenpoints_events").select("user_id, points").gte("date_ms", Date.parse(debut))
      .lt("date_ms", Date.parse(fin)).order("date_ms")),
    toutes(() => supabase.from("ligue_hiver").select("user_id").gte("defi_le", debut).lt("defi_le", fin).order("defi_le")),
    toutes(() => supabase.from("ligue_hiver").select("user_id").gte("quiz_debut", debut).lt("quiz_debut", fin).order("quiz_debut")),
    toutes(() => supabase.from("diagnostics").select("user_id").gte("created_at", debut).lt("created_at", fin).order("created_at")),
  ]);
  const parCompte = {};
  const de = (uid) => (parCompte[uid] = parCompte[uid] || { actions: [], defis: 0, quiz: 0, diagnostics: 0, points: 0 });
  actions.forEach(x => de(x.user_id).actions.push(x.action));
  points.forEach(x => { de(x.user_id).points += Number(x.points) || 0; });
  defis.forEach(x => { de(x.user_id).defis++; });
  quiz.forEach(x => { de(x.user_id).quiz++; });
  diagnostics.forEach(x => { de(x.user_id).diagnostics++; });
  const bilans = {};
  for (const [uid, b] of Object.entries(parCompte)) {
    const texte = texteBilan(b);
    if (texte) bilans[uid] = { nom, texte };
  }
  return bilans;
}

module.exports = { bilansDuMois, texteBilan, periode, toutes };
