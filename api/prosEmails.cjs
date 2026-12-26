// api/prosEmails.cjs — emails de « Trouver un pro » (api/pros.cjs), au « vous », même cadre que les emails du site
// (api/cadreEmail.cjs). Chaque fonction rend un email prêt à envoyer (api/resend.cjs), en HTML et en texte. d : la demande
// (table pros_demandes) ; p : le paysagiste (table partenaires_demandes) ; c : le contact entre les deux (table pros_contacts) ;
// base : adresse du site. Les liens portent le jeton de la personne ou du pro après « # » : il n'est transmis ni à un serveur
// ni à une mesure.
const { DE, REPONSE, esc, typo, bouton, para, pageEmail } = require("./cadreEmail.cjs");
const SERVICES = require("../src/lib/servicesPartenaires.json");
const { delais: DELAIS, jours: JOURS, remboursement: REMBOURSEMENT, projet: PROJET, creditImpot: CREDIT_IMPOT } = require("../src/lib/trouverUnPro.json");

const JOUR = 864e5;
const euros = (cents) => `${(cents / 100).toFixed(2).replace(".", ",").replace(",00", "")} €`;
const travaux = (l) => l.map((s) => SERVICES[s].charAt(0).toLowerCase() + SERVICES[s].slice(1)).join(" ; ");
const majuscule = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const jourEcrit = (le) => new Date(String(le).length === 10 ? `${le}T12:00:00Z` : le)
  .toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "long", year: "numeric" }).replace(/^1 /, "1er ");
const plusTard = (le, jours) => jourEcrit(Date.parse(le) + jours * JOUR);
const numeroEcrit = (n) => String(n || "").replace(/^0(\d)(\d\d)(\d\d)(\d\d)(\d\d)$/, "0$1 $2 $3 $4 $5");

const lienDemande = (base, d, suite = "") => `${base}/pro#demande=${d.jeton}${suite}`;
const lienPro = (base, p, c) => `${base}/pro#partenaire=${p.jeton}${c ? `&contact=${c.id}` : ""}`;
const suivi = "utm_source=email&utm_medium=pro&utm_campaign=trouver-un-pro";

// Un bloc : texte simple (paragraphe), { fiche: [[titre, valeur]] } ou { liste: [texte] }
const t = (s) => typo(esc(s));
const valeur = (titre, v) => (titre === "Téléphone" ? `<a href="tel:${esc(v.replace(/\s/g, ""))}" style="color:#1a4731;font-weight:bold">${esc(v)}</a>`
  : titre === "Email" ? `<a href="mailto:${esc(v)}" style="color:#1a4731">${esc(v)}</a>` : t(v).replace(/\n/g, "<br/>"));
const rang = ([k, v]) => `<tr><td width="34%" style="padding:9px 8px 9px 16px;font-size:14px;line-height:1.6;color:#5b6f61;vertical-align:top">${t(k)}</td>`
  + `<td style="padding:9px 16px 9px 0;font-size:15px;line-height:1.5">${valeur(k, v)}</td></tr>`;
const enHtml = (b) => (typeof b === "string" ? para(t(b), 16)
  : b.fiche ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f8f2;border-radius:14px;margin:0 0 18px">${b.fiche.filter(([, v]) => v).map(rang).join("")}</table>`
  : `<ul style="margin:0 0 16px;padding:0 0 0 20px;font-size:15px;line-height:1.6">${b.liste.map((x) => `<li style="margin:0 0 6px">${t(x)}</li>`).join("")}</ul>`);
const enTexte = (b) => (typeof b === "string" ? [b, ""] : [...(b.fiche ? b.fiche.filter(([, v]) => v).map(([k, v]) => `${k} : ${v}`) : b.liste.map((x) => `- ${x}`)), ""]);

