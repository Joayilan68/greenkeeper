// src/lib/usePageMeta.js
// Met à jour titre, description, adresse canonique et indexation à chaque changement de page
// dans l'app (navigation sans rechargement). Même source que les pages pré-générées au build
// (scripts/seo-build.mjs) : src/lib/seoPages.json. Pages privées : non indexables. Conseils lus dans l'app (/lire) : non
// indexables, adresse canonique = page web /conseils (titre de l'article posé par src/pages/ConseilsApp.jsx). Titre et
// description dans la langue de l'app.
import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import pages from "./seoPages.json";
import { t } from "./langue";

const SITE = "https://mongazon360.fr";

function setMeta(selector, attr, value) {
  const el = document.head.querySelector(selector);
  if (el) el.setAttribute(attr, value);
}

export function usePageMeta() {
  const { pathname } = useLocation();
  useEffect(() => {
    const page = pages.find(p => p.path === pathname) || { ...pages[0], noindex: true };
    const lecture = pathname.match(/^\/lire(?:\/([a-z0-9-]+))?\/?$/);
    const url  = lecture ? `${SITE}/conseils${lecture[1] ? `/${lecture[1]}` : ""}` : SITE + (page.path === "/" ? "" : page.path);
    const titre = t(page.title), description = t(page.description);
    document.title = titre;
    setMeta('meta[name="description"]', "content", description);
    setMeta('meta[name="robots"]', "content", page.noindex ? "noindex, follow" : "index, follow");
    setMeta('link[rel="canonical"]', "href", url);
    setMeta('meta[property="og:url"]', "content", url);
    setMeta('meta[property="og:title"]', "content", titre);
    setMeta('meta[property="og:description"]', "content", description);
  }, [pathname]);
}
