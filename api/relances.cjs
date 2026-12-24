// api/relances.cjs
// Relance des inscrits qui ne viennent plus dans l'app (tâche du matin, api/send.js) :
// 3 messages au plus par absence, à J+7, J+21 et J+45 sans visite (J+21 et J+45 de novembre à
// février, où le gazon demande peu), puis silence jusqu'au retour. Historique dans Clerk,
// private_metadata.relances (6 dernières) : { p: palier, at: AAAA-MM-JJ, canal, retour? },
// qui sert aussi au taux de retour de Pilotage.
// Séquence de démarrage : la première semaine (J+1 à J+6), un message par jour à l'inscrit qui n'est pas
// venu dans l'app la veille ni le jour même ; historique dans private_metadata.demarrage (jours envoyés).
// Le dernier (J+6) à l'inscrit jamais revenu est construit sur sa situation (messageFinal).
// Textes dans la langue du compte : à appeler dans enLangue (api/langue.cjs), comme le conseil du jour et l'action reçus.

const { ici } = require("./notificationEngine.cjs");
const { jourMois, langueActive, t } = require("./langue.cjs");
const PROBLEMES = require("../src/lib/problemesDiagnostic.json");

const JOUR = 86400000;
const SEUILS = [7, 21, 45];
const RETOUR_JOURS = 7; // une visite dans les 7 jours qui suivent la relance = retour
const moisCreux = (month) => month >= 11 || month <= 2;

const derniereVisite = (u) => u.last_active_at || u.last_sign_in_at || u.created_at || null;
const historique = (u) => Array.isArray(u.private_metadata?.relances) ? u.private_metadata.relances : [];
// Comparaisons au jour près (AAAA-MM-JJ) : Clerk peut arrondir last_active_at au jour
const jourDe = (ms) => new Date(ms).toISOString().slice(0, 10);
const estRevenu = (u, r) => r.retour === true || (!!u.last_active_at && jourDe(u.last_active_at) >= r.at
  && jourDe(u.last_active_at) <= jourDe(Date.parse(r.at) + RETOUR_JOURS * JOUR));

// Fige les retours constatés (la visite suivante effacerait last_active_at) : historique à
// réenregistrer, ou null si rien de nouveau
function marquerRetours(u) {
  const h = historique(u);
  if (!h.some(r => !r.retour && estRevenu(u, r))) return null;
  return h.map(r => !r.retour && estRevenu(u, r) ? { ...r, retour: true } : r);
}

// Inscrit jamais revenu dans l'app après son jour d'inscription
const jamaisRevenu = (u) => { const v = derniereVisite(u); return !v || jourDe(v) <= jourDe(u.created_at); };
const JOUR_FINAL_DEMARRAGE = SEUILS[0] - 1; // J+6 : dernier message avant le silence (relances sur consentement seulement)

// Gazon clairsemé ou sol nu : même détection que la carte « Des zones à regarnir » de Diagnostic.jsx (src/lib/diagnosticPhoto.js)
const MOTIF_REGARNIR = new RegExp(PROBLEMES.travaux.regarnissage, "i");
const aRegarnir = (p) => !!p && MOTIF_REGARNIR.test(p.langue ? p.id : `${p.id || ""} ${p.nom || ""}`);

// Palier dû aujourd'hui (1 à 3) ou null. Un seul message même si plusieurs seuils sont franchis.
function palierDu(u, now = Date.now(), month = new Date(now).getMonth() + 1) {
  const visite = derniereVisite(u);
  if (!visite) return null;
  const jours = Math.floor((now - visite) / JOUR);
  const palier = SEUILS.filter(s => jours >= s).length;
  if (!palier || (moisCreux(month) && jours < SEUILS[1])) return null;
  // Relances de l'absence en cours = envoyées après la dernière visite
  const dejaEnvoye = Math.max(0, ...historique(u).filter(r => r.at > jourDe(visite)).map(r => r.p));
  return palier > dejaEnvoye ? palier : null;
}

const sansEmoji = (titre) => String(titre).replace(/^[\p{Extended_Pictographic}\uFE0F\s]+/u, "");
// Problème d'un diagnostic : son nom et sa solution, écrits dans la langue du compte ce jour-là, ne sont repris que dans cette langue
const dansSaLangue = (p) => (p.langue || "fr") === langueActive();
const solution = (p) => (dansSaLangue(p) && p.solution) || t("Ton diagnostic a repéré ce problème.");
// Prochaine fenêtre de semis d'un jardin hors saison (canSow, api/parcoursEngine.cjs)
function prochaineFenetre({ saison, date: [mois, jour] }) {
  const date = jourMois(new Date(Date.UTC(2000, mois - 1, jour)));
  return saison === "automne" ? t("la fenêtre d'automne (à partir du {date})", { date }) : t("la fenêtre de printemps (à partir du {date})", { date });
}

