import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useUser, useClerk, useAuth } from "@clerk/clerk-react";
import { useSubscription } from "../lib/useSubscription";
import { useHistory } from "../lib/useHistory";
import { useProfile } from "../lib/useProfile";
import { useWeather } from "../lib/useWeather";
import { usePushNotifications } from "../lib/usePushNotifications";
import { useConsents } from "../lib/useConsents";
import { card, cardTitle, btn, scroll } from "../lib/styles";
import { ChoixExperience } from "../components/ExperienceJardinier";
import ChoixLangue from "../components/ChoixLangue";
import { CommuneDuJardin } from "../components/ChoixCommune";
import ChoixCookieBoutique from "../components/ChoixCookieBoutique";
import RenoncerContrat from "../components/RenoncerContrat";
import { ouvert } from "../lib/ouverture";
import { dateEcrite, langueActive, LANGUES_OUVERTES, localeActive, T, t, tMessage, tn } from "../lib/langue";
import PREFS from "../lib/preferencesNotifs.json";
import { enFrance } from "../lib/planEntretien";
import { heureDeParis } from "../lib/heureJardin";

// Interrupteur des réglages (même dessin que les consentements)
function Interrupteur({ on }) {
  return (
    <div style={{ width:44, height:24, borderRadius:12, flexShrink:0, marginLeft:8, position:"relative", transition:"background 0.2s",
      background: on ? "#43a047" : "rgba(255,255,255,0.1)" }}>
      <div style={{ position:"absolute", top:3, left: on ? 22 : 3, width:18, height:18, borderRadius:"50%", background:"#fff", transition:"left 0.2s" }} />
    </div>
  );
}
const sousTitre = { fontSize:12, fontWeight:700, color:"#a5d6a7", margin:"14px 0 6px" };
const choix = (actif) => ({ padding:"9px 12px", borderRadius:10, cursor:"pointer", marginBottom:6,
  background: actif ? "rgba(102,187,106,0.18)" : "rgba(255,255,255,0.04)", border:`1px solid ${actif ? "rgba(102,187,106,0.6)" : "rgba(255,255,255,0.1)"}` });

// Données gardées sur cet appareil (« Supprimer mes données locales », suppression du compte)
const CLES_LOCALES = [
  "gk_location", "gk_location_name", "gk_profile", "mg360_profile_v1",
  "gk_history", "gk_history_v1", "CONSENTS_KEY", "gk_consents", "gk_push_sub",
  "gk_diagnostics", "gk_admin_code", "mg360_guest_validated",
  "mg360_guest_code", "mg360_approved", "mg360_onboarding_done", "mg360_profile_owner",
  "mg360_waitlist", "mg360_ai_reco_today", "mg360_debit_mmh",
  "mg360_amazon_clicks", "mg360_budget_spent", "mg360_greenpoints",
  "mg360_notif_banner_seen", "gk_streak", "mg360_access_cache", "mg360_cookie_consent", "mg360_cookie_awin",
];
const effacerCetAppareil = () => CLES_LOCALES.forEach(k => localStorage.removeItem(k));

