// src/lib/cookieBoutique.mjs
// Liens vers la boutique partenaire (src/lib/boutiques.json, réseau d'affiliation Awin) : choix du cookie et fenêtre du premier
// clic. Awin compte un achat avec un cookie, déposé seulement si le visiteur l'accepte ; refuser est aussi simple (CNIL, et
// règle d'Awin pour les sites qui publient ses liens). Accepté : lien suivi d'Awin. Refusé, ou question pas encore posée :
// adresse directe de la boutique, Awin ne reçoit rien.
// Partagé par l'app (boutiques.js) et par les pages du site, où ces fonctions sont copiées telles quelles
// (scripts/materielArticle.mjs) : ni import, ni constante du module. awin : bloc du même nom de boutiques.json.

// Tondeuse de la boutique pour un pays : photo, adresse de sa fiche et, là où le code de réduction marche, prix avec le code (remise
// arrondie au centime inférieur, comme au paiement). Le lien applique le code tout seul et garde le suivi d'Awin. Au build pour le site :
// jamais copiée dans les pages.
export function offreBoutique(boutique, produit, pays) {
  const { code } = boutique, remise = code.pays.includes(pays);
  return { ...produit, photo: `/images/boutiques/${produit.id}.webp`, url: (remise ? code.adresse : boutique.adresse) + produit.page,
    ...(remise && { prixCode: (Math.round(produit.prix * 100) - Math.floor(produit.prix * code.remise)) / 100 }) };
}

// Choix gardé sur l'appareil : { ok, le } ; null s'il n'a jamais été fait ou s'il est trop ancien (6 mois)
export function choixAwin(awin) {
  try {
    var c = JSON.parse(localStorage.getItem(awin.cle)), fin = new Date(c.le);
    fin.setMonth(fin.getMonth() + awin.mois);
    return fin > new Date() ? { ok: c.ok === true, le: c.le } : null;
  } catch (e) { return null; }
}

export function noterChoixAwin(awin, ok) {
  try { localStorage.setItem(awin.cle, JSON.stringify({ ok: ok, le: new Date().toISOString() })); } catch (e) { /* stockage bloqué : la question sera reposée */ }
}

export function lienBoutique(awin, page, ok) {
  return ok ? "https://www.awin1.com/cread.php?awinmid=" + awin.annonceur + "&awinaffid=" + awin.editeur + "&cons=1&ued=" + encodeURIComponent(page) : page;
}

// Fenêtre du premier clic : deux boutons de même poids, qui ouvrent tous les deux la page de la boutique, puis choix(ok) est
// appelée. textes : bloc du même nom de boutiques.json, traduit. Rend false si le navigateur est trop ancien pour l'afficher :
// la boutique s'ouvre alors sans cookie.
export function fenetreBoutique(awin, page, textes, choix) {
  var d = document.createElement("dialog"), encre = "#1f2d24", vert = "#1a4731";
  if (!d.showModal) return false;
  function bloc(balise, texte, style, parent) {
    var e = document.createElement(balise);
    e.textContent = texte;
    e.style.cssText = style;
    return (parent || d).appendChild(e);
  }
  d.style.cssText = "box-sizing:border-box;width:min(430px,calc(100vw - 32px));margin:auto;padding:22px 20px 14px;border:0;border-radius:18px;background:#fff;color:" + encre
    + ";font-family:inherit;box-shadow:0 18px 60px rgba(0,0,0,.4)";
  var titre = bloc("p", textes.titre, "margin:0 0 8px;font-size:19px;line-height:1.3;font-weight:800;color:" + vert);
  titre.id = "boutique-titre";
  d.setAttribute("aria-labelledby", titre.id);
  bloc("p", textes.texte, "margin:0 0 16px;font-size:15px;line-height:1.55");
  var boutons = bloc("div", "", "display:grid;grid-template-columns:1fr 1fr;gap:10px");
  [[textes.accepter, true], [textes.refuser, false]].forEach(function (b) {
    var a = bloc("a", b[0], "display:flex;align-items:center;justify-content:center;min-height:48px;padding:8px 4px;border-radius:12px;background:" + vert
      + ";color:#fff;font-size:15px;line-height:1.25;font-weight:700;text-align:center;text-decoration:none", boutons);
    a.href = lienBoutique(awin, page, b[1]);
    a.target = "_blank";
    a.rel = "sponsored noopener";
    a.addEventListener("click", function () {
      noterChoixAwin(awin, b[1]);
      choix(b[1]);
      setTimeout(function () { d.close(); }, 0); // après l'ouverture du lien
    });
  });
  var note = bloc("p", textes.note + " ", "margin:14px 0 0;font-size:13px;line-height:1.5;color:#5b6f61"), lien = bloc("a", textes.cookies, "color:#2e7d32;text-decoration:underline", note);
  lien.href = "/cookies#boutiques";
  lien.target = "_blank";
  var annuler = bloc("button", textes.annuler, "display:block;margin:6px auto 0;padding:10px 18px;border:0;background:none;color:#5b6f61;font:inherit;font-size:14px;text-decoration:underline;cursor:pointer");
  annuler.type = "button";
  annuler.addEventListener("click", function () { d.close(); });
  d.addEventListener("click", function (e) { if (e.target === d) d.close(); }); // à côté de la fenêtre
  d.addEventListener("close", function () { d.remove(); });
  document.body.appendChild(d);
  d.showModal();
  return true;
}