// action : [texte, adresse] du bouton ; autre : [texte, adresse] d'un lien plus discret, sous le bouton
function email(a, { objet, accroche, titre, pro = false, blocs, action, autre, suite = [], pied, repondre = REPONSE }) {
  const boutons = `<p style="text-align:center;margin:22px 0 ${autre ? 10 : 24}px">${bouton(action[1], t(action[0]))}</p>`
    + (autre ? `<p style="text-align:center;margin:0 0 24px;font-size:14px"><a href="${esc(autre[1])}" style="color:#1a4731">${t(autre[0])}</a></p>` : "");
  return {
    from: DE, to: [a], reply_to: repondre, subject: objet,
    html: pageEmail({ objet, accroche, titre: t(titre), sousTitre: pro ? "Mongazon360 · Espace partenaire" : "Mongazon360 · Trouver un pro",
      corps: `${blocs.map(enHtml).join("")}${boutons}${suite.map(enHtml).join("")}`, pied: t(pied) }),
    text: [titre, "", ...blocs.flatMap(enTexte), ...[action, autre].filter(Boolean).flatMap(([x, lien]) => [`${x} : ${lien}`, ""]),
      ...suite.flatMap(enTexte), "—", pied].join("\n"),
  };
}

const PIED_DEMANDE = "Vous recevez cet email parce que cette adresse a été indiquée dans une demande « Trouver un pro » sur mongazon360.fr.";
const PIED_PRO = "Vous recevez cet email parce que votre entreprise a demandé à devenir partenaire de Mongazon360.";
const personne = (d, contenu) => email(d.email, { pied: PIED_DEMANDE, ...contenu, blocs: [`Bonjour ${d.prenom},`, ...contenu.blocs] });
const professionnel = (p, contenu) => email(p.email, { pied: PIED_PRO, pro: true, ...contenu, blocs: [`Bonjour ${p.contact},`, ...contenu.blocs] });

// Crédit d'impôt « services à la personne » : entreprise déclarée, et travaux qui y donnent droit
const creditImpot = (p, d) => p.services_personne === true && d.travaux.some((x) => CREDIT_IMPOT.includes(x));
const fichePro = (p, d) => ({ fiche: [["Entreprise", p.entreprise], ["Commune", p.commune], ["Téléphone", numeroEcrit(p.telephone)],
  ["Crédit d'impôt", creditImpot(p, d) ? "Entreprise déclarée « services à la personne » : possible pour la tonte et la taille des haies" : ""]] });
const ficheDemande = (d, message) => [["Travaux", majuscule(travaux(d.travaux))], ["Surface", d.surface_m2 ? `environ ${d.surface_m2.toLocaleString("fr-FR")} m²` : ""],
  ["Quand", DELAIS[d.delai]], ["Précisions", message]];

// ── La personne qui demande ──────────────────────────────────────────────────────────────────────────────────────────

const aConfirmer = (d, base) => personne(d, {
  objet: "Confirmez votre demande de paysagiste", titre: "Plus qu'un clic",
  accroche: "Un clic, et votre demande part aux professionnels de votre secteur.",
  blocs: [`Vous cherchez un professionnel pour votre jardin (${d.commune}) : ${travaux(d.travaux)}.`,
    "Confirmez votre demande : elle part alors à des paysagistes partenaires de votre secteur, sans votre nom ni vos coordonnées. Seuls ceux qui l'acceptent, 3 au plus, reçoivent votre numéro pour vous appeler."],
  action: ["Confirmer ma demande", lienDemande(base, d)],
  suite: [`Ce n'est pas vous ? Ne faites rien : sans confirmation, la demande est effacée au bout de ${JOURS.confirmation} jours.`],
});

const dejaEnCours = (d, base) => personne(d, {
  objet: "Votre demande est déjà en cours", titre: "Votre demande est déjà en cours", accroche: "Suivez-la, corrigez votre numéro ou annulez-la.",
  blocs: [`Vous avez déjà une demande en cours (${d.commune}) : ${travaux(d.travaux)}. Il n'y a rien à renvoyer.`],
  action: ["Suivre ma demande", lienDemande(base, d)],
});

