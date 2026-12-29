import { useState } from "react";
import { useNavigate, Navigate } from "react-router-dom";
import { useAuth, useUser } from "@clerk/clerk-react";
import { appShell, btn, card } from "../lib/styles";
import { isAndroidTWA } from "../lib/platform";
import { useSubscription } from "../lib/useSubscription";
import { useProfile } from "../lib/useProfile";
import { enFrance } from "../lib/planEntretien";
import LiensContrat from "../components/LiensContrat";
import NoteJardin from "../components/NoteJardin";
import NIVEAUX from "../lib/niveaux.json";
import { OFFRE, offreEnCours, enEuros } from "../lib/offreSaison";
import { T, t, tn, tMessage, langueActive } from "../lib/langue";

// ════════════════════════════════════════════════════════════════════════════
// CHOISIR SON NIVEAU — les 3 niveaux (refonte, décision de Jordan du 26/10/2026), puis la souscription Premium
// (avant Stripe Checkout) ; un compte qui a déjà Premium n'y arrive jamais (décision du 29/10/2026)
// ════════════════════════════════════════════════════════════════════════════
// Deux cases, décochées par défaut : CGV acceptées ; démarrage de Premium dès le paiement, demandé expressément (article
// L. 221-25 du Code de la consommation) sans perdre les 14 jours pour changer d'avis (Premium est un service numérique :
// CGV, article 8 ; « Renoncer au contrat ici », src/pages/Contrat.jsx).
// Hors de France, l'annuel ne se renouvelle pas tout seul : il s'arrête au bout d'un an (CGV, article 5 c ; api/contratPremium.cjs).
// ════════════════════════════════════════════════════════════════════════════

// Prix : src/lib/offreSaison.json (économie de l'annuel calculée sur 12 mois au prix mensuel) ; textes et prix mis en
// forme à l'affichage, dans la langue choisie
const ECONOMIE_ANNUEL = Math.round((1 - OFFRE.prixAnnuel / (OFFRE.prixMensuel * 12)) * 100);
const formules = (offre) => [
  { id: "monthly", label: t("Mensuel"), price: enEuros(OFFRE.prixMensuel), period: t("/mois"), desc: t("Sans engagement"), highlight: false },
  { id: "yearly", label: t("Annuel"), highlight: true, ...(offre
    ? { price: enEuros(OFFRE.prixOffre), period: " " + t("la 1re année"),
        desc: t("au lieu de {prix} · jusqu'au {fin}", { prix: enEuros(OFFRE.prixAnnuel), fin: offre.finLabel }) }
    : { price: enEuros(OFFRE.prixAnnuel), period: t("/an"), desc: t("Économisez {pourcentage} %", { pourcentage: ECONOMIE_ANNUEL }) }) },
];

