// src/lib/planAnnuel.js
// Plan annuel personnalisé (page /plan-annuel, inclus dans Premium) : les 12 mois d'entretien du gazon de l'utilisateur,
// construits uniquement à partir des règles partagées de l'app : calendrier des actions (calendrierActions.json),
// dates de la zone (zonesGazon.json), hauteurs de tonte (tonteGazon.json), arrosage selon le sol (arrosageSol.json),
// doses d'engrais du plan mensuel, et travaux d'hiver des notifications. Aucune règle propre à ce fichier. Aussi : priorités du
// rapport du mois (rapportMois.js).
import ZONES from "./zonesGazon.json";
import TONTE from "./tonteGazon.json";
import ARROSAGE from "./arrosageSol.json";
import { MONTHLY_PLAN, pluieSuffit, typesGazon } from "./lawn";
import { engraisOrganique, moisCalendrier, periodeStarter, repriseDuPrintemps, zoneClimatique, zoneEcrite, hasRobotTondeuse, hasArrosageAuto } from "./planEntretien";
import { decimales, jourMois, langueActive, localeActive, nomMois, t } from "./langue";

// Plan proposé : celui de l'année suivante à partir d'octobre
export const anneePlan = (now = new Date()) => now.getMonth() >= 9 ? now.getFullYear() + 1 : now.getFullYear();

const jour = ([m, j]) => jourMois(new Date(2001, m - 1, j));
const dansFenetre = (m, f) => m >= f.debutPossible[0] && m <= f.finOptimal[0];
const npk = (mois) => t(MONTHLY_PLAN[mois].engrais).replace(" · ", ", ");