const accepteePar = (d, p, base, offre) => personne(d, {
  objet: `${p.entreprise} va vous appeler`, titre: `${p.entreprise} a accepté votre demande`, accroche: `L'entreprise vous appelle sous ${JOURS.appel} jours ouvrés.`,
  blocs: [`${p.entreprise} vous appelle sous ${JOURS.appel} jours ouvrés, au ${numeroEcrit(d.telephone)}, pour vos travaux : ${travaux(d.travaux)}.`, fichePro(p, d),
    "Vous choisissez librement : cet appel ne vous engage à rien. Avant de signer, demandez un devis écrit. Le devis, les travaux et leur paiement se règlent directement avec l'entreprise.",
    ...(offre ? ["Une fois l'appel passé, un an de Mongazon360 Premium vous est offert."] : [])],
  action: ["Suivre ma demande", lienDemande(base, d)], autre: ["Corriger mon numéro", lienDemande(base, d)],
});

const appelRecu = (d, c, p, base) => personne(d, {
  objet: `Avez-vous eu ${p.entreprise} au téléphone ?`, titre: "L'appel a-t-il eu lieu ?", accroche: "Un clic pour nous le dire.",
  blocs: [`${p.entreprise} devait vous appeler pour vos travaux : ${travaux(d.travaux)}. L'appel a-t-il eu lieu ?`],
  action: ["Oui, j'ai eu l'entreprise au téléphone", lienDemande(base, d, `&contact=${c.id}&appel=oui`)],
  autre: ["Non, pas encore : relancez l'entreprise", lienDemande(base, d, `&contact=${c.id}&appel=non`)],
});

const injoignable = (d, p, base) => personne(d, {
  objet: `${p.entreprise} n'a pas réussi à vous joindre`, titre: "Un professionnel cherche à vous joindre", accroche: "Vérifiez votre numéro, ou rappelez l'entreprise.",
  blocs: [`${p.entreprise} a essayé de vous appeler au ${numeroEcrit(d.telephone)}, sans réponse. Vous pouvez rappeler l'entreprise, ou corriger votre numéro s'il est faux.`, fichePro(p, d)],
  action: ["Vérifier mon numéro", lienDemande(base, d)],
});

// cadeau : { jusque } (Premium ouvert sur le compte), { credit } (compte déjà abonné, en centimes), { aVie } ou null (pas encore de
// compte à cette adresse : Premium reste dû jusqu'à l'effacement de la demande, un an après son envoi)
const cadeauEcrit = (d, cadeau, duree) => (cadeau?.credit ? `Votre compte a déjà un abonnement : un crédit de ${euros(cadeau.credit)}, soit ${duree} de Premium, est posé sur vos prochaines factures.`
  : cadeau?.aVie ? "Votre compte profite déjà de Premium sans limite de durée."
  : cadeau?.jusque ? `Mongazon360 Premium est ouvert sur votre compte jusqu'au ${jourEcrit(cadeau.jusque)}, sans carte bancaire et sans renouvellement.`
  : `Pour en profiter, ouvrez avant le ${plusTard(d.created_at, 360)} un compte gratuit avec cette même adresse email, si ce n'est pas déjà fait : Premium s'y active au plus tard le lendemain matin, pour ${duree}, sans carte bancaire et sans renouvellement.`);
const actionCadeau = (cadeau, base) => (cadeau ? ["Ouvrir l'app", `${base}/?${suivi}`] : ["Créer mon compte gratuit", `${base}/signup?${suivi}`]);

const anneeOfferte = (d, cadeau, base) => personne(d, {
  objet: "Votre année de Premium est offerte", titre: "Un an de Premium offert", accroche: "Votre appel est confirmé : un an de Mongazon360 Premium vous est offert.",
  blocs: ["Votre appel avec un paysagiste a eu lieu : comme promis, un an de Mongazon360 Premium vous est offert.", cadeauEcrit(d, cadeau, "un an")],
  action: actionCadeau(cadeau, base),
});

