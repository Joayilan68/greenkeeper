// src/components/AttenteLongue.jsx
// Phrase affichée quand l'analyse d'une photo dure plus de 12 secondes : le serveur attend son tour chez Groq (api/groq.cjs)
import { useEffect, useState } from "react";
import { t } from "../lib/langue";

export default function AttenteLongue() {
  const [longue, setLongue] = useState(false);
  useEffect(() => {
    const minuteur = setTimeout(() => setLongue(true), 12000);
    return () => clearTimeout(minuteur);
  }, []);
  return longue && (
    <div role="status" style={{ fontSize:12, color:"#a5d6a7", lineHeight:1.6 }}>
      {t("⏳ Beaucoup de demandes en ce moment : ton résultat arrive, garde cette page ouverte.")}
    </div>
  );
}
