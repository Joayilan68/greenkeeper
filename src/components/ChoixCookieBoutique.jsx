// src/components/ChoixCookieBoutique.jsx
// Cookie d'Awin pour la boutique LawnMaster (src/lib/boutiques.js) : choix fait au premier clic vers la boutique, modifiable
// à tout moment dans Paramètres → Mes consentements et dans la politique de cookies ; sans réponse, aucun cookie
import { useState } from "react";
import { lireChoix, changerChoix } from "../lib/boutiques";
import { t, localeActive } from "../lib/langue";

export default function ChoixCookieBoutique() {
  const [choix, setChoix] = useState(lireChoix);
  const accepte = choix?.ok === true;
  const date = choix && new Date(choix.le).toLocaleDateString(localeActive());
  return (
    <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"10px 0", borderBottom:"1px solid rgba(255,255,255,0.05)" }}>
      <div style={{ flex:1 }}>
        <div style={{ fontSize:13, fontWeight:600 }}>{t("🛒 Cookie de la boutique LawnMaster")}</div>
        <div style={{ fontSize:11, color:"#81c784", marginTop:2 }}>
          {!choix ? t("Pas encore demandé : la question est posée au premier clic vers la boutique")
            : accepte ? t("Accepté le {date} : le réseau Awin compte la commission de Mongazon360", { date })
            : t("Refusé le {date} : la boutique s'ouvre sans cookie d'Awin", { date })}
        </div>
      </div>
      <button type="button" role="switch" aria-checked={accepte} aria-label={t("🛒 Cookie de la boutique LawnMaster")} onClick={() => setChoix(changerChoix(!accepte))}
        style={{ width:44, height:24, borderRadius:12, border:"none", padding:0, cursor:"pointer", flexShrink:0, marginLeft:8, background: accepte ? "#43a047" : "rgba(255,255,255,0.1)", position:"relative", transition:"background 0.2s" }}>
        <span style={{ position:"absolute", top:3, left: accepte ? 23 : 3, width:18, height:18, borderRadius:"50%", background:"#fff", transition:"left 0.2s" }} />
      </button>
    </div>
  );
}