// Carte d'un niveau : nom, précision (sans compte, prix…), ce qu'il apporte (src/lib/niveaux.json, partagé avec Bob) ; Premium :
// accroche et 3 piliers (résultats, suivi, équipements : argumentaire du 20/12/2026)
function Niveau({ niveau, precision, badge, style, couleur = "#F1F8F2", children }) {
  return (
    <div style={{ borderRadius:18, padding:16, marginBottom:12, display:"flex", flexDirection:"column", gap:6, ...style }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline", gap:8 }}>
        <div style={{ fontSize:18, fontWeight:900, color:couleur }}>{t(niveau.nom)}</div>
        <div style={{ fontSize:12, fontWeight:800, color: couleur === "#F1F8F2" ? "#a5d6a7" : couleur, textAlign:"right" }}>{precision}</div>
      </div>
      {badge && <div style={{ alignSelf:"flex-start", fontSize:11, fontWeight:800, color:"#0d2b1a", background:"#a5d6a7", borderRadius:20, padding:"2px 10px" }}>{badge}</div>}
      {niveau.accroche && <div style={{ fontSize:15, fontWeight:800, color:couleur, lineHeight:1.35 }}>{t(niveau.accroche)}</div>}
      {niveau.intro && <div style={{ fontSize:12, color:"#a5d6a7" }}>{t(niveau.intro)}</div>}
      {niveau.piliers ? niveau.piliers.map(p => (
        <div key={p.titre} style={{ marginTop:2 }}>
          <div style={{ fontSize:13, fontWeight:800, color:couleur }}>{p.icone} {t(p.titre)}</div>
          <div style={{ fontSize:13, lineHeight:1.6, color:"#e8f5e9" }}>{p.avantages.map(a => <div key={a}>✔ {t(a)}</div>)}</div>
        </div>
      )) : (
        <div style={{ fontSize:13, lineHeight:1.7, color:"#e8f5e9" }}>
          {niveau.avantages.map(a => <div key={a}>✔ {t(a)}</div>)}
        </div>
      )}
      {children}
    </div>
  );
}

export default function Subscribe() {
  const navigate = useNavigate();
  const { getToken } = useAuth();
  const { user } = useUser();
  const { profile } = useProfile();
  const { tier, isPaid, isTrial, trialDaysLeft, isLoading } = useSubscription(); // isPaid : abonné, Premium offert ou admin
  const offre = offreEnCours(); // offre saisonnière : annuel à prix réduit la 1re année
  const [selected, setSelected] = useState(offre ? "yearly" : "monthly");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // ── Consentements pré-paiement (mention 2 avocat) ──────────────────────────
  // DÉCOCHÉS PAR DÉFAUT — l'utilisateur DOIT cocher explicitement
  const [acceptedCgv,         setAcceptedCgv]         = useState(false);
  const [demarrageImmediat,   setDemarrageImmediat]   = useState(false);

  const sansRenouvellement = selected === "yearly" && !enFrance(profile);
  const plans = formules(offre);
  const prixOffre = offre && { prix: enEuros(OFFRE.prixOffre), prixNormal: enEuros(OFFRE.prixAnnuel), fin: offre.finLabel };
  const selectedPlan = plans.find(p => p.id === selected);
  const recap = { // récapitulatif de la commande, avant les deux cases
    vars: { formule: selectedPlan.label, prix: selectedPlan.price + selectedPlan.period, prixNormal: enEuros(OFFRE.prixAnnuel) },
    balises: [<strong style={{ color:"#a5d6a7" }} />, <sup style={{ fontSize:7 }} />],
  };
  const canSubscribe = acceptedCgv && demarrageImmediat;

  const handleSubscribe = async () => {
    if (!canSubscribe) {
      setError(t("Vous devez cocher les deux cases pour souscrire."));
      return;
    }

    setLoading(true);
    setError("");

    const echec = t("Le paiement n'a pas pu s'ouvrir : rien n'a été débité. Réessayez dans quelques minutes, ou écrivez-nous à contact@mongazon360.fr.");
    try {
      const token = await getToken();
      const res = await fetch("/api/create-checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          plan:  selected,
          email: user?.primaryEmailAddress?.emailAddress,
          langue: langueActive(),
          // Les deux cases cochées : le serveur refuse le paiement sans elles, puis garde leur date et la version des
          // CGV avec l'abonnement dans Stripe (api/create-checkout.js)
          cgv_accepted_at:           new Date().toISOString(),
          demarrage_immediat_at:     new Date().toISOString(),
        }),
      });
      const { url, error: refus } = await res.json();
      if (url) window.location.href = url;
      else setError(refus ? tMessage(refus) : echec);
    } catch {
      setError(echec);
    }
    setLoading(false);
  };

  // Un compte qui a déjà Premium (abonné, Premium offert ou admin) n'a rien à choisir ici : retour à l'accueil, sans
  // afficher la page (décision de Jordan du 29/10/2026) ; l'essai de 7 jours garde la page pour s'abonner
  if (isLoading) return <div style={appShell} />;
  if (isPaid && !isTrial) return <Navigate to="/" replace />;

  // ── Option C : conformité Google Play ──────────────────────────────────────
  // Dans le TWA Android (app installée depuis le Play Store), on NE propose PAS
  // l'achat Stripe in-app (règle Google Play Billing). On affiche un écran
  // informatif, sans lien ni bouton de paiement (pas d'incitation externe).
  // L'abonnement reste disponible via le navigateur web (mongazon360.fr).
  if (isAndroidTWA()) {
    return (
      <div style={{ ...appShell, fontFamily:"'Nunito','Segoe UI',sans-serif", padding:"48px 20px 40px", overflowY:"auto" }}>
        <div style={{ textAlign:"center", marginBottom:24 }}>
          <img src="/mg360-mascot-transparent.png" alt="Mongazon360" style={{ width:72, height:72, objectFit:"contain", marginBottom:4 }} />
          <div style={{ fontSize:22, fontWeight:800, color:"#a5d6a7", marginTop:8 }}><T texte={"Mongazon360<0>®</0> Premium"} balises={[<sup style={{ fontSize:8 }} />]} /></div>
        </div>

        <div style={{ ...card(), textAlign:"center", padding:"20px 18px" }}>
          <div style={{ fontSize:15, fontWeight:800, color:"#e8f5e9", marginBottom:12 }}>{t("🌿 Continuez à profiter de Mongazon360")}</div>
          <div style={{ fontSize:13, color:"#c8e6c9", lineHeight:1.6 }}>{t("La gestion de votre abonnement Premium se fait depuis votre espace personnel sur notre site web.")}</div>
          <div style={{ fontSize:13, color:"#c8e6c9", lineHeight:1.6, marginTop:12 }}><T texte={"Rendez-vous sur <0>mongazon360.fr</0> depuis votre navigateur pour gérer votre compte."} balises={[<strong style={{ color:"#a5d6a7" }} />]} /></div>
        </div>

        <button
          onClick={() => navigate("/")}
          style={{ background:"rgba(255,255,255,0.1)", border:"1px solid rgba(255,255,255,0.2)", borderRadius:10, padding:"12px", color:"#e8f5e9", cursor:"pointer", fontSize:13, fontWeight:700, width:"100%", marginTop:20 }}
        >{t("← Retour à l'accueil")}</button>
      </div>
    );
  }

  return (
    <div style={{ ...appShell, fontFamily:"'Nunito','Segoe UI',sans-serif", padding:"48px 20px 40px", overflowY:"auto" }}>
      <div style={{ marginBottom:18 }}>
        <div style={{ fontSize:24, fontWeight:900, color:"#F1F8F2" }}>{t("Choisis ton niveau")}</div>
        <div style={{ fontSize:14, color:"#a5d6a7", lineHeight:1.5, marginTop:6 }}>{t("Commence sans compte, crée ton compte gratuit quand tu veux, passe Premium pour tout débloquer.")}</div>
      </div>

      <Niveau niveau={NIVEAUX.visiteur} precision={t(NIVEAUX.visiteur.sousTitre)}
        style={{ background:"rgba(255,255,255,0.06)", border:"1px solid rgba(165,214,167,0.18)" }} />
      <Niveau niveau={NIVEAUX.gratuit} precision={t(NIVEAUX.gratuit.sousTitre)} badge={tier === "free" ? t("Ton niveau") : null}
        style={{ background:"rgba(255,255,255,0.06)", border:"1px solid rgba(102,187,106,0.45)" }}>
        {tier === "free" && (
          <button onClick={() => navigate("/")} style={{ marginTop:6, height:44, borderRadius:12, border:"1px solid rgba(165,214,167,0.4)", background:"transparent", color:"#e8f5e9", fontFamily:"inherit", fontSize:14, fontWeight:800, cursor:"pointer" }}>{t("Rester en gratuit")}</button>
        )}
      </Niveau>
      <Niveau niveau={NIVEAUX.premium} couleur="#ffe082"
        precision={t("{mensuel}/mois · {annuel}/an", { mensuel: enEuros(OFFRE.prixMensuel), annuel: enEuros(OFFRE.prixAnnuel) })}
        badge={isTrial ? tn("Ton essai : encore {n} jour", "Ton essai : encore {n} jours", trialDaysLeft) : null}
        style={{ background:"linear-gradient(160deg,rgba(245,158,11,0.24),rgba(13,43,26,0.94))", border:"2px solid #F59E0B" }}>
        {offre && (
          <div style={{ fontSize:13, color:"#ffe082", background:"rgba(245,158,11,0.16)", borderRadius:10, padding:"8px 10px", lineHeight:1.45, marginTop:4 }}>
            {offre.nom === "hiver"
              ? t("❄️ Offre d'hiver : {prix} la 1re année au lieu de {prixNormal}, jusqu'au {fin}", prixOffre)
              : t("☀️ Offre d'été : {prix} la 1re année au lieu de {prixNormal}, jusqu'au {fin}", prixOffre)}
          </div>
        )}
      </Niveau>

      <div style={{ fontSize:16, fontWeight:900, color:"#ffe082", margin:"8px 0 14px" }}>{t("⭐ Passer Premium")}</div>
      {/* Dit avant de payer : Premium est fait de dates, qui ne valent ni pour un pays non couvert ni pour la montagne */}
      <NoteJardin lieu={profile} />

      {/* ── Sélecteur de plan ──────────────────────────────────────────────── */}
      {offre && (
        <div style={{ background:"rgba(249,168,37,0.12)", border:"1px solid rgba(249,168,37,0.4)", borderRadius:12, padding:"10px 12px", marginBottom:16, fontSize:12, color:"#ffe082", lineHeight:1.5, textAlign:"center" }}>
          {offre.nom === "hiver"
            ? <T texte={"❄️ Offre d'hiver : <0>Premium 1 an à {prix}</0> au lieu de {prixNormal}, jusqu'au {fin}."} vars={prixOffre} balises={[<strong />]} />
            : <T texte={"☀️ Offre d'été : <0>Premium 1 an à {prix}</0> au lieu de {prixNormal}, jusqu'au {fin}."} vars={prixOffre} balises={[<strong />]} />}
        </div>
      )}
      <div style={{ display:"flex", gap:10, marginBottom:16 }}>
        {plans.map(p => (
          <button key={p.id} onClick={() => setSelected(p.id)} style={{
            flex:1, background: selected===p.id ? "rgba(76,175,80,0.2)" : "rgba(255,255,255,0.05)",
            border:`2px solid ${selected===p.id ? "#43a047" : "rgba(255,255,255,0.1)"}`,
            borderRadius:16, padding:"14px 8px", cursor:"pointer", color:"#e8f5e9", textAlign:"center", position:"relative",
          }}>
            {p.highlight && <div style={{ position:"absolute", top:-10, left:"50%", transform:"translateX(-50%)", background: offre ? "#f9a825" : "#43a047", borderRadius:20, padding:"2px 10px", fontSize:10, fontWeight:700, whiteSpace:"nowrap" }}>{offre ? t("🎁 -{pourcentage} %", { pourcentage: Math.round((1 - OFFRE.prixOffre / OFFRE.prixAnnuel) * 100) }) : t("⭐ Populaire")}</div>}
            <div style={{ fontWeight:800, fontSize:14, marginBottom:4 }}>{p.label}</div>
            <div style={{ fontSize:20, fontWeight:800, color:"#a5d6a7" }}>{p.price}</div>
            <div style={{ fontSize:11, color:"#81c784" }}>{p.period}</div>
            <div style={{ fontSize:11, color:"#43a047", marginTop:4, fontWeight:600 }}>{p.desc}</div>
          </button>
        ))}
      </div>

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* MENTIONS LÉGALES OBLIGATOIRES (mention 2 avocat) — AVANT STRIPE      */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      <div style={{ ...card(), background:"rgba(33,150,243,0.06)", border:"1px solid rgba(33,150,243,0.25)", marginBottom:16, padding:16 }}>
        <div style={{ fontSize:11, fontWeight:800, color:"#90caf9", letterSpacing:0.8, marginBottom:10, textTransform:"uppercase" }}>{t("⚖️ Avant de souscrire")}</div>

        {/* Récap de la commande */}
        <div style={{ background:"rgba(0,0,0,0.2)", borderRadius:10, padding:"10px 12px", marginBottom:14, fontSize:12, color:"#e8f5e9" }}>
          {selected === "yearly" && offre && !sansRenouvellement
            ? <T texte={"Vous allez souscrire à <0>Mongazon360<1>®</1> Premium {formule}</0> au prix de <0>{prix}</0>, puis {prixNormal}/an."} {...recap} />
            : <T texte={"Vous allez souscrire à <0>Mongazon360<1>®</1> Premium {formule}</0> au prix de <0>{prix}</0>."} {...recap} />}
          {" "}{sansRenouvellement ? t("Pas de renouvellement : l'abonnement s'arrête tout seul au bout d'un an, et un email vous propose de le reprendre.")
            : selected === "monthly" ? t("Renouvellement automatique chaque mois.") : t("Renouvellement automatique chaque année.")}
          {" "}{!sansRenouvellement && t("Résiliable à tout moment : Premium reste actif jusqu'à la fin de la période payée.")}
        </div>

        {/* ── Case 1 : CGV ────────────────────────────────────────────────── */}
        <div style={{ background: acceptedCgv ? "rgba(76,175,80,0.08)" : "rgba(255,255,255,0.03)", border: `1px solid ${acceptedCgv ? "#43a047" : "rgba(255,255,255,0.1)"}`, borderRadius:10, padding:"10px 12px", marginBottom:10 }}>
          <label style={{ display:"flex", gap:10, alignItems:"flex-start", cursor:"pointer" }}>
            <input type="checkbox" checked={acceptedCgv} onChange={() => setAcceptedCgv(p => !p)}
              style={{ marginTop:3, width:16, height:16, cursor:"pointer", flexShrink:0 }} />
            <div>
              <div style={{ fontSize:12, fontWeight:700, color:"#e8f5e9" }}><T texte={"📋 J'accepte les CGV <0>*</0>"} balises={[<span style={{ color:"#ef9a9a" }} />]} />
              </div>
              <div style={{ fontSize:11, color:"#81c784", marginTop:3, lineHeight:1.5 }}><T texte={"J'ai lu et j'accepte les <0>Conditions Générales de Vente</0> de Mongazon360<1>®</1>."} balises={[<span onClick={(e) => { e.preventDefault(); navigate("/cgv"); }} style={{ color:"#a5d6a7", textDecoration:"underline", cursor:"pointer" }} />, <sup style={{ fontSize:7 }} />]} /></div>
            </div>
          </label>
        </div>

        {/* ── Case 2 : démarrage immédiat, sans perdre les 14 jours ─────────── */}
        <div style={{ background: demarrageImmediat ? "rgba(76,175,80,0.08)" : "rgba(255,255,255,0.03)", border: `1px solid ${demarrageImmediat ? "#43a047" : "rgba(255,255,255,0.1)"}`, borderRadius:10, padding:"10px 12px" }}>
          <label style={{ display:"flex", gap:10, alignItems:"flex-start", cursor:"pointer" }}>
            <input type="checkbox" checked={demarrageImmediat} onChange={() => setDemarrageImmediat(p => !p)}
              style={{ marginTop:3, width:16, height:16, cursor:"pointer", flexShrink:0 }} />
            <div>
              <div style={{ fontSize:12, fontWeight:700, color:"#e8f5e9" }}><T texte={"⚡ Je veux Premium tout de suite <0>*</0>"} balises={[<span style={{ color:"#ef9a9a" }} />]} />
              </div>
              <div style={{ fontSize:11, color:"#81c784", marginTop:3, lineHeight:1.5 }}><T texte={"Je demande que Mongazon360<0>®</0> Premium démarre dès le paiement, sans attendre la fin des 14 jours pendant lesquels je peux changer d'avis."} balises={[<sup style={{ fontSize:7 }} />]} />
              </div>
            </div>
          </label>
        </div>

        {/* ── 14 jours pour changer d'avis : droit, fonction et endroit, annoncés avant la commande ── */}
        <div style={{ fontSize:12, color:"#e8f5e9", marginTop:14, lineHeight:1.6 }}><T texte={"<0>↩️ 14 jours pour changer d'avis.</0> Si Premium ne vous convient pas, le bouton « Renoncer au contrat ici » de vos Paramètres l'arrête et vous êtes remboursé en entier."} balises={[<strong style={{ color:"#a5d6a7" }} />]} /></div>
      </div>

      {/* ── Erreur affichée ─────────────────────────────────────────────────── */}
      {error && (
        <div style={{ background:"rgba(211,47,47,0.2)", border:"1px solid rgba(229,57,53,0.4)", borderRadius:12, padding:"12px 16px", marginBottom:12, fontSize:12, color:"#ef9a9a" }}>
          {error}
        </div>
      )}

      {/* ── Bouton de souscription (désactivé tant que cases pas cochées) ──── */}
      <button
        onClick={handleSubscribe}
        disabled={loading || !canSubscribe}
        style={{
          ...btn.primary,
          opacity: (loading || !canSubscribe) ? 0.5 : 1,
          cursor: (loading || !canSubscribe) ? "not-allowed" : "pointer",
        }}
      >
        {loading
          ? t("⌛ Redirection vers Stripe...")
          : !canSubscribe
            ? t("🔒 Acceptez les conditions ci-dessus")
            : t("💳 S'abonner — {prix}", { prix: selectedPlan.price + selectedPlan.period })
        }
      </button>

      {/* ── Mentions de paiement ────────────────────────────────────────────── */}
      <div style={{ textAlign:"center", fontSize:11, color:"#81c784", marginTop:10, opacity:0.7, lineHeight:1.6 }}><T texte={"🔒 Paiement sécurisé par Stripe<0/>Résiliation possible à tout moment depuis vos Paramètres"} balises={[<br/>]} /></div>

      <LiensContrat />

      {/* ── Champ obligatoire ──────────────────────────────────────────────── */}
      <div style={{ textAlign:"center", fontSize:10, color:"#4a7c5c", marginTop:8 }}>
        <T texte={"<0>*</0> Champs obligatoires"} balises={[<span style={{ color:"#ef9a9a" }} />]} /></div>

      {/* ── Mention marque déposée EUIPO ───────────────────────────────────── */}
      <div style={{ fontSize:9, color:"#3a5c44", textAlign:"center", marginTop:20, lineHeight:1.6 }}><T texte={"© {annee} Mongazon360<0>®</0> — Marque déposée et enregistrée à l'EUIPO"} vars={{ annee: new Date().getFullYear() }} balises={[<sup style={{ fontSize:7 }} />]} /></div>
    </div>
  );
}
