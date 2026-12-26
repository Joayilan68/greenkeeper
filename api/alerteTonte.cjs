// api/alerteTonte.cjs — alerte « première tonte » par email, sans compte (décision de Jordan du 26/12/2026, CLAUDE.md « Alerte
// première tonte »). La personne laisse son adresse et sa commune (page « Le calendrier de ma pelouse », accueil visiteur de l'app),
// confirme d'un clic, puis reçoit 3 emails au plus dans le printemps, chacun à son moment d'après la météo de sa commune :
//   « avant » : 3 semaines avant la 1re tonte, le temps de faire réviser la tondeuse ;
//   « tonte » : quand l'herbe est prête (api/premiereTonte.cjs) et qu'un jour favorable arrive ;
//   « semis » : quand la fenêtre de printemps de sa zone est ouverte et le sol assez chaud (canSow, api/parcoursEngine.cjs).
// Règles de la base de connaissances, celles de l'app et de ses notifications (« Règles complémentaires » n° 1, 3 et 22, « Tonte
// Précise », « Fenêtres Semis par Zone »). Écrits dans la langue de la page (français, anglais, allemand).
// Fermée en production tant que « alerteTonte » est dans src/lib/enAttente.json.
// POST /api/send?type=premiere-tonte { action: "demander", email, commune, lat, lon, langue, hebdo, page, source, campagne, piege,
//   duree } — public. Commune retrouvée par le serveur : rien de ce qui est tapé n'entre dans un email. Anti-robots : « piege »
//   (champ caché) rempli ou envoi moins de 2 s après l'affichage → « ok » sans rien enregistrer ; 50 demandes par heure au plus.
//   hebdo : case facultative de l'email du vendredi (français), inscrit avec la même confirmation (api/emailSemaine.cjs).
// POST … { action: "confirmer" | "arreter", jeton } — public (page /alerte ; le jeton n'est connu que de l'adresse qui a reçu nos
//   emails) ; POST …&action=arreter&jeton=… : arrêt en un clic des messageries (RFC 8058).
// Table alertes_tonte (serveur uniquement, RLS sans politique) : une demande et une alerte au plus par adresse. Durées (politique de
// confidentialité 5.9) : demande non confirmée supprimée après 30 jours ; adresse et commune effacées dès le dernier email ou
// l'arrêt, au plus tard le 30 juin ; la ligne reste, sans donnée personnelle, pour les chiffres.
const { reportServerError, recordError } = require("./alerting.cjs");
const { chercherCommunes } = require("./communes.cjs");
const { SITE, DE, REPONSE, esc, typo, adresseSite, lienSuivi, bouton, para, blocApp, pageEmail, pageLegale } = require("./cadreEmail.cjs");
const { dateEcrite, enLangue, enListe, jourMois, LANGUES, langueActive, langueDe, t } = require("./langue.cjs");
const { ouvert } = require("./ouverture.cjs");
const { canSow, paysCouvert, zoneDuJardin } = require("./parcoursEngine.cjs");
const { envoyerEmail } = require("./resend.cjs");
const ZONES = require("../src/lib/zonesGazon.json");
const { altitudeMax: ALTITUDE_MAX } = require("../src/lib/zonesClimat.json");
const { pluie: PLUIE, solRepos: SOL_REPOS } = require("../src/lib/tonteGazon.json");
const { nom: EDITEUR } = require("../src/lib/editeur.json");

