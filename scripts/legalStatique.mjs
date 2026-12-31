// scripts/legalStatique.mjs — mentions légales, confidentialité et cookies en anglais et en allemand sur mongazon360.com (adresses :
// « legal » de src/lib/langues.json), écrits au build par scripts/seo-build.mjs : les écrans de l'app eux-mêmes
// (src/pages/Legal.jsx) dans leur traduction, sans leurs boutons ni leurs couleurs, aucun texte écrit en double. En français, ces
// textes restent des écrans de l'app. Non indexés, sans mesure d'audience.
import { readFileSync } from "node:fs";
import { page } from "./conseils-template.mjs";
import { enLangue, langueSite, t } from "./langueSite.mjs";
import { rendreEcrans } from "./accueilStatique.mjs";

const ECRANS = { mentions: "MentionsLegales", confidentialite: "Confidentialite", cookies: "Cookies" };
const PAGES = JSON.parse(readFileSync(new URL("../src/lib/seoPages.json", import.meta.url), "utf8")); // titre et description

const nue = (html) => html.replace(/<button[\s\S]*?<\/button>/g, "").replace(/<img [^>]*>/g, "").replace(/ style="[^"]*"/g, "");

// Pages de chaque langue : [[adresse, html], …]
export const pagesLegales = (langues) => rendreEcrans(["/src/pages/Legal.jsx", "/src/lib/langue.js"], async ([ecrans, langue], rendre) => {
  const francais = langues.find((l) => l.code === "fr"), pages = [];
  globalThis.document = { documentElement: { setAttribute() {} } }; // choisirLangue y note la langue
  try {
    for (const { code, legal } of langues) if (code !== "fr") {
      await langue.choisirLangue(code, { garder: false });
      await langue.chargerTextesLegaux();
      for (const [cle, ecran] of Object.entries(ECRANS)) {
        const texte = nue(rendre(ecrans[ecran], { sansChoix: true }));
        pages.push([legal[cle], enLangue(code, () => {
          const { title, description } = PAGES.find((p) => p.path === francais.legal[cle]), titre = t(title);
          return page({ title: titre, description: t(description), path: legal[cle], ogType: "website", campagne: "legal", noindex: true, sobre: true,
            versions: Object.fromEntries(langues.map((l) => [l.code, l.legal[cle]])), body: `<article class="legal">${texte}</article>`,
            style: ".legal h1{font-size:30px}.legal h2{margin-top:32px;font-size:21px}.legal h3{margin:20px 0 6px;font-size:17px}",
            jsonLd: { "@context": "https://schema.org", "@type": "WebPage", name: titre, url: langueSite().site + legal[cle], inLanguage: code } });
        })]);
      }
    }
  } finally { delete globalThis.document; }
  return pages;
});
