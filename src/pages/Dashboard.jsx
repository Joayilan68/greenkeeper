import { useNavigate } from "react-router-dom";
import { useUser, UserButton } from "@clerk/clerk-react";
import { useWeather } from "../lib/useWeather";
import { garderSurAppareil, useProfile } from "../lib/useProfile";
import { useParcours, phaseParcours } from "../lib/useParcours";
import { useHistory } from "../lib/useHistory";
import { useSubscription } from "../lib/useSubscription";
import { GAZON_LABELS, MONTHLY_PLAN, MONTHS_FR, getWMO } from "../lib/lawn";
import { calcLawnScore } from "../lib/lawnScore";
import { isIOS, isStandalone, isAndroidTWA } from "../lib/platform";
import { OFFRE, enEuros, offreEnCours } from "../lib/offreSaison";
import { useActiverNotifications } from "../components/ProposerNotifications";
import ConseilSemaine from "../components/ConseilSemaine";
import AlertBanner from "../components/AlertBanner";
import OnboardingModal from "../components/OnboardingModal";
import GreenScoreModal from "../components/GreenScoreModal";
import CompteARebours from "../components/CompteARebours";
import { PaysNonCouvert } from "../components/HorsCalendrier";
import AvecPremium from "../components/AvecPremium";
import CarteNouveautes from "../components/CarteNouveautes";
import CarteTrouverUnPro from "../components/CarteTrouverUnPro";
import MaPelouse from "../components/MaPelouse";
import AccesRapport from "../components/AccesRapport";
import QuestionExperience from "../components/ExperienceJardinier";
import QuestionAvis from "../components/AvisApp";
import NoterApp from "../components/NoterApp";
import LiensContrat from "../components/LiensContrat";
import { anneeDuBilan, bilanDisponible } from "../lib/bilanSaison";
import { actionsDuJour } from "../lib/actionsDuJour";
import { paysCouvert } from "../lib/planEntretien";
import { ouvert } from "../lib/ouverture";
import { card, scroll } from "../lib/styles";
import { useState, useEffect } from "react";
import { useGreenPoints } from "../lib/useGreenPoints";
import { useStreak } from "../lib/useStreak";
import { useClassement } from "../lib/useClassement";
import { useDiagnostics } from "../lib/useDiagnostics";
import MeteoGardee from "../components/MeteoGardee";
import { dateEcrite, localeActive, nombre, T, t, tn } from "../lib/langue";