const JOUR_MS = 864e5;
const VALIDITE_MS = 30 * JOUR_MS;    // lien de confirmation, puis demande non confirmée supprimée
const RELANCE_MS = 10 * 60e3;        // même adresse : un email de confirmation toutes les 10 min au plus
const MAX_PAR_HEURE = 50;
const MAX_PAR_JOUR = 40;             // offre gratuite de Resend : 100 emails par jour, tous envois confondus
const ECART_JOURS = 2;               // entre deux emails à la même personne
const NOVEMBRE = "11-01", FIN = "06-30"; // demandes à partir de novembre pour le printemps suivant ; tout est effacé après le 30 juin
const CALCUL = "02-01";              // la date de la 1re tonte suit la météo à partir du 1er février
const DOUCEUR = 10;                  // °C au moins, un jour de tonte
// Jours qui restent avant la 1re tonte (négatifs : passés) : révision, puis tonte, annoncée sans jour favorable au bout d'une semaine
const AVANT = { de: 21, a: 7 }, TONTE = { de: 1, sansBeauJour: -7, a: -14 };
const EMAILS = ["avant", "tonte", "semis"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const texte = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const jourParis = (d = new Date()) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
const heureParis = (d = new Date()) => d.toLocaleTimeString("sv-SE", { timeZone: "Europe/Paris", hour12: false });
const joursEntre = (de, a) => Math.round((Date.parse(a) - Date.parse(de)) / JOUR_MS);
const dateDe = (an, [mois, jour]) => `${an}-${String(mois).padStart(2, "0")}-${String(jour).padStart(2, "0")}`;
const saisonDe = (jour) => Number(jour.slice(0, 4)) + (jour.slice(5) >= NOVEMBRE ? 1 : 0);
const finDesSemis = (zone, an) => dateDe(an, ZONES[zone].printemps.finOptimal);
const pageAlerte = (base) => `${base}${langueActive() === "fr" ? "" : `/${langueActive()}`}/alerte`;

function client() {
  const { createClient } = require("@supabase/supabase-js");
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY);
}
async function maj(sb, id, valeurs) {
  const { error } = await sb.from("alertes_tonte").update(valeurs).eq("id", id);
  if (error) throw error;
}
// Fin d'une alerte (dernier email, arrêt, alerte remplacée, saison passée) : plus aucune donnée personnelle
const finie = (statut) => ({ statut, email: null, commune: null, lat: null, lon: null, fin_le: new Date().toISOString() });

// ── Décision du jour ────────────────────────────────────────────────────────────────────────────────────────────────
// Jours favorables à la tonte parmi les 5 prochains : ni pluie ni herbe mouillée (base, « Pluie et tonte »), au moins 10 °C, pas de
// gel la nuit d'avant ni celle d'après
function joursFavorables(d) {
  const de = (serie, i) => d[serie]?.[i];
  return [0, 1, 2, 3, 4].filter((i) => de("temperature_2m_max", i) >= DOUCEUR && de("temperature_2m_min", i) > 0
    && !(de("temperature_2m_min", i + 1) <= 0) && !(de("weathercode", i) >= PLUIE.codeMeteoMin) && !(de("precipitation_sum", i) >= PLUIE.mmJour)
    && !((i ? de("precipitation_sum", i - 1) : d.precip_veille) > PLUIE.mmVeille)).map((i) => d.time[i]);
}

// Email à envoyer aujourd'hui (cle, ou null), avec ce qu'il dit ; fin : plus rien à venir. d : météo servie par api/weather.js
function decider({ zone, envois }, d, jour) {
  const an = Number(jour.slice(0, 4)), z = ZONES[zone], sol = d.soil_temp?.[0];
  // La date ajustée s'arrête au 30 avril : au-delà, l'herbe est prête partout
  const date = d.premiere_tonte?.date || (jour > `${an}-04-30` ? `${an}-04-30` : dateDe(an, z.premiereTonte));
  const reste = joursEntre(jour, date), favorables = joursFavorables(d);
  const aVenir = { tonte: !envois.tonte && reste >= TONTE.a, semis: !envois.semis && jour <= finDesSemis(zone, an) };
  const mesures = (d.soil_temp || []).filter((x) => typeof x === "number"), semaine = mesures.reduce((s, x) => s + x, 0) / mesures.length;
  const dus = {
    avant: !envois.avant && !envois.tonte && reste <= AVANT.de && reste >= AVANT.a,
    tonte: aVenir.tonte && reste <= TONTE.de && !(sol < SOL_REPOS) && (favorables.length > 0 || reste <= TONTE.sansBeauJour),
    // Sol assez chaud aujourd'hui et sur la semaine qui vient : la levée demande une chaleur qui dure
    semis: aVenir.semis && typeof sol === "number" && semaine >= z.soilMin && canSow({ zoneKey: zone, soilTemp: sol, dateSemis: new Date(`${jour}T12:00:00Z`) }).verdict === "feu_vert",
  };
  const cle = EMAILS.find((c) => dus[c]) || null;
  const suite = cle !== "tonte" && aVenir.tonte ? "tonte" : cle !== "semis" && aVenir.semis ? "semis" : null;
  return { cle, fin: !aVenir.tonte && !aVenir.semis, donnees: { date, ecart: d.premiere_tonte?.ecart || 0, favorables, sol, finSemis: finDesSemis(zone, an), suite } };
}