// Texte du message : action du moteur de notifications (sinon conseil du jour) si le profil est
// rempli, invitation à le compléter sinon
function messageRelance(palier, { ville, action, conseil, profilComplet }) {
  if (!profilComplet) return {
    title: t("⏱️ 2 minutes pour ton plan d'entretien"),
    body: t("Décris ton gazon (type, sol, commune) : Mongazon360 te prépare un plan mois par mois, calé sur ta météo."),
    url: "/setup",
  };
  const vars = { ici: ici({ ville }), titre: action && sansEmoji(action.title), texte: (action || conseil).body };
  if (palier === 1) return {
    title: action ? t("🌿 Cette semaine{ici} : {titre}", vars) : t("🌿 Ton gazon{ici} cette semaine", vars),
    body: t("{texte} Ton plan d'entretien t'attend dans l'app.", vars),
    url: "/today",
  };
  if (palier === 2) return {
    title: t("📋 Ton gazon a avancé sans toi"),
    body: action ? t("3 semaines sans visite. L'essentiel maintenant : {titre} — {texte}", vars)
      : t("3 semaines sans visite. Le conseil de Bob : {texte}", vars),
    url: "/today",
  };
  return {
    title: t("👋 Ton gazon t'attend toujours"),
    body: t("Ton profil, ton historique et ton score sont gardés au chaud. C'est notre dernier rappel : reviens quand tu veux, ton plan se remet à jour avec la saison."),
    url: "/today",
  };
}

// Pilotage → Activité : inactifs par palier, relances des 30 derniers jours et retours
function statsRelances(users, now = Date.now()) {
  const inactifs = { j7: 0, j21: 0, j45: 0 };
  let envoyees = 0, mesurables = 0, retours = 0;
  const parCanal = { push: 0, email: 0 };
  for (const u of users) {
    const visite = derniereVisite(u);
    const jours = visite ? Math.floor((now - visite) / JOUR) : 0;
    if (jours >= 45) inactifs.j45++; else if (jours >= 21) inactifs.j21++; else if (jours >= 7) inactifs.j7++;
    for (const r of historique(u)) {
      const at = Date.parse(r.at);
      if (now - at > 30 * JOUR) continue;
      envoyees++;
      parCanal[r.canal] = (parCanal[r.canal] || 0) + 1;
      const revenu = estRevenu(u, r);
      if (revenu) retours++;
      if (revenu || now - at >= RETOUR_JOURS * JOUR) mesurables++;
    }
  }
  return { inactifs, envoyees, parCanal, mesurables, retours };
}

// Séquence de démarrage : jour dû aujourd'hui (1 à 6) ou null. Rien si l'inscrit est venu dans l'app la veille
// ou le jour même (il est actif), ni deux fois le même jour.
function etapeDemarrage(u, now = Date.now()) {
  if (!u.created_at) return null;
  const jour = Math.round((Date.parse(jourDe(now)) - Date.parse(jourDe(u.created_at))) / JOUR); // jours calendaires
  if (jour < 1 || jour >= SEUILS[0]) return null;
  const visite = derniereVisite(u);
  if (visite && jourDe(visite) >= jourDe(now - JOUR) && jourDe(visite) > jourDe(u.created_at)) return null;
  const envoyes = Array.isArray(u.private_metadata?.demarrage) ? u.private_metadata.demarrage : [];
  return envoyes.includes(jour) ? null : jour;
}

// Messages de démarrage, un thème par jour (fonctions réelles de l'app) ; repli sur l'action utile du moment.
// Le premier message envoyé traite d'abord le profil à compléter ou le problème du dernier diagnostic.
function messageDemarrage(jour, { ville, probleme, action, conseil, profilComplet, premier, final, semis }) {
  const vars = { ici: ici({ ville }), titre: action && sansEmoji(action.title), texte: (action || conseil).body };
  if (!profilComplet && (jour <= 2 || premier || final)) return {
    title: t("⏱️ Ton plan d'entretien est à 2 minutes"),
    body: t("Indique ton type de gazon et ton sol : Bob te prépare un plan mois par mois, calé sur la météo de chez toi."),
    url: "/setup",
  };
  if (final) return messageFinal({ vars, probleme, action, semis });
  if ((jour === 1 || premier) && probleme) return {
    title: dansSaLangue(probleme) ? t("🔬 {probleme} : voici quoi faire", { probleme: probleme.nom }) : t("🔬 Ton diagnostic : voici quoi faire"),
    body: t("{solution} Ton plan d'action t'attend dans l'app.", { solution: solution(probleme) }),
    url: "/today",
  };
  if (jour === 3) return {
    title: t("🤖 Une question sur ton gazon ? Demande à Bob"),
    body: t("Mousse, jaunissement, quand tondre ou semer : Bob répond en tenant compte de ta météo, de ton sol et de ton gazon."),
    url: "/today",
  };
  if (jour === 4) return {
    title: t("📸 Suis l'évolution de ta pelouse"),
    body: t("Une photo suffit : le diagnostic repère mousse, zones sèches ou clairsemées et te dit quoi faire. Compare avec ta première photo."),
    url: "/diagnostic",
  };
  if (jour === 6) return {
    title: t("🔔 Ne rate plus le bon moment"),
    body: t("Gel, canicule, arrosage, tonte : autorise les notifications dans l'app et Bob te prévient au bon moment, sans que tu aies à y penser."),
    url: "/",
  };
  return {
    title: action ? t("🌿 Aujourd'hui{ici} : {titre}", vars) : t("🌿 Ton gazon{ici} aujourd'hui", vars),
    body: t("{texte} Chaque jour, « Aujourd'hui » te dit quoi faire selon la météo.", vars),
    url: "/today",
  };
}

