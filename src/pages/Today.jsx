import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useWeather } from "../lib/useWeather";
import { useProfile } from "../lib/useProfile";
import { useParcours, phaseParcours } from "../lib/useParcours";
import { useHistory } from "../lib/useHistory";
import { useDiagnostics } from "../lib/useDiagnostics";
import { useAuth } from "@clerk/clerk-react";
import { useSubscription } from "../lib/useSubscription";
import { MONTHLY_PLAN, MONTHS_FR, calcArrosageSemis, getWMO } from "../lib/lawn";
import { zoneClimatique, ZONE_LABELS, hasRobotTondeuse, hasArrosageAuto, moisCalendrier } from "../lib/planEntretien";
import { actionsDuJour } from "../lib/actionsDuJour";
import { useEquipements } from "../lib/useEquipements";
import { propositionRobot } from "../lib/robot";
import CarteRobot from "../components/CarteRobot";
import CarteArrosage from "../components/CarteArrosage";
import { heuresArrosage, propositionsArrosage } from "../lib/arrosageConnecte";
import AlertBanner from "../components/AlertBanner";
import { CarteLigueHiver } from "../components/LigueHiver";
import ProductCard from "../components/ProductCard";
import { getBudgetTier } from "../lib/selectionProduits";
import { NoteJardin } from "../components/HorsCalendrier";
import { card, cardTitle, btn, scroll } from "../lib/styles";
import { useGreenPoints } from "../lib/useGreenPoints";
import { useStreak } from "../lib/useStreak";
import { getConseilApresAction } from "../lib/useRecommandations";
import { useSaison } from "../lib/useSaison";
import { articleDeLAction } from "../lib/conseilsApp";
import { experienceDe } from "../components/ExperienceJardinier";
import { localeActive, T, t, tn } from "../lib/langue";

// « Lire l'article » d'une action (src/lib/articlesActions.json), lu dans l'app (chantier du 22/11, demande de Jordan du 30/10).
// Débutant (src/lib/experienceJardinier.json) : « L'essentiel » en plus, le bloc « En bref » de l'article, ouvert sous l'action
const CSS_ESSENTIEL = `.mg-essentiel blockquote{margin:6px 0 0;padding:10px 12px;border-left:3px solid #66BB6A;background:rgba(102,187,106,0.1);
border-radius:0 10px 10px 0;font-size:12px;line-height:1.55;color:#e8f5e9}.mg-essentiel p{margin:0 0 6px}.mg-essentiel ul{margin:0;padding-left:18px}
.mg-essentiel li{margin-bottom:4px}`;
const lienBouton = { alignSelf:"flex-start", background:"none", border:"none", padding:"4px 2px 0", color:"#a5d6a7", fontSize:12,
  fontWeight:700, cursor:"pointer", fontFamily:"inherit" };
function LireArticle({ actionId, month, debutant }) {
  const navigate = useNavigate();
  const [bref, setBref] = useState(null); // null : fermé ; "" : chargement ; sinon le bloc « En bref »
  const slug = articleDeLAction(actionId, month);
  if (!slug) return null;
  const essentiel = async () => {
    if (bref !== null) return setBref(null);
    setBref("");
    try {
      const a = await (await fetch(`/conseils-app/${slug}.json`)).json();
      const bloc = a.parties?.[0]?.match(/<blockquote>\s*<p><strong>En bref<\/strong>[\s\S]*?<\/blockquote>/)?.[0];
      if (!bloc) throw new Error("En bref absent");
      setBref(bloc);
    } catch { setBref(null); navigate(`/lire/${slug}`); }
  };
  return (
    <div>
      <div style={{ display:"flex", gap:14 }}>
        {debutant && (
          <button data-tuile="aujourdhui-essentiel" onClick={essentiel} style={lienBouton}>
            {t("💡 L'essentiel {fleche}", { fleche: bref === "" ? "…" : bref ? "▲" : "▼" })}
          </button>
        )}
        <button data-tuile="aujourdhui-lire-article" onClick={() => navigate(`/lire/${slug}`)} style={lienBouton}>{t("📖 Lire l'article")}</button>
      </div>
      {bref && <><style>{CSS_ESSENTIEL}</style><div className="mg-essentiel" dangerouslySetInnerHTML={{ __html: bref }} /></>}
    </div>
  );
}

// Mapping action.id → clé amazonProducts.js
const ACTION_TO_AMAZON = {
  engrais_starter: "engraisStarter",
  engrais_ete:     "engraisEte",
  engrais_automne: "engraisAutomne",
  antimousse:      "antiMousse",
  desherbage:      "desherbage",
  aeration:        "aeration",
  verticut:        "verticut",
  regarnissage:    "regarnissage",
  biostimulant:    "biostimulant",
};

// Mapping action id → clé conseil post-action
const CONSEILS_MAP = {
  tonte:           "tonte",
  arrosage:        "arrosage",
  engrais_starter: "engrais",
  engrais_ete:     "engrais",
  engrais_automne: "engrais",
  engrais_hiver:   "engrais",
  aeration:        "aeration",
  scarification:   "aeration",   // conseil post-scarification similaire à aération
  verticut:        "aeration",   // idem
  desherbage:      "tonte",      // conseil post-désherbage : entretien général
  antimousse:      "tonte",      // conseil post-antimousse
  biostimulant:    "arrosage",   // conseil post-biostimulant : bien arroser après
  regarnissage:    "engrais",    // conseil post-semences : fertilisation légère
};

