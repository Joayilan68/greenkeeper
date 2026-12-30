// scripts/accueilStatique.mjs — accueil des visiteurs écrit dans la page au build (décision de Jordan du 13/12/2026), appelé
// par scripts/seo-build.mjs : lu par Google et les assistants IA sans exécuter l'app, et affiché tout de suite sur un
// téléphone lent. C'est l'écran de l'app lui-même (src/pages/AccueilVisiteur.jsx), rendu en français et sans commune : aucun
// texte écrit en double ; l'app le remplace en se chargeant. Un appareil où un compte est connecté, ou qui verra l'app dans
// une autre langue, ne le voit pas (décidé dans l'en-tête, avant tout affichage, par les règles de l'app).
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server.js";
import { createServer } from "vite";
import { enProduction, ROBOT_UA } from "../src/lib/platform.js";

const remplacer = (html, repere, texte) => {
  if (html.split(repere).length !== 2) throw new Error(`[accueil] repère absent ou en double dans index.html : ${repere}`);
  return html.replace(repere, () => texte);
};

// Écrans de l'app rendus en HTML au build (aussi pour les textes légaux : scripts/legalStatique.mjs) : modules chargés par Vite, puis
// ecrire(modules, rendre). Construction de production : l'écran de mongazon360.fr, sans ce qui n'y est pas encore ouvert
// (enProduction lit l'adresse)
export async function rendreEcrans(modules, ecrire) {
  const vite = await createServer({ mode: "production", appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null } });
  try {
    const charges = await Promise.all(modules.map((m) => vite.ssrLoadModule(m)));
    if (process.env.VERCEL_ENV === "production") globalThis.location = { hostname: "mongazon360.fr", pathname: "/", search: "", hash: "" };
    return await ecrire(charges, (ecran, props) => renderToStaticMarkup(createElement(StaticRouter, { location: "/" }, createElement(ecran, props))));
  } finally { delete globalThis.location; await vite.close(); }
}

// html : page de l'accueil sans contenu ; articles : liste de /conseils.json
export const accueilStatique = (html, articles) => rendreEcrans(
  ["/src/pages/AccueilVisiteur.jsx", "/src/lib/conseilsApp.js", "/src/lib/connecteProbable.js", "/src/lib/langue.js", "/src/lib/langues.json"],
  ([{ default: AccueilVisiteur }, { articlesVisiteur }, { connecteProbable }, { langueAppareil }, { default: { langues } }], rendre) => {
    const codes = (liste) => JSON.stringify(liste.map((l) => l.code));
    const articlesDuMoment = articlesVisiteur(articles);
    const accueil = rendre(AccueilVisiteur, { articlesDuMoment });
    const cache = `<script>(function(){${connecteProbable};${langueAppareil};var enProduction=${enProduction};`
      + `if(connecteProbable()||langueAppareil(enProduction()?${codes(langues.filter((l) => l.production))}:${codes(langues)},${ROBOT_UA},new URLSearchParams(location.search).get("langue"))!=="fr")`
      + `document.documentElement.classList.add("sans-accueil")})()</script>`
      + "<style>.sans-accueil #accueil{display:none}</style>";
    return remplacer(remplacer(html, "</head>", `${cache}\n  </head>`), '<div id="root"></div>',
      `<div id="root"><div id="accueil">${accueil}</div></div>\n    `
      + `<script type="application/json" id="articles-du-moment">${JSON.stringify(articlesDuMoment).replace(/</g, "\\u003c")}</script>`);
  });