export default function Settings() {
  const navigate = useNavigate();
  const { user } = useUser();
  const { signOut } = useClerk();
  const { getToken } = useAuth();
  const { isPaid, isAdmin, refresh } = useSubscription();
  // Abonné, même en retard de paiement (carte à mettre à jour) ; ni essai, ni Premium offert
  const { isSubscribed: actif, subscriptionStatus: statut } = user?.publicMetadata || {};
  const abonne = !isAdmin && (actif === true || (!!statut && statut !== "canceled"));
  const { history } = useHistory();
  const { profile, saveProfile } = useProfile();
  // Préférences des notifications (src/lib/preferencesNotifs.json) : champ « notifs » du profil, lu par la tâche du matin
  const notifs = profile?.notifs || {};
  const sans = Array.isArray(notifs.sans) ? notifs.sans : [];
  const rythme = notifs.rythme || PREFS.rythmeDefaut;
  const heure = notifs.heure || PREFS.heureDefaut;
  const majNotifs = (patch) => saveProfile({ ...profile, notifs: { ...notifs, ...patch } });
  const { locationName } = useWeather() || {};
  const { permission, subscribe: subscribePush, error: pushError } = usePushNotifications(user?.id);
  const { consents, updateConsent, updateConsents } = useConsents();

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showAccountDeleteConfirm, setShowAccountDeleteConfirm] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [accountDeleted, setAccountDeleted] = useState(false);
  const [geoStatus, setGeoStatus]   = useState("unknown");
  const [exportLoading, setExportLoading] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [accountDeleteLoading, setAccountDeleteLoading] = useState(false);
  const [deleteReport, setDeleteReport] = useState(null);
  const [portalLoading, setPortalLoading] = useState(false);
  const [portalError, setPortalError] = useState("");
  const [guestCode, setGuestCode]       = useState("");
  const [guestLoading, setGuestLoading] = useState(false);
  const [guestMsg, setGuestMsg]         = useState(null); // { ok:bool, text:string }

  useEffect(() => {
    if (navigator.permissions) {
      navigator.permissions.query({ name: "geolocation" }).then(result => {
        setGeoStatus(result.state);
      }).catch(() => {});
    }
    const loc = localStorage.getItem("gk_location");
    if (loc) setGeoStatus("granted");
  }, []);

  const handleNotifToggle = async () => {
    if (!consents.notifications) {
      // Consentement = recevoir les conseils quotidiens. Si l'autorisation du téléphone
      // échoue, ils partent par email (cron) et pushError explique comment l'accorder.
      await subscribePush();
      await updateConsent("notifications", true);
    } else {
      await updateConsent("notifications", false);
    }
  };

  const revokeGeolocation = () => {
    localStorage.removeItem("gk_location");
    localStorage.removeItem("gk_location_name");
    setGeoStatus("denied");
    updateConsent("geolocation", false);
  };

  const activateGeolocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        localStorage.setItem("gk_location", JSON.stringify({
          lat: pos.coords.latitude,
          lon: pos.coords.longitude,
        }));
        setGeoStatus("granted");
        updateConsent("geolocation", true);
      },
      () => setGeoStatus("denied")
    );
  };

  // ══════════════════════════════════════════════════════════════════════════
  // CODE INVITÉ — valide un code → user_access.status = "guest" (serveur)
  // Appelle /api/send?type=validate-guest. Au succès, on appelle refresh()
  // pour basculer en Premium SANS recharger la page (reload en filet de sécurité).
  // ══════════════════════════════════════════════════════════════════════════
  const validateGuestCode = async () => {
    const code = guestCode.trim();
    if (!code) { setGuestMsg({ ok: false, text: t("Saisis un code.") }); return; }
    setGuestLoading(true);
    setGuestMsg(null);
    try {
      const token = await getToken();
      if (!token) throw new Error("Token Clerk manquant");

      const res = await fetch("/api/send?type=validate-guest", {
        method:  "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
        body:    JSON.stringify({ code }),
      });
      const data = await res.json();

      if (res.ok && data.ok) {
        setGuestMsg({ ok: true, text: t("✅ Code validé — accès Premium activé !") });
        try {
          // Bascule en Premium sans recharger la page
          await refresh();
          setGuestLoading(false);
        } catch {
          // Filet de sécurité : si refresh() échoue, on retombe sur le rechargement fiable
          setTimeout(() => window.location.reload(), 1500);
        }
      } else {
        setGuestMsg({ ok: false, text: data.error ? tMessage(data.error) : t("Code invalide.") });
        setGuestLoading(false);
      }
    } catch (e) {
      setGuestMsg({ ok: false, text: e.message || t("Erreur réseau.") });
      setGuestLoading(false);
    }
  };

  // ══════════════════════════════════════════════════════════════════════════
  // GÉRER MON ABONNEMENT — Stripe Customer Portal (mention 10 avocat)
  // Appelle /api/send?type=customer-portal qui génère un lien Stripe Portal
  // ══════════════════════════════════════════════════════════════════════════
  const openCustomerPortal = async () => {
    setPortalLoading(true);
    setPortalError("");
    try {
      const token = await getToken();
      if (!token) throw new Error("Token Clerk manquant");

      const res = await fetch("/api/send?type=customer-portal", {
        method:  "POST",
        headers: { "Authorization": `Bearer ${token}` },
      });

      const data = await res.json();

      if (!res.ok || !data.url) {
        throw new Error(data.error || t("Lien portail indisponible"));
      }

      // Redirection vers le portail Stripe
      window.location.href = data.url;
    } catch (e) {
      console.error("[Portal]", e);
      setPortalError(e.message ? tMessage(e.message) : t("Erreur lors de l'ouverture du portail."));
      setPortalLoading(false);
    }
  };

  // ══════════════════════════════════════════════════════════════════════════
  // EXPORT RGPD — Article 20 (Portabilité)
  // Appelle /api/rgpd-data qui renvoie un export complet de toutes les tables
  // ══════════════════════════════════════════════════════════════════════════
  const exportData = async () => {
    setExportLoading(true);
    try {
      const token = await getToken();
      if (!token) throw new Error("Token Clerk manquant");

      const res = await fetch("/api/rgpd-data", {
        headers: { "Authorization": `Bearer ${token}` },
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `HTTP ${res.status}`);
      }

      const serverData = await res.json();

      // Le serveur renvoie déjà toutes les métadonnées RGPD. On ajoute juste
      // les données client (consentements, profil local cache) en complément.
      const data = {
        ...serverData,
        client_side_supplement: {
          consentements_local_cache: consents,
          historique_local_cache:    history,
          profil_local_cache:        profile,
          localisation_active:       locationName,
        },
      };

      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement("a");
      a.href = url;
      a.download = `mongazon360-mes-donnees-${new Date().toISOString().slice(0,10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error("[RGPD] export error:", e);
      alert(t("Erreur d'export : {erreur}\n\nContactez contact@mongazon360.fr si le problème persiste.", { erreur: e.message }));
    }
    setExportLoading(false);
  };

  // ══════════════════════════════════════════════════════════════════════════
  // SUPPRESSION DONNÉES LOCALES uniquement (vide le cache navigateur)
  // Le compte Clerk reste actif — c'est juste pour repartir d'une page blanche
  // ══════════════════════════════════════════════════════════════════════════
  const deleteLocalData = async () => {
    setDeleteLoading(true);
    effacerCetAppareil();

    setDeleteLoading(false);
    setDeleted(true);
  };

  // ══════════════════════════════════════════════════════════════════════════
  // SUPPRESSION COMPTE COMPLET — Article 17 (Effacement / Droit à l'oubli)
  // Cascade serveur : Cloudinary + Supabase (toutes tables) + Clerk
  // Puis : vidage localStorage + déconnexion automatique
  // ══════════════════════════════════════════════════════════════════════════
  const deleteAccount = async () => {
    setAccountDeleteLoading(true);
    setDeleteReport(null);

    try {
      const token = await getToken();
      if (!token) throw new Error("Token Clerk manquant");

      // 1. Appeler l'API serveur — cascade complète Cloudinary + Supabase + Clerk
      const res = await fetch("/api/rgpd-data", {
        method:  "DELETE",
        headers: { "Authorization": `Bearer ${token}` },
      });

      const report = await res.json();
      if (report.error) { // refusée avant de commencer (jeton, vanne d'arrosage à fermer d'abord) : le compte reste tel quel
        setDeleteReport({ success: false, errors: [], message: report.error });
        setAccountDeleteLoading(false);
        return;
      }
      setDeleteReport(report);

      // 2. Vider le localStorage côté client
      effacerCetAppareil();

      // 3. Déconnexion immédiate (le compte Clerk a été supprimé côté serveur)
      setTimeout(async () => {
        try { await signOut(); } catch {}
        setAccountDeleted(true);
      }, 2500);

    } catch (e) {
      console.error("[RGPD] delete error:", e);
      setDeleteReport({
        success: false,
        errors: [t("Erreur : {erreur}", { erreur: e.message })],
        message: t("La suppression a échoué. Contactez contact@mongazon360.fr"),
      });
    }
    setAccountDeleteLoading(false);
  };

  const dateAcceptation = consents.date
    ? dateEcrite(new Date(consents.date), { day:"numeric", month:"long", year:"numeric" })
    : null;
  const versionCGU = consents.version || "1.0";

  // ── Écran post-suppression données locales ──────────────────────────────
  if (deleted && !accountDeleted) return (
    <div style={{ minHeight:"100vh", background:"#0d2b1a", display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", padding:20, color:"#a5d6a7" }}>
      <div style={{ fontSize:48 }}>✅</div>
      <div style={{ fontSize:18, fontWeight:800, marginTop:12 }}>{t("Données locales supprimées")}</div>
      <div style={{ fontSize:13, color:"#81c784", marginTop:8, textAlign:"center", maxWidth:400, lineHeight:1.6 }}><T texte={"Le cache navigateur a été vidé.<0/>Votre compte reste actif et vos données serveur sont intactes."} balises={[<br/>]} /></div>
      <button onClick={() => navigate("/")} style={{ ...btn.primary, marginTop:24, width:"auto", padding:"10px 24px" }}>{t("Retour à l'accueil")}</button>
    </div>
  );

  // ── Écran post-suppression compte complet ───────────────────────────────
  if (accountDeleted) return (
    <div style={{ minHeight:"100vh", background:"#0d2b1a", display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", padding:20, color:"#a5d6a7" }}>
      <div style={{ fontSize:48 }}>✅</div>
      <div style={{ fontSize:18, fontWeight:800, marginTop:12 }}>{t("Compte supprimé")}</div>
      <div style={{ fontSize:13, color:"#81c784", marginTop:8, textAlign:"center", maxWidth:400, lineHeight:1.6 }}><T texte={"Vos données ont été effacées conformément au RGPD Article 17.<0/><1/>Si vous avez des questions, écrivez à <2>contact@mongazon360.fr</2>"} balises={[<br/>, <br/>, <strong />]} />
      </div>
      <button onClick={() => navigate("/")} style={{ ...btn.primary, marginTop:24, width:"auto", padding:"10px 24px" }}>{t("Retour à l'accueil")}</button>
    </div>
  );

  return (
    <div>
      {/* Header avec mention Mongazon360® */}
      <div style={{ padding:"48px 20px 16px" }}>
        <div style={{ display:"flex", alignItems:"center", gap:10 }}>
          <img src="/mg360-mascot-transparent.png" alt="Mongazon360" style={{ width:40, height:40, objectFit:"contain" }} />
          <div>
            <div style={{ fontSize:20, fontWeight:800, color:"#F1F8F2" }}>{t("Mes données & Paramètres")}</div>
            <div style={{ fontSize:12, color:"#66BB6A", marginTop:2 }}><T texte={"Mongazon360<0>®</0> — RGPD — Gestion de vos consentements"} balises={[<sup style={{ fontSize:7 }} />]} /></div>
          </div>
        </div>
      </div>

      <div style={scroll}>

        {/* ── RÉSUMÉ DONNÉES ── */}
        <div style={card()}>
          <div style={cardTitle}><span>{t("👤 Mes données")}</span></div>
          {[
            { label:t("Email"),        val: user?.emailAddresses[0]?.emailAddress || "—" },
            { label:t("Nom"),          val: user?.fullName || "—" },
            { label:t("Abonnement"),   val: isAdmin ? "👑 Admin" : isPaid ? "✅ Premium" : t("🆓 Gratuit") },
            { label:t("Interventions"),val: tn("{n} entrée", "{n} entrées", history?.length || 0) },
            { label:t("Profil gazon"), val: profile ? `${profile.pelouse || "?"} — ${profile.surface || "?"}m²` : t("Non configuré") },
            { label:t("Localisation"), val: locationName || t("Non définie") },
            { label:t("Conservation"), val: t("Supabase (chiffré) + cache navigateur") },
          ].map(({ label, val }) => (
            <div key={label} style={{ display:"flex", justifyContent:"space-between", padding:"8px 0", borderBottom:"1px solid rgba(255,255,255,0.05)", fontSize:13 }}>
              <span style={{ color:"#81c784" }}>{label}</span>
              <span style={{ fontWeight:600, textAlign:"right", maxWidth:"55%", fontSize:12 }}>{val}</span>
            </div>
          ))}
          <button onClick={exportData} disabled={exportLoading} style={{ ...btn.ghost, marginTop:12, fontSize:12, padding:"8px", opacity: exportLoading ? 0.6 : 1 }}>
            {exportLoading ? t("⏳ Export en cours...") : t("📥 Télécharger mes données (Art. 20 RGPD)")}
          </button>
        </div>

        {/* ── LANGUE (src/lib/langue.js) : quand plusieurs langues sont ouvertes ; gardée dans le profil (notifications, emails) ── */}
        {LANGUES_OUVERTES.length > 1 && (
          <div style={card()}>
            <div style={cardTitle}><span>🌍 {t("Langue")}</span></div>
            <div style={{ fontSize:11, color:"#81c784", marginBottom:10, lineHeight:1.5 }}>{t("La langue de l'app, sur tous tes appareils.")}</div>
            <ChoixLangue forme="liste" />
          </div>
        )}

        {/* ── COMMUNE DU JARDIN : météo, zone climatique et dates (src/lib/communes.js) ── */}
        {profile && <CommuneDuJardin profile={profile} saveProfile={saveProfile} />}

        {/* ── EXPÉRIENCE AU JARDIN (src/lib/experienceJardinier.json) ── */}
        {profile && (
          <div style={card()}>
            <div style={cardTitle}><span>{t("🎓 Mon expérience au jardin")}</span></div>
            <div style={{ fontSize:11, color:"#81c784", marginBottom:10, lineHeight:1.5 }}>{t("Bob, Aujourd'hui et tes notifications s'y adaptent.")}</div>
            <ChoixExperience valeur={profile.experience || null} onChoix={(id) => saveProfile({ ...profile, experience: id })} />
          </div>
        )}

        {/* ── MES NOTIFICATIONS : thèmes, rythme et heure (src/lib/preferencesNotifs.json) ── */}
        {profile && (
          <div style={card()}>
            <div style={cardTitle}><span>{t("🔔 Mes notifications")}</span></div>
            {!consents.notifications && (
              <div style={{ fontSize:11, color:"#ffcc80", marginBottom:8, lineHeight:1.5 }}>{t("Active « Conseils quotidiens » (Mes consentements, plus bas) pour les recevoir.")}</div>
            )}
            <div style={{ ...sousTitre, marginTop:0 }}>{t("Ce que tu reçois")}</div>
            {PREFS.themes.filter(theme => theme.id !== "ligue" || enFrance(profile)).map(theme => {
              const on = !sans.includes(theme.id);
              return (
                <div key={theme.id} role="button" onClick={() => majNotifs({ sans: on ? [...sans, theme.id] : sans.filter(x => x !== theme.id) })}
                  style={{ display:"flex", alignItems:"center", gap:10, padding:"8px 0", borderBottom:"1px solid rgba(255,255,255,0.05)", cursor:"pointer" }}>
                  <span style={{ fontSize:18 }}>{theme.icone}</span>
                  <div style={{ flex:1 }}>
                    <div style={{ fontSize:13, fontWeight:600 }}>{t(theme.label)}</div>
                    <div style={{ fontSize:11, color:"#81c784", marginTop:2 }}>{t(theme.desc)}</div>
                  </div>
                  <Interrupteur on={on} />
                </div>
              );
            })}
            <div style={{ fontSize:11, color:"#81c784", marginTop:8 }}>{t("🌱 Le suivi de ton semis ou de ton regarnissage part toujours.")}</div>

            <div style={sousTitre}>{t("Rythme")}</div>
            {PREFS.rythmes.map(r => (
              <div key={r.id} role="button" onClick={() => majNotifs({ rythme: r.id })} style={choix(rythme === r.id)}>
                <div style={{ fontSize:13, fontWeight:700, color: rythme === r.id ? "#a5d6a7" : "#e8f5e9" }}>{rythme === r.id ? "✓ " : ""}{t(r.label)}</div>
                <div style={{ fontSize:11, color:"#81c784" }}>{t(r.desc)}</div>
              </div>
            ))}

            <div style={sousTitre}>{t("Heure des conseils du matin")}</div>
            <div style={{ display:"flex", gap:8 }}>
              {PREFS.heures.map(h => (
                <div key={h.h} role="button" onClick={() => majNotifs({ heure: h.h })} style={{ ...choix(heure === h.h), flex:1, textAlign:"center", marginBottom:0 }}>
                  <div style={{ fontSize:13, fontWeight:700, color: heure === h.h ? "#a5d6a7" : "#e8f5e9" }}>{t(h.label)}</div>
                  {h.desc && heureDeParis(profile) && <div style={{ fontSize:10, color:"#81c784" }}>{t(h.desc)}</div>}
                </div>
              ))}
            </div>
            <div style={{ fontSize:11, color:"#81c784", marginTop:8, lineHeight:1.5 }}>{t("Les alertes urgentes (gel, canicule, fortes pluies, vent) partent toujours tôt le matin ; l'arrosage du soir, en fin d'après-midi.")}</div>
          </div>
        )}

        {/* ── CONSENTEMENTS ── */}
        <div style={card()}>
          <div style={cardTitle}><span>{t("🔒 Mes consentements")}</span></div>
          <div style={{ fontSize:11, color:"#81c784", marginBottom:12, lineHeight:1.6 }}>
            {t("Modifiez vos préférences à tout moment — effet immédiat.")}{" "}
            {dateAcceptation && (
              <span><T texte={"Consentements initiaux acceptés le <0>{dateAcceptation}</0> (v{versionCGU})."} vars={{ dateAcceptation, versionCGU }} balises={[<strong />]} /></span>
            )}
          </div>

          <div style={{ fontSize:10, fontWeight:800, color:"#66BB6A", letterSpacing:1, marginBottom:8, marginTop:4 }}>{t("CONSENTEMENTS OBLIGATOIRES")}</div>

          {[
            {
              label: t("✅ Conditions Générales d'Utilisation"),
              desc:  dateAcceptation ? t("Acceptées le {dateAcceptation} — v{versionCGU}", { dateAcceptation, versionCGU }) : t("Acceptées à l'inscription"),
              route: "/cgu",
            },
            {
              label: t("🔒 Politique de confidentialité"),
              desc:  dateAcceptation ? t("Acceptée le {dateAcceptation}", { dateAcceptation }) : t("Acceptée à l'inscription"),
              route: "/confidentialite",
            },
          ].map(({ label, desc, route }) => (
            <div key={label} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"10px 0", borderBottom:"1px solid rgba(255,255,255,0.05)" }}>
              <div style={{ flex:1 }}>
                <div style={{ fontSize:13, fontWeight:600 }}>{label}</div>
                <div style={{ fontSize:11, color:"#81c784" }}>
                  {desc} —{" "}
                  <span onClick={() => navigate(route)} style={{ color:"#95d5b2", cursor:"pointer", textDecoration:"underline" }}>{t("Consulter")}</span>
                </div>
              </div>
              <span style={{ fontSize:11, color:"#43a047", fontWeight:700, marginLeft:8 }}>{t("Obligatoire")}</span>
            </div>
          ))}

          <div style={{ fontSize:10, fontWeight:800, color:"#66BB6A", letterSpacing:1, marginBottom:8, marginTop:16 }}>{t("CONSENTEMENTS OPTIONNELS")}</div>

          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"10px 0", borderBottom:"1px solid rgba(255,255,255,0.05)" }}>
            <div style={{ flex:1 }}>
              <div style={{ fontSize:13, fontWeight:600 }}>{t("📍 Géolocalisation")}</div>
              <div style={{ fontSize:11, color:"#81c784" }}>
                {geoStatus === "granted"
                  ? t("Activée — {lieu}", { lieu: locationName || t("position enregistrée") })
                  : t("Désactivée — météo de la commune de ton jardin")}
              </div>
            </div>
            {geoStatus === "granted" ? (
              <button onClick={revokeGeolocation} style={{ fontSize:11, color:"#ef9a9a", background:"rgba(198,40,40,0.15)", border:"1px solid rgba(198,40,40,0.3)", borderRadius:8, padding:"4px 10px", cursor:"pointer" }}>{t("Révoquer")}</button>
            ) : (
              <button onClick={activateGeolocation} style={{ fontSize:11, color:"#64b5f6", background:"rgba(100,181,246,0.1)", border:"1px solid rgba(100,181,246,0.3)", borderRadius:8, padding:"4px 10px", cursor:"pointer" }}>{t("Activer")}</button>
            )}
          </div>

          {[
            { key:"notifications", label:t("🔔 Conseils quotidiens"), desc:t("Conseils de Bob (météo, arrosage, tonte…) — jusqu'à 2/jour, par notification ou à défaut par email") },
            { key:"data_resale",   label:t("📊 Données anonymisées"), desc:t("Partage avec partenaires jardinage — jamais nom/email") },
            { key:"marketing",     label:t("📧 Emails Mongazon360"), desc:t("Conseils saisonniers et nouveautés") },
          ].map(({ key, label, desc }) => {
            const isNotif = key === "notifications";
            const notifGranted = isNotif && permission === "granted";
            const isOn = consents[key] ?? false;
            return (
              <div key={key} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"10px 0", borderBottom:"1px solid rgba(255,255,255,0.05)" }}>
                <div style={{ flex:1 }}>
                  <div style={{ fontSize:13, fontWeight:600 }}>{label}</div>
                  <div style={{ fontSize:11, color:"#81c784", marginTop:2 }}>
                    {isNotif && notifGranted && consents.notifications
                      ? t("✅ Actives — pour désactiver : désactivez ce toggle")
                      : isNotif && !notifGranted && consents.notifications
                      ? t("📧 Reçus par email — autorise les notifications du téléphone pour les recevoir en direct")
                      : desc}
                  </div>
                  {isNotif && pushError && (
                    <div style={{ fontSize:11, color:"#ffcc80", marginTop:4, lineHeight:1.5 }}>⚠️ {pushError}</div>
                  )}
                </div>
                <div
                  onClick={() => isNotif ? handleNotifToggle() : updateConsent(key, !consents[key])}
                  style={{
                    width:44, height:24, borderRadius:12,
                    cursor:"pointer", flexShrink:0, marginLeft:8,
                    background: isOn ? "#43a047" : "rgba(255,255,255,0.1)",
                    position:"relative", transition:"background 0.2s",
                  }}
                >
                  <div style={{
                    position:"absolute", top:3, left: isOn ? 22 : 3,
                    width:18, height:18, borderRadius:"50%", background:"#fff",
                    transition:"left 0.2s"
                  }} />
                </div>
              </div>
            );
          })}
          {ouvert("boutique") && <ChoixCookieBoutique />}

          {consents.lastUpdated && (
            <div style={{ fontSize:10, color:"#4a7c5c", marginTop:8 }}>
              {t("Dernière mise à jour : {date}", { date: new Date(consents.lastUpdated).toLocaleDateString(localeActive()) })}
            </div>
          )}
        </div>

        {/* ── DROITS RGPD ── */}
        <div style={{ ...card(), background:"rgba(33,150,243,0.06)", border:"1px solid rgba(33,150,243,0.2)" }}>
          <div style={cardTitle}><span>{t("⚖️ Vos droits RGPD")}</span></div>
          <div style={{ fontSize:12, color:"#e8f5e9", lineHeight:1.8 }}>
            {[
              t("✅ Droit d'accès — téléchargez vos données ci-dessus"),
              t("✅ Droit de rectification — modifiez votre profil dans l'app"),
              t("✅ Droit à l'effacement — supprimez votre compte ci-dessous"),
              t("✅ Droit à la portabilité — export JSON disponible"),
              t("✅ Droit d'opposition — désactivez les consentements ci-dessus"),
            ].map(d => <div key={d}>{d}</div>)}
          </div>
          <div style={{ marginTop:12, padding:"10px 12px", background:"rgba(33,150,243,0.08)", borderRadius:10, fontSize:12, color:"#90caf9", lineHeight:1.7 }}>
            <T texte={"<0>Contact DPO :</0> contact@mongazon360.fr<1/>Réponse sous 48h · Résolution sous 30 jours ouvrés<2/>Médiateur : CM2C — 49 Rue de Ponthieu, 75008 Paris — cm2c.net"} balises={[<strong />, <br/>, <br/>]} /></div>
        </div>

        {/* ── DOCUMENTS LÉGAUX ── */}
        <div style={card()}>
          <div style={cardTitle}><span>{t("📋 Documents légaux")}</span></div>
          {[
            { label:t("Mentions légales"),            route:"/mentions-legales" },
            { label:t("Politique de confidentialité"), route:"/confidentialite" },
            { label:t("CGU"),                          route:"/cgu" },
            { label:t("CGV"),                          route:"/cgv" },
            { label:t("Politique de cookies"),         route:"/cookies" },
            { label:t("Résilier mon contrat"),         route:"/resilier" },
            { label:t("Renoncer au contrat ici"),      route:"/renoncer" },
          ].map(({ label, route }) => (
            <div key={route} onClick={() => navigate(route)} style={{ display:"flex", justifyContent:"space-between", padding:"10px 0", borderBottom:"1px solid rgba(255,255,255,0.05)", cursor:"pointer", fontSize:13 }}>
              <span>{label}</span>
              <span style={{ color:"#81c784" }}>→</span>
            </div>
          ))}
        </div>

        {/* ── CODE INVITÉ — visible uniquement pour les comptes non-Premium ── */}
        {!isPaid && !isAdmin && (
          <div style={{ ...card(), background:"rgba(76,175,80,0.05)", border:"1px solid rgba(76,175,80,0.25)" }}>
            <div style={cardTitle}><span>{t("🎟️ Code invité")}</span></div>
            <div style={{ fontSize:12, color:"#81c784", marginBottom:12, lineHeight:1.6 }}>{t("Vous avez reçu un code invité ? Saisissez-le ici pour débloquer l'accès Premium.")}</div>
            <div style={{ display:"flex", gap:8 }}>
              <input
                type="text"
                placeholder={t("Votre code")}
                value={guestCode}
                onChange={e => { setGuestCode(e.target.value); setGuestMsg(null); }}
                onKeyDown={e => e.key === "Enter" && !guestLoading && validateGuestCode()}
                disabled={guestLoading}
                style={{ flex:1, background:"rgba(255,255,255,0.08)", border:"1px solid rgba(165,214,167,0.3)", borderRadius:10, padding:"10px 12px", color:"#e8f5e9", fontSize:14, fontWeight:600, outline:"none", fontFamily:"inherit" }}
              />
              <button
                onClick={validateGuestCode}
                disabled={guestLoading || !guestCode.trim()}
                style={{ background:"rgba(76,175,80,0.2)", border:"1px solid #43a047", borderRadius:10, padding:"10px 16px", color:"#a5d6a7", fontSize:13, fontWeight:700, cursor: guestLoading ? "not-allowed" : "pointer", opacity: (guestLoading || !guestCode.trim()) ? 0.5 : 1, whiteSpace:"nowrap" }}
              >
                {guestLoading ? "⏳" : t("Valider")}
              </button>
            </div>
            {guestMsg && (
              <div style={{ marginTop:10, fontSize:12, fontWeight:600, color: guestMsg.ok ? "#a5d6a7" : "#ef9a9a" }}>
                {guestMsg.text}
              </div>
            )}
          </div>
        )}

        {/* ═══════════════════════════════════════════════════════════════ */}
        {/* MENTION 10 AVOCAT — Gérer mon abonnement Stripe Customer Portal */}
        {/* Visible uniquement si l'utilisateur a un abonnement Premium,    */}
        {/* même en retard de paiement ; ni essai, ni Premium offert        */}
        {/* ═══════════════════════════════════════════════════════════════ */}
        {abonne && (
          <div style={{ ...card(), background:"rgba(33,150,243,0.04)", border:"1px solid rgba(33,150,243,0.2)" }}>
            <div style={cardTitle}><span>{t("💳 Mon abonnement Premium")}</span></div>
            <div style={{ fontSize:12, color:"#81c784", marginBottom:12, lineHeight:1.6 }}><T texte={"Gère ton abonnement Mongazon360<0>®</0> Premium sur le portail sécurisé de Stripe :"} balises={[<sup style={{ fontSize:7 }} />]} /></div>
            <div style={{ fontSize:11, color:"#e8f5e9", marginBottom:14, lineHeight:1.8, paddingLeft:8 }}><T texte={"• Voir et télécharger tes factures<0/>• Mettre à jour ton moyen de paiement<1/>• Modifier ton adresse de facturation<2/>• <3>Résilier ton abonnement en 1 clic</3>"} balises={[<br/>, <br/>, <br/>, <strong style={{ color:"#90caf9" }} />]} />
            </div>

            {portalError && (
              <div style={{ background:"rgba(198,40,40,0.15)", border:"1px solid rgba(198,40,40,0.3)", borderRadius:10, padding:"10px 12px", fontSize:11, color:"#ef9a9a", marginBottom:10 }}>
                ⚠️ {portalError}
              </div>
            )}

            <button
              onClick={openCustomerPortal}
              disabled={portalLoading}
              style={{
                background:"rgba(33,150,243,0.15)",
                border:"1px solid #2196f3",
                borderRadius:10, padding:"12px",
                color:"#90caf9", fontSize:13, fontWeight:700,
                cursor: portalLoading ? "not-allowed" : "pointer",
                width:"100%",
                opacity: portalLoading ? 0.6 : 1,
              }}
            >
              {portalLoading ? t("⏳ Ouverture...") : t("🔑 Gérer ou résilier mon abonnement")}
            </button>

            <div style={{ fontSize:10, color:"#4a7c5c", marginTop:8, textAlign:"center", lineHeight:1.5 }}>{t("🔒 Portail sécurisé hébergé par Stripe : tu reviens ici ensuite")}</div>
          </div>
        )}
        <RenoncerContrat />

        {/* ── SUPPRESSION DONNÉES LOCALES (cache navigateur uniquement) ── */}
        <div style={{ ...card(), background:"rgba(198,40,40,0.06)", border:"1px solid rgba(198,40,40,0.2)" }}>
          <div style={cardTitle}><span>{t("🗑️ Supprimer mes données locales")}</span></div>
          <div style={{ fontSize:12, color:"#81c784", marginBottom:12, lineHeight:1.6 }}><T texte={"Vide le cache navigateur (historique, profil, diagnostics, préférences stockés sur cet appareil).<0> Votre compte et vos données serveur restent intacts.</0>"} balises={[<strong style={{ color:"#a5d6a7" }} />]} />
          </div>
          {!showDeleteConfirm ? (
            <button onClick={() => setShowDeleteConfirm(true)} style={{ background:"rgba(198,40,40,0.15)", border:"1px solid #c62828", borderRadius:10, padding:"10px", color:"#ef9a9a", fontSize:13, cursor:"pointer", width:"100%", fontWeight:700 }}>{t("🗑️ Vider le cache local")}</button>
          ) : (
            <div>
              <div style={{ fontSize:13, color:"#ef9a9a", marginBottom:12, fontWeight:700 }}>{t("⚠️ Cache navigateur réinitialisé — vous devrez resaisir vos préférences locales.")}</div>
              <div style={{ display:"flex", gap:8 }}>
                <button onClick={deleteLocalData} disabled={deleteLoading} style={{ background:"#c62828", border:"none", borderRadius:10, padding:"10px", color:"#fff", fontSize:13, cursor:"pointer", flex:1, fontWeight:700, opacity: deleteLoading ? 0.6 : 1 }}>
                  {deleteLoading ? t("⏳ Suppression...") : t("Confirmer")}
                </button>
                <button onClick={() => setShowDeleteConfirm(false)} style={{ ...btn.ghost, flex:1, fontSize:13 }}>{t("Annuler")}</button>
              </div>
            </div>
          )}
        </div>

        {/* ── SUPPRESSION COMPTE COMPLET (cascade RGPD Art. 17) ── */}
        <div style={{ ...card(), background:"rgba(198,40,40,0.06)", border:"1px solid rgba(198,40,40,0.25)" }}>
          <div style={cardTitle}><span>{t("❌ Supprimer mon compte (RGPD Art. 17)")}</span></div>
          <div style={{ fontSize:12, color:"#81c784", marginBottom:12, lineHeight:1.6 }}><T texte={"Suppression <0>définitive et irréversible</0> de l'ensemble de vos données :"} balises={[<strong style={{ color:"#ef9a9a" }} />]} /></div>
          <div style={{ fontSize:11, color:"#e8f5e9", marginBottom:14, lineHeight:1.8, paddingLeft:8 }}><T texte={"• Profil, historique, diagnostics photo<0/>• GreenPoints, streak, classements<1/>• Photos stockées (Cloudinary)<2/>• Compte d'authentification (Clerk)<3/>• Préférences, rappels, consentements"} balises={[<br/>, <br/>, <br/>, <br/>]} /></div>
          <div style={{ fontSize:11, color:"#81c784", marginBottom:14, lineHeight:1.6 }}>{t("Les copies de sauvegarde chiffrées s'effacent ensuite d'elles-mêmes, en 30 jours au plus.")}</div>
          {abonne && (
            <div style={{ fontSize:12, color:"#ffcc80", marginBottom:14, lineHeight:1.6 }}>{t("💳 Ton abonnement Premium s'arrête aussi, tout de suite, et la période déjà payée n'est pas remboursée. Pour en profiter jusqu'au bout, résilie d'abord avec « Gérer ou résilier mon abonnement ». Dans les 14 jours qui suivent l'abonnement, « Renoncer au contrat ici » te rembourse en entier.")}</div>
          )}

          {!showAccountDeleteConfirm && !deleteReport ? (
            <button onClick={() => setShowAccountDeleteConfirm(true)} style={{ background:"rgba(198,40,40,0.15)", border:"1px solid #c62828", borderRadius:10, padding:"12px", color:"#ef9a9a", fontSize:13, cursor:"pointer", width:"100%", fontWeight:700 }}>{t("❌ Supprimer définitivement mon compte")}</button>
          ) : showAccountDeleteConfirm && !deleteReport ? (
            <div>
              <div style={{ fontSize:13, color:"#ef9a9a", marginBottom:12, fontWeight:700, padding:"10px 12px", background:"rgba(198,40,40,0.1)", borderRadius:10 }}><T texte={"⚠️ Cette action est <0>définitive</0>.<1/>Aucune récupération possible après confirmation."} balises={[<strong />, <br/>]} /></div>
              <div style={{ display:"flex", gap:8 }}>
                <button onClick={deleteAccount} disabled={accountDeleteLoading} style={{ background:"#c62828", border:"none", borderRadius:10, padding:"12px", color:"#fff", fontSize:13, cursor:"pointer", flex:1, fontWeight:700, opacity: accountDeleteLoading ? 0.6 : 1 }}>
                  {accountDeleteLoading ? t("⏳ Suppression en cours...") : t("Confirmer la suppression")}
                </button>
                <button onClick={() => setShowAccountDeleteConfirm(false)} disabled={accountDeleteLoading} style={{ ...btn.ghost, flex:1, fontSize:13 }}>{t("Annuler")}</button>
              </div>
            </div>
          ) : (
            // Rapport de suppression affiché après l'appel API
            <div style={{ fontSize:11, color:"#e8f5e9", lineHeight:1.6 }}>
              <div style={{ fontWeight:800, marginBottom:8, color: deleteReport.success ? "#a5d6a7" : "#f9a825" }}>
                {tMessage(deleteReport.message)}
              </div>
              {deleteReport.errors?.length > 0 && (
                <details style={{ marginTop:8 }}>
                  <summary style={{ cursor:"pointer", color:"#ef9a9a", fontSize:11 }}>{t("Détail des erreurs ({length})", { length: deleteReport.errors.length })}</summary>
                  <div style={{ fontSize:10, color:"#ef9a9a", marginTop:6, paddingLeft:10 }}>
                    {deleteReport.errors.map((err, i) => <div key={i}>• {err}</div>)}
                  </div>
                </details>
              )}
              <div style={{ marginTop:10, fontSize:10, color:"#81c784", fontStyle:"italic" }}>{t("Déconnexion automatique dans quelques secondes...")}</div>
            </div>
          )}
        </div>

        {/* ── Section À PROPOS — Marque déposée Mongazon360® ── */}
        <div style={{ ...card(), background:"rgba(76,175,80,0.04)", border:"1px solid rgba(76,175,80,0.15)" }}>
          <div style={cardTitle}><span><T texte={"ℹ️ À propos de Mongazon360<0>®</0>"} balises={[<sup style={{ fontSize:8 }} />]} /></span></div>
          {/* Page du site, en français seulement */}
          {langueActive() === "fr" && <a href="/a-propos" style={{ display:"inline-block", marginBottom:10, fontSize:13, fontWeight:700, color:"#a5d6a7", textDecoration:"underline" }}>Qui sommes-nous : notre histoire et notre méthode</a>}
          <div style={{ fontSize:12, color:"#e8f5e9", lineHeight:1.8 }}>
            <div style={{ marginBottom:8 }}>
              <strong style={{ color:"#a5d6a7" }}>Mongazon360<sup style={{ fontSize:8 }}>®</sup></strong>{" "}{t("est une marque de l'Union européenne n° 019373252, déposée le 30 mai 2026 et enregistrée le 22 septembre 2026 à l'EUIPO (European Union Intellectual Property Office).")}
            </div>
            <div style={{ fontSize:11, color:"#81c784", lineHeight:1.7, marginBottom:8 }}>
              <T texte={"<0>Protection :</0> 27 pays de l'Union européenne — 10 ans renouvelables<1/><2>Classes :</2> 9 (logiciels), 42 (SaaS / services informatiques), 44 (jardinage / horticulture)<3/><4>Slogan :</4> \"Tant qu'il y a gazon, il y a match\""} balises={[<strong />, <br/>, <strong />, <br/>, <strong />]} /></div>
            <div style={{ marginTop:12, padding:"8px 10px", background:"rgba(76,175,80,0.08)", borderRadius:8, fontSize:11, color:"#a5d6a7" }}><T texte={"© {annee} Mongazon360<0>®</0> — Tous droits réservés<1/>Édité par un auto-entrepreneur immatriculé en France (SIRET disponible dans les Mentions légales)"} vars={{ annee: new Date().getFullYear() }} balises={[<sup style={{ fontSize:7 }} />, <br/>]} /></div>
          </div>
        </div>

        <div style={{ paddingBottom:32 }} />
      </div>
    </div>
  );
}
