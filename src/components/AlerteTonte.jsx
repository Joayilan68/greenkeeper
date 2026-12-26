// src/components/AlerteTonte.jsx
// Alerte « première tonte » par email, sans compte, sur l'accueil visiteur (CLAUDE.md, « Alerte première tonte ») : un bouton sous la
// date de la 1re tonte de sa commune, puis le formulaire. Mêmes règles que l'encart de la page « Le calendrier de ma pelouse »
// (scripts/alerteTonte.mjs) ; demandes et emails : api/alerteTonte.cjs. jours : avant cette date.
import { useState } from "react";
import { langueActive, t } from "../lib/langue";
import { insecables } from "../lib/conseilsApp";
import EMAIL_SEMAINE from "../lib/emailSemaine.json";
import FormulaireEmail from "./FormulaireEmail";

const cadre = { display: "block", width: "100%", boxSizing: "border-box", marginTop: 10, padding: "10px 12px", borderRadius: 12, border: "1px solid rgba(129,199,132,0.35)",
  background: "none", color: "#F1F8F2", fontSize: 13, lineHeight: 1.5, textAlign: "left", fontFamily: "inherit" };

export default function AlerteTonte({ lieu, jours }) {
  const [deplie, setDeplie] = useState(false);
  if (!deplie) return (
    <button data-tuile="alerte-tonte" onClick={() => setDeplie(true)} style={{ ...cadre, cursor: "pointer" }}>
      {insecables(t("🔔 Pas de compte ? Sois prévenu par email, au bon moment ›"))}
    </button>
  );
  return (
    <div style={cadre}>
      <p style={{ margin: "0 0 10px" }}>🔔 {insecables(jours > 21
        ? t("D'après la météo de ta commune, un email 3 semaines avant ta première tonte (le temps de faire réviser la tondeuse), un autre quand ton gazon est prêt, le dernier quand le sol est assez chaud pour semer.")
        : t("D'après la météo de ta commune, un email quand ton gazon est prêt à tondre, un autre quand le sol est assez chaud pour semer."))}</p>
      <FormulaireEmail type="premiere-tonte" etape="alerte_demande" page="accueil-visiteur" champ={t("Ton email")} accord={langueActive() === "fr" ? EMAIL_SEMAINE.encart.accord : null}
        bouton={t("Me prévenir")} merci={t("Presque fini : confirme ton alerte avec le lien reçu par email (pense à regarder dans les indésirables).")}
        petit={t("Gratuit et sans compte, 3 emails au plus. L'alerte ne compte qu'après ton clic dans l'email de confirmation. Ces emails présentent aussi l'app. Ton adresse et ta commune sont effacées après le dernier.")}
        ajout={(hebdo) => ({ action: "demander", commune: lieu.nom, lat: lieu.lat, lon: lieu.lon, langue: langueActive(), hebdo })} />
    </div>
  );
}