const sansPro = (d, offert, cadeau, base) => personne(d, {
  objet: "Pas encore de paysagiste disponible près de chez vous", titre: "Pas encore de professionnel disponible", accroche: "Nous gardons votre demande.",
  blocs: [`Aucun de nos partenaires n'a encore pris votre demande. Nous la gardons jusqu'au ${plusTard(d.confirmee_le, JOURS.ouverte)} : si un professionnel l'accepte, nous vous prévenons aussitôt.`,
    ...(offert ? [`En attendant, un mois de Mongazon360 Premium vous est offert. ${cadeauEcrit(d, cadeau, "un mois")}`] : [])],
  action: offert ? actionCadeau(cadeau, base) : ["Suivre ma demande", lienDemande(base, d)],
  autre: ["J'ai trouvé ailleurs : annuler ma demande", lienDemande(base, d)],
});

const avis = (d, base) => personne(d, {
  objet: "Vos travaux se sont-ils bien passés ?", titre: "Votre avis en 30 secondes", accroche: "Il nous aide à choisir nos partenaires.",
  blocs: [`Il y a un mois, vous avez parlé à un paysagiste de vos travaux : ${travaux(d.travaux)}. Où en êtes-vous ?`,
    "Votre avis nous aide à choisir nos partenaires. Il n'est pas publié, et n'est pas transmis à l'entreprise."],
  action: ["Donner mon avis", lienDemande(base, d)],
});

// Liste d'attente (table pros_attente) : email promis à l'inscription, envoyé une fois, à l'ouverture du service
const ouverture = (a, base) => email(a.email, {
  objet: "« Trouver un pro » est ouvert", titre: "« Trouver un pro » est ouvert", accroche: "Décrivez vos travaux : un paysagiste de votre secteur vous appelle.",
  blocs: ["Bonjour,", `Vous nous aviez demandé de vous prévenir pour vos travaux : ${travaux(a.travaux)}. C'est ouvert : décrivez-les en deux minutes, et jusqu'à 3 paysagistes de votre secteur vous appellent. C'est gratuit et sans engagement.`],
  action: ["Décrire mes travaux", `${base}/trouver-un-pro?utm_source=email&utm_medium=pro&utm_campaign=ouverture#travaux=${a.travaux.join(",")}&cp=${a.code_postal}`],
  pied: "Vous recevez cet email, le seul à ce sujet, parce que vous avez demandé sur mongazon360.fr à être prévenu à l'ouverture du service.",
});

// ── Le professionnel ─────────────────────────────────────────────────────────────────────────────────────────────────

const typesDeContact = (tarifs) => {
  const liste = (projet) => travaux(Object.keys(SERVICES).filter((s) => PROJET.includes(s) === projet));
  return { fiche: [["Contact « entretien »", `${euros(tarifs.entretien)} : ${liste(false)}`], ["Contact « projet »", `${euros(tarifs.projet)} : ${liste(true)}`]] };
};

const conditionsTarifs = (p, tarifs, base) => professionnel(p, {
  objet: "Mongazon360 : nos conditions et nos tarifs", titre: "Nos conditions et nos tarifs", accroche: "Vous payez seulement les contacts que vous acceptez.",
  blocs: ["Merci pour votre demande. Voici comment fonctionne « Trouver un pro » :",
    { liste: ["Un particulier de votre secteur décrit ses travaux. Vous recevez sa demande par email : travaux, surface, commune, délai.",
      "Elle vous convient ? Vous l'acceptez, vous payez le contact par carte et vous recevez aussitôt ses coordonnées. 3 professionnels au plus par demande.",
      "La personne est injoignable ? Le contact vous est remboursé.", "Sans abonnement ni commission : vos devis et vos chantiers ne regardent que vous et votre client."] },
    typesDeContact(tarifs), "Une demande qui réunit les deux compte comme un contact « projet ». Nos prix sont nets : TVA non applicable, article 293 B du CGI. Chaque facture est dans votre espace."],
  action: ["Lire et accepter les conditions", lienPro(base, p)],
  suite: ["Répondez ensuite à cet email avec votre attestation d'assurance de responsabilité civile professionnelle en cours et, si vous proposez des traitements, votre agrément. Nous ouvrons alors votre espace.",
    "Gardez cet email : son lien ouvre votre espace partenaire, sans mot de passe."],
});