// Dernier message (J+6) à l'inscrit jamais revenu, selon sa situation : zones à regarnir (fenêtre de semis de sa
// zone, base de connaissances : ouverte maintenant ou prochaine date), autre problème de son dernier diagnostic,
// action du jour chez lui, sinon invitation au diagnostic photo. Sans notifications autorisées, plus rien ne part ensuite.
const avecRappels = (texte) => `${texte} ${t("Autorise les notifications dans l'app : Bob te prévient au bon moment.")}`;
function messageFinal({ vars, probleme, action, semis }) {
  const nomme = probleme && dansSaLangue(probleme), duProbleme = { ...vars, probleme: probleme?.nom };
  if (aRegarnir(probleme) && semis && (semis.verdict !== "bloque" || semis.motif === "hors_saison")) {
    return semis.verdict !== "bloque" ? {
      title: nomme ? t("🌱 {probleme}{ici} : c'est le moment de regarnir", duProbleme) : t("🌱 C'est le moment de regarnir ton gazon"),
      body: avecRappels(t("Ton diagnostic a repéré des zones à regarnir, et la fenêtre de semis est ouverte dans ta zone. Le parcours Regarnissage te guide jour par jour : préparation du sol, semis, arrosages.")),
      url: "/parcours?type=regarnissage", bouton: t("Lancer mon regarnissage"),
    } : {
      title: nomme ? t("🌱 {probleme} : prépare ton regarnissage", duProbleme) : t("🌱 Prépare ton regarnissage"),
      body: t("Ton diagnostic a repéré des zones à regarnir. Dans ta zone, la prochaine occasion de semer est {fenetre}. Programme ton parcours Regarnissage dès maintenant : Bob te préviendra à l'ouverture de la fenêtre si tu autorises les notifications.", { fenetre: prochaineFenetre(semis) }),
      url: "/parcours?type=regarnissage", bouton: t("Préparer mon regarnissage"),
    };
  }
  if (probleme) return {
    title: nomme ? t("🔬 {probleme} : ton plan d'action t'attend", duProbleme) : t("🔬 Ton plan d'action t'attend"),
    body: avecRappels(solution(probleme)),
    url: "/today",
  };
  if (action) return { title: t("🌿 Aujourd'hui{ici} : {titre}", vars), body: avecRappels(action.body), url: "/today" };
  return {
    title: t("📸 Et ta pelouse{ici}, elle en est où ?", vars),
    body: avecRappels(t("Une photo suffit : le diagnostic repère mousse, zones sèches ou clairsemées et te dit quoi faire.")),
    url: "/diagnostic", bouton: t("Faire mon diagnostic"),
  };
}

// Fenêtre de semis d'un parcours en attente : ouverte (rappel après « rappels » messages), ou annoncée une fois avant son
// ouverture (verdict de canSow)
function messageFenetre({ regarnissage, verdict, rappels }) {
  if (verdict.verdict === "bloque") return { title: t("⏳ Ta fenêtre de semis approche"),
    body: t("Prochaine occasion : {fenetre}. Profites-en pour préparer ton sol.", { fenetre: prochaineFenetre(verdict) }) };
  if (!rappels) return { title: t("🌱 C'est le moment !"), body: regarnissage
    ? t("La fenêtre de regarnissage vient de s'ouvrir dans ta région. Ouvre l'app pour démarrer.") : t("La fenêtre de semis vient de s'ouvrir dans ta région. Ouvre l'app pour démarrer.") };
  if (rappels < 7) return { title: t("🌱 Fenêtre de semis ouverte"), body: regarnissage
    ? t("Ne tarde pas : la fenêtre idéale de regarnissage est en cours. Lance ton parcours.") : t("Ne tarde pas : la fenêtre idéale de semis est en cours. Lance ton parcours.") };
  return { title: t("⏳ La fenêtre file"), body: regarnissage
    ? t("Ta fenêtre de regarnissage reste ouverte, mais se referme peu à peu. C'est encore le bon moment.") : t("Ta fenêtre de semis reste ouverte, mais se referme peu à peu. C'est encore le bon moment.") };
}

const ajouterRelance = (u, entree) => [...historique(u), entree].slice(-6);

module.exports = { palierDu, messageRelance, marquerRetours, ajouterRelance, statsRelances, etapeDemarrage, messageDemarrage,
  messageFenetre, jamaisRevenu, aRegarnir, JOUR_FINAL_DEMARRAGE };
