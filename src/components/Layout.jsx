import BottomNav from "./BottomNav";
import AIAssistant from "./AIAssistant";
import ErrorBoundary from "./ErrorBoundary";
import TrialBanner from "./TrialBanner";
import { appShell } from "../lib/styles";
import { t, T } from "../lib/langue";

// ✅ Footer discret intégrant la marque Mongazon360®
// Marque EUIPO déposée le 30/05/2026 et enregistrée le 22/09/2026 — ® justifié depuis l'enregistrement
function BrandFooter() {
  const year = new Date().getFullYear();
  return (
    <div style={{
      padding:    "12px 16px 80px",  // 80px en bas pour ne pas chevaucher la BottomNav
      textAlign:  "center",
      fontSize:   10,
      color:      "#4a7c5c",
      lineHeight: 1.6,
      opacity:    0.7,
    }}>
      <div style={{ fontWeight: 600 }}><T texte={"© {year} Mongazon360<0>®</0>"} vars={{ year }} balises={[<sup style={{ fontSize: 8 }} />]} />
      </div>
      <div style={{ fontSize: 9, marginTop: 2 }}>{t("Marque déposée et enregistrée à l'EUIPO — Tous droits réservés")}</div>
    </div>
  );
}

export default function Layout({ children }) {
  return (
    <div style={appShell}>
      <TrialBanner />
      {children}
      <BrandFooter />
      <BottomNav />
      <ErrorBoundary repli={null}><AIAssistant /></ErrorBoundary>
    </div>
  );
}