const relanceConditions = (p, base) => professionnel(p, {
  objet: "Votre partenariat Mongazon360 : toujours d'actualité ?", titre: "Toujours d'actualité ?", accroche: "Nos conditions vous attendent dans votre espace.",
  blocs: ["Nous vous avons envoyé nos conditions et nos tarifs. Pour recevoir les demandes de votre secteur, il reste à les accepter et à nous envoyer votre attestation d'assurance, en réponse à cet email."],
  action: ["Lire et accepter les conditions", lienPro(base, p)], suite: ["Sans réponse de votre part, nous ne vous relancerons plus."],
});

const espaceOuvert = (p, base) => professionnel(p, {
  objet: "Vous êtes partenaire de Mongazon360", titre: "Votre espace partenaire est ouvert", accroche: "Vous recevrez par email les demandes de votre secteur.",
  blocs: [`${p.entreprise} est maintenant partenaire de Mongazon360. Vous recevrez par email les demandes qui correspondent à vos services dans votre secteur : ${p.commune} et ${p.rayon_km} km autour.`,
    "Votre espace garde vos demandes, vos contacts et vos factures. Vous pouvez y suspendre l'envoi des demandes, pendant vos congés par exemple."],
  action: ["Ouvrir mon espace", lienPro(base, p)],
});

// message : précisions de la personne, sans ses coordonnées
const nouvelleDemande = (p, c, d, message, base) => professionnel(p, {
  objet: `Une demande près de chez vous : ${d.commune}, ${c.distance_km} km`, titre: `Une demande à ${c.distance_km} km`, accroche: majuscule(travaux(d.travaux)),
  blocs: ["Un particulier de votre secteur cherche un professionnel.", { fiche: [["Commune", `${d.commune} (${d.code_postal})`], ...ficheDemande(d, message)] },
    `Prix du contact : ${euros(c.prix_cents)}, remboursé si la personne est injoignable. Répondez avant le ${jourEcrit(c.reponse_avant)} au soir : 3 professionnels au plus peuvent accepter cette demande, et passé ce délai nous la proposons à d'autres.`],
  action: ["Voir la demande", lienPro(base, p, c)],
});

const coordonnees = (p, c, d, base, offre) => professionnel(p, {
  objet: `Coordonnées de votre client : ${d.prenom}, ${d.commune}`, titre: `${d.prenom} attend votre appel`, accroche: `À appeler sous ${JOURS.appel} jours ouvrés.`,
  blocs: [`Votre paiement de ${euros(c.prix_cents)} est reçu, sa facture est dans votre espace. Appelez votre client sous ${JOURS.appel} jours ouvrés.`,
    { fiche: [["Prénom", d.prenom], ["Téléphone", numeroEcrit(d.telephone)], ["Email", d.email], ["Commune", `${d.commune} (${d.code_postal})`], ...ficheDemande(d, d.message)] },
    `Après votre appel, confirmez-le d'un clic${offre ? " : un an de Mongazon360 Premium est alors offert à votre client" : ""}.`],
  action: ["Confirmer mon appel", lienPro(base, p, c)],
  suite: [`Injoignable ? Après deux essais à deux moments différents, demandez le remboursement dans votre espace, entre ${REMBOURSEMENT.apresHeures} heures et ${REMBOURSEMENT.avantJours} jours après le paiement.`,
    `Gardez cet email : il prouve l'accord de la personne pour votre appel. Accord donné le ${jourEcrit(d.created_at)} et confirmé par email le ${jourEcrit(d.confirmee_le)} : « ${d.accord} » Ses coordonnées servent à cette demande seulement.`],
});

const nouveauNumero = (p, c, d, base) => professionnel(p, {
  objet: `Nouveau numéro de votre client : ${d.prenom}, ${d.commune}`, titre: "Le numéro de votre client a changé", accroche: `Appelez le ${numeroEcrit(d.telephone)}.`,
  blocs: [`${d.prenom} (${d.commune}) a corrigé son numéro de téléphone. Voici le bon :`, { fiche: [["Téléphone", numeroEcrit(d.telephone)]] }],
  action: ["Confirmer mon appel", lienPro(base, p, c)],
});