// saison ({ weather, history }, rapport du mois) : le printemps suit la météo du jardin et la 1re tonte notée ; sans elle, les dates sont
// celles d'une année normale. Chaque travail : id (celui du calendrier des actions, s'il en a un) et dates (vers, ou du et au).
export function planAnnuel(profile, annee, saison) {
  const cle = ZONES[zoneClimatique(profile)] ? zoneClimatique(profile) : "centre";
  const z = ZONES[cle];
  const mois = (id) => moisCalendrier(id, cle, profile);
  const naturel = profile?.objectif === "naturel", organique = engraisOrganique(profile);
  // Gazon rustique : 2 engrais organiques par an (base, « Gazons Spécifiques »)
  const parSaison = typesGazon(profile).includes("rustique") ? t("2 par an sur ton gazon : un au printemps, un à l'automne.") : t("Une application sur la période.");
  const robot = hasRobotTondeuse(profile);
  const gazon = TONTE.types[TONTE.alias[profile?.pelouse] || "universel"];
  const hauteur = (m, entreParentheses) => {
    const cm = decimales(m >= 6 && m <= 8 ? gazon.ete : m >= 9 ? gazon.automne : gazon.printemps);
    if (!naturel) return `${cm} cm`;
    return entreParentheses ? t("{cm} cm, +1 cm en objectif naturel", { cm }) : t("{cm} cm (+1 cm en objectif naturel)", { cm });
  };
  const arrosageSol = ARROSAGE[profile?.sol];
  const reprise = repriseDuPrintemps(cle, saison?.weather, annee, saison?.history), moisTonte = reprise.tonte.getMonth() + 1;
  const starter = periodeStarter(cle, profile, saison?.weather, annee, saison?.history);
  const repos = !mois("tonte").includes(11); // bermuda, dès novembre
  const le = ([m, j]) => new Date(annee, m - 1, j), finDuMois = (m) => new Date(annee, m, 0);
  const finDePeriode = (id, m) => { while (mois(id).includes(m + 1)) m++; return finDuMois(m); };
  // Scarification de printemps : pas avant les 2 semaines qui suivent la 1re tonte
  const scarifiable = (m) => mois("scarification").includes(m) && (m > 4 || m > reprise.scarif.getMonth());

  const items = (m) => {
    const l = [];
    const ajoute = (id, icone, titre, detail, dates) => l.push({ id, icone, titre, detail, ...dates });
    if (reprise.revision.getMonth() + 1 === m) {
      const date = jourMois(reprise.revision), vers = { vers: reprise.revision };
      if (robot) ajoute("revision", "🤖", t("Remise en route du robot"), t("Vers le {date} : nettoyage, lames neuves, hauteur de coupe haute.", { date }), vers);
      else ajoute("revision", "🔧", t("Révision de la tondeuse"), t("Vers le {date} : lame affûtée, tondeuse révisée.", { date }), vers);
    }
    if (mois("tonte").includes(m) && m >= moisTonte) { // jamais avant le mois de la 1re tonte
      if (m === moisTonte && !reprise.faite) ajoute("tonte", "✂️", t("1re tonte de l'année"), reprise.ecart === null
        ? t("Vers le {date} une année normale : à partir du 1er février, l'accueil ajuste cette date à la météo de ton jardin. En haut de la fourchette ({hauteur}), jamais plus d'un tiers.", { date: jourMois(reprise.tonte), hauteur: hauteur(m, true) })
        : t("Vers le {date}, d'après la météo de ton jardin. En haut de la fourchette ({hauteur}), jamais plus d'un tiers.", { date: jourMois(reprise.tonte), hauteur: hauteur(m, true) }),
        { vers: reprise.tonte });
      else if (m === 11) ajoute("tonte", "✂️", t("Dernière tonte de l'année"), t("Par temps sec et doux, à {hauteur}.", { hauteur: hauteur(m) }), { au: finDuMois(m) });
      else ajoute("tonte", "✂️", robot ? t("Tonte par le robot") : t("Tonte"), [t("Hauteur {hauteur}, jamais plus d'un tiers de la hauteur.", { hauteur: hauteur(m) }),
        robot && t("Vérifie que le robot tond bien (lame, hauteur).")].filter(Boolean).join(" "), { au: finDePeriode("tonte", m) });
    }
    if (mois("arrosage").includes(m)) ajoute("arrosage", "💧", hasArrosageAuto(profile) ? t("Arrosage (programmateur)") : t("Arrosage selon la météo"),
      [pluieSuffit(profile) ? t("La pluie suffit à ton gazon, sauf en canicule.") : arrosageSol ? t("Pour ton sol : {repere}.", { repere: t(arrosageSol) }) : t("Le matin, en profondeur plutôt que souvent."),
        t("« Aujourd'hui » calcule les besoins chaque jour, pluie déduite.")].join(" "), { au: finDePeriode("arrosage", m) });
    if (starter && m > starter.debut.getMonth() && m <= starter.fin.getMonth() + 1) ajoute("engrais_starter", "🌱", organique ? t("Engrais organique de printemps") : t("Engrais de démarrage"),
      t("{engrais}, par temps doux et sans gel. {rythme}", { rythme: parSaison, engrais: organique ? t("Farine de corne ou guano") : npk(3) }), { du: starter.debut, au: starter.fin });
    if (mois("engrais_ete").includes(m)) ajoute("engrais_ete", "☀️", organique ? t("Engrais organique d'été") : t("Engrais d'été"),
      t("{engrais}, jamais sur sol détrempé. {rythme}", { rythme: parSaison, engrais: organique ? t("Algues marines, acides humiques") : npk(5) }), { au: finDePeriode("engrais_ete", m) });
    if (mois("engrais_automne").includes(m)) ajoute("engrais_automne", "🍂", organique ? t("Engrais organique d'automne") : t("Engrais d'automne"),
      t("{engrais}, pour préparer l'hiver. {rythme}", { rythme: parSaison, engrais: organique ? t("Engrais organique riche en potassium") : npk(9) }), { au: finDePeriode("engrais_automne", m) });
    if (mois("engrais_hiver").includes(m)) ajoute("engrais_hiver", "❄️", organique ? t("Engrais organique d'hiver") : t("Engrais d'hiver"),
      t("{engrais}, au moins 45 jours après l'engrais d'automne. {rythme}", { rythme: parSaison, engrais: organique ? t("Engrais organique riche en potassium") : npk(11) }), { au: finDuMois(m) });
    if (m === 11 && profile?.sol !== "calcaire" && !repos) ajoute("chaulage", "🧪", t("Chaulage si sol acide"),
      t("Seulement si le test d'octobre donne un pH sous 6 : chaux dolomitique 40-60 g/m² entre 5 et 6, carbonate de calcium 80-100 g/m² sous 5."), { au: finDuMois(m) });
    const sc = scarifiable(m), ae = mois("aeration").includes(m), scarif = { ...(m <= 4 && { du: reprise.scarif }), au: finDePeriode("scarification", m) };
    if (sc && ae) ajoute("scarification_ou_aeration", "🧹", t("Scarification ou aération"), t("L'une OU l'autre, jamais les deux en même temps : scarification si feutre ou mousse, sinon aération."), { au: finDePeriode("aeration", m) });
    else if (sc) ajoute("scarification", "🧹", t("Scarification"), t("Si feutre ou mousse."), scarif);
    else if (ae) ajoute("aeration", "🌀", t("Aération"), t("Améliore la pénétration de l'eau et de l'engrais."), { au: finDePeriode("aeration", m) });
    if (mois("antimousse").includes(m)) ajoute("antimousse", "💊", t("Anti-mousse, si mousse"), t("Sur les zones moussues seulement, puis ratisser la mousse morte."), { au: finDePeriode("antimousse", m) });
    if (mois("desherbage").includes(m)) ajoute("desherbage", "🪴", t("Désherbage manuel"), t("Pissenlits et plantains arrachés avec leur racine, sol souple après une pluie."), { au: finDePeriode("desherbage", m) });
    if (mois("regarnissage").includes(m)) {
      const f = dansFenetre(m, z.printemps) ? z.printemps : dansFenetre(m, z.automne) ? z.automne : null;
      if (f) ajoute("regarnissage", "🌾", t("Regarnissage des zones clairsemées"), t("Fenêtre de semis de ta zone : du {debut} au {fin}. Le parcours Regarnissage te guide jour par jour.", { debut: jour(f.debutPossible), fin: jour(f.finOptimal) }),
        { du: f === z.printemps ? reprise.regarnissage : le(f.debutPossible), au: le(f.finOptimal) });
    }
    if (m === 10 && profile?.sol !== "calcaire") ajoute("ph", "🧪", t("Mesurer le pH du sol"), t("Début octobre, avec un test de jardinerie : sous pH 6, chauler à l'automne."), { au: finDuMois(m) });
    if (m >= 10) ajoute("feuilles", "🍂", t("Ramasser les feuilles mortes"), t("Par temps sec : sous les feuilles, le gazon s'asphyxie et la mousse s'installe."), { au: finDuMois(12) });
    if (m === 10 || m === 11) ajoute("gelees", "🚿", t("Avant les premières gelées"), hasArrosageAuto(profile)
      ? t("Couper l'eau, purger le programmateur et les tuyaux enterrés.") : t("Vider et ranger tuyau, arroseur et programmateur à l'abri du gel."), { au: finDuMois(11) });
    if (m === 11) ajoute("hivernage", "🧰", t("Hivernage du matériel"), robot
      ? t("Robot nettoyé et rangé au sec, batterie chargée selon la notice : le guide de l'hivernage du matériel détaille chaque geste.")
      : t("Tondeuse nettoyée, lame vérifiée, rangée au sec : le guide de l'hivernage du matériel détaille chaque geste."), { au: finDuMois(m) });
    if (!l.length) ajoute("repos", "❄️", t("Repos du gazon"), t("Rien à faire : l'app te prévient en cas de gel, de neige ou de problème à surveiller."));
    return l;
  };

  return {
    annee, zone: zoneEcrite(profile).titre, surface: profile?.surface || null,
    mois: Array.from({ length: 12 }, (_, i) => ({ num: i + 1, nom: nomMois(i + 1), items: items(i + 1) })),
  };
}

