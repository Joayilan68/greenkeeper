// src/components/RecommandationBob.jsx
// « Recommandation Bob » d'Aujourd'hui (Premium) : une par jour, gardée sur l'appareil ; ↻ en demande une autre (10 par jour au
// plus, api/ai-recommendations.js). Attend la météo du jardin, 6 secondes au plus ; faite sans elle, elle est refaite dès que
// la météo arrive (position autorisée après coup).
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@clerk/clerk-react";
import { useSubscription } from "../lib/useSubscription";
import { useWeather } from "../lib/useWeather";
import { demandeDuJour } from "../lib/recommandationBob";
import { langueActive, T, t, tMessage } from "../lib/langue";
import { card, cardTitle } from "../lib/styles";
import TexteBob from "./TexteBob";

const GARDEE = "mg360_ai_reco_today";
const texteCentre = { fontSize:13, color:"#81c784", textAlign:"center", lineHeight:1.6 };

// Position du téléphone refusée et commune du jardin inconnue : pas de météo
function PositionRefusee({ reessayer }) {
  const navigate = useNavigate();
  const bouton = { fontWeight:700, borderRadius:10, padding:"9px 16px", fontSize:12, cursor:"pointer", width:"auto", fontFamily:"inherit" };
  return (
    <div style={{ marginTop:14, paddingTop:12, borderTop:"1px solid rgba(255,255,255,0.08)" }}>
      <div style={{ ...texteCentre, marginBottom:10 }}>
        <T texte={"📍 Ton navigateur bloque l'accès à ta position : autorise-le dans ses réglages, ou indique la <0>commune de ton jardin</0> dans Paramètres."} balises={[<strong />]} />
      </div>
      <div style={{ display:"flex", gap:8, justifyContent:"center", flexWrap:"wrap" }}>
        <button onClick={reessayer} style={{ ...bouton, background:"linear-gradient(135deg,#1565c0,#0d47a1)", color:"#fff", border:"none" }}>{t("🔄 Réessayer")}</button>
        <button onClick={() => navigate("/parametres")} style={{ ...bouton, background:"rgba(255,255,255,0.08)", color:"#a5d6a7", border:"1px solid rgba(149,213,178,0.3)" }}>{t("⚙️ Paramètres")}</button>
      </div>
    </div>
  );
}

// jour : profil, mois, zone, score, arrosage et actions du jour de l'écran (src/lib/actionsDuJour.js)
export default function RecommandationBob({ jour }) {
  const navigate = useNavigate();
  const { getToken, isLoaded, userId } = useAuth();
  const { isPaid } = useSubscription();
  const { weather, loading, locLoading, enAttente, error, fetchLocation } = useWeather();
  const [texte, setTexte]     = useState("");
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur]   = useState("");
  const [tard, setTard]       = useState(false);
  const faite = useRef(null); // null : pas encore demandée ; sinon avec la météo (true) ou sans (false)
  const cle = [new Date().toLocaleDateString("fr-CA"), langueActive(), userId].join("|");
  const meteo = Boolean(weather);
  // Météo de Premium (ET₀ : calcul de l'arrosage) : la première reçue peut être celle du gratuit, le temps que l'accès soit connu
  const meteoLue = !enAttente && !loading && !locLoading && (!meteo || weather.et0 !== null);

  const demander = async () => {
    faite.current = meteo;
    setEnCours(true); setErreur("");
    try {
      const token = await getToken();
      if (!token) throw new Error("session expirée");
      const r = await fetch("/api/ai-recommendations", { method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ langue: langueActive(), prompt: demandeDuJour({ ...jour, weather }) }) });
      const d = await r.json();
      if (d.text) {
        setTexte(d.text);
        try { localStorage.setItem(GARDEE, JSON.stringify({ cle, meteo, texte: d.text })); } catch { /* stockage plein : gardée à l'écran */ }
      } else setErreur(d.error ? tMessage(d.error) : t("Impossible de contacter Bob."));
    } catch { setErreur(t("Impossible de contacter Bob.")); }
    setEnCours(false);
  };

  useEffect(() => {
    const minuteur = setTimeout(() => setTard(true), 6000);
    return () => clearTimeout(minuteur);
  }, []);
  useEffect(() => {
    const suffit = faite.current === true || (faite.current === false && !meteo);
    if (!isPaid || !isLoaded || enCours || suffit || !(meteoLue || tard)) return;
    let gardee = null;
    try { gardee = JSON.parse(localStorage.getItem(GARDEE)); } catch { /* rien de gardé */ }
    if (gardee?.cle !== cle || (meteo && !gardee.meteo)) return void demander();
    faite.current = gardee.meteo;
    setTexte(gardee.texte);
  }, [isPaid, isLoaded, enCours, meteo, meteoLue, tard]); // eslint-disable-line

  return (
    <div data-tuile="aujourdhui-recommandations" style={card()}>
      <div style={cardTitle}>
        <span>{t("🤖 Recommandation Bob")}</span>
        {isPaid && <button aria-label={t("Une autre recommandation")} onClick={demander} disabled={enCours} style={{background:"rgba(76,175,80,0.2)",border:"none",borderRadius:8,padding:"4px 10px",color:"#a5d6a7",fontSize:11,cursor:"pointer",opacity:enCours?0.5:1}}>↻</button>}
      </div>
      {!isPaid ? (
        <div style={{textAlign:"center",padding:"16px 0"}}>
          <div style={{fontSize:28,marginBottom:8}}>🔒</div>
          <div style={{fontSize:13,color:"#81c784",marginBottom:12}}>{t("Fonctionnalité Premium uniquement")}</div>
          <button onClick={()=>navigate("/subscribe")} style={{background:"linear-gradient(135deg,#F59E0B,#D97706)",color:"#1a1a1a",fontWeight:800,border:"none",borderRadius:10,padding:"10px 24px",fontSize:14,cursor:"pointer",width:"auto"}}>{t("Passer Premium 🌿")}</button>
        </div>
      ) : (<>
        {enCours || !(texte || erreur) ? (
          <div role="status" style={{textAlign:"center",padding:"20px 0"}}>
            <div style={{fontSize:28,display:"inline-block",animation:"spin 1.2s linear infinite"}}>🌿</div>
            <div style={{fontSize:12,color:"#81c784",marginTop:8}}>{t("Analyse en cours...")}</div>
          </div>
        ) : (<>
          {erreur && <div role="alert" style={{ ...texteCentre, padding:"4px 0 10px" }}>{erreur}</div>}
          {texte && <div style={{fontSize:13,lineHeight:1.7}}><TexteBob text={texte} /></div>}
        </>)}
        {!weather && error === "position" && <PositionRefusee reessayer={fetchLocation} />}
      </>)}
    </div>
  );
}
