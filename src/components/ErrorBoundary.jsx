// src/components/ErrorBoundary.jsx
// Plantage d'affichage : signalé dans Pilotage → Bugs (ces erreurs n'atteignent pas window.onerror), puis remplacé par un écran de
// secours, ou par « repli » quand le reste de l'app peut continuer sans la partie en panne (fenêtre de Bob : Layout.jsx).
import React from "react";
import { sendBugAlert } from "../lib/usePilotage";
import { t } from "../lib/langue";

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    console.error("[MG360] Erreur capturée:", error.message, info);
    sendBugAlert("Plantage d'écran", error?.message || String(error), {
      "Stack":      String(error?.stack || "").substring(0, 500),
      "Composants": String(info?.componentStack || "").substring(0, 500),
    });
  }
  render() {
    if (!this.state.error) return this.props.children;
    if (this.props.repli !== undefined) return this.props.repli;
    return (
      <div style={{
        minHeight: "100vh", background: "#0f2419",
        display: "flex", flexDirection: "column",
        alignItems: "center", justifyContent: "center",
        padding: "24px", fontFamily: "monospace",
      }}>
        <div style={{ fontSize: 40, marginBottom: 16 }}>⚠️</div>
        <div style={{ color: "#ef9a9a", fontSize: 14, fontWeight: 700, marginBottom: 8 }}>
          {t("Erreur de chargement")}
        </div>
        <div style={{
          color: "#ffcc80", fontSize: 12,
          background: "rgba(255,255,255,0.05)",
          padding: "12px 16px", borderRadius: 8,
          maxWidth: 400, wordBreak: "break-all",
        }}>
          {this.state.error.message}
        </div>
        <button onClick={() => window.location.reload()} style={{
          marginTop: 20, padding: "12px 24px", borderRadius: 12, border: "none", cursor: "pointer",
          background: "#43a047", color: "#fff", fontSize: 14, fontWeight: 700, fontFamily: "inherit",
        }}>
          {t("Réessayer")}
        </button>
      </div>
    );
  }
}