// ── Composant bouton géolocalisation ─────────────────────────────────────────
function GeolocButton({ navigate }) {
  const [refused, setRefused] = React.useState(false);

  const handleClick = () => {
    if (!navigator.geolocation) {
      setRefused(true);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        try {
          localStorage.setItem("gk_location", JSON.stringify({
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
          }));
          window.location.reload();
        } catch {}
      },
      () => setRefused(true) // Permission refusée → afficher aide
    );
  };

  if (refused) return (
    <div style={{
      background: "rgba(244,162,97,0.1)", border: "1px solid rgba(244,162,97,0.3)",
      borderRadius: 12, padding: "14px 16px", marginBottom: 8, textAlign: "left",
    }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: "#f4a261", marginBottom: 8 }}>{t("📍 Géolocalisation bloquée")}</div>
      <div style={{ fontSize: 12, color: "#95d5b2", lineHeight: 1.7, marginBottom: 12 }}><T texte={"Votre navigateur a bloqué l'accès à votre position. Pour l'activer :<0/>• <1>Chrome</1> : cliquez sur le 🔒 dans la barre d'adresse → Autoriser<2/>• <3>Safari</3> : Réglages → Confidentialité → Service de localisation<4/>• <5>Firefox</5> : cliquez sur le 🛡️ dans la barre d'adresse"} balises={[<br />, <strong />, <br />, <strong />, <br />, <strong />]} /></div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button
          onClick={handleClick}
          style={{ background: "linear-gradient(135deg,#1565c0,#0d47a1)", color: "#fff",
            fontWeight: 800, border: "none", borderRadius: 10, padding: "8px 16px",
            fontSize: 12, cursor: "pointer" }}
        >{t("🔄 Réessayer")}</button>
        <button
          onClick={() => navigate("/parametres")}
          style={{ background: "rgba(255,255,255,0.08)", color: "#95d5b2",
            fontWeight: 700, border: "1px solid rgba(149,213,178,0.3)", borderRadius: 10,
            padding: "8px 16px", fontSize: 12, cursor: "pointer" }}
        >{t("⚙️ Paramètres")}</button>
      </div>
    </div>
  );

  return (
    <button
      onClick={handleClick}
      style={{ background: "linear-gradient(135deg,#1565c0,#0d47a1)", color: "#fff",
        fontWeight: 800, border: "none", borderRadius: 10, padding: "10px 24px",
        fontSize: 13, cursor: "pointer", width: "auto", marginBottom: 8 }}
    >{t("📍 Activer la géolocalisation")}</button>
  );
}