// Version imprimable (fenêtre « Enregistrer en PDF » du navigateur) ; note : jardin en montagne (HorsCalendrier.jsx)
export function htmlPlanAnnuel(plan, prenom, note) {
  const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;" }[c]));
  const mois = plan.mois.map(m => `<section><h2>${esc(m.nom[0].toUpperCase() + m.nom.slice(1))}</h2><ul>${m.items.map(i =>
    `<li><b>${i.icone} ${esc(i.titre)}</b><br/>${esc(i.detail)}</li>`).join("")}</ul></section>`).join("");
  return `<!DOCTYPE html><html lang="${langueActive()}"><head><meta charset="utf-8"/><title>${esc(t("Plan annuel {annee}", { annee: plan.annee }))} — Mongazon360</title>
<style>body{font-family:Arial,sans-serif;color:#1b3a24;margin:24px;font-size:12px}h1{font-size:22px;margin:0}
.sous{color:#4a7c5c;margin:4px 0 16px}section{break-inside:avoid;border-top:2px solid #43a047;padding:6px 0 4px;margin-top:10px}
h2{font-size:15px;margin:4px 0}ul{margin:0;padding-left:16px}li{margin:4px 0;line-height:1.45}
footer{margin-top:18px;color:#6b8f75;font-size:10px}</style></head><body>
<h1>🌿 ${esc(t("Mon plan gazon {annee}", { annee: plan.annee }))}${prenom ? ` — ${esc(prenom)}` : ""}</h1>
<div class="sous">${esc([plan.zone, plan.surface && `${plan.surface} m²`, t("dates indicatives : l'app ajuste chaque jour selon la météo")].filter(Boolean).join(" · "))}</div>
${note ? `<p>${esc(note)}</p>` : ""}${mois}<footer>Mongazon360® · mongazon360.fr · ${esc(t("plan établi selon ton profil le {date}", { date: new Date().toLocaleDateString(localeActive()) }))}</footer></body></html>`;
}