const attendAppel = (p, c, d, base) => professionnel(p, {
  objet: `${d.prenom} (${d.commune}) attend votre appel`, titre: `${d.prenom} attend votre appel`, accroche: "La personne nous dit que l'appel n'a pas encore eu lieu.",
  blocs: [`Vous avez accepté cette demande : ${d.prenom}, ${d.commune}. D'après la personne, l'appel n'a pas encore eu lieu.`, { fiche: [["Téléphone", numeroEcrit(d.telephone)]] }],
  action: ["Confirmer mon appel", lienPro(base, p, c)],
});

const MOTIFS = { injoignable: "La personne est injoignable.", annulee: "La personne a annulé sa demande avant votre appel.", complet: "3 professionnels avaient déjà accepté cette demande." };
const contactRembourse = (p, c, d, base) => professionnel(p, {
  objet: `Contact remboursé : ${d.commune}`, titre: `${euros(c.prix_cents)} remboursés`, accroche: "Le remboursement arrive sur votre carte.",
  blocs: [`${MOTIFS[c.motif]} Votre contact (${d.commune}) est remboursé : ${euros(c.prix_cents)} reviennent sur la carte utilisée, en général sous 5 à 10 jours ouvrés. L'avoir est dans votre espace.`],
  action: ["Ouvrir mon espace", lienPro(base, p)],
});

const assuranceAFinir = (p, base) => professionnel(p, {
  objet: "Votre attestation d'assurance arrive à échéance", titre: "Votre attestation d'assurance", accroche: `Elle est valable jusqu'au ${jourEcrit(p.assurance_fin)}.`,
  blocs: [`L'attestation d'assurance que nous avons est valable jusqu'au ${jourEcrit(p.assurance_fin)}. Répondez à cet email avec la nouvelle : sans elle, les demandes ne vous seront plus envoyées après cette date.`],
  action: ["Ouvrir mon espace", lienPro(base, p)],
});

// Règlement (UE) 2019/1150, article 4 : motifs écrits au moment de la suspension, 30 jours avant la fin du partenariat
const suspension = (p, fin, base) => professionnel(p, {
  objet: "Vos demandes Mongazon360 sont suspendues", titre: "Vos demandes sont suspendues", accroche: "Voici pourquoi, et ce que vous pouvez faire.",
  blocs: ["Nous suspendons à partir d'aujourd'hui l'envoi des demandes à votre entreprise, pour ce motif :", p.suspension_motif,
    `Vous pouvez nous répondre pour donner votre version des faits : nous la lisons avant de décider. Sans accord entre nous, le partenariat prend fin le ${jourEcrit(fin)}. Vos contacts déjà payés restent dans votre espace.`],
  action: ["Ouvrir mon espace", lienPro(base, p)],
});

// ── Pour nous ────────────────────────────────────────────────────────────────────────────────────────────────────────
const conditionsAcceptees = (p) => email(REPONSE, {
  objet: `Conditions acceptées : ${p.entreprise} (${p.code_postal})`, titre: "Conditions acceptées", pro: true, repondre: p.email, accroche: "Reste l'attestation d'assurance.",
  blocs: [`${p.entreprise} a accepté les conditions des partenaires (version du ${jourEcrit(p.conditions_version)}).`,
    "Dès que son attestation d'assurance est arrivée : Pilotage → Activité → « Trouver un pro », noter sa date de fin, puis « Ouvrir l'espace »."],
  action: ["Ouvrir Pilotage", "https://mongazon360.fr/pilotage"], pied: "Message automatique de « Trouver un pro ».",
});

module.exports = { travaux, creditImpot, aConfirmer, dejaEnCours, accepteePar, appelRecu, injoignable, anneeOfferte, sansPro, avis, ouverture, conditionsTarifs, relanceConditions,
  espaceOuvert, nouvelleDemande, coordonnees, nouveauNumero, attendAppel, contactRembourse, assuranceAFinir, suspension, conditionsAcceptees };