// ── Emails ──────────────────────────────────────────────────────────────────────────────────────────────────────────
const leJour = (jour) => jourMois(new Date(`${jour}T12:00:00Z`)); // « 20 mars »
const jourSemaine = (jour) => dateEcrite(new Date(`${jour}T12:00:00Z`), { weekday: "long", day: "numeric", timeZone: "UTC" }); // « mardi 23 »
const DERNIER = () => t("C'était le dernier email de votre alerte : nous effaçons votre adresse et votre commune.");

// Un message : { objet, accroche, titre, debut: [paragraphes], gestes: [points], fin: [paragraphes], bouton: [texte, adresse], guide
// facultatif sous le bouton }. Les guides : pages du site en français ; dans une autre langue, leur traduction lue dans l'app
const guide = (slug) => `/${langueActive() === "fr" ? "conseils" : "lire"}/${slug}`;
const MESSAGES = {
  avant: ({ commune, date, ecart }) => {
    const le = leJour(date), n = Math.abs(ecart);
    return {
      objet: t("Première tonte à {commune} : vers le {date}", { commune, date: le }),
      accroche: t("C'est le moment de faire affûter la lame et réviser la tondeuse."),
      titre: t("🔧 Première tonte vers le {date}", { date: le }),
      debut: [
        n < 3 ? t("À {commune}, votre gazon devrait être prêt à tondre vers le {date}.", { commune, date: le })
          : ecart < 0 ? t("À {commune}, votre gazon devrait être prêt à tondre vers le {date}, {n} jours plus tôt qu'une année normale.", { commune, date: le, n })
            : t("À {commune}, votre gazon devrait être prêt à tondre vers le {date}, {n} jours plus tard qu'une année normale.", { commune, date: le, n }),
        t("Cette date suit la météo de votre commune : elle peut encore bouger de quelques jours. D'ici là :"),
      ],
      gestes: [
        t("Tondeuse : lame affûtée (une lame émoussée déchire l'herbe, dont les pointes jaunissent), vidange et filtre, ou batterie chargée."),
        t("Robot : nettoyage, lames neuves, mise à jour."),
        t("Pelouse : feuilles, branches et cailloux ramassés, taupinières étalées, un jour où le sol n'est ni gelé ni détrempé."),
      ],
      fin: [t("Nous vous écrirons de nouveau quand ce sera le moment de tondre, et quand le sol sera assez chaud pour semer.")],
      bouton: [t("Préparer ma pelouse, étape par étape"), guide("preparer-pelouse-printemps")],
    };
  },
  tonte: ({ commune, favorables, suite }) => {
    const jours = favorables.length && enListe(favorables.map(jourSemaine));
    return {
      objet: t("C'est le moment de la première tonte à {commune}", { commune }),
      accroche: jours ? t("Les bons jours, d'après la météo : {jours}.", { jours }) : t("Attendez un jour sec, avec au moins 10 °C et sans gel."),
      titre: t("✂️ Votre gazon est prêt à tondre"),
      debut: [
        t("À {commune}, l'herbe a reçu assez de chaleur pour repartir. Si elle a nettement poussé, vous pouvez tondre.", { commune }),
        jours ? t("Les bons jours, d'après la météo : {jours} (temps sec, au moins 10 °C, pas de gel).", { jours })
          : t("La météo des prochains jours n'est pas favorable : attendez un jour sec, avec au moins 10 °C et sans gel."),
      ],
      gestes: [
        t("Tondez haut : 6 cm pour un gazon universel, et jamais plus d'un tiers de la hauteur de l'herbe."),
        t("Attendez que l'herbe soit sèche et le sol ressuyé : sur un sol détrempé, les roues marquent la pelouse."),
        t("De la mousse ou du feutre ? Scarifiez environ 2 semaines après cette première tonte, pas avant."),
      ],
      fin: [suite ? t("Prochain et dernier email : quand le sol sera assez chaud pour semer.") : DERNIER()],
      bouton: [t("Réussir la première tonte"), guide("premiere-tonte-printemps")],
    };
  },
  semis: ({ commune, sol, finSemis, suite }) => {
    const fin = leJour(finSemis), temperature = Math.round(sol);
    return {
      objet: t("Le sol est assez chaud pour semer à {commune}", { commune }),
      accroche: t("Regarnir ou semer une nouvelle pelouse : la bonne période va jusqu'au {fin}.", { fin }),
      titre: t("🌱 Vous pouvez semer"),
      debut: [
        t("À {commune}, la température du sol est estimée à {temperature} °C. Au-dessus de 10 °C, les graines de gazon germent : la bonne période va jusqu'au {fin}.", { commune, temperature, fin }),
      ],
      gestes: [
        t("Regarnir : griffez les zones clairsemées, puis semez 25 g de graines par m²."),
        t("Nouvelle pelouse : 35 g par m², sur une terre ameublie, désherbée et nivelée."),
        t("Recouvrez à peine les graines, passez le rouleau, puis gardez la surface toujours humide pendant environ 3 semaines."),
      ],
      fin: [
        t("Dans l'app, gratuite, un parcours vous guide jour par jour, de la préparation du sol à la première tonte du jeune gazon."),
        suite ? t("Prochain et dernier email : quand votre gazon sera prêt à tondre.") : DERNIER(),
      ],
      bouton: [t("Être guidé jour par jour"), "/signup"], guide: [t("Ou lire le guide du semis de printemps"), guide("semer-gazon-printemps")],
    };
  },
};

