// api/bilanMois.cjs
// Bilan du mois (décision de Jordan du 10/12/2026, personnalisation) : le matin des 1er, 2 et 3 du mois, ce que chaque
// compte a fait le mois précédent (mois de Paris) : actions notées dans l'app (table histories, mêmes types que le bilan de
// saison : src/lib/typesActions.json), défis et quiz de la ligue d'hiver, diagnostics photo, GreenPoints gagnés (journal
// greenpoints_events). Rien pour un compte qui n'a rien fait. Lu par la tâche du matin (api/send.js), envoyé par le moteur
// des notifications (checkBilanMois, thème « Nouveautés et bilans »). Compte Premium : ouvre le rapport du mois (/rapport), sinon Mon gazon.

const TYPES = require("../src/lib/typesActions.json").types.map(type => ({ ...type, motif: new RegExp(type.motif) }));
const { instantParis } = require("./notificationEngine.cjs");
const { enLangue, t, tn } = require("./langue.cjs");

// Mois précédent le jour « AAAA-MM-JJ » : bornes (instants UTC des minuits de Paris) et numéro
function periode(jour) {
  const [a, m] = jour.split("-").map(Number);
  const pa = m === 1 ? a - 1 : a, pm = m === 1 ? 12 : m - 1;
  const debut = `${pa}-${String(pm).padStart(2, "0")}-01`, fin = `${a}-${String(m).padStart(2, "0")}-01`;
  return { debut: instantParis(debut, 0), fin: instantParis(fin, 0), mois: pm };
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

// Texte du bilan d'un compte dans sa langue (enLangue, api/langue.cjs), ou null s'il n'a rien fait ; rapport : annonce le rapport du mois
function texteBilan({ actions = [], defis = 0, quiz = 0, diagnostics = 0, points = 0 }, rapport) {
  const parties = [];
  if (actions.length) {
    const compte = {};
    for (const a of actions) {
      const type = TYPES.find(x => x.motif.test(String(a || "").toLowerCase()));
      if (type) compte[type.cle] = (compte[type.cle] || 0) + 1;
    }
    const detail = TYPES.filter(type => compte[type.cle]).sort((x, y) => compte[y.cle] - compte[x.cle]).slice(0, 2)
      .map(type => `${compte[type.cle]} ${tn(type.un, type.label, compte[type.cle])}`);
    parties.push(tn("{n} action notée", "{n} actions notées", actions.length) + (detail.length ? ` (${detail.join(", ")})` : ""));
  }
  const nbQuiz = quiz && tn("{n} quiz", "{n} quiz", quiz), nbDefis = defis && tn("{n} défi", "{n} défis", defis);
  if (nbQuiz || nbDefis) parties.push(t("{participations} de la ligue d'hiver",
    { participations: nbQuiz && nbDefis ? t("{quiz} et {defis}", { quiz: nbQuiz, defis: nbDefis }) : nbQuiz || nbDefis }));
  if (diagnostics) parties.push(tn("{n} diagnostic photo", "{n} diagnostics photo", diagnostics));
  if (!parties.length && !(points > 0)) return null;
  const activites = parties.join(", ");
  const bilan = !parties.length ? t("+{points} GreenPoints gagnés", { points }) : points > 0 ? t("{activites} : +{points} GreenPoints", { activites, points }) : activites;
  return `${bilan}. ${rapport ? t("Ton rapport est prêt : ce qui a changé et tes priorités.") : t("Le détail est dans Mon gazon.")}`;
}

// Bilans du mois précédent, par compte : { [user_id]: { mois, texte, rapport } } ; langueDe(user_id) : langue de son profil ; avecRapport :
// comptes qui ont accès au rapport du mois (Set)
async function bilansDuMois(supabase, jour, langueDe, avecRapport = new Set()) {
  const { debut, fin, mois } = periode(jour);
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
    const rapport = avecRapport.has(uid), texte = enLangue(langueDe(uid), () => texteBilan(b, rapport));
    if (texte) bilans[uid] = { mois, texte, rapport };
  }
  return bilans;
}

module.exports = { bilansDuMois, texteBilan, periode, toutes };