export default function Today() {
  const navigate = useNavigate();
  const { weather, alerts: rawAlerts } = useWeather();
  const alerts = Array.isArray(rawAlerts) ? rawAlerts : [];
  const { profile }         = useProfile();
  const experience          = experienceDe(profile);
  // Équipements connectés (Mes équipements) : lus seulement si le profil déclare un robot ou un arrosage automatique
  const robotEq             = useEquipements(hasRobotTondeuse(profile) || hasArrosageAuto(profile));
  const { parcours }        = useParcours();
  const phaseP              = phaseParcours(parcours); // { phase, jour, nom } ou null
  const { history, addEntry } = useHistory();
  const { diagnostics = [] } = useDiagnostics() || {};
  const { getToken, isLoaded: clerkLoaded } = useAuth();
  const { isPaid, isAdmin, isFree } = useSubscription();
  const tier = isPaid ? getBudgetTier(profile?.budget) : "standard"; // gamme des produits, comme la page Produits
  const [aiReco, setAiReco]       = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [justLogged, setJustLogged] = useState([]);

  // ── Timer arrosage persistant (survit au changement de page) ────────────────
  // Stocke heure de départ + durée dans localStorage — recalcule à chaque render
  const TIMER_KEY = "mg360_timer_arrosage";

  const getTimerState = () => {
    try {
      const raw = localStorage.getItem(TIMER_KEY);
      if (!raw) return { active: false, done: false, secondsLeft: 0 };
      const { startedAt, durationSeconds } = JSON.parse(raw);
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      const secondsLeft = Math.max(0, durationSeconds - elapsed);
      if (secondsLeft <= 0) {
        return { active: false, done: true, secondsLeft: 0 };
      }
      return { active: true, done: false, secondsLeft };
    } catch { return { active: false, done: false, secondsLeft: 0 }; }
  };

  const initial = getTimerState();
  const [timerActive, setTimerActive]   = useState(initial.active);
  const [timerSeconds, setTimerSeconds] = useState(initial.secondsLeft);
  const [timerDone, setTimerDone]       = useState(initial.done);
  const timerRef = React.useRef(null);

  // Tick chaque seconde — recalcule depuis localStorage (robuste au démontage)
  React.useEffect(() => {
    if (!timerActive) return;
    timerRef.current = setInterval(() => {
      const { active, done, secondsLeft } = getTimerState();
      setTimerSeconds(secondsLeft);
      if (!active) {
        clearInterval(timerRef.current);
        setTimerActive(false);
        setTimerDone(done);
        localStorage.removeItem(TIMER_KEY);
        if (done && typeof Notification !== "undefined" && Notification.permission === "granted") {
          try { new Notification(t("💧 Mongazon360 — Arrosage terminé !"), { body: t("Votre pelouse a reçu sa dose. N'oubliez pas de journaliser !"), icon: "/mg360-icon-192.png" }); } catch {}
        }
      }
    }, 1000);
    return () => clearInterval(timerRef.current);
  }, [timerActive]); // eslint-disable-line

  const startTimer = (minutes) => {
    const durationSeconds = minutes * 60;
    try {
      localStorage.setItem(TIMER_KEY, JSON.stringify({
        startedAt:       Date.now(),
        durationSeconds,
      }));
    } catch {}
    setTimerSeconds(durationSeconds);
    setTimerActive(true);
    setTimerDone(false);
  };

  const stopTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    try { localStorage.removeItem(TIMER_KEY); } catch {}
    setTimerActive(false);
    setTimerSeconds(0);
    setTimerDone(false);
  };

  const fmtTimer = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

  const today = new Date();
  const month = today.getMonth() + 1;
  const plan  = MONTHLY_PLAN[month];
  // ── Actions du jour, arrosage et score (source unique src/lib/actionsDuJour.js, partagée avec l'accueil) ──
  // Déclarés AVANT fetchAI pour éviter la TDZ (Temporal Dead Zone) en prod Vite
  const { debitMmH, arrosRaw, score, actionStatuses, recommended, prevoyez, pasPrevu }
    = actionsDuJour({ profile, weather, history, diagnostics, parcours, phaseP, month });
  // arros = résultat utilisable (null si skip ou pas calculé)
  const arros = (arrosRaw && !arrosRaw.skip) ? arrosRaw : null;
  // arrosSkip = raison du skip si arros non disponible
  const arrosSkip = (arrosRaw?.skip) ? arrosRaw : null;

  // ── Arrosage SEMIS dynamique (germination, phase 3) — Premium + ET₀ ────────
  // Calcul basé sur l'ET₀ (déficit hydrique → micro-arrosages). Null si pas en
  // germination, pas Premium, ou ET₀ absente → le front affiche alors la consigne texte.
  const arrosSemis = (isPaid && phaseP && phaseP.phase === 3 && weather && weather.et0 != null)
    ? calcArrosageSemis({
        et0: weather.et0,
        precip: weather.precip,
        precipVeille: weather.precip_veille,
        type: parcours?.type === "regarnissage" ? "regarnissage" : "creation",
        debitMmH,
      })
    : null;
  const arrosSemisOk = arrosSemis && !arrosSemis.skip;

  const zone  = zoneClimatique(profile);

  const { mois } = useSaison();
  const { gagnerPoints, total: gpTotal, charge: gpCharge } = useGreenPoints();
  const { enregistrerConnexion } = useStreak();
  const [toastPoints, setToastPoints] = useState(null);

  useEffect(() => {
    enregistrerConnexion();
    gagnerPoints("connexion_quotidienne");
  }, []); // eslint-disable-line

  const afficherToast = (resultat, conseil = null) => {
    if (!resultat?.succes) return;
    setToastPoints({ ...resultat, conseil });
    setTimeout(() => setToastPoints(null), 4500);
  };

  // ── Clé localStorage de la recommandation du jour ─────────────────────────────────────────
  const AI_RECO_KEY = "mg360_ai_reco_today";
  // Ref : empêche les appels multiples (closure stale proof)
  const aiCalledRef = React.useRef(false);

  // ── Appel de la recommandation de Bob ───────────────────────────────────────────────
  // Pas de useCallback — évite les closures stales sur weather/recommended
  const fetchAI = async () => {
    if (!isPaid) return;
    setAiLoading(true);

    const isSynth   = profile?.isSynthetique || profile?.pelouse === "synthetique" ||
      (Array.isArray(profile?.gazons) && profile.gazons.includes("synthetique"));
    const isBermuda = profile?.pelouse === "bermuda" ||
      (Array.isArray(profile?.gazons) && profile.gazons.includes("bermuda"));
    const isOmbre   = profile?.pelouse === "ombre" ||
      (Array.isArray(profile?.gazons) && profile.gazons.includes("ombre"));
    const isRustiq  = profile?.pelouse === "rustique" ||
      (Array.isArray(profile?.gazons) && profile.gazons.includes("rustique"));
    const isSport   = profile?.pelouse === "sport" ||
      (Array.isArray(profile?.gazons) && profile.gazons.includes("sport"));
    const isNaturel = profile?.objectif === "naturel";
    const zoneLabel = ZONE_LABELS[zone] || zone;

    // Règles KB v3 à injecter dans le prompt selon le profil
    const reglesProfil = [
      isSynth   ? "GAZON SYNTHÉTIQUE : ne jamais recommander tonte, engrais, arrosage, désherbage, scarification, aération, biostimulant, semences. Conseils autorisés : nettoyage, brossage, contrôle granulats, drainage." : null,
      isBermuda && [11,12,1,2,3].includes(month) ? "BERMUDA EN DORMANCE (nov-mars) : gazon brun normal. Aucune intervention. Ne pas tondre, ne pas engraisser, ne pas arroser." : null,
      isOmbre   ? "GAZON OMBRE : hauteur tonte 6-8cm minimum (jamais <5cm). Pas de scarification. Anti-mousse fréquent. Tonte tous les 10-14j." : null,
      isRustiq  ? "GAZON RUSTIQUE : tonte haute 7-10cm. Ne jamais couper ras. Pas de désherbant (trèfle protégé). Engrais minimal organique uniquement." : null,
      isSport   ? "GAZON SPORT : tonte 3-4cm, jamais <2.5cm. Engrais azoté fréquent. Arrosage intensif 25-30mm/sem. Très sensible Helminthosporiose par chaleur." : null,
      isNaturel ? "OBJECTIF NATUREL : pas d'engrais NPK chimique (→ bio : farine de corne, guano, compost). Pas de désherbant chimique (→ manuel). Pas de fongicide chimique (→ soufre, bicarbonate)." : null,
      profile?.sol === "argileux" ? "SOL ARGILEUX : arrosage fractionné 2 passages (8-12mm total). Aération prioritaire. Risque compaction élevé." : null,
      profile?.sol === "sableux"  ? "SOL SABLEUX : arrosage 15-20mm tous les 2-3j. Dessèchement rapide. Attention canicule." : null,
      profile?.sol === "calcaire" ? "SOL CALCAIRE : pas d'engrais acides. Engrais chélatés uniquement. Risque chlorose (carence fer)." : null,
    ].filter(Boolean).join(" | ");

    const actionsAFaire   = recommended.map(a => a.action.label);
    const actionsBloquees = actionStatuses
      .filter(a => a.status === "blocked" || a.status === "too_soon")
      .map(a => `${a.action.label} (${a.blockedReason || `dans ${a.daysLeft}j`})`);

    const prompt = isSynth
      ? [
          `Tu es un expert gazon synthétique pour Mongazon360.`,
          `IMPORTANT: gazon SYNTHÉTIQUE — ne jamais recommander tonte, engrais, arrosage, désherbage, scarification, aération.`,
          `Profil: surface=${profile?.surface || "?"}m² expo=${profile?.exposition || "?"} zone=${zoneLabel}.`,
          weather ? `Météo: ${weather.temp_max}°C ${weather.precip}mm pluie.` : "",
          `Donne 3-4 conseils d'entretien synthétique (nettoyage, brossage, drainage, UV). Emojis, français, concis.`,
        ].filter(Boolean).join(" ")
      : [
          `Tu es un expert agronome gazon pour Mongazon360.`,
          `Profil: type=${profile?.pelouse||profile?.gazons?.join("+")||"?"} sol=${profile?.sol||"?"} expo=${profile?.exposition||"?"} surface=${profile?.surface||"?"}m² score=${score}/100 zone=${zoneLabel} objectif=${profile?.objectif||"?"}`,
          reglesProfil ? `RÈGLES KB OBLIGATOIRES: ${reglesProfil}` : "",
          `Date: ${today.toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"})} — ${plan?.label}.`,
          weather
            ? `Météo: ${weather.temp_max}°C/${weather.temp_min}°C ${weather.precip}mm pluie humidité ${weather.humidity}% vent ${weather.wind}km/h.`
            : `Pas de météo locale — conseille selon le profil.`,
          arros
        ? `Arrosage calculé: ${arros.mm}mm/session ${arros.minutes}min ${arros.freq}x/sem.`
        : arrosSkip?.reason === "recency"
          ? `Arrosage non nécessaire aujourd'hui (arrosage récent — prochain dans ${arrosSkip.joursRestants ?? 1}j).`
          : arrosSkip?.reason === "precip" || arrosSkip?.reason === "precip_partial"
            ? "Pas d'arrosage aujourd'hui — précipitations suffisantes."
            : "",
          actionsAFaire.length > 0
            ? `ACTIONS DU JOUR: ${actionsAFaire.join(", ")}. Enrichis ces actions uniquement (timing, dosage, technique). Ne propose pas d'autres actions.`
            : `Aucune action prioritaire. Donne 2-3 conseils de vigilance adaptés au profil.`,
          actionsBloquees.length > 0
            ? `BLOQUÉES - NE PAS RECOMMANDER: ${actionsBloquees.join(", ")}.`
            : "",
          `4-5 points max, emojis, français, adapté au profil exact.`,
        ].filter(Boolean).join(" ");

    try {
      const token = await getToken();
      if (!token) {
        aiCalledRef.current = false; // Permettre un retry
        setAiLoading(false);
        return;
      }
      const res   = await fetch("/api/ai-recommendations", {
        method:  "POST",
        headers: {
          "Content-Type":  "application/json",
          "Authorization": `Bearer ${token}`,
        },
        body: JSON.stringify({ prompt }),
      });

      if (res.status === 429) {
        // Limite atteinte — afficher dernière reco en cache + message reset
        try {
          const saved = JSON.parse(localStorage.getItem(AI_RECO_KEY) || "{}");
          if (saved.text) {
            setAiReco(saved.text);
          } else {
            // Pas de cache → message explicite
            setAiReco(t("⏳ Limite quotidienne atteinte. Revenez demain pour une nouvelle recommandation de Bob."));
          }
        } catch {
          setAiReco(t("⏳ Limite quotidienne atteinte. Revenez demain pour une nouvelle recommandation de Bob."));
        }
        setAiLoading(false);
        return;
      }

      const data = await res.json();
      const text = data.text || "";
      if (text) {
        setAiReco(text);
        localStorage.setItem(AI_RECO_KEY, JSON.stringify({
          date: new Date().toISOString().slice(0, 10),
          text,
        }));
      }
    } catch {
      // Erreur réseau — silencieux si déjà une reco affichée
      if (!aiReco) setAiReco(t("Impossible de contacter Bob."));
    }
    setAiLoading(false);
  };

  // ── Trigger 1 : dès que weather est disponible (cas normal) ──────────────
  useEffect(() => {
    if (!isPaid || !weather || !clerkLoaded || aiCalledRef.current) return;
    aiCalledRef.current = true;
    try {
      const saved    = JSON.parse(localStorage.getItem(AI_RECO_KEY) || "{}");
      const todayStr = new Date().toISOString().slice(0, 10);
      if (saved.date === todayStr && saved.text) {
        setAiReco(saved.text); // Cache du jour → pas d'appel API
      } else {
        fetchAI();
      }
    } catch { fetchAI(); }
  }, [isPaid, weather]); // eslint-disable-line

  // ── Trigger 2 : fallback — attend clerkLoaded pour garantir le token ────────
  useEffect(() => {
    if (!isPaid || !clerkLoaded) return;
    const timer = setTimeout(() => {
      if (aiCalledRef.current) return;
      aiCalledRef.current = true;
      try {
        const saved    = JSON.parse(localStorage.getItem(AI_RECO_KEY) || "{}");
        const todayStr = new Date().toISOString().slice(0, 10);
        if (saved.date === todayStr && saved.text) {
          setAiReco(saved.text);
        } else {
          fetchAI();
        }
      } catch { fetchAI(); }
    }, 1000);
    return () => clearTimeout(timer);
  }, [isPaid, clerkLoaded]); // eslint-disable-line

  // ── Journalisation ────────────────────────────────────────────────────────
  const log = (action) => {
    addEntry(action.label);
    setJustLogged(p => [...p, action.id]);
    setTimeout(() => setJustLogged(p => p.filter(x => x !== action.id)), 1500);
    const consKey = CONSEILS_MAP[action.id];
    const conseil = consKey ? getConseilApresAction(consKey, mois, profile, score) : null;
    gagnerPoints(action.gp).then(res => afficherToast(res, conseil));
  };

  return (
    <div>
      {/* Header */}
      <div style={{ padding:"48px 20px 16px" }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:4 }}>
          <div style={{ display:"flex", alignItems:"center", gap:10 }}>
            <img src="/mg360-mascot-transparent.png" alt="MG360" style={{ width:40, height:40, objectFit:"contain" }} />
            <div>
              <div style={{ fontSize:20, fontWeight:800, color:"#F1F8F2" }}>{t("Actions du jour")}</div>
              <div style={{ fontSize:12, color:"#66BB6A", marginTop:2 }}>
                {today.toLocaleDateString(localeActive(),{weekday:"long",day:"numeric",month:"long",year:"numeric"})}
              </div>
            </div>
          </div>
          <div style={{ display:"flex", flexDirection:"column", alignItems:"flex-end", gap:3 }}>
            {isAdmin && <div style={{ fontSize:11, color:"#f9a825" }}>{t("👑 Admin")}</div>}
            {zone && <div style={{ fontSize:10, color:"#4a7c5c", background:"rgba(255,255,255,0.05)", borderRadius:20, padding:"2px 8px" }}>📍 {ZONE_LABELS[zone]}</div>}
          </div>
        </div>
        {isFree && (
          <div style={{ fontSize:11, color:"#81c784", marginTop:4 }}><T texte={"🆓 Accès gratuit · <0>Passer Premium</0>"} balises={[<span onClick={() => navigate("/subscribe")} style={{ color:"#F59E0B", cursor:"pointer", fontWeight:700 }} />]} />
          </div>
        )}
      </div>

      <div style={scroll}>
        <CarteLigueHiver />
        <NoteJardin lieu={profile} />

        {/* Météo — Premium complète */}
        {isPaid && weather && (()=>{ const w=getWMO(weather.code); return (
          <div data-tuile="aujourdhui-meteo" style={{...card(),background:"rgba(76,175,80,0.12)",border:"1px solid rgba(76,175,80,0.25)"}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <div>
                <div style={{fontSize:32,fontWeight:800}}>{Math.round(weather.temp_max)}°C</div>
                <div style={{fontSize:13,color:"#81c784"}}>{t("{label} · {precip}mm précip.", { label: t(w.label), precip: weather.precip })}</div>
                <div style={{fontSize:11,color:"#81c784",opacity:0.7}}>{t("Humidité {humidity}% · Vent {wind}km/h", { humidity: weather.humidity, wind: weather.wind })}</div>
                {/* Passionné (src/lib/experienceJardinier.json) : les mesures du jour utiles au gazon */}
                {experience === "passionne" && (typeof weather.soil_temp === "number" || typeof weather.et0 === "number") && (
                  <div style={{fontSize:11,color:"#a5d6a7",marginTop:2}}>
                    📊 {[typeof weather.soil_temp === "number" && t("Sol {temp}°C", { temp: Math.round(weather.soil_temp) }),
                      typeof weather.et0 === "number" && t("ET₀ {et0} mm", { et0: weather.et0.toLocaleString(localeActive(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }) }),
                      typeof weather.temp_min === "number" && t("Min {temp}°C", { temp: Math.round(weather.temp_min) })].filter(Boolean).join(" · ")}
                  </div>
                )}
              </div>
              <div style={{fontSize:52}}>{w.icon}</div>
            </div>
            {/* Attribution Open-Meteo — obligation licence CC BY 4.0 */}
            <div style={{fontSize:10,color:"#81c784",opacity:0.6,marginTop:10,textAlign:"right"}}><T texte={"Données météo : <0>Open-Meteo.com</0> · CC BY 4.0"} balises={[<a href="https://open-meteo.com" target="_blank" rel="noopener noreferrer" style={{color:"#81c784",textDecoration:"underline"}} />]} /></div>
          </div>
        ); })()}
        {!isPaid && weather && (()=>{ const w=getWMO(weather.code); return (
          // Gratuit : le temps du jour ; pluie, humidité et vent en Premium
          <div style={{...card(),background:"rgba(76,175,80,0.08)",border:"1px solid rgba(76,175,80,0.2)"}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
              <div>
                <div style={{fontSize:32,fontWeight:800}}>{Math.round(weather.temp_max)}°C</div>
                <div style={{fontSize:13,color:"#81c784"}}>{t(w.label)}</div>
                <div style={{fontSize:11,color:"#81c784",marginTop:4}}><T texte={"🔒 Pluie, humidité et vent : <0>Premium</0>"} balises={[<span onClick={()=>navigate("/subscribe")} style={{color:"#F59E0B",cursor:"pointer",fontWeight:700}} />]} /></div>
              </div>
              <div style={{fontSize:52}}>{w.icon}</div>
            </div>
            <div style={{fontSize:10,color:"#81c784",opacity:0.6,marginTop:10,textAlign:"right"}}><T texte={"Données météo : <0>Open-Meteo.com</0> · CC BY 4.0"} balises={[<a href="https://open-meteo.com" target="_blank" rel="noopener noreferrer" style={{color:"#81c784",textDecoration:"underline"}} />]} /></div>
          </div>
        ); })()}

        {/* Alertes météo */}
        {isPaid && alerts.map((a,i) => <AlertBanner key={i} alert={a} />)}

        {/* Arrosage adapté au PARCOURS (germination/levée) — remplace le minuteur d'entretien */}
        {isPaid && phaseP && phaseP.phase < 5 && phaseP.arrosage && (
          <div data-tuile="aujourdhui-arrosage-parcours" style={{...card(), background:"rgba(25,118,210,0.1)", border:"1px solid rgba(100,181,246,0.25)"}}>
            <div style={cardTitle}>
              <span>{t("💧 Arrosage recommandé")}</span>
              <span style={{ fontSize:11, color:"#64b5f6", background:"rgba(100,181,246,0.15)", borderRadius:20, padding:"2px 8px" }}>{t("Parcours · {nom}", { nom: phaseP.nom })}
              </span>
            </div>
            <div style={{ display:"flex", alignItems:"flex-start", gap:10, marginTop:6 }}>
              <span style={{ fontSize:22, flexShrink:0 }}>🌱</span>
              <div style={{ fontSize:13, color:"#a5d6a7", lineHeight:1.5 }}>
                {phaseP.arrosage}
              </div>
            </div>

            {/* Calcul dynamique des micro-arrosages (germination + Premium + ET₀) */}
            {arrosSemisOk && (
              arrosSemis.nombre === 0 ? (
                <div style={{ marginTop:12, background:"rgba(74,222,128,0.1)", border:"1px solid rgba(74,222,128,0.25)", borderRadius:12, padding:"12px 14px", textAlign:"center" }}>
                  <div style={{ fontSize:14, fontWeight:800, color:"#4ade80" }}>{t("✅ Pas d'arrosage nécessaire aujourd'hui")}</div>
                  <div style={{ fontSize:11, color:"#81c784", marginTop:4 }}>{t("La pluie couvre les besoins ({precip}mm avec celle d'hier · ET₀ {et0}mm).", { precip: arrosSemis.precip, et0: arrosSemis.et0 })}</div>
                </div>
              ) : (
                <div style={{ marginTop:12, background:"rgba(25,118,210,0.12)", border:"1px solid rgba(100,181,246,0.3)", borderRadius:12, padding:"12px 14px" }}>
                  <div style={{ fontSize:11, color:"#64b5f6", fontWeight:700, letterSpacing:0.5, marginBottom:6 }}>{t("AUJOURD'HUI (calcul météo)")}</div>
                  <div style={{ fontSize:15, fontWeight:800, color:"#e3f2fd" }}>
                    {tn("{n} micro-arrosage × ~{doseMm}mm ≈ {minutes}min chacun", "{n} micro-arrosages × ~{doseMm}mm ≈ {minutes}min chacun", arrosSemis.nombre, { doseMm: arrosSemis.doseMm, minutes: arrosSemis.minutes })}</div>
                  <div style={{ fontSize:11, color:"rgba(100,181,246,0.7)", marginTop:6 }}>{t("Répartis dans la journée · ET₀ {et0}mm − pluie {precip}mm", { et0: arrosSemis.et0, precip: arrosSemis.precip })}</div>
                </div>
              )
            )}

            <div style={{ fontSize:11, color:"rgba(100,181,246,0.6)", textAlign:"center", marginTop:10 }}>{t("Le minuteur d'arrosage classique reprendra en fin de parcours.")}</div>
          </div>
        )}

        {/* Arrosage détaillé — Premium (masqué pendant germination/levée du parcours) */}
        {isPaid && arros && !(phaseP && phaseP.phase < 5) && (() => {
          const arrosageAFaire = recommended.some(a => a.action.id === "arrosage");
          const arrosageFait   = actionStatuses.some(a => a.action.id === "arrosage" && a.status === "done_today");
          const heures = heuresArrosage(profile?.sol);
          return (
            <div data-tuile="aujourdhui-arrosage" style={{...card(),background:"rgba(25,118,210,0.1)",border:`1px solid ${timerDone ? "rgba(74,222,128,0.4)" : timerActive ? "rgba(100,181,246,0.5)" : "rgba(100,181,246,0.25)"}`}}>
              <div style={cardTitle}>
                <span>{t("💧 Arrosage recommandé")}</span>
                <span style={{ fontSize:11, color:"#64b5f6", background:"rgba(100,181,246,0.15)", borderRadius:20, padding:"2px 8px" }}>
                  {t("{freq}x/semaine", { freq: arros.freq })}</span>
              </div>
              <div style={{display:"flex",gap:8}}>
                {[{val:`${arros.mm}mm`,label:"mm/session"},{val:`${arros.minutes}min`,label:"min/session"},{val:t("{debut}h–{fin}h", heures),label:t("Horaire")}].map(({val,label}) => (
                  <div key={label} style={{flex:1,background:"rgba(255,255,255,0.06)",borderRadius:12,padding:"10px 6px",textAlign:"center"}}>
                    <div style={{fontSize:18,fontWeight:800,color:"#64b5f6"}}>{val}</div>
                    <div style={{fontSize:10,color:"#81c784"}}>{label}</div>
                  </div>
                ))}
              </div>
              <div style={{fontSize:11,color:"rgba(100,181,246,0.6)",textAlign:"center",marginTop:8}}>{t("⚙️ Débit : {debitMmH} mm/h · Précipitations du jour déduites", { debitMmH: arros.debitMmH })}</div>

              {/* ── Timer arrosage — visible si arrosage à faire aujourd'hui ── */}
              {arrosageAFaire && !arrosageFait && (
                <div style={{ marginTop:14 }}>
                  {timerDone ? (
                    /* État : terminé */
                    <div style={{ background:"rgba(74,222,128,0.12)", border:"1px solid rgba(74,222,128,0.35)", borderRadius:12, padding:"12px 14px", textAlign:"center" }}>
                      <div style={{ fontSize:22, marginBottom:4 }}>✅</div>
                      <div style={{ fontSize:14, fontWeight:800, color:"#4ade80" }}>{t("Arrosage terminé !")}</div>
                      <div style={{ fontSize:11, color:"#81c784", marginTop:4 }}>{t("N'oubliez pas de journaliser ci-dessous.")}</div>
                      <button
                        onClick={stopTimer}
                        style={{ marginTop:10, background:"rgba(100,181,246,0.15)", border:"1px solid rgba(100,181,246,0.3)", borderRadius:10, padding:"7px 18px", color:"#64b5f6", fontSize:12, fontWeight:700, cursor:"pointer" }}
                      >{t("↺ Recommencer")}</button>
                    </div>
                  ) : timerActive ? (
                    /* État : timer en cours */
                    <div style={{ background:"rgba(25,118,210,0.15)", border:"1px solid rgba(100,181,246,0.4)", borderRadius:12, padding:"14px", textAlign:"center" }}>
                      <div style={{ fontSize:11, color:"#64b5f6", fontWeight:700, letterSpacing:1, marginBottom:8 }}>{t("ARROSAGE EN COURS")}</div>
                      <div style={{ fontSize:44, fontWeight:900, color:"#64b5f6", fontVariantNumeric:"tabular-nums", letterSpacing:2, lineHeight:1 }}>
                        {fmtTimer(timerSeconds)}
                      </div>
                      <div style={{ fontSize:11, color:"#81c784", marginTop:6 }}>{t("Restant sur {minutes} min", { minutes: arros.minutes })}</div>
                      <div style={{ marginTop:10, background:"rgba(255,255,255,0.06)", borderRadius:8, height:6, overflow:"hidden" }}>
                        <div style={{ height:"100%", borderRadius:8, background:"linear-gradient(90deg,#1565c0,#64b5f6)", width:`${((arros.minutes * 60 - timerSeconds) / (arros.minutes * 60)) * 100}%`, transition:"width 1s linear" }} />
                      </div>
                      <button
                        onClick={stopTimer}
                        style={{ marginTop:12, background:"rgba(248,113,113,0.15)", border:"1px solid rgba(248,113,113,0.35)", borderRadius:10, padding:"8px 20px", color:"#f87171", fontSize:12, fontWeight:700, cursor:"pointer" }}
                      >{t("⏹ Annuler")}</button>
                    </div>
                  ) : (
                    /* État : prêt à démarrer */
                    <button
                      onClick={() => startTimer(arros.minutes)}
                      style={{ width:"100%", background:"linear-gradient(135deg,rgba(21,101,192,0.6),rgba(13,71,161,0.8))", border:"1px solid rgba(100,181,246,0.4)", borderRadius:12, padding:"12px", color:"#e3f2fd", fontSize:13, fontWeight:800, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", gap:8 }}
                    >{t("▶️ Démarrer le compte à rebours — {minutes} min", { minutes: arros.minutes })}</button>
                  )}
                </div>
              )}

              {arrosageFait && (
                <div style={{ marginTop:12, background:"rgba(74,222,128,0.1)", border:"1px solid rgba(74,222,128,0.25)", borderRadius:10, padding:"8px 12px", textAlign:"center", fontSize:12, color:"#4ade80", fontWeight:700 }}>{t("✅ Arrosage journalisé aujourd'hui")}</div>
              )}
            </div>
          );
        })()}

        {/* ── ROBOT CONNECTÉ : état et proposition alignée sur la tonte du jour ─── */}
        {robotEq.donnees?.robot && (
          <>
            <CarteRobot robot={robotEq.donnees.robot} profile={profile} envoi={robotEq.envoi}
              proposition={propositionRobot(robotEq.donnees.robot, actionStatuses.find(a => a?.action?.id === "tonte"), { profile, month })}
              onCommande={async ({ commande, niveau }) => {
                const d = await robotEq.action({ action:"robot", commande, niveau });
                if (d) robotEq.charger();
              }} />
          </>
        )}
        {/* ── ARROSAGE CONNECTÉ : propositions issues du calcul d'arrosage du jour ─── */}
        {robotEq.donnees?.arrosage && (
          <CarteArrosage arrosage={robotEq.donnees.arrosage} envoi={robotEq.envoi}
            proposition={propositionsArrosage(robotEq.donnees.arrosage, {
              arros, arrosSkip, sol: profile?.sol, horsSaison: !moisCalendrier("arrosage", zone, profile).includes(month) })}
            onFin={robotEq.charger}
            onCommande={async ({ commande, zone: z, minutes }) => {
              const d = await robotEq.action({ action:"arrosage", commande, zone: z, minutes });
              if (d) robotEq.charger();
            }} />
        )}
        {robotEq.erreur && <div style={{ ...card(), color:"#ef9a9a", fontSize:12 }}>⚠️ {robotEq.erreur}</div>}

        {/* ── JOURNALISER ─────────────────────────────────────────────────── */}
        <div data-tuile="aujourdhui-journaliser" style={{ ...card(), background:"rgba(15,47,31,0.95)", border:"1px solid rgba(102,187,106,0.25)" }}>
          <div style={cardTitle}>
            <span>{t("✅ Journaliser")}</span>
            <span style={{ fontSize:11, color:"#66BB6A", background:"rgba(102,187,106,0.15)", borderRadius:20, padding:"2px 8px" }}>
              {t("🌿 {points} pts", { points: gpCharge ? gpTotal.toLocaleString(localeActive()) : "…" })}
            </span>
          </div>

          {/* ── BANDEAU PARCOURS (Semis / Regarnissage en cours) ──────────── */}
          {phaseP && (
            <div data-tuile="aujourdhui-parcours" style={{ background:"linear-gradient(135deg,rgba(76,175,80,0.2),rgba(15,47,31,0.5))", border:"1px solid rgba(102,187,106,0.4)", borderRadius:12, padding:"12px 14px", marginBottom:14, display:"flex", alignItems:"center", gap:12 }}>
              <span style={{ fontSize:22, flexShrink:0 }}>{parcours?.type === "regarnissage" ? "🌾" : "🌱"}</span>
              <div style={{ flex:1 }}>
                <div style={{ fontSize:13, fontWeight:800, color:"#F1F8F2" }}>
                  {parcours?.type === "regarnissage" ? t("Regarnissage en cours — {nom} · Jour {jour}", { nom: phaseP.nom, jour: phaseP.jour }) : t("Semis en cours — {nom} · Jour {jour}", { nom: phaseP.nom, jour: phaseP.jour })}
                </div>
                <div style={{ fontSize:11, color:"#a5d6a7", marginTop:2 }}>{t("Vos actions du jour sont adaptées à votre parcours.")}</div>
              </div>
              <button onClick={() => navigate("/parcours")}
                style={{ flexShrink:0, padding:"7px 12px", borderRadius:10, background:"rgba(76,175,80,0.25)", border:"1px solid rgba(102,187,106,0.4)", color:"#a5d6a7", fontWeight:700, fontSize:11, cursor:"pointer", fontFamily:"inherit" }}>{t("Suivre →")}</button>
            </div>
          )}

          {/* À FAIRE AUJOURD'HUI */}
          {recommended.length > 0 ? (
            <div data-tuile="aujourdhui-a-faire" style={{ marginBottom:16 }}>
              <div style={{ fontSize:10, fontWeight:800, color:"#66BB6A", letterSpacing:1, marginBottom:10, display:"flex", alignItems:"center", gap:6 }}>
                <T texte={"<0/>À FAIRE AUJOURD'HUI"} balises={[<span style={{ width:6, height:6, borderRadius:"50%", background:"#66BB6A", display:"inline-block" }} />]} /></div>
              {recommended.map(({ action, isManuel, parcoursLabel, parcoursDetail }) => {
                const isFlashing    = justLogged.includes(action.id);
                const detail        = action.detail?.(plan, arros, profile, month, zone);
                const amazonKey     = ACTION_TO_AMAZON[action.id];
                const labelDisplay  = parcoursLabel ? parcoursLabel : (isManuel ? t("Désherbage Manuel 🌿") : t(action.label));
                const detailDisplay = parcoursDetail ? parcoursDetail : (isManuel
                  ? t("Arrachez les adventices ou utilisez un outil à désherber")
                  : detail);
                return (
                  <div key={action.id} style={{ marginBottom:8 }}>
                    {/* Ligne action + bouton journaliser */}
                    <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"10px 12px", background: isManuel ? "rgba(76,175,80,0.06)" : "rgba(102,187,106,0.08)", borderRadius:10, border:`1px solid ${isManuel ? "rgba(76,175,80,0.25)" : "rgba(102,187,106,0.2)"}` }}>
                      <div style={{ flex:1, marginRight:10 }}>
                        <div style={{ fontSize:13, fontWeight:700, color:"#e8f5e9" }}>{labelDisplay}</div>
                        {detailDisplay && <div style={{ fontSize:11, color:"#81c784", marginTop:2 }}>{detailDisplay}</div>}
                      </div>
                      <button
                        onClick={() => log(action)}
                        style={{
                          background:   isFlashing ? "rgba(102,187,106,0.5)" : "rgba(102,187,106,0.2)",
                          border:       "1px solid rgba(102,187,106,0.5)",
                          borderRadius: 10, padding:"8px 14px",
                          color:"#a5d6a7", fontSize:12, fontWeight:700,
                          cursor:"pointer", minWidth:76, textAlign:"center",
                          transition:"background 0.2s", flexShrink:0,
                        }}
                      >
                        {isFlashing ? t("✓ Fait !") : t("Faire →")}
                      </button>
                    </div>
                    <LireArticle actionId={action.id} month={month} debutant={experience === "debutant"} />
                    {/* Amazon masqué pour désherbage manuel (pas de chimique) */}
                    {amazonKey && profile && !isManuel && (
                      <div style={{ marginTop:4 }}>
                        <ProductCard cle={amazonKey} tier={tier} profile={profile} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={{ textAlign:"center", padding:"14px 0", color:"#66BB6A", fontSize:13, marginBottom:12 }}>{t("✅ Tout est à jour pour aujourd'hui !")}</div>
          )}

          {/* PRÉVOIR */}
          {prevoyez.length > 0 && (
            <div data-tuile="aujourdhui-prevoir" style={{ marginBottom:10 }}>
              <div style={{ fontSize:10, fontWeight:800, color:"#a5d6a7", letterSpacing:1, marginBottom:8 }}>{t("PRÉVOIR")}</div>
              {prevoyez.map(({ action, status, daysLeft, blockedReason, tropTot }) => {
                const amazonKey  = ACTION_TO_AMAZON[action.id];
                const badgeStyle = status === "done_today"
                  ? { color:"#4ade80", bg:"rgba(74,222,128,0.15)", border:"rgba(74,222,128,0.3)" }
                  : status === "too_soon"
                  ? { color:"#fbbf24", bg:"rgba(251,191,36,0.15)", border:"rgba(251,191,36,0.3)" }
                  : { color:"#f87171", bg:"rgba(248,113,113,0.15)", border:"rgba(248,113,113,0.3)" };
                // Raison de blocage « court — explication » : le court en étiquette, l'explication en dessous
                const [raison, ...suite] = String(blockedReason || "").split(" — ");
                const explication = status === "blocked" && suite.length ? suite.join(" — ") : null;
                const badgeText =
                  status === "done_today" ? t("✓ Fait aujourd'hui") :
                  status === "too_soon"   ? (action.id === "arrosage" // décidé le jour même selon la pluie
                    ? (daysLeft === 1 ? t("Demain, selon la météo") : t("Dans {n}j, selon la météo", { n: daysLeft })) : t("Dans {n}j", { n: daysLeft })) :
                  status === "blocked"   ? `⛔ ${raison || t("Bloqué")}` :
                  t("⚠️ Excl. {n}j", { n: daysLeft });
                return (
                  <div key={action.id} style={{ display:"flex", flexDirection:"column", gap:4, padding:"9px 12px", marginBottom:5, borderRadius:9, background:"rgba(255,255,255,0.07)", border:"1px solid rgba(255,255,255,0.08)" }}>
                    {/* Ligne label + badge */}
                    <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:8 }}>
                      <div style={{ fontSize:13, fontWeight:600, color:"#c8e6c9", flexShrink:0 }}>{t(action.label)}</div>
                      <div style={{ fontSize:11, fontWeight:700, color:badgeStyle.color, background:badgeStyle.bg, border:`1px solid ${badgeStyle.border}`, borderRadius:8, padding:"3px 10px", minWidth:0, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                        {badgeText}
                      </div>
                    </div>
                    {explication && (
                      <div style={{ fontSize:11, color:"#a5d6a7", lineHeight:1.45 }}>{explication.charAt(0).toUpperCase() + explication.slice(1)}</div>
                    )}
                    {/* Herbe repartie avant la date estimée : la 1re tonte notée ouvre la saison (repriseDuPrintemps) */}
                    {tropTot && !hasRobotTondeuse(profile) && (
                      <button onClick={() => log(action)} style={{ alignSelf:"flex-start", background:"rgba(102,187,106,0.2)", border:"1px solid rgba(102,187,106,0.5)", borderRadius:9, padding:"6px 12px", color:"#a5d6a7", fontSize:12, fontWeight:700, cursor:"pointer" }}>{t("✓ J'ai déjà tondu : le noter")}</button>
                    )}
                    <LireArticle actionId={action.id} month={month} debutant={experience === "debutant"} />
                    {/* ── Bouton Amazon inline si l'action a un produit ── */}
                    {amazonKey && profile && status !== "done_today" && (
                      <ProductCard cle={amazonKey} tier={tier} profile={profile} />
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* PAS PRÉVU CE MOIS */}
          {pasPrevu.length > 0 && (
            <div data-tuile="aujourdhui-pas-prevu">
              <div style={{ fontSize:10, fontWeight:800, color:"#81c784", letterSpacing:1, marginBottom:6 }}>{t("PAS PRÉVU CE MOIS")}</div>
              <div style={{ display:"flex", flexWrap:"wrap", gap:5 }}>
                {pasPrevu.map(({ action }) => (
                  <div key={action.id} style={{ fontSize:12, color:"#81c784", background:"rgba(255,255,255,0.06)", border:"1px solid rgba(255,255,255,0.1)", borderRadius:8, padding:"4px 11px" }}>
                    {t(action.label)}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ── RECOMMANDATION DE BOB ────────────────────────────────────────── */}
        <div data-tuile="aujourdhui-recommandations" style={card()}>
          <div style={cardTitle}>
            <span>{t("🤖 Recommandation Bob")}</span>
            {isPaid && <button onClick={fetchAI} style={{background:"rgba(76,175,80,0.2)",border:"none",borderRadius:8,padding:"4px 10px",color:"#a5d6a7",fontSize:11,cursor:"pointer"}}>↻</button>}
          </div>
          {!isPaid ? (
            <div style={{textAlign:"center",padding:"16px 0"}}>
              <div style={{fontSize:28,marginBottom:8}}>🔒</div>
              <div style={{fontSize:13,color:"#81c784",marginBottom:12}}>{t("Fonctionnalité Premium uniquement")}</div>
              <button onClick={()=>navigate("/subscribe")} style={{background:"linear-gradient(135deg,#F59E0B,#D97706)",color:"#1a1a1a",fontWeight:800,border:"none",borderRadius:10,padding:"10px 24px",fontSize:14,cursor:"pointer",width:"auto"}}>{t("Passer Premium 🌿")}</button>
            </div>
          ) : !weather && !aiReco ? (
            <div style={{textAlign:"center",padding:"16px 0"}}>
              <div style={{fontSize:28,marginBottom:8}}>📍</div>
              <div style={{fontSize:13,color:"#81c784",marginBottom:12}}>{t("Activez la géolocalisation pour des recommandations adaptées à votre météo locale.")}</div>
              <GeolocButton navigate={navigate} />
              {isPaid && (
                <div style={{marginTop:8}}>
                  <button onClick={fetchAI} style={{background:"rgba(76,175,80,0.15)",border:"1px solid rgba(76,175,80,0.3)",borderRadius:10,padding:"8px 18px",color:"#a5d6a7",fontSize:12,cursor:"pointer"}}>{t("🤖 Recommandations sans météo")}</button>
                </div>
              )}
            </div>
          ) : aiLoading ? (
            <div style={{textAlign:"center",padding:"20px 0"}}>
              <div style={{fontSize:28,display:"inline-block",animation:"spin 1.2s linear infinite"}}>🌿</div>
              <div style={{fontSize:12,color:"#81c784",marginTop:8}}>{t("Analyse en cours...")}</div>
            </div>
          ) : aiReco ? (
            <div style={{fontSize:13,lineHeight:1.8,whiteSpace:"pre-wrap"}}>{aiReco}</div>
          ) : (
            <div style={{fontSize:13,color:"#81c784",textAlign:"center",padding:"12px 0"}}>{t("Appuyez sur ↻ pour obtenir vos recommandations")}</div>
          )}
        </div>

      </div>

      {/* Toast GreenPoints */}
      {toastPoints && (
        <div style={{ position:"fixed", bottom:80, left:"50%", transform:"translateX(-50%)", zIndex:9999, background:"#1a2e1a", border:`2px solid ${toastPoints.succes === false ? "#81c784" : "#43a047"}`, borderRadius:16, padding:"12px 20px", boxShadow:"0 8px 32px rgba(0,0,0,0.4)", maxWidth:340, width:"90vw" }}>
          <div style={{ display:"flex", alignItems:"center", gap:10 }}>
            <span style={{ fontSize:28 }}>{toastPoints.icone || "✅"}</span>
            <div style={{ flex:1 }}>
              {toastPoints.succes === false ? (
                <>
                  <div style={{ fontWeight:700, color:"#a5d6a7", fontSize:16 }}>✅ {toastPoints.label}</div>
                  <div style={{ color:"#81c784", fontSize:12 }}>
                    {toastPoints.raison === "plafond_atteint" ? t("Plafond atteint cette période — action enregistrée !") : t("Action journalisée avec succès")}
                  </div>
                </>
              ) : (
                <>
                  <div style={{ fontWeight:700, color:"#a5d6a7", fontSize:16 }}>{t("+{points} GreenPoints !", { points: toastPoints.points })}</div>
                  <div style={{ color:"#81c784", fontSize:12 }}>{t("Total : {total} pts · {icone} {palier}", { total: toastPoints.total?.toLocaleString(localeActive()), icone: toastPoints.palier?.icone, palier: toastPoints.palier?.label && t(toastPoints.palier.label) })}</div>
                </>
              )}
            </div>
          </div>
          {toastPoints.conseil && (
            <div style={{ marginTop:10, padding:"8px 12px", background:"rgba(76,175,80,0.15)", borderRadius:8, borderLeft:"3px solid #43a047", color:"#a5d6a7", fontSize:12, lineHeight:1.4 }}>
              {toastPoints.conseil}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
