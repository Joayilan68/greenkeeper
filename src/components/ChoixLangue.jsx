// Choix de la langue (src/lib/langue.js) : en bas des pages de connexion et d'inscription (« liens ») et dans Paramètres
// (« liste »). Affiché seulement quand plusieurs langues sont ouvertes (STA et préversions tant que Jordan n'a pas donné
// son go pour la production). La langue choisie est gardée sur l'appareil et notée dans le profil du compte.
import { LANGUES_OUVERTES, choisirLangue, useLangue } from "../lib/langue";

export default function ChoixLangue({ forme = "liens" }) {
  const langue = useLangue();
  if (LANGUES_OUVERTES.length < 2) return null;
  const liste = forme === "liste";
  return (
    <div style={liste ? {} : { display: "flex", gap: 6, justifyContent: "center", marginTop: 14 }}>
      {LANGUES_OUVERTES.map((l) => {
        const active = l.code === langue;
        return (
          <button key={l.code} lang={l.code} aria-pressed={active} onClick={() => !active && choisirLangue(l.code)}
            style={liste ? {
              display: "block", width: "100%", textAlign: "left", padding: "9px 12px", borderRadius: 10, marginBottom: 6,
              cursor: "pointer", fontFamily: "inherit", fontSize: 13, color: "#e8f5e9", fontWeight: active ? 700 : 500,
              background: active ? "rgba(102,187,106,0.18)" : "rgba(255,255,255,0.04)",
              border: `1px solid ${active ? "rgba(102,187,106,0.6)" : "rgba(255,255,255,0.1)"}`,
            } : {
              background: "none", border: "none", cursor: "pointer", fontFamily: "inherit", fontSize: 12, padding: "6px 8px",
              color: active ? "#a5d6a7" : "#81c784", fontWeight: active ? 700 : 500, textDecoration: active ? "underline" : "none",
            }}>
            {liste && active ? "✓ " : ""}{l.nom}
          </button>
        );
      })}
    </div>
  );
}
