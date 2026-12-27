// scripts/espacePro.js — script de la page /pro, copié dans la page par scripts/trouverUnPro.mjs avec ses libellés et ses règles (#modele).
// #demande=<jeton> : la personne suit, confirme, corrige ou annule sa demande ; #partenaire=<jeton> : le paysagiste retrouve ses
// demandes, ses clients et ses factures (&contact=<id> : la fiche à montrer ; &appel=oui|non : la réponse choisie dans l'email).
// Rien n'est jamais lancé à l'ouverture : une messagerie qui visite les liens ne confirme ni n'annule rien. Chaque action passe par
// /api/send?type=pro (api/pros.cjs), qui renvoie l'état à montrer. Textes posés un par un, jamais en HTML.
(() => {
  const racine = document.getElementById("espace"), MODELE = JSON.parse(document.getElementById("modele").textContent), ancre = new URLSearchParams(location.hash.slice(1));
  const role = ancre.get("partenaire") ? "partenaire" : "demande", jeton = ancre.get(role), vise = ancre.get("contact"), reponse = ancre.get("appel");
  let montre = false; // fiche visée par l'email déjà montrée

  const fr = (s) => s.replace(/ ([:;?!»€%])/g, "\u00a0$1").replace(/« /g, "«\u00a0").replace(/(\d) (?=\d{3}\b|km|m²|jours|heures|clients|professionnels)/g, "$1\u00a0");
  const jour = (d) => new Date(d).toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "long" }).replace(/^1 /, "1er ");
  const heure = (d) => `${jour(d)} à ${new Date(d).toLocaleTimeString("fr-FR", { timeZone: "Europe/Paris", hour: "numeric", minute: "2-digit" }).replace(":", " h ")}`;
  const euros = (c) => `${(c / 100).toFixed(2).replace(".", ",").replace(",00", "")} €`;
  const numero = (n) => n.replace(/(\d\d)(?=\d)/g, "$1 ");
  const travaux = (l) => l.map((t) => MODELE.services[t]).join(" ; ");
  const plusieurs = (n, un, des) => (n > 1 ? `${n} ${des}` : un);

  // el("p", { class: "x", onclick }, "texte", élément…)
  const el = (balise, attributs, ...enfants) => {
    const e = document.createElement(balise);
    for (const [k, v] of Object.entries(attributs || {})) {
      if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else if (v !== false && v !== null && v !== undefined) e.setAttribute(k, v === true ? "" : v);
    }
    e.append(...enfants.flat().filter(Boolean).map((x) => (typeof x === "string" ? fr(x) : x)));
    return e;
  };
  const para = (...t) => el("p", null, ...t), petit = (...t) => el("p", { class: "petit" }, ...t);
  const lien = (texte, href, classe) => el("a", { href, class: classe }, texte);
  const fiche = (lignes) => el("dl", { class: "infos" }, lignes.filter(([, v]) => v).map(([k, v]) => el("div", null, el("dt", null, k), el("dd", null, v))));
  const replie = (titre, ...contenu) => el("details", null, el("summary", null, titre), ...contenu);
  const tel = (n) => lien(numero(n), `tel:${n}`, "tel");

  async function appeler(action, corps) {
    const r = await fetch("/api/send?type=pro", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, jeton, ...corps }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "L'opération n'a pas abouti. Réessayez dans un instant.");
    return j;
  }
  // Bouton d'une action ; corps : objet, ou fonction lue au clic ; sur : texte demandé en plus avant une action sans retour
  function bouton(texte, action, corps, { classe = "btn", sur } = {}) {
    const etat = el("p", { class: "etat", role: "status" });
    let demandee = false;
    const b = el("button", { type: "button", class: classe, onclick: async () => {
      if (sur && !demandee) { demandee = true; b.textContent = fr(sur); return; }
      b.disabled = true; etat.textContent = "Un instant…";
      try {
        const j = await appeler(action, typeof corps === "function" ? corps() : corps);
        if (j.url) location.href = j.url; else montrer(j.demande || j.partenaire ? j : await appeler(role === "demande" ? "demande" : "espace"));
      } catch (e) { b.disabled = false; etat.textContent = fr(e.message); }
    } }, texte);
    return el("div", { class: "action" }, b, etat);
  }

  // ── La personne qui demande ───────────────────────────────────────────────────────────────────────────────────────
  function carteAppel(c) {
    const actions = [];
    if (c.statut === "paye") {
      const oui = bouton("Oui, nous nous sommes parlé", "appel", { contact: c.id, oui: true }), non = bouton("Pas encore", "appel", { contact: c.id, oui: false }, { classe: "btn clair" });
      actions.push(el("p", { class: "question" }, "L'appel a-t-il eu lieu ?"), el("div", { class: "choix" }, c.id === vise && reponse === "non" && !c.relance ? [non, oui] : [oui, !c.relance && non]),
        c.relance && petit("C'est noté : nous avons relancé l'entreprise. Vous pouvez aussi l'appeler."));
    } else if (c.statut === "appele") {
      actions.push(para("✅ Vous vous êtes parlé."), c.avis ? petit(`Merci pour votre avis : ${c.avis.note} sur 5.`) : formulaireAvis(c));
    } else if (c.motif === "injoignable") {
      actions.push(para("L'entreprise nous a dit ne pas avoir réussi à vous joindre. Vérifiez votre numéro ci-dessous, ou rappelez-la."),
        c.conteste ? petit("C'est noté : vous nous avez dit que l'appel a eu lieu. Nous regardons avec l'entreprise.") : bouton("Si, nous nous sommes parlé", "appel", { contact: c.id, oui: true }, { classe: "btn clair" }));
    } else return null;
    return el("section", { class: "carte", id: `c-${c.id}` }, el("h3", null, c.entreprise),
      fiche([["Téléphone", tel(c.telephone)], ["Commune", c.commune], ["Crédit d'impôt", c.credit_impot && "Entreprise déclarée « services à la personne » : possible pour la tonte et la taille des haies"]]), ...actions);
  }
  function formulaireAvis(c) {
    const nom = `note-${c.id}`, texte = el("textarea", { rows: 3, maxlength: 800, "aria-label": "Votre avis" }), choisi = el("input", { type: "checkbox" });
    const notes = el("div", { class: "notes", role: "radiogroup", "aria-label": "Votre note, de 1 à 5" }, [1, 2, 3, 4, 5].map((n) => el("label", null, el("input", { type: "radio", name: nom, value: n }), el("span", null, String(n)))));
    return el("div", { class: "avis" }, el("p", { class: "question" }, "Comment ça s'est passé, de 1 (mal) à 5 (très bien) ?"), notes, el("label", { class: "case" }, choisi, "J'ai choisi cette entreprise pour mes travaux"),
      el("label", null, el("span", null, "Un mot de plus (facultatif)"), texte), bouton("Envoyer mon avis", "avis", () => ({ contact: c.id, note: Number(notes.querySelector("input:checked")?.value), choisi: choisi.checked, commentaire: texte.value })),
      petit("Il nous aide à choisir nos partenaires. Il n'est pas publié et n'est pas transmis à l'entreprise."));
  }
  function vueDemande({ demande: d, contacts }) {
    const resume = fiche([["Travaux", travaux(d.travaux)], ["Commune", d.commune], ["Surface", d.surface && `environ ${d.surface.toLocaleString("fr-FR")} m²`], ["Quand", MODELE.delais[d.delai]], ["Précisions", d.message], ["Votre numéro", numero(d.telephone)]]);
    const champ = el("input", { type: "tel", value: numero(d.telephone), autocomplete: "tel", "aria-label": "Votre numéro de téléphone" });
    const corriger = [el("label", null, el("span", null, "Votre numéro de téléphone"), champ), bouton("Enregistrer ce numéro", "corriger", () => ({ telephone: champ.value }), { classe: "btn clair" })];
    const annuler = bouton("Annuler ma demande", "annuler", {}, { classe: "btn clair", sur: "Oui, annuler ma demande" });
    const offre = d.offre && el("p", { class: "cadeau" }, "🎁 Un an de Mongazon360 Premium vous est offert dès qu'un paysagiste vous a appelé.");
    const nouvelle = el("p", null, lien("Faire une nouvelle demande", "/trouver-un-pro", "btn"));

    if (d.etat === "a_confirmer") return ["Confirmez votre demande", para(`Bonjour ${d.prenom}. Plus qu'un clic : votre demande part alors à des paysagistes de votre secteur, sans votre nom ni vos coordonnées. Seuls ceux qui l'acceptent, ${MODELE.maxPros} au plus, reçoivent votre numéro.`),
      resume, bouton("Confirmer ma demande", "confirmer"), offre, replie("Corriger mon numéro", ...corriger), replie("Annuler", annuler)];
    if (d.etat === "annulee") return ["Votre demande est annulée", para("Plus aucun professionnel ne peut l'accepter ni recevoir votre numéro."), nouvelle];

    const cartes = contacts.map(carteAppel).filter(Boolean), enCours = d.etat === "confirmee", attendus = contacts.filter((c) => c.statut === "paye").length;
    const titre = !enCours ? "Votre demande est terminée" : attendus ? plusieurs(attendus, "Un paysagiste vous appelle", "paysagistes vous appellent") : cartes.length ? "Votre demande" : "Votre demande est en route";
    const suite = !enCours ? para(`Elle n'est plus proposée depuis le ${jour(d.ouverte_jusqu_au)}.`)
      : attendus ? para(`L'appel arrive sous ${MODELE.jours.appel} jours ouvrés. Avant de signer, demandez un devis écrit : vous choisissez librement.`)
      : cartes.length ? null
      : d.proposee ? para(`Elle est proposée à ${plusieurs(d.proposee, "un professionnel", "professionnels")} de votre secteur. Dès que l'un d'eux l'accepte, vous recevez son nom et son numéro par email.`)
      : para(`Aucun partenaire de votre secteur n'est disponible pour le moment. Nous gardons votre demande jusqu'au ${jour(d.ouverte_jusqu_au)} et nous vous prévenons dès qu'un professionnel l'accepte.`);
    return [titre, suite, ...cartes, d.annee_offerte ? el("p", { class: "cadeau" }, "🎁 Votre année de Mongazon360 Premium est offerte : elle s'ouvre sur le compte qui porte votre adresse email. ", lien("Ouvrir l'app", "/")) : enCours && offre,
      el("h2", null, "Ce que vous avez demandé"), resume, enCours ? [replie("Corriger mon numéro", ...corriger), replie("Annuler ma demande", para("Plus aucun professionnel ne recevra votre numéro."), annuler)] : nouvelle];
  }

  // ── Le professionnel ──────────────────────────────────────────────────────────────────────────────────────────────
  const besoin = (c) => [["Travaux", travaux(c.travaux)], ["Surface", c.surface && `environ ${c.surface.toLocaleString("fr-FR")} m²`], ["Quand", MODELE.delais[c.delai]], ["Précisions", c.message]];
  const lieu = (c) => `${c.commune} (${c.code_postal}), à ${c.distance} km`;
  function carteDemande(c) {
    return el("section", { class: "carte", id: `c-${c.id}` }, el("h3", null, lieu(c)), fiche([...besoin(c), ["Réponse", c.statut === "propose" && Date.parse(c.reponse_avant) > Date.now() ? `avant le ${jour(c.reponse_avant)} au soir` : "encore possible"], ["Prix du contact", euros(c.prix)]]),
      el("div", { class: "choix" }, bouton(`Accepter et payer ${euros(c.prix)}`, "accepter", { contact: c.id }), c.statut === "propose" && bouton("Refuser", "refuser", { contact: c.id }, { classe: "btn clair" })),
      petit("Paiement par carte chez Stripe. Vous recevez aussitôt les coordonnées. Remboursé si la personne est injoignable."));
  }
  function carteClient(c) {
    const des = Date.parse(c.injoignable_des), fin = Date.parse(c.injoignable_avant), maintenant = Date.now();
    return el("section", { class: "carte client", id: `c-${c.id}` }, el("h3", null, `${c.prenom}, ${c.commune}`), el("p", { class: "appel" }, tel(c.telephone)),
      fiche([["Email", lien(c.email, `mailto:${c.email}`)], ["Commune", lieu(c)], ...besoin(c)]),
      petit(`Payé le ${jour(c.paye_le)} : à appeler sous ${MODELE.jours.appel} jours ouvrés.`),
      el("div", { class: "choix" }, bouton("J'ai parlé à mon client", "resultat", { contact: c.id, resultat: "appele" }),
        maintenant >= des && maintenant <= fin && bouton("Injoignable : me rembourser", "resultat", { contact: c.id, resultat: "injoignable" }, { classe: "btn clair", sur: "Oui, deux essais sans réponse" })),
      maintenant < des && petit(`Injoignable après deux essais ? Vous pourrez demander le remboursement ici à partir du ${heure(c.injoignable_des)}.`), accordEtFacture(c));
  }
  const accordEtFacture = (c) => el("div", { class: "pied" }, bouton("Ma facture", "facture", { contact: c.id }, { classe: "discret" }),
    c.statut === "rembourse" && bouton("Mon avoir", "facture", { contact: c.id, avoir: true }, { classe: "discret" }),
    c.accord && replie("L'accord de la personne", petit(`« ${c.accord} » Donné le ${jour(c.accord_le)}, confirmé par email le ${jour(c.confirme_le)}. Ses coordonnées servent à cette demande seulement.`)));
  const issue = (c) => ({ appele: `appelé le ${c.appele_le && jour(c.appele_le)}`, rembourse: `${euros(c.prix)} remboursés`, refuse: "refusée" }[c.statut] || "plus disponible");
  const ligneFinie = (c) => el("li", { id: `c-${c.id}` }, el("b", null, c.prenom ? `${c.prenom}, ${c.commune}` : lieu(c)), ` : ${issue(c)}`, c.paye_le && accordEtFacture(c));

  function conditions(p, tarifs) {
    const case_ = el("input", { type: "checkbox" });
    return el("section", { class: "carte" }, el("h2", null, p.conditions ? "Nos conditions ont changé" : "Nos conditions et nos tarifs"),
      tarifs && fiche([["Contact « entretien »", `${euros(tarifs.entretien)} : ${travaux(MODELE.entretien)}`], ["Contact « projet »", `${euros(tarifs.projet)} : ${travaux(MODELE.projet)}`]]),
      para("Vous payez seulement les contacts que vous acceptez, sans abonnement ni commission. Une demande qui réunit les deux compte comme un contact « projet »."),
      el("p", null, lien("Lire les conditions des partenaires", "/conditions-partenaires")),
      el("label", { class: "case" }, case_, "J'ai lu et j'accepte les conditions des partenaires et ces tarifs."), bouton("Accepter", "conditions", () => ({ accepte: case_.checked })));
  }
  // Lien à envoyer à ses clients : un an de Premium offert (api/parrainage.cjs)
  function carteCadeau(c) {
    const texte = `Bonjour, merci de votre confiance. Pour garder une belle pelouse après nos travaux, je vous offre un an de Mongazon360 Premium, l'app qui dit quoi faire dans votre jardin et quand : ${c.lien}`;
    const message = el("p", { class: "message" }, texte), etat = petit("");
    return el("section", { class: "carte" }, el("h2", null, "Un an de Premium à offrir à vos clients"),
      para("Après un chantier, envoyez ce message à votre client : il crée son compte avec votre lien et son année est offerte. Vous ne payez rien, lui non plus."), message,
      el("div", { class: "action" }, el("button", { type: "button", class: "btn clair", onclick: async () => {
        try { await navigator.clipboard.writeText(texte); etat.textContent = "✅ Message copié."; }
        catch { window.getSelection().selectAllChildren(message); etat.textContent = fr("Message sélectionné : copiez-le."); }
      } }, "Copier le message"), etat),
      petit(`Réservé à vos clients : ${c.parAn} par an au plus. ${c.clients ? `${plusieurs(c.clients, "1 client l'a utilisé", "clients l'ont utilisé")} ces 12 derniers mois.` : ""}`));
  }
  function vuePartenaire({ partenaire: p, tarifs, cadeau, contacts }) {
    const aAccepter = p.conditions !== p.version && p.statut !== "terminee";
    if (p.statut === "terminee") return [p.entreprise, para("Votre partenariat est terminé : vous ne recevez plus de demandes."), historique(contacts)];
    if (p.statut === "contactee") return [p.entreprise, aAccepter ? conditions(p, tarifs) : el("section", { class: "carte" }, el("h2", null, "Conditions acceptées"),
      para("Reste une chose : répondez à notre email avec votre attestation d'assurance de responsabilité civile professionnelle en cours et, si vous proposez des traitements, votre agrément."), para("Nous ouvrons alors votre espace, et vous recevez les demandes de votre secteur."))];

    const clients = contacts.filter((c) => c.statut === "paye"), ouvertes = contacts.filter((c) => c.ouverte && ["propose", "refuse"].includes(c.statut));
    const nouvelles = ouvertes.filter((c) => c.statut === "propose" || c.id === vise), inactif = p.pause || p.suspendu;
    return [p.entreprise,
      p.suspendu ? el("section", { class: "carte alerte" }, el("h2", null, "Vos demandes sont suspendues"), para(p.suspendu), petit(`Répondez à notre email, ou écrivez à ${MODELE.email}, pour donner votre version des faits.`))
        : p.pause ? el("section", { class: "carte alerte" }, el("h2", null, "En pause"), para("Vous ne recevez pas de demande pour le moment."), bouton("Reprendre les demandes", "pause", { pause: false })) : null,
      aAccepter && conditions(p, tarifs),
      !inactif && el("h2", null, nouvelles.length ? `Demandes à étudier (${nouvelles.length})` : "Demandes à étudier"),
      !inactif && (nouvelles.length ? nouvelles.map(carteDemande) : para(`Aucune pour l'instant. La prochaine demande de votre secteur (${p.commune} et ${p.rayon} km autour) vous arrivera par email.`)),
      clients.length > 0 && el("h2", null, `Clients à appeler (${clients.length})`), clients.map(carteClient),
      historique(contacts.filter((c) => !clients.includes(c) && !nouvelles.includes(c))),
      cadeau && carteCadeau(cadeau),
      replie("Mon entreprise et mes réglages", fiche([["Services", travaux(p.services)], ["Secteur", `${p.commune} et ${p.rayon} km autour`], ["Assurance", p.assurance_fin && `valable jusqu'au ${new Date(p.assurance_fin).toLocaleDateString("fr-FR")}`],
        ["Contact « entretien »", tarifs && euros(tarifs.entretien)], ["Contact « projet »", tarifs && euros(tarifs.projet)], ["Conditions", p.conditions_le && `acceptées le ${new Date(p.conditions_le).toLocaleDateString("fr-FR")}`]]),
        para("Un changement ? Écrivez-nous à ", lien(MODELE.email, `mailto:${MODELE.email}`), ". ", lien("Conditions des partenaires", "/conditions-partenaires")),
        !inactif && bouton("Me mettre en pause", "pause", { pause: true }, { classe: "btn clair" }), bouton("Quitter « Trouver un pro »", "quitter", {}, { classe: "discret", sur: "Oui, arrêter le partenariat" }))];
  }
  const historique = (l) => l.length > 0 && replie(`Historique (${l.length})`, el("ul", { class: "fini" }, l.map(ligneFinie)));

  // ── Affichage ─────────────────────────────────────────────────────────────────────────────────────────────────────
  function montrer(j) {
    const [titre, ...contenu] = j.demande ? vueDemande(j) : vuePartenaire(j);
    racine.replaceChildren(el("h1", null, titre), ...contenu.flat(2).filter(Boolean));
    const cible = !montre && vise && document.getElementById(`c-${vise}`);
    montre = true;
    if (cible) { cible.classList.add("visee"); cible.closest("details")?.setAttribute("open", ""); cible.scrollIntoView({ block: "center" }); } else window.scrollTo(0, 0);
  }
  if (!jeton) return;
  appeler(role === "demande" ? "demande" : "espace").then(montrer).catch((e) => racine.replaceChildren(el("h1", null, "Trouver un pro"), para(e.message), para("Une question ? Écrivez-nous à ", lien(MODELE.email, `mailto:${MODELE.email}`), ".")));
})();
