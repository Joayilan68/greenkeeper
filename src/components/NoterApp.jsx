// src/components/NoterApp.jsx
// Invitation à noter l'app sur Google Play (accord de Jordan du 26/12/2026), sur l'accueil d'un compte qui se sert de l'app du Google
// Play depuis 14 jours au moins et y a noté 3 actions. Règles de Google (developer.android.com, « In-app reviews ») : après un vrai
// usage, sans insister, sans question avant ni autour, sans rien offrir en échange. La carte « Mongazon360 t'aide-t-il ? »
// (AvisApp.jsx) est donc passée depuis 7 jours au moins, et sa réponse n'est jamais regardée : tout le monde est invité.
// « Plus tard » (✕) : reproposée 60 jours après, 2 fois au plus ; plus jamais après « Noter l'app ». Gardé sur l'appareil seulement.
// Hors production, montrée sans ces conditions, sur tout appareil, pour être essayée.
import { useState } from "react";
import { avisAPoser, derniereQuestion } from "./AvisApp";
import { btn } from "../lib/styles";
import { enProduction, LIEN_PLAY } from "../lib/platform";
import { estAppPlay } from "../lib/mesureAudience";
import { t } from "../lib/langue";

const CLE = "mg360_noter_app", JOUR = 86400000;
const APRES_JOURS = 14, ACTIONS = 3, APRES_QUESTION = 7, REPORT_JOURS = 60, REPORTS_MAX = 2;
const lire = () => { try { return JSON.parse(localStorage.getItem(CLE)) || {}; } catch { return {}; } };

function aProposer({ profile, creeLe, actions }) {
  const { fait, reports = 0, apres = 0 } = lire();
  if (fait || reports > REPORTS_MAX || apres > Date.now()) return false;
  if (!enProduction()) return true;
  const depuis = (ms) => (Date.now() - ms) / JOUR;
  return estAppPlay() && actions >= ACTIONS && depuis(new Date(creeLe).getTime()) >= APRES_JOURS
    && !!profile?.experience && !avisAPoser(profile, creeLe) && depuis(derniereQuestion(profile)) >= APRES_QUESTION;
}

export default function NoterApp(props) {
  const [cachee, setCachee] = useState(false);
  if (cachee || !aProposer(props)) return null;
  const garder = (etat) => { try { localStorage.setItem(CLE, JSON.stringify(etat)); } catch { /* stockage indisponible */ } setCachee(true); };
  const plusTard = () => garder({ reports: (lire().reports || 0) + 1, apres: Date.now() + REPORT_JOURS * JOUR });

  return (
    <div data-tuile="accueil-noter" style={{ background:"linear-gradient(135deg,rgba(27,94,32,0.5),rgba(13,43,26,0.8))", border:"1px solid rgba(102,187,106,0.35)",
      borderRadius:14, padding:"14px 16px", marginBottom:4 }}>
      <div style={{ display:"flex", alignItems:"flex-start", gap:10, marginBottom:12 }}>
        <span style={{ fontSize:22 }}>⭐</span>
        <div style={{ flex:1 }}>
          <div style={{ fontSize:13, fontWeight:800, color:"#F1F8F2" }}>{t("Note l'app sur Google Play")}</div>
          <div style={{ fontSize:12, color:"#81c784", lineHeight:1.5 }}>{t("Ta note et ton commentaire, quels qu'ils soient, aident les autres jardiniers à se décider. Ton avis y est public et lié à ton compte Google.")}</div>
        </div>
        <button onClick={plusTard} aria-label={t("Plus tard")} style={{ background:"none", border:"none", color:"#81c784", fontSize:16, cursor:"pointer", padding:0 }}>✕</button>
      </div>
      <div style={{ display:"flex", gap:8 }}>
        <a data-tuile="accueil-noter-play" href={LIEN_PLAY} target="_blank" rel="noopener noreferrer" onClick={() => garder({ fait: true })}
          style={{ ...btn.primary, flex:1, padding:"10px 14px", fontSize:13, textAlign:"center", textDecoration:"none" }}>{t("Noter l'app")}</a>
        <button onClick={plusTard} style={{ background:"none", border:"1px solid rgba(255,255,255,0.15)", borderRadius:14, color:"#a5d6a7", fontSize:13,
          fontWeight:700, padding:"10px 14px", cursor:"pointer" }}>{t("Plus tard")}</button>
      </div>
    </div>
  );
}