export default function Dashboard() {
  const navigate = useNavigate();
  const { user } = useUser();
  const { weather, station, locationName, alerts = [], loading, locLoading, refreshLocation, enAttente } = useWeather() || {};
  const { profile, saveProfile, synced } = useProfile();
  const { history = [] } = useHistory();
  const { isPaid = false, isAdmin = false, isTrial = false, isLoading: subLoading = true } = useSubscription() || {};
  const [showIssues, setShowIssues]   = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showScoreInfo, setShowScoreInfo] = useState(false);

  const { activer: activerNotifications, isSupported, showPushBanner, error: pushError, loading: pushLoading } = useActiverNotifications();

  // ── Série et GreenPoints (résumé ; détail et classement dans Mon gazon → Mes progrès) ──────────────
  const { total: gpTotal, palier, charge: gpCharge, historique: gpHistorique, gagnerPoints } = useGreenPoints();
  const { actuel: streak, enDanger, enregistrerConnexion } = useStreak();
  // Connexion du jour (série et GreenPoints) : comptée dès l'accueil, une fois par jour au plus, comme dans Aujourd'hui
  useEffect(() => {
    enregistrerConnexion();
    gagnerPoints("connexion_quotidienne");
  }, []); // eslint-disable-line

  // ── Diagnostics photo (source de vérité : Supabase) ────────────────────────
  // Garantit que le score santé est identique entre PC et mobile.
  const { diagnostics } = useDiagnostics();

  // Classement mensuel : jour de connexion et score du mois enregistrés dès l'accueil (affichés dans Mon gazon)
  useClassement(gpHistorique, profile, isPaid, diagnostics);

  useEffect(() => {
    if (!synced) return;
    // ✅ Source de vérité : profile.onboarding_done (Supabase, multi-device)
    // Migration douce : si profile.onboarding_done est undefined mais localStorage
    // ou profile existe, on backfill dans profile une fois.
    const done = profile?.onboarding_done === true;
    const legacyDone = localStorage.getItem("mg360_onboarding_done") || localStorage.getItem("gk_onboarding_done");

    if (!done && !profile) {
      setTimeout(() => setShowOnboarding(true), 800);
    } else if (profile && !done && legacyDone) {
      // Migration : profile existe + ancien localStorage flag → on backfill
      saveProfile({ ...profile, onboarding_done: true });
      localStorage.removeItem("mg360_onboarding_done");
      localStorage.removeItem("gk_onboarding_done");
    } else if (profile && !done && !legacyDone && profile.pelouse) {
      // Profil rempli (avec pelouse) mais flag absent → on considère done
      saveProfile({ ...profile, onboarding_done: true });
    }
  }, [profile, synced]);

  const gazonDisplay = profile?.pelouse ? t(GAZON_LABELS[profile.pelouse] || profile.pelouse) : null;

  const today = new Date();
  const month = today.getMonth() + 1;
  const plan  = MONTHLY_PLAN[month];

  const { score, potential, label, color, issues, strengths, diagScore, diagEmoji, diagAge, diagInfluence, hasDiag, repos }
    = calcLawnScore({ weather, profile, history, month, diagnostics });

  // Résumé d'Aujourd'hui : mêmes actions que l'onglet Aujourd'hui (src/lib/actionsDuJour.js)
  const { parcours } = useParcours();
  const { recommended, prevoyez } = actionsDuJour({ profile, weather, history, diagnostics, parcours, phaseP: phaseParcours(parcours), month });
  const prochaine = prevoyez.find(a => a.status === "too_soon");

  // Pays que nos calendriers ne couvrent pas : ni date, ni action, ni score, ni offre Premium (faite de dates et de conseils)
  const couvert = paysCouvert(profile);
  const offre = couvert && offreEnCours();

  // iPhone dans Safari : sans installation, pas de notifications possibles → guide d'installation
  const [showIosInstall, setShowIosInstall] = useState(() => {
    try { return isIOS() && !isStandalone() && !localStorage.getItem("mg360_ios_install_hidden"); }
    catch { return false; }
  });
  const hideIosInstall = () => {
    setShowIosInstall(false);
    try { localStorage.setItem("mg360_ios_install_hidden", "1"); } catch { /* navigation privée */ }
  };

  return (
    <div>
      {showOnboarding && <OnboardingModal onTermine={(profil) => { garderSurAppareil(profil); navigate("/register"); }} />}

      {/* ── HEADER ────────────────────────────────────────────────────────── */}
      <div style={{ padding:"52px 20px 16px" }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:8 }}>
          <div style={{ display:"flex", alignItems:"center", gap:10 }}>
            <UserButton appearance={{ variables: { colorPrimary:"#43a047" } }} />
            <div>
              <div style={{ fontSize:20, fontWeight:800, color:"#F1F8F2", lineHeight:1.1 }}><T texte={"Bonjour <0>{firstName}</0> 👋"} vars={{ firstName: user?.firstName || "" }} balises={[<span style={{ color:"#66BB6A" }} />]} /></div>
              <div style={{ fontSize:11, color:"#81c784", marginTop:2 }}>
                {dateEcrite(today, { weekday:"long", day:"numeric", month:"long" })}
              </div>
            </div>
          </div>
          <div style={{ display:"flex", alignItems:"center", gap:8 }}>
            {isAdmin && (
              <button onClick={() => navigate("/pilotage")} style={{ background:"rgba(249,168,37,0.2)", border:"1px solid rgba(249,168,37,0.3)", borderRadius:10, padding:"8px 10px", color:"#f9a825", fontSize:14, cursor:"pointer" }}>📊</button>
            )}
            <button onClick={() => navigate("/parametres")} style={{ background:"rgba(255,255,255,0.08)", border:"1px solid rgba(255,255,255,0.12)", borderRadius:10, padding:"8px 10px", color:"#A5D6A7", fontSize:14, cursor:"pointer" }}>⚙️</button>
          </div>
        </div>
        {/* ✅ Branding Mongazon360® — visible discret sous le bonjour */}
        <div style={{ fontSize:11, color:"#81c784", fontStyle:"italic", opacity:0.8 }}><T texte={"🌿 Prêt à prendre soin de ton gazon avec Mongazon360<0>®</0> aujourd'hui ?"} balises={[<sup style={{ fontSize:7 }} />]} /></div>
        {isAdmin && <div style={{ fontSize:11, color:"#f9a825", marginTop:4, textAlign:"center" }}>{t("👑 Mode Admin")}</div>}
      </div>

      <div style={scroll}>

        {/* ── NOUVEAUTÉS DE LA DERNIÈRE MISE EN PROD, « TROUVER UN PRO » ── */}
        <CarteNouveautes />
        <CarteTrouverUnPro profile={profile} />

        {/* ── NOTIF PUSH ────────────────────────────────────────────────────── */}
        {isSupported && showPushBanner && (
          <div data-tuile="accueil-notifications" style={{ background:"linear-gradient(135deg,rgba(27,94,32,0.6),rgba(13,43,26,0.8))", border:"1px solid rgba(102,187,106,0.35)", borderRadius:14, padding:"14px 16px", marginBottom:4, display:"flex", alignItems:"center", gap:12 }}>
            <span style={{ fontSize:24, flexShrink:0 }}>🔔</span>
            <div style={{ flex:1 }}>
              <div style={{ fontSize:13, fontWeight:800, color:"#F1F8F2", marginBottom:3 }}>{t("Activez les alertes")}</div>
              <div style={{ fontSize:12, color:"#81c784", lineHeight:1.5 }}>{t("Recevez les conseils de Bob même app fermée.")}</div>
              {pushError && <div style={{ fontSize:11, color:"#ffcc80", lineHeight:1.5, marginTop:6 }}>⚠️ {pushError}</div>}
            </div>
            <div
              role="button"
              onClick={() => { if (!pushLoading) activerNotifications(); }}
              style={{ flexShrink:0, padding:"8px 14px", borderRadius:10, background:"linear-gradient(135deg,#43a047,#2e7d32)", color:"#fff", fontWeight:800, fontSize:12, cursor:"pointer", userSelect:"none", WebkitTapHighlightColor:"transparent" }}
            >
              {pushLoading ? "…" : t("Activer")}
            </div>
          </div>
        )}

        {/* ── OFFRE SAISONNIÈRE (comptes gratuits ou en essai, hors app Android : pas d'achat dans le TWA) ── */}
        {offre && !subLoading && (!isPaid || isTrial) && !isAndroidTWA() && (
          <div data-tuile="accueil-offre-saisonniere" role="button" onClick={() => navigate("/subscribe")} style={{ background:"linear-gradient(135deg,rgba(249,168,37,0.25),rgba(13,43,26,0.8))", border:"1px solid rgba(249,168,37,0.45)", borderRadius:14, padding:"14px 16px", marginBottom:4, display:"flex", alignItems:"center", gap:12, cursor:"pointer" }}>
            <span style={{ fontSize:24, flexShrink:0 }}>{offre.nom === "hiver" ? "❄️" : "☀️"}</span>
            <div style={{ flex:1 }}>
              <div style={{ fontSize:13, fontWeight:800, color:"#ffe082", marginBottom:3 }}>{offre.nom === "hiver" ? t("Offre d'hiver : Premium 1 an à {prix}", { prix: enEuros(OFFRE.prixOffre) }) : t("Offre d'été : Premium 1 an à {prix}", { prix: enEuros(OFFRE.prixOffre) })}</div>
              <div style={{ fontSize:12, color:"#81c784", lineHeight:1.5 }}>{t("Au lieu de {prix} — jusqu'au {fin}. Prépare ta saison avec Bob.", { prix: enEuros(OFFRE.prixAnnuel), fin: offre.finLabel })}</div>
            </div>
            <span style={{ color:"#ffe082", fontSize:18, flexShrink:0 }}>›</span>
          </div>
        )}

        {/* ── IPHONE : installer l'app (condition des notifications sur iOS) ── */}
        {showIosInstall && (
          <div data-tuile="accueil-installer-iphone" style={{ background:"linear-gradient(135deg,rgba(27,94,32,0.6),rgba(13,43,26,0.8))", border:"1px solid rgba(102,187,106,0.35)", borderRadius:14, padding:"14px 16px", marginBottom:4, display:"flex", alignItems:"flex-start", gap:12 }}>
            <span style={{ fontSize:24, flexShrink:0 }}>📲</span>
            <div style={{ flex:1 }}>
              <div style={{ fontSize:13, fontWeight:800, color:"#F1F8F2", marginBottom:3 }}>{t("Installe Mongazon360 sur ton iPhone")}</div>
              <div style={{ fontSize:12, color:"#81c784", lineHeight:1.5 }}><T texte={"Touche <0>Partager ⬆️</0> puis <1>« Sur l'écran d'accueil »</1>. Ouvre ensuite l'app depuis son icône : tu pourras recevoir les conseils de Bob en notification."} balises={[<b />, <b />]} /></div>
            </div>
            <button onClick={hideIosInstall} aria-label={t("Masquer")} style={{ background:"none", border:"none", color:"#81c784", fontSize:16, cursor:"pointer", padding:0, flexShrink:0 }}>✕</button>
          </div>
        )}

        {/* ── BANNIÈRE VILLE NON VÉRIFIÉE ────────────────────────────────── */}
        {profile?.cityNotFound && (
          <div data-tuile="accueil-ville-introuvable" style={{ background:"rgba(230,81,0,0.15)", border:"1px solid rgba(239,108,0,0.4)", borderRadius:14, padding:"12px 14px", marginBottom:4, display:"flex", alignItems:"center", gap:10 }}>
            <span style={{ fontSize:22 }}>📍</span>
            <div style={{ flex:1 }}>
              <div style={{ fontSize:13, fontWeight:700, color:"#f9a825", marginBottom:2 }}>{t("Ville introuvable — météo désactivée")}</div>
              <div style={{ fontSize:12, color:"#81c784", lineHeight:1.5 }}>{t("« {ville} » n'a pas été trouvée. Choisis ta commune dans la liste.", { ville: profile.ville })}</div>
            </div>
            <button onClick={() => navigate("/parametres#commune")} style={{ background:"rgba(239,108,0,0.3)", border:"1px solid rgba(239,108,0,0.5)", borderRadius:10, padding:"6px 12px", color:"#f9a825", fontSize:11, fontWeight:700, cursor:"pointer", whiteSpace:"nowrap" }}>{t("Corriger →")}</button>
          </div>
        )}

        {/* ── SA PELOUSE : photo du dernier diagnostic, prénom et score ──────── */}
        <MaPelouse prenom={user?.firstName} score={couvert ? score : null} label={label} color={color} diagnostics={diagnostics} isPaid={isPaid}
          details={[gazonDisplay, Number(profile?.surface) > 0 && `${profile.surface} m²`, profile?.ville].filter(Boolean).join(" · ")} />

        {/* ── SON EXPÉRIENCE AU JARDIN : question posée une fois (Bob, Aujourd'hui et notifications s'y adaptent) ── */}
        {synced && <QuestionExperience profile={profile} saveProfile={saveProfile} />}

        {/* ── SON AVIS SUR L'APP : après 14 jours, une fois (« Plus tard » : 30 jours après, 3 fois au plus) ── */}
        {synced && <QuestionAvis profile={profile} saveProfile={saveProfile} creeLe={user?.createdAt} />}

        {/* ── NOTER L'APP SUR GOOGLE PLAY : app du Google Play, après un vrai usage, jamais juste après la question ci-dessus ── */}
        {synced && ouvert("noterApp") && <NoterApp profile={profile} creeLe={user?.createdAt} actions={history.length} />}

        {!couvert && <PaysNonCouvert lieu={profile} />}

        {/* ── PARCOURS (Semis / Regarnissage en cours) ──────────────────── */}
        {couvert && <CarteParcours parcours={parcours} />}

        {/* ── COMPTE À REBOURS DU PRINTEMPS (1er novembre → 1re tonte) ──────── */}
        {couvert && <CompteARebours profile={profile} weather={weather} history={history} enAttente={enAttente} isPaid={isPaid} />}

        {/* ── LIGNE 1 : SCORE + MÉTÉO ────────────────────────────────────── */}
        <div style={{ display:"grid", gridTemplateColumns: couvert ? "1fr 1fr" : "1fr", gap:8, marginBottom:4, alignItems:"stretch" }}>

          {/* Score */}
          {couvert && <div data-tuile="accueil-score" style={{ ...card(), background:"linear-gradient(135deg,rgba(27,94,32,0.4),rgba(13,43,26,0.6))", border:`1px solid ${color}44`, padding:14, display:"flex", flexDirection:"column" }}>
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:8 }}>
              <div style={{ fontSize:10, color:"#66BB6A", fontWeight:700, letterSpacing:1, textTransform:"uppercase" }}>{t("🌿 Score Santé")}</div>
              <button
                onClick={() => setShowScoreInfo(true)}
                style={{ background:"rgba(255,255,255,0.08)", border:"1px solid rgba(165,214,167,0.2)", borderRadius:"50%", width:22, height:22, color:"#a5d6a7", fontSize:11, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", padding:0 }}
                title={t("Comment fonctionne le GreenScore ?")}
              >
                ℹ️
              </button>
            </div>
            <div style={{ textAlign:"center" }}>
              <svg width="110" height="65" viewBox="0 0 140 80">
                <path d="M 10 75 A 60 60 0 0 1 130 75" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="10" strokeLinecap="round"/>
                <path d="M 10 75 A 60 60 0 0 1 130 75" fill="none" stroke={color} strokeWidth="10" strokeLinecap="round" strokeDasharray={`${(score/100)*188} 188`}/>
                <text x="70" y="68" textAnchor="middle" fill="white" fontSize="28" fontWeight="bold" fontFamily="Arial">{score}</text>
                <text x="70" y="78" textAnchor="middle" fill={color} fontSize="10" fontFamily="Arial">/100</text>
              </svg>
              <div style={{ fontSize:13, fontWeight:800, color, marginTop:2 }}>{label}</div>
              {repos && <div style={{ fontSize:10, color:"#90caf9", marginTop:3 }}>{t("❄️ Repos d'hiver : score figé au {repos}", { repos })}</div>}
              {isPaid && <div style={{ fontSize:10, color:"#81c784", marginTop:3 }}><T texte={"Potentiel : <0>{potential}/100</0>"} vars={{ potential }} balises={[<span style={{ color:"#f9a825", fontWeight:700 }} />]} /></div>}
            </div>

            {isPaid && hasDiag && diagScore !== null && (
              <div style={{ background:"rgba(33,150,243,0.12)", border:"1px solid rgba(66,165,245,0.3)", borderRadius:8, padding:"6px 8px", marginTop:8, display:"flex", alignItems:"center", gap:6 }}>
                <span style={{ fontSize:16 }}>{diagEmoji}</span>
                <div>
                  <div style={{ fontSize:10, fontWeight:700, color:"#90caf9" }}>{t("📸 Diag pris en compte")}</div>
                  <div style={{ fontSize:9, color:"#81c784" }}><T texte={"Valide encore {diagAge}j · <0>{diagInfluence}{diagInfluence2} pts</0>"} vars={{ diagAge: 7-diagAge, diagInfluence: diagInfluence >= 0 ? "+" : "", diagInfluence2: diagInfluence }} balises={[<span style={{ color: diagInfluence >= 0 ? "#a5d6a7" : "#ef9a9a" }} />]} /></div>
                </div>
              </div>
            )}

            {isPaid && !hasDiag && (
              <div onClick={() => navigate("/diagnostic")} style={{ background:"rgba(33,150,243,0.08)", border:"1px dashed rgba(66,165,245,0.3)", borderRadius:8, padding:"6px 8px", marginTop:8, cursor:"pointer", textAlign:"center" }}>
                <div style={{ fontSize:10, color:"#90caf9" }}>{t("📸 Diagnostic photo")}</div>
                <div style={{ fontSize:9, color:"#81c784" }}>{t("Influence jusqu'à 30% du score")}</div>
              </div>
            )}

            {isPaid && issues.length > 0 && (
              <div style={{ marginTop:8 }}>
                <button onClick={() => setShowIssues(!showIssues)} style={{ background:"none", border:"none", color:"#f9a825", cursor:"pointer", fontSize:11, fontWeight:700, padding:0 }}>{tn("⚠️ {n} problème {showIssues}", "⚠️ {n} problèmes {showIssues}", issues.length, { showIssues: showIssues?"▲":"▼" })}
                </button>
                {showIssues && issues.map((issue,i) => (
                  <div key={i} style={{ display:"flex", justifyContent:"space-between", padding:"4px 6px", background:"rgba(239,108,0,0.1)", borderRadius:6, marginTop:3, fontSize:10 }}>
                    <span>{issue.icon} {issue.label}</span>
                    <span style={{ color:"#ef9a9a" }}>{t("{impact} pts", { impact: issue.impact })}</span>
                  </div>
                ))}
              </div>
            )}

            {!isPaid && (
              <div style={{ textAlign:"center", marginTop:8 }}>
                <div style={{ fontSize:10, color:"#81c784", marginBottom:6 }}>{t("🔒 +{potential} pts possibles", { potential: potential-score })}</div>
                <button onClick={() => navigate("/subscribe")} style={{ background:"linear-gradient(135deg,#F59E0B,#D97706)", color:"#1a1a1a", fontWeight:800, border:"none", borderRadius:8, cursor:"pointer", padding:"6px 14px", fontSize:11 }}>⭐ Premium</button>
              </div>
            )}
          </div>}

          {/* Météo */}
          {isPaid ? (
            <div data-tuile="accueil-meteo" style={{ ...card(), background:"linear-gradient(135deg,rgba(46,125,50,0.3),rgba(27,94,32,0.2))", border:"1px solid rgba(165,214,167,0.2)", padding:12, display:"flex", flexDirection:"column" }}>
              <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:8 }}>
                <div>
                  <div style={{ fontSize:10, color:"#81c784", fontWeight:700 }}>📍 {locationName || t("Localisation")}</div>
                  <div style={{ fontSize:10, color:"#81c784", opacity:0.7 }}>{station ? t("📡 Mesures de ta station") : couvert && `${t(MONTHS_FR[month])} — ${t(plan.label)}`}</div>
                </div>
                <button onClick={refreshLocation} style={{ background:"rgba(255,255,255,0.1)", border:"1px solid rgba(255,255,255,0.2)", borderRadius:8, padding:"4px 8px", color:"#e8f5e9", fontSize:11, cursor:"pointer" }}>
                  {locLoading ? "⌛" : "🔄"}
                </button>
              </div>
              {weather ? (
                <div style={{ display:"flex", flexDirection:"column", gap:6, flex:1 }}>
                  {[
                    typeof station?.temp === "number"
                      ? { icon:"🌡️", val:`${Math.round(station.temp)}°C`, label:t("Au jardin, maintenant") }
                      : { icon:getWMO(weather.code).icon, val:`${Math.round(weather.temp_max)}°C`, label:t(getWMO(weather.code).label) },
                    { icon:"💨", val:`${weather.wind}km/h`, label:t("Vent") },
                    { icon:"💧", val:`${nombre(weather.precip)}mm`, label:t("Pluie") },
                  ].map(({ icon, val, label }) => (
                    <div key={label} style={{ display:"flex", alignItems:"center", gap:8, background:"rgba(255,255,255,0.06)", borderRadius:10, padding:"8px 10px", flex:1 }}>
                      <span style={{ fontSize:20 }}>{icon}</span>
                      <div>
                        <div style={{ fontSize:15, fontWeight:800, lineHeight:1 }}>{val}</div>
                        <div style={{ fontSize:9, color:"#81c784" }}>{label}</div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ flex:1, display:"flex", alignItems:"center", justifyContent:"center", color:"#81c784", fontSize:12 }}>
                  {loading || locLoading ? t("🌿 Détection...") : t("🔄 Actualiser")}
                </div>
              )}
            </div>
          ) : (
            // Gratuit : le temps du jour ; vent, pluie et alertes détaillées en Premium
            <div data-tuile="accueil-meteo" style={{ ...card(), display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", padding:12, textAlign:"center" }}>
              <div style={{ fontSize:10, color:"#81c784", fontWeight:700, marginBottom:4 }}>📍 {locationName || t("Aujourd'hui")}</div>
              {weather ? (
                <>
                  <div style={{ fontSize:34 }}>{getWMO(weather.code).icon}</div>
                  <div style={{ fontSize:22, fontWeight:800, lineHeight:1.1 }}>{Math.round(weather.temp_max)}°C</div>
                  <div style={{ fontSize:11, color:"#81c784", marginBottom:8 }}>{t(getWMO(weather.code).label)}</div>
                </>
              ) : (
                <div style={{ fontSize:12, color:"#81c784", margin:"10px 0" }}>{loading || locLoading ? t("🌿 Détection...") : t("Météo indisponible")}</div>
              )}
              <div style={{ fontSize:10, color:"#81c784", marginBottom:6 }}>{t("🔒 Vent, pluie, alertes")}</div>
              <button onClick={() => navigate("/subscribe")} style={{ background:"linear-gradient(135deg,#F59E0B,#D97706)", color:"#1a1a1a", fontWeight:800, border:"none", borderRadius:8, cursor:"pointer", padding:"6px 14px", fontSize:11 }}>Premium</button>
            </div>
          )}
        </div>

        <MeteoGardee />

        {/* ── ALERTES MÉTÉO ─────────────────────────────────────────────────── */}
        {isPaid && alerts.map((a, i) => <AlertBanner key={i} alert={a} />)}

        {/* ── AUJOURD'HUI (résumé ; détail, validation et produits dans l'onglet Aujourd'hui) ───── */}
        {couvert && <div data-tuile="accueil-aujourdhui" role="button" onClick={() => navigate("/today")} style={{ ...card(), padding:14, cursor:"pointer" }}>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10 }}>
            <span style={{ fontWeight:700, color:"#66BB6A", fontSize:14 }}>{t("📅 Aujourd'hui")}</span>
            <span style={{ fontSize:11, color:"#81c784" }}>
              {recommended.length ? tn("{n} action à faire", "{n} actions à faire", recommended.length) : t("Tout est à jour")}
            </span>
          </div>
          {recommended.slice(0, 3).map(({ action, isManuel, parcoursLabel }) => (
            <div key={action.id} style={{ padding:"9px 12px", marginBottom:6, background:"rgba(102,187,106,0.08)", border:"1px solid rgba(102,187,106,0.2)", borderRadius:10, fontSize:13, fontWeight:700, color:"#e8f5e9" }}>
              {parcoursLabel || (isManuel ? t("Désherbage Manuel 🌿") : t(action.label))}
            </div>
          ))}
          {recommended.length === 0 && (
            <div style={{ fontSize:13, color:"#a5d6a7", lineHeight:1.5, marginBottom:6 }}>
              {prochaine ? t("✅ Rien à faire aujourd'hui · prochaine action : {action}, dans {jours} j.", { action: t(prochaine.action.label), jours: prochaine.daysLeft }) : t("✅ Rien à faire aujourd'hui.")}
            </div>
          )}
          <div style={{ fontSize:12, fontWeight:700, color:"#a5d6a7", textAlign:"right" }}>
            {recommended.length > 3 ? t("Voir les {n} actions →", { n: recommended.length }) : recommended.length ? t("Faire et valider →") : t("Voir ma journée →")}
          </div>
        </div>}

        {/* ── SÉRIE ET GREENPOINTS (résumé ; classement et badges dans Mon gazon) ──────────────── */}
        {couvert && <div data-tuile="accueil-progres" role="button" onClick={() => navigate("/my-lawn#progres")} style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8, marginBottom:12, cursor:"pointer" }}>
          <div style={{ ...card(), marginBottom:0, padding:"10px 12px", display:"flex", alignItems:"center", gap:10 }}>
            <span style={{ fontSize:22 }}>{enDanger ? "⚠️" : "🔥"}</span>
            <div>
              <div style={{ fontSize:15, fontWeight:800, color: enDanger ? "#ef9a9a" : "#a5d6a7" }}>{tn("{n} jour", "{n} jours", streak)}</div>
              <div style={{ fontSize:10, color:"#81c784" }}>{enDanger ? t("Série en danger") : t("Série")}</div>
            </div>
          </div>
          <div style={{ ...card(), marginBottom:0, padding:"10px 12px", display:"flex", alignItems:"center", gap:10 }}>
            <span style={{ fontSize:22 }}>{gpCharge ? palier.icone : "🌿"}</span>
            <div>
              <div style={{ fontSize:15, fontWeight:800, color:"#a5d6a7" }}>{t("{points} pts", { points: gpCharge ? gpTotal.toLocaleString(localeActive()) : "…" })}</div>
              <div style={{ fontSize:10, color:"#81c784" }}>{gpCharge ? t("GreenPoints · {palier}", { palier: t(palier.label) }) : t("GreenPoints")}</div>
            </div>
          </div>
        </div>}

        {/* ── RAPPORT DU MOIS de Bob (Premium), les premiers jours du mois ─────────────────── */}
        {couvert && <AccesRapport accueil />}

        {/* ── BILAN DE SAISON (du 15 novembre à fin février ; toute l'année dans Mon gazon) ──────── */}
        {couvert && bilanDisponible() && (
          <div data-tuile="accueil-bilan" role="button" onClick={() => navigate("/bilan")} style={{ ...card(), padding:"12px 14px", display:"flex", alignItems:"center", justifyContent:"space-between", gap:8, cursor:"pointer", background:"linear-gradient(135deg,rgba(249,168,37,0.22),rgba(13,43,26,0.4))", border:"1px solid rgba(249,168,37,0.45)" }}>
            <span style={{ fontSize:13, fontWeight:700, color:"#f9a825" }}>{t("🏆 Ton bilan de saison {anneeDuBilan} est prêt", { anneeDuBilan: anneeDuBilan() })}</span>
            <span style={{ color:"#f9a825" }}>›</span>
          </div>
        )}

        {/* ── PREMIUM : équipements et plan annuel (comptes Premium) ou ce que Premium ajoute (gratuits, hors app Android) ── */}
        {isPaid ? (
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8, marginBottom:12 }}>
            {[
              { tuile:"accueil-equipements", route:"/equipements", icone:"🔌", titre:t("Mes équipements"), detail:t("Station, robot, arrosage") },
              couvert && { tuile:"accueil-plan-annuel", route:"/plan-annuel", icone:"📅", titre:t("Mon plan annuel"), detail:t("Les 12 mois, en PDF") },
            ].filter(Boolean).map(r => (
              <div key={r.tuile} data-tuile={r.tuile} role="button" onClick={() => navigate(r.route)} style={{ ...card(), marginBottom:0, padding:12, cursor:"pointer" }}>
                <div style={{ fontSize:22 }}>{r.icone}</div>
                <div style={{ fontSize:13, fontWeight:800, color:"#F1F8F2", marginTop:4 }}>{r.titre}</div>
                <div style={{ fontSize:11, color:"#81c784", lineHeight:1.4 }}>{r.detail}</div>
              </div>
            ))}
          </div>
        ) : couvert && !subLoading && !isAndroidTWA() && <AvecPremium tuile="accueil-avec-premium" />}

        {/* ── LE CONSEIL DE LA SEMAINE et tous les conseils, lus dans l'app (/lire) ─── */}
        <ConseilSemaine />

        {/* ── LIENS LÉGAUX ──────────────────────────────────────────────────── */}
        <div style={{ display:"flex", justifyContent:"center", flexWrap:"wrap", gap:12, padding:"8px 0" }}>
          {[
            { label:t("Mentions légales"), route:"/mentions-legales" },
            { label:t("Confidentialité"),  route:"/confidentialite" },
            { label:t("CGU"),              route:"/cgu" },
            { label:t("CGV"),              route:"/cgv" },
          ].map(({ label, route }) => (
            <span key={route} onClick={() => navigate(route)} style={{ fontSize:12, color:"#81c784", cursor:"pointer", textDecoration:"underline" }}>{label}</span>
          ))}
        </div>
        <LiensContrat />

        {/* ✅ Signature finale avec ® + slogan + mention marque (enregistrée EUIPO le 22/09/2026) */}
        <div style={{ textAlign:"center", padding:"8px 0 24px" }}>
          <div style={{ fontSize:10, color:"#2d4a35", fontStyle:"italic" }}><T texte={"🌿 Mongazon360<0>®</0> — Tant qu'il y a gazon, il y a match"} balises={[<sup style={{ fontSize:7 }} />]} /></div>
          <div style={{ fontSize:9, color:"#1f3326", marginTop:2 }}>{t("Marque déposée et enregistrée à l'EUIPO")}</div>
        </div>

      </div>

      {/* ── Modal GreenScore (mention 6 avocat) ──────────────────────────── */}
      {showScoreInfo && <GreenScoreModal onClose={() => setShowScoreInfo(false)} />}
    </div>
  );
}


