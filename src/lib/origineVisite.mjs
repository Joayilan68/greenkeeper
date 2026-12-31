// src/lib/origineVisite.mjs
// D'où vient une visite, de quel pays est le visiteur et ce que la mesure d'audience peut garder sur son appareil, sans rien qui
// l'identifie (règles : src/lib/origineVisite.json). Partagé par l'app (src/lib/mesureAudience.js) et par les pages du site, où ces
// deux fonctions sont copiées telles quelles (scripts/conseils-template.mjs) : ni import, ni constante du module.

// Source d'une visite : étiquette du lien suivi (utm_source), sinon site ou app Android d'origine (document.referrer),
// sinon « direct » (aussi pour une page ouverte depuis notre site)
export function sourceVisite(regles, etiquette, origine) {
  var source = String(etiquette || "").toLowerCase().trim(), i;
  if (source) {
    for (i in regles.etiquettes) if (regles.etiquettes[i].indexOf(source) >= 0) return i;
    return source;
  }
  if (!origine || /^https?:\/\/([^/]+\.)?mongazon360\./i.test(origine)) return "direct";
  for (i = 0; i < regles.sites.length; i++) if (new RegExp(regles.sites[i][1], "i").test(origine)) return regles.sites[i][0];
  return "autre";
}

// Mesure d'audience d'un visiteur. Son pays vient de son adresse IP : notre hébergeur l'écrit dans la réponse (en-tête Server-Timing
// « pays », vercel.json), sans que l'adresse soit lue ici. « garde » : en France, outre-mer compris, la mesure garde quelques clés sur
// l'appareil sans demander d'accord (exemption de la CNIL). Ailleurs, il faudrait cet accord (Belgique, Irlande, Allemagne… : textes
// officiels lus le 30/12/2026) : rien n'est écrit ni relu, la mémoire de la page suffit. Pays inconnu, stockage bloqué : de même.
export function mesureVisite(regles) {
  var pays = null, ouverture = {}, page = {}, garde, i;
  try {
    ouverture = performance.getEntriesByType("navigation")[0] || ouverture;
    for (i = 0; i < ouverture.serverTiming.length; i++) if (ouverture.serverTiming[i].name === "pays") pays = ouverture.serverTiming[i].description || null;
  } catch (e) { /* navigateur ancien : pays inconnu */ }
  if (regles.outreMer.indexOf(pays) >= 0) pays = "OM";
  garde = pays === "FR" || pays === "OM";
  if (garde) try { localStorage.getItem("mg360_visite"); } catch (e) { garde = false; }
  var dansLaPage = {
    getItem: function (cle) { return page[cle] || null; },
    setItem: function (cle, valeur) { page[cle] = valeur; },
    removeItem: function (cle) { delete page[cle]; }
  };
  function memoire(durable) { return !garde ? dansLaPage : durable ? localStorage : sessionStorage; }
  function garder(cle, valeur, durable) { try { memoire(durable).setItem(cle, valeur); } catch (e) { /* mémoire de l'appareil pleine */ } }
  // Pays (code à 2 lettres, « OM » pour l'outre-mer, sinon « autre » ; null : inconnu) et langue de la page affichée
  function lieu() {
    return { pays: !pays || pays === "OM" || regles.pays.indexOf(pays) >= 0 ? pays : "autre", langue: document.documentElement.lang.slice(0, 2) || "fr" };
  }
  // Type d'appareil d'après l'identité du navigateur, envoyée avec chaque page ; iPad récent (il se présente comme un Mac) et app
  // installée : lus sur l'appareil, donc seulement là où la mesure peut le faire
  function appareil() {
    var ua = navigator.userAgent || "", ios = /iPhone|iPad|iPod/i.test(ua) || (garde && /Macintosh/i.test(ua) && navigator.maxTouchPoints > 1), installee = null;
    if (garde) try { installee = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; } catch (e) { installee = false; }
    return { os: ios ? "ios" : /Android/i.test(ua) ? "android" : "ordinateur", installed: installee };
  }
  return {
    garde: garde, memoire: memoire, garder: garder, lieu: lieu, appareil: appareil,
    // Première origine de la visite, gardée jusqu'à l'inscription : la première gagne. medium, campagne : à défaut de lien suivi
    arrivee: function (medium, campagne) {
      var cle = "mg360_utm_capture", p = new URLSearchParams(location.search), origine = document.referrer || "", a = null;
      try { a = JSON.parse(memoire().getItem(cle)); } catch (e) { /* illisible : reprise à zéro */ }
      if (a) return a;
      a = { source: sourceVisite(regles, p.get("utm_source"), origine), medium: p.get("utm_medium") || medium || "", campaign: p.get("utm_campaign") || campagne || "",
        referer: origine, landingPath: location.pathname + location.search, capturedAt: new Date().toISOString() };
      garder(cle, JSON.stringify(a));
      return a;
    },
    // Identifiant de la visite, tiré au hasard et gardé dans l'onglet : il relie les étapes d'une même visite. Aucun sans mémoire
    identifiant: function () {
      if (!garde) return null;
      try {
        var id = sessionStorage.getItem("mg360_visite");
        if (!id) {
          id = window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
          sessionStorage.setItem("mg360_visite", id);
        }
        return id;
      } catch (e) { return null; }
    },
    // Ligne de site_visits si cette visite est à compter, sinon null : une par jour et par appareil ; sans mémoire, une par arrivée sur
    // le site (ni page rechargée, ni page ouverte depuis le site)
    visite: function (chemin, arrivee) {
      var cle = "mg360_visit_" + new Date().toLocaleDateString("fr-CA"), origine = document.referrer || "", l = lieu(), a = appareil();
      if (memoire(true).getItem(cle)) return null;
      if (!garde && (/reload|back/.test(ouverture.type) || /^https?:\/\/([^/]+\.)?mongazon360\./i.test(origine) || origine.split("/")[2] === location.host)) return null;
      garder(cle, "1", true);
      return { path: chemin, os: a.os, installed: a.installed, pays: l.pays, langue: l.langue, source: String(arrivee.source || "direct").slice(0, 40),
        campaign: arrivee.campaign ? String(arrivee.campaign).slice(0, 80) : null };
    }
  };
}
