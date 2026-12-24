// src/components/MaPelouse.jsx
// Sa pelouse en tête de l'accueil (décision de Jordan du 10/12/2026, personnalisation) : la photo de son dernier diagnostic,
// son prénom et son score santé (« La pelouse de Jordan · 72/100 »). Photo de moins de 90 jours seulement : elles sont
// supprimées ensuite (api/photoRetention.cjs). Sans photo : son gazon, sa surface, sa commune et l'invitation au diagnostic.
// score : null pour un pays que nos calendriers ne couvrent pas (HorsCalendrier.jsx).
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { card } from "../lib/styles";
import { isAndroidTWA } from "../lib/platform";
import { localeActive, t } from "../lib/langue";

const JOURS_PHOTO = 90; // durée de conservation des photos de diagnostic (RETENTION_DAYS de api/photoRetention.cjs)

// Dernier diagnostic avec une photo encore conservée
function dernierePhoto(diagnostics) {
  const d = (diagnostics || []).find(x => x?.image_url && Date.now() - Date.parse(x.date) < JOURS_PHOTO * 86400000);
  return d ? { url: d.image_url, date: new Date(d.date).toLocaleDateString(localeActive(), { day: "numeric", month: "long" }) } : null;
}

export default function MaPelouse({ prenom, score, label, color, diagnostics, details, isPaid }) {
  const navigate = useNavigate();
  const [photoKo, setPhotoKo] = useState(null); // adresse d'une photo qui ne s'affiche pas
  const photo = dernierePhoto(diagnostics);
  const titre = prenom ? t("La pelouse de {prenom}", { prenom }) : t("Ta pelouse");

  if (photo && photoKo !== photo.url) {
    return (
      <div data-tuile="accueil-ma-pelouse" role="button" onClick={() => navigate("/diagnostic")}
        style={{ position:"relative", borderRadius:14, overflow:"hidden", marginBottom:4, cursor:"pointer", border:`1px solid ${color}55`, background:"#0d2b1a" }}>
        <img src={photo.url} alt={titre} onError={() => setPhotoKo(photo.url)}
          style={{ display:"block", width:"100%", height:150, objectFit:"cover" }} />
        <div style={{ position:"absolute", inset:0, background:"linear-gradient(to top, rgba(8,28,16,0.92), rgba(8,28,16,0.1) 65%)" }} />
        <div style={{ position:"absolute", left:14, right:14, bottom:10, display:"flex", alignItems:"flex-end", justifyContent:"space-between", gap:10 }}>
          <div style={{ minWidth:0 }}>
            <div style={{ fontSize:16, fontWeight:800, color:"#F1F8F2" }}>🌿 {titre}</div>
            <div style={{ fontSize:11, color:"#c8e6c9", marginTop:2 }}>{isPaid ? t("📸 Photo du {date} · nouvelle photo ›", { date: photo.date }) : t("📸 Photo du {date}", { date: photo.date })}</div>
          </div>
          {score !== null && (
            <div style={{ textAlign:"right", flexShrink:0 }}>
              <div style={{ fontSize:22, fontWeight:900, color, lineHeight:1 }}>{score}<span style={{ fontSize:11, color:"#c8e6c9" }}>/100</span></div>
              <div style={{ fontSize:10, fontWeight:700, color, marginTop:2 }}>{label}</div>
            </div>
          )}
        </div>
      </div>
    );
  }

  const invitation = isPaid ? t("📸 Ajoute sa photo : Bob l'analyse ›")
    : isAndroidTWA() ? null : t("📸 Sa photo ici avec le diagnostic photo de Premium ›");
  return (
    <div data-tuile="accueil-ma-pelouse" style={{ ...card(), display:"flex", alignItems:"center", gap:12, padding:"12px 14px", marginBottom:4 }}>
      <span style={{ fontSize:28, flexShrink:0 }}>🏡</span>
      <div style={{ flex:1, minWidth:0 }}>
        <div style={{ fontSize:14, fontWeight:800, color:"#F1F8F2" }}>{titre}{score !== null && <> · <span style={{ color }}>{score}/100</span></>}</div>
        {details && <div style={{ fontSize:11, color:"#81c784", marginTop:2 }}>{details}</div>}
        {invitation && (
          <div role="button" onClick={() => navigate(isPaid ? "/diagnostic" : "/subscribe")}
            style={{ fontSize:11, color:"#90caf9", marginTop:4, cursor:"pointer" }}>{invitation}</div>
        )}
      </div>
    </div>
  );
}
