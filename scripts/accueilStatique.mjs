// scripts/accueilStatique.mjs — accueil des visiteurs écrit dans la page au build (décision de Jordan du 13/12/2026), appelé
// par scripts/seo-build.mjs : lu par Google et les assistants IA sans exécuter l'app, et affiché tout de suite sur un
// téléphone lent. C'est l'écran de l'app lui-même (src/pages/AccueilVisiteur.jsx), rendu en français et sans commune : aucun
// texte écrit en double ; l'app le remplace en se chargeant. Un appareil où un compte est connecté, ou réglé dans une autre
// langue, ne le voit pas (décidé dans l'en-tête, avant tout affichage).
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StaticRouter } from "react-router-dom/server.js";
import { createServer } from "vite";

const remplacer = (html, repere, texte) => {
  if (html.split(repere).length !== 2) throw new Error(`[accueil] repère absent ou en double dans index.html : ${repere}`);
  return html.replace(repere, () => texte);
};

// html : page de l'accueil sans contenu ; articles : liste de /conseils.json
export async function accueilStatique(html, articles) {
  const vite = await createServer({ mode: "production", appType: "custom", logLevel: "error", optimizeDeps: { noDiscovery: true },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null } });
  try {
    const [{ default: AccueilVisiteur }, { articlesVisiteur }, { connecteProbable }] = await Promise.all(
      ["/src/pages/AccueilVisiteur.jsx", "/src/lib/conseilsApp.js", "/src/lib/connecteProbable.js"].map((m) => vite.ssrLoadModule(m)));
    const articlesDuMoment = articlesVisiteur(articles);
    const accueil = renderToStaticMarkup(createElement(StaticRouter, { location: "/" }, createElement(AccueilVisiteur, { articlesDuMoment })));
    const cache = `<script>(function(){${connecteProbable};var l;try{l=localStorage.getItem("mg360_langue")}catch{}`
      + `if(connecteProbable()||(l&&l!=="fr"))document.documentElement.classList.add("sans-accueil")})()</script>`
      + "<style>.sans-accueil #accueil{display:none}</style>";
    return remplacer(remplacer(html, "</head>", `${cache}\n  </head>`), '<div id="root"></div>',
      `<div id="root"><div id="accueil">${accueil}</div></div>\n    `
      + `<script type="application/json" id="articles-du-moment">${JSON.stringify(articlesDuMoment).replace(/</g, "\\u003c")}</script>`);
  } finally { await vite.close(); }
}