const typographie = (s) => typo(esc(s));
const signature = () => `Mongazon360® · ${EDITEUR} · ${pageLegale("mentions-legales")}`;

// Un des 3 emails de l'alerte a : { email, jeton, commune, langue }
const emailAlerte = (a, cle, donnees, base) => enLangue(a.langue, () => {
  const m = MESSAGES[cle]({ ...donnees, commune: a.commune }), campagne = `alerte-${cle}-${langueActive()}`;
  const liens = [m.bouton, m.guide].filter(Boolean).map(([libelle, adresse]) => [libelle, lienSuivi(base, adresse, campagne, "alerte")]);
  const [principal, second] = liens.map(([libelle, adresse]) => [typographie(libelle), adresse]);
  const arret = `${pageAlerte(base)}?arreter=${a.jeton}`, unClic = `${base}/api/send?type=premiere-tonte&action=arreter&jeton=${a.jeton}`;
  const pourquoi = t("Vous recevez cet email car vous avez demandé l'alerte « première tonte » pour {commune} sur mongazon360.fr.", { commune: a.commune });
  const arreter = t("Arrêter l'alerte en un clic"), app = blocApp(base, campagne, true);
  return {
    from: DE, to: [a.email], reply_to: REPONSE, subject: m.objet,
    html: pageEmail({
      objet: m.objet, accroche: m.accroche, titre: typographie(m.titre), sousTitre: `Mongazon360 · ${t("Votre alerte « première tonte »")}`,
      corps: `${m.debut.map((p) => para(typographie(p), 14)).join("")}<ul style="margin:0 0 20px;padding-left:20px;font-size:15px;line-height:1.6">${
        m.gestes.map((g) => `<li style="margin:0 0 8px">${typographie(g)}</li>`).join("")}</ul>${m.fin.map((p) => para(typographie(p), 14)).join("")
      }<p style="text-align:center;margin:24px 0 28px;font-size:14px">${bouton(principal[1], principal[0])}${
        second ? `<br/><a href="${esc(second[1])}" style="display:inline-block;margin-top:14px;color:#2e7d32">${second[0]}</a>` : ""}</p>${app.html}`,
      pied: `${typographie(pourquoi)} <a href="${esc(arret)}" style="color:#64776a">${typographie(arreter)}</a>`,
    }),
    text: [m.titre, "", ...m.debut, ...m.gestes.map((g) => `- ${g}`), "", ...m.fin, "", ...liens.map((l) => l.join(" : ")), "", ...app.texte, "", "—",
      pourquoi, `${arreter} : ${arret}`, signature()].join("\n"),
    headers: { "List-Unsubscribe": `<${unClic}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  };
});

const emailConfirmation = (a, base) => enLangue(a.langue, () => {
  const lien = `${pageAlerte(base)}?confirmer=${a.jeton}`, objet = t("Confirmez votre alerte « première tonte »"), confirmer = t("Je confirme mon alerte");
  const demande = t("Pour être prévenu au bon moment à {commune}, confirmez votre adresse :", { commune: a.commune });
  const suite = [ // hebdo : email du vendredi, en français seulement
    t("Vous recevrez 3 emails au plus, d'après la météo de votre commune : 3 semaines avant la première tonte, quand votre gazon est prêt, puis quand le sol est assez chaud pour semer."),
    ...(a.hebdo ? ["Et, comme vous l'avez demandé, chaque vendredi le conseil de la semaine pour votre pelouse, et de temps en temps nos nouveautés et nos offres."] : []),
    t("Vous n'êtes pas à l'origine de cette demande ? Ignorez simplement cet email : vous ne recevrez rien. Le lien est valable 30 jours."),
  ];
  const pourquoi = t("Vous recevez cet email car cette adresse vient d'être donnée sur mongazon360.fr.");
  return {
    from: DE, to: [a.email], reply_to: REPONSE, subject: objet,
    html: pageEmail({ objet, accroche: demande, titre: typographie(t("🔔 Plus qu'un clic")), sousTitre: `Mongazon360 · ${t("Votre alerte « première tonte »")}`,
      corps: `${para(typographie(demande))}<p style="text-align:center;margin:0 0 24px">${bouton(lien, typographie(confirmer))}</p>${suite.map((p) => para(typographie(p), 14)).join("")}`,
      pied: typographie(pourquoi) }),
    text: [demande, `${confirmer} : ${lien}`, "", ...suite.flatMap((p) => [p, ""]), "—", pourquoi, signature()].join("\n"),
  };
});

// ── Demande, confirmation, arrêt ────────────────────────────────────────────────────────────────────────────────────
// Commune choisie sur la page, retrouvée par son nom et sa position (à 10 km près) : pays, département et altitude décident de sa zone
async function retrouverCommune({ commune, lat, lon }, langue) {
  const nom = texte(commune, 80), ecart = (c) => Math.hypot(c.lat - lat, c.lon - lon);
  if (!nom || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const proches = (await chercherCommunes(nom, langue, process.env.OPENMETEO_KEY)).filter((c) => ecart(c) < 0.1);
  return proches.sort((x, y) => ecart(x) - ecart(y))[0] || null;
}

async function demander(req, res, b) {
  if (b.piege || !(Number(b.duree) >= 2000)) return res.json({ ok: true }); // robot : rien d'enregistré
  const langue = langueDe(b.langue), refuser = (statut, message) => res.status(statut).json({ error: enLangue(langue, message) });
  const email = texte(b.email, 120).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) return refuser(400, () => t("L'adresse email semble incorrecte."));
  const lieu = await retrouverCommune(b, langue);
  if (!lieu) return refuser(400, () => t("Commune introuvable. Choisissez-la de nouveau dans la liste."));
  if (!paysCouvert(lieu) || lieu.alt >= ALTITUDE_MAX) return refuser(400, () => t("L'alerte n'est pas encore possible pour cette commune."));
  const jour = jourParis(), saison = saisonDe(jour), zone = zoneDuJardin(lieu);
  if (jour > finDesSemis(zone, saison)) return refuser(400, () => t("Le printemps est déjà avancé. Revenez à partir de novembre, pour le printemps prochain."));

  const sb = client(), maintenant = new Date().toISOString();
  const { data: deja, error } = await sb.from("alertes_tonte").select("id, jeton, statut, confirmation_envoyee_le").eq("email", email);
  if (error) throw error;
  const valeurs = { langue, commune: lieu.nom, lat: Math.round(lieu.lat * 100) / 100, lon: Math.round(lieu.lon * 100) / 100, pays: lieu.pays, zone, saison,
    hebdo: langue === "fr" && b.hebdo === true, page: texte(b.page, 80) || null, source: texte(b.source, 40) || null, campagne: texte(b.campagne, 80) || null, demande_le: maintenant };
  // Demande déjà en attente : elle prend la commune qui vient d'être choisie, le lien déjà reçu reste bon
  let ligne = deja.find((a) => a.statut === "a_confirmer");
  if (ligne) await maj(sb, ligne.id, valeurs);
  else {
    const { count } = await sb.from("alertes_tonte").select("id", { count: "exact", head: true }).gte("demande_le", new Date(Date.now() - 3600e3).toISOString());
    if (count >= MAX_PAR_HEURE) {
      await reportServerError("Alerte première tonte — trop de demandes en une heure", new Error(`${count} demandes en une heure`));
      return refuser(429, () => t("Trop de demandes en ce moment. Réessayez plus tard."));
    }
    const { data, error: err } = await sb.from("alertes_tonte").insert({ ...valeurs, email }).select("id, jeton").single();
    if (err?.code === "23505") return res.json({ ok: true }); // même adresse envoyée deux fois en même temps
    if (err) throw err;
    ligne = data;
  }
  // Même réponse que l'adresse soit connue ou non, pour ne rien en révéler
  if (deja.some((a) => Date.now() - new Date(a.confirmation_envoyee_le || 0) < RELANCE_MS)) return res.json({ ok: true });
  try {
    await envoyerEmail(emailConfirmation({ ...valeurs, email, jeton: ligne.jeton }, adresseSite(req)));
    await maj(sb, ligne.id, { confirmation_envoyee_le: maintenant });
  } catch (e) {
    await reportServerError("Alerte première tonte — email de confirmation", e, { Page: valeurs.page || "?" });
    return refuser(502, () => t("L'email de confirmation n'a pas pu partir. Réessayez dans un instant."));
  }
  return res.json({ ok: true });
}

// Réponse : { ok, etat: "active" | "terminee" | "arretee" | "expire" | "inconnu", et, pour une alerte active, commune, date (1re tonte
// d'une année normale) et hebdo (inscrit aussi à l'email du vendredi) }
async function changerEtat(sb, action, jeton, base) {
  if (!UUID.test(jeton)) return { ok: false, etat: "inconnu" };
  const { data: a, error } = await sb.from("alertes_tonte").select("*").eq("jeton", jeton).maybeSingle();
  if (error) throw error;
  if (!a) return { ok: false, etat: "inconnu" };
  if (action === "arreter") {
    if (a.email) await maj(sb, a.id, finie("arretee"));
    return { ok: true, etat: "arretee" };
  }
  const suivie = { ok: true, etat: "active", commune: a.commune, date: dateDe(a.saison, ZONES[a.zone].premiereTonte), hebdo: a.hebdo };
  if (a.statut === "active") return suivie;
  if (a.statut !== "a_confirmer") return { ok: false, etat: a.statut };
  if (Date.now() - new Date(a.demande_le) > VALIDITE_MS || jourParis() > finDesSemis(a.zone, a.saison)) return { ok: false, etat: "expire" };
  // Une alerte par adresse : la nouvelle remplace l'ancienne et, pour la même commune, garde la trace des emails déjà reçus
  const { data: anciennes, error: errAnciennes } = await sb.from("alertes_tonte").select("id, lat, lon, envois, dernier_envoi").eq("email", a.email).eq("statut", "active");
  if (errAnciennes) throw errAnciennes;
  for (const x of anciennes) await maj(sb, x.id, finie("arretee"));
  const meme = anciennes.find((x) => x.lat === a.lat && x.lon === a.lon);
  await maj(sb, a.id, { statut: "active", confirme_le: new Date().toISOString(), ...(meme && { envois: meme.envois, dernier_envoi: meme.dernier_envoi }) });
  if (a.hebdo) {
    try { await require("./emailSemaine.cjs").abonner(sb, a, base); }
    catch (e) { await reportServerError("Alerte première tonte — inscription à l'email du vendredi", e); }
  }
  try { // compté sans donnée personnelle ; un échec de la mesure ne bloque jamais la confirmation
    const { error: err } = await sb.from("funnel_events").insert({ step: "alerte_confirmee", meta: { zone: a.zone, pays: a.pays, langue: a.langue, page: a.page, hebdo: a.hebdo } });
    if (err) throw err;
  } catch (e) {
    await recordError({ source: "server", severity: "warning", kind: "Mesure — alerte première tonte non comptée", message: e.message });
  }
  return suivie;
}

async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Méthode non autorisée" });
  const b = req.body && typeof req.body === "object" ? req.body : {}, action = String(req.query.action || b.action || "");
  if (!ouvert("alerteTonte") && action !== "arreter") return res.status(404).json({ error: "Service pas encore ouvert" });
  try {
    if (action === "demander") return await demander(req, res, b);
    if (["confirmer", "arreter"].includes(action)) return res.json(await changerEtat(client(), action, String(req.query.jeton || b.jeton || ""), adresseSite(req)));
    return res.status(400).json({ error: "Action inconnue" });
  } catch (e) {
    await reportServerError("Alerte première tonte — action en échec", e, { Action: action });
    return res.status(500).json({ error: enLangue(langueDe(b.langue), () => t("L'opération n'a pas abouti. Réessayez dans un instant.")) });
  }
}

// ── Envois ──────────────────────────────────────────────────────────────────────────────────────────────────────────
async function meteoDuLieu({ lat, lon, zone }, base) {
  const r = await fetch(`${base}/api/weather?lat=${lat}&lon=${lon}&premium=true&zone=${zone}`, { signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const d = (await r.json()).daily;
  if (!d?.time?.length) throw new Error("jours manquants");
  return d;
}

// Email réservé avant d'être envoyé (jamais deux fois) ; refusé : réservation annulée, nouvel essai le lendemain
async function envoyer(sb, a, { cle, donnees }, jour, base) {
  const { data: pris, error } = await sb.from("alertes_tonte").update({ envois: { ...a.envois, [cle]: jour }, dernier_envoi: jour, verifiee_le: jour })
    .eq("id", a.id).eq("statut", "active").or(`verifiee_le.is.null,verifiee_le.lt.${jour}`).select("id");
  if (error) throw error;
  if (!pris.length) return 0; // arrêtée entre-temps, ou prise par un autre passage
  try { await envoyerEmail(emailAlerte(a, cle, donnees, base)); }
  catch (e) {
    await maj(sb, a.id, { envois: a.envois, dernier_envoi: a.dernier_envoi });
    await reportServerError("Alerte première tonte — envoi", e, { Email: cle });
    return 0;
  }
  if (!donnees.suite) await maj(sb, a.id, finie("terminee"));
  return 1;
}

// Alertes du jour, de 9 h à 18 h (heure de Paris) : appelé toutes les 15 min avec les publications (pg_cron, PROD). Chaque alerte est
// regardée une fois par jour ; une seule lecture de la météo par commune. Renvoie le nombre d'emails envoyés par ce passage.
async function envoyerDu(sb, { base = process.env.SELF_BASE_URL || SITE, budgetMs = 20000, maintenant = new Date() } = {}) {
  const jour = jourParis(maintenant), heure = heureParis(maintenant), debut = Date.now();
  if (!ouvert("alerteTonte") || heure < "09" || heure >= "18" || jour.slice(5) < CALCUL || jour.slice(5) > FIN) return 0;
  const { count, error: errCompte } = await sb.from("alertes_tonte").select("id", { count: "exact", head: true }).eq("dernier_envoi", jour);
  if (errCompte) throw errCompte;
  let reste = MAX_PAR_JOUR - (count || 0), envoyes = 0;
  if (reste <= 0) return 0;
  const { data: alertes, error } = await sb.from("alertes_tonte").select("*").eq("statut", "active").eq("saison", Number(jour.slice(0, 4)))
    .or(`verifiee_le.is.null,verifiee_le.lt.${jour}`).order("confirme_le").limit(500);
  if (error) throw error;
  const parLieu = {};
  for (const a of alertes) (parLieu[`${a.lat}_${a.lon}_${a.zone}`] ||= []).push(a);
  const lieux = Object.values(parLieu);
  for (let i = 0; i < lieux.length && reste > 0 && Date.now() - debut < budgetMs; i += 5) {
    await Promise.all(lieux.slice(i, i + 5).map(async (groupe) => {
      let d;
      try { d = await meteoDuLieu(groupe[0], base); }
      catch (e) { await reportServerError("Alerte première tonte — météo", e); return; } // nouvel essai au passage suivant
      for (const a of groupe) {
        const decision = decider(a, d, jour), attendre = a.dernier_envoi && joursEntre(a.dernier_envoi, jour) < ECART_JOURS;
        if (decision.cle && !attendre) {
          if (reste <= 0) return; // plafond du jour : demain
          reste--;
          envoyes += await envoyer(sb, a, decision, jour, base);
        } else await maj(sb, a.id, decision.fin ? finie("terminee") : { verifiee_le: jour });
      }
    }));
  }
  return envoyes;
}

// Durées de conservation (politique de confidentialité 5.9), chaque matin
async function entretien(sb, maintenant = new Date()) {
  const jour = jourParis(maintenant), an = Number(jour.slice(0, 4));
  for (const etape of [
    sb.from("alertes_tonte").delete().eq("statut", "a_confirmer").lt("demande_le", new Date(maintenant - VALIDITE_MS).toISOString()),
    sb.from("alertes_tonte").update(finie("terminee")).eq("statut", "active").lte("saison", jour.slice(5) > FIN ? an : an - 1),
  ]) { const { error } = await etape; if (error) throw error; }
}

// ── Pilotage → Réseaux ──────────────────────────────────────────────────────────────────────────────────────────────
// Exemple d'email, dans chaque langue ouverte
const COMMUNES = { fr: "Orléans", en: "Cork", de: "Stuttgart" };
function exemple(cle, langue, base) {
  const an = saisonDe(jourParis());
  const donnees = { date: `${an}-03-16`, ecart: -4, favorables: [`${an}-03-18`, `${an}-03-19`, `${an}-03-21`], sol: 11.4, finSemis: finDesSemis("centre", an), suite: cle === "semis" ? null : "semis" };
  return emailAlerte({ email: REPONSE, jeton: "apercu", commune: COMMUNES[langue], langue }, cle, donnees, base);
}

// Chiffres du printemps en cours ou à venir (jamais d'adresse), emails envoyés et visites venues de chacun, exemples des emails
async function etatPilotage(sb, { base, visites }) {
  const saison = saisonDe(jourParis());
  const { data, error } = await sb.from("alertes_tonte").select("statut, langue, page, envois").eq("saison", saison).limit(20000);
  if (error) throw error;
  const nombre = (statut) => data.filter((a) => a.statut === statut).length, confirmees = data.filter((a) => a.statut !== "a_confirmer");
  const parPage = {};
  for (const a of confirmees) parPage[a.page || "inconnue"] = (parPage[a.page || "inconnue"] || 0) + 1;
  return {
    saison, ouverte: ouvert("alerteTonte"), aConfirmer: nombre("a_confirmer"), actives: nombre("active"), terminees: nombre("terminee"), arretees: nombre("arretee"),
    parPage: Object.entries(parPage).map(([page, n]) => ({ page, nombre: n })).sort((x, y) => y.nombre - x.nombre).slice(0, 8),
    emails: LANGUES.flatMap((langue) => EMAILS.map((cle) => {
      const m = exemple(cle, langue, base), nom = `alerte-${cle}-${langue}`; // aussi la campagne de ses liens
      return { cle: nom, langue, objet: m.subject, apercu: m.html, envoyes: data.filter((a) => a.langue === langue && a.envois?.[cle]).length, visites: visites[nom] || 0 };
    })),
  };
}
// « alerte-tonte-de » → l'exemple à envoyer à Jordan ; null pour un autre email
function messageExemple(cle, base) {
  const [, email, langue] = String(cle).match(/^alerte-(avant|tonte|semis)-(\w\w)$/) || [];
  return LANGUES.includes(langue) ? exemple(email, langue, base) : null;
}

module.exports = { handler, changerEtat, decider, emailAlerte, emailConfirmation, envoyerDu, entretien, etatPilotage, messageExemple };