// ── Carte Parcours : affiche l'état du parcours en cours sur l'accueil ──────────
function CarteParcours({ parcours }) {
  const navigate = useNavigate();
  if (!parcours) return null;

  const regarnissage = parcours.type === "regarnissage";

  if (parcours.statut === "en_attente_fenetre") {
    return (
      <div data-tuile="accueil-parcours" style={{ background:"linear-gradient(135deg,rgba(255,193,7,0.15),rgba(13,43,26,0.6))", border:"1px solid rgba(255,193,7,0.35)", borderRadius:14, padding:"14px 16px", marginBottom:4, display:"flex", alignItems:"center", gap:12 }}>
        <span style={{ fontSize:24, flexShrink:0 }}>⏳</span>
        <div style={{ flex:1 }}>
          <div style={{ fontSize:13, fontWeight:800, color:"#F1F8F2", marginBottom:3 }}>{regarnissage ? t("Projet de regarnissage enregistré") : t("Projet de semis enregistré")}</div>
          <div style={{ fontSize:12, color:"#ffe082", lineHeight:1.5 }}>{t("On surveille la météo de votre zone. Vous serez prévenu dès l'ouverture de la fenêtre.")}</div>
        </div>
        <div role="button" onClick={() => navigate("/parcours")}
          style={{ flexShrink:0, padding:"8px 14px", borderRadius:10, background:"rgba(255,193,7,0.25)", border:"1px solid rgba(255,193,7,0.4)", color:"#ffe082", fontWeight:800, fontSize:12, cursor:"pointer" }}>{t("Voir")}</div>
      </div>
    );
  }

  if (parcours.statut === "actif") {
    return (
      <div data-tuile="accueil-parcours" style={{ background:"linear-gradient(135deg,rgba(76,175,80,0.25),rgba(13,43,26,0.6))", border:"1px solid rgba(102,187,106,0.4)", borderRadius:14, padding:"14px 16px", marginBottom:4, display:"flex", alignItems:"center", gap:12 }}>
        <span style={{ fontSize:24, flexShrink:0 }}>🌱</span>
        <div style={{ flex:1 }}>
          <div style={{ fontSize:13, fontWeight:800, color:"#F1F8F2", marginBottom:3 }}>{regarnissage ? t("Parcours de regarnissage en cours") : t("Parcours de semis en cours")}</div>
          <div style={{ fontSize:12, color:"#a5d6a7", lineHeight:1.5 }}>{t("Suivez votre programme jour par jour.")}</div>
        </div>
        <div role="button" onClick={() => navigate("/parcours")}
          style={{ flexShrink:0, padding:"8px 14px", borderRadius:10, background:"linear-gradient(135deg,#43a047,#2e7d32)", color:"#fff", fontWeight:800, fontSize:12, cursor:"pointer" }}>{t("Suivre")}</div>
      </div>
    );
  }

  return null;
}
