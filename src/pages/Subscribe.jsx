import { useState } from "react";
import { useNavigate, Navigate } from "react-router-dom";
import { useAuth, useUser } from "@clerk/clerk-react";
import { appShell, btn, card } from "../lib/styles";
import { isAndroidTWA } from "../lib/platform";
import { useSubscription } from "../lib/useSubscription";
import NIVEAUX from "../lib/niveaux.json";
import { OFFRE, offreEnCours, enEuros } from "../lib/offreSaison";

// ════════════════════════════════════════════════════════════════════════════
// CHOISIR SON NIVEAU — les 3 niveaux (refonte, décision de Jordan du 26/10/2026), puis la souscription Premium
// (avant Stripe Checkout) ; un compte qui a déjà Premium n'y arrive jamais (décision du 29/10/2026)
// ════════════════════════════════════════════════════════════════════════════
// Conforme aux exigences avocat (Cabinet Victoris) :
//   Mention 2 — Checkbox renonciation droit de rétractation 14j (décochée par défaut)
//
// Article L.221-28 du Code de la consommation :
//   Pour un service entièrement exécuté avant 14 jours (= accès Premium dès paiement),
//   le client doit EXPLICITEMENT renoncer à son droit de rétractation.
//   Sans cette renonciation, il peut annuler et demander remboursement sous 14 jours.
// ════════════════════════════════════════════════════════════════════════════

// Prix : src/lib/offreSaison.json (économie de l'annuel calculée sur 12 mois au prix mensuel)
const PLANS = [
  { id: "monthly", label: "Mensuel", price: enEuros(OFFRE.prixMensuel), period: "/mois", desc: "Sans engagement", highlight: false },
  { id: "yearly",  label: "Annuel",  price: enEuros(OFFRE.prixAnnuel),  period: "/an",
    desc: `Économisez ${Math.round((1 - OFFRE.prixAnnuel / (OFFRE.prixMensuel * 12)) * 100)} %`, highlight: true },
];

// Carte d'un niveau : nom, précision (sans compte, prix…), ce qu'il apporte (src/lib/niveaux.json, partagé avec Bob) ; Premium :
// accroche et 3 piliers (résultats, suivi, équipements : argumentaire du 20/12/2026)
function Niveau({ niveau, precision, badge, style, couleur = "#F1F8F2", children }) {
  return (
    <div style={{ borderRadius:18, padding:16, marginBottom:12, display:"flex", flexDirection:"column", gap:6, ...style }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline", gap:8 }}>
        <div style={{ fontSize:18, fontWeight:900, color:couleur }}>{niveau.nom}</div>
        <div style={{ fontSize:12, fontWeight:800, color: couleur === "#F1F8F2" ? "#a5d6a7" : couleur, textAlign:"right" }}>{precision}</div>
      </div>
      {badge && <div style={{ alignSelf:"flex-start", fontSize:11, fontWeight:800, color:"#0d2b1a", background:"#a5d6a7", borderRadius:20, padding:"2px 10px" }}>{badge}</div>}
      {niveau.accroche && <div style={{ fontSize:15, fontWeight:800, color:couleur, lineHeight:1.35 }}>{niveau.accroche}</div>}
      {niveau.intro && <div style={{ fontSize:12, color:"#a5d6a7" }}>{niveau.intro}</div>}
      {niveau.piliers ? niveau.piliers.map(p => (
        <div key={p.titre} style={{ marginTop:2 }}>
          <div style={{ fontSize:13, fontWeight:800, color:couleur }}>{p.icone} {p.titre}</div>
          <div style={{ fontSize:13, lineHeight:1.6, color:"#e8f5e9" }}>{p.avantages.map(a => <div key={a}>✔ {a}</div>)}</div>
        </div>
      )) : (
        <div style={{ fontSize:13, lineHeight:1.7, color:"#e8f5e9" }}>
          {niveau.avantages.map(a => <div key={a}>✔ {a}</div>)}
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
  const { tier, isPaid, isTrial, trialDaysLeft, isLoading } = useSubscription(); // isPaid : abonné, Premium offert ou admin
  const offre = offreEnCours(); // offre saisonnière : annuel à prix réduit la 1re année
  const [selected, setSelected] = useState(offre ? "yearly" : "monthly");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // ── Consentements pré-paiement (mention 2 avocat) ──────────────────────────
  // DÉCOCHÉS PAR DÉFAUT — l'utilisateur DOIT cocher explicitement
  const [acceptedCgv,         setAcceptedCgv]         = useState(false);
  const [acceptedRetractation, setAcceptedRetractation] = useState(false);

  const plans = PLANS.map(p => p.id === "yearly" && offre
    ? { ...p, price: enEuros(OFFRE.prixOffre), period: " la 1re année", desc: `au lieu de ${enEuros(OFFRE.prixAnnuel)} · jusqu'au ${offre.finLabel}` }
    : p);
  const selectedPlan = plans.find(p => p.id === selected);
  const canSubscribe = acceptedCgv && acceptedRetractation;

  const handleSubscribe = async () => {
    if (!canSubscribe) {
      setError("Vous devez accepter les CGV et renoncer au droit de rétractation pour souscrire.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const token = await getToken();
      const res = await fetch("/api/create-checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          plan:  selected,
          email: user?.primaryEmailAddress?.emailAddress,
          // Les deux cases cochées : le serveur refuse le paiement sans elles, puis garde leur date et la version des
          // CGV avec l'abonnement dans Stripe (api/create-checkout.js)
          cgv_accepted_at:           new Date().toISOString(),
          retractation_waived_at:    new Date().toISOString(),
        }),
      });
      if (!res.ok) throw new Error("Erreur serveur");
      const { url, error: apiError } = await res.json();
      if (apiError) throw new Error(apiError);
      if (url) window.location.href = url;
      else throw new Error("URL de paiement manquante");
    } catch (e) {
      setError("Erreur : " + e.message + ". Vérifiez la configuration Stripe.");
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
          <div style={{ fontSize:22, fontWeight:800, color:"#a5d6a7", marginTop:8 }}>
            Mongazon360<sup style={{ fontSize:8 }}>®</sup> Premium
          </div>
        </div>

        <div style={{ ...card(), textAlign:"center", padding:"20px 18px" }}>
          <div style={{ fontSize:15, fontWeight:800, color:"#e8f5e9", marginBottom:12 }}>
            🌿 Continuez à profiter de Mongazon360
          </div>
          <div style={{ fontSize:13, color:"#c8e6c9", lineHeight:1.6 }}>
            La gestion de votre abonnement Premium se fait depuis votre espace
            personnel sur notre site web.
          </div>
          <div style={{ fontSize:13, color:"#c8e6c9", lineHeight:1.6, marginTop:12 }}>
            Rendez-vous sur <strong style={{ color:"#a5d6a7" }}>mongazon360.fr</strong> depuis
            votre navigateur pour gérer votre compte.
          </div>
        </div>

        <button
          onClick={() => navigate("/")}
          style={{ background:"rgba(255,255,255,0.1)", border:"1px solid rgba(255,255,255,0.2)", borderRadius:10, padding:"12px", color:"#e8f5e9", cursor:"pointer", fontSize:13, fontWeight:700, width:"100%", marginTop:20 }}
        >
          ← Retour à l'accueil
        </button>
      </div>
    );
  }

  return (
    <div style={{ ...appShell, fontFamily:"'Nunito','Segoe UI',sans-serif", padding:"48px 20px 40px", overflowY:"auto" }}>
      <div style={{ marginBottom:18 }}>
        <div style={{ fontSize:24, fontWeight:900, color:"#F1F8F2" }}>Choisis ton niveau</div>
        <div style={{ fontSize:14, color:"#a5d6a7", lineHeight:1.5, marginTop:6 }}>
          Commence sans compte, crée ton compte gratuit quand tu veux, passe Premium pour tout débloquer.
        </div>
      </div>

      <Niveau niveau={NIVEAUX.visiteur} precision={NIVEAUX.visiteur.sousTitre}
        style={{ background:"rgba(255,255,255,0.06)", border:"1px solid rgba(165,214,167,0.18)" }} />
      <Niveau niveau={NIVEAUX.gratuit} precision={NIVEAUX.gratuit.sousTitre} badge={tier === "free" ? "Ton niveau" : null}
        style={{ background:"rgba(255,255,255,0.06)", border:"1px solid rgba(102,187,106,0.45)" }}>
        {tier === "free" && (
          <button onClick={() => navigate("/")} style={{ marginTop:6, height:44, borderRadius:12, border:"1px solid rgba(165,214,167,0.4)", background:"transparent", color:"#e8f5e9", fontFamily:"inherit", fontSize:14, fontWeight:800, cursor:"pointer" }}>
            Rester en gratuit
          </button>
        )}
      </Niveau>
      <Niveau niveau={NIVEAUX.premium} couleur="#ffe082"
        precision={`${enEuros(OFFRE.prixMensuel)}/mois · ${enEuros(OFFRE.prixAnnuel)}/an`}
        badge={isTrial ? `Ton essai : encore ${trialDaysLeft} jour${trialDaysLeft > 1 ? "s" : ""}` : null}
        style={{ background:"linear-gradient(160deg,rgba(245,158,11,0.24),rgba(13,43,26,0.94))", border:"2px solid #F59E0B" }}>
        {offre && (
          <div style={{ fontSize:13, color:"#ffe082", background:"rgba(245,158,11,0.16)", borderRadius:10, padding:"8px 10px", lineHeight:1.45, marginTop:4 }}>
            {offre.nom === "hiver" ? "❄️ Offre d'hiver" : "☀️ Offre d'été"} : {enEuros(OFFRE.prixOffre)} la 1re année au lieu de {enEuros(OFFRE.prixAnnuel)}, jusqu'au {offre.finLabel}
          </div>
        )}
      </Niveau>

      <div style={{ fontSize:16, fontWeight:900, color:"#ffe082", margin:"8px 0 14px" }}>⭐ Passer Premium</div>

      {/* ── Sélecteur de plan ──────────────────────────────────────────────── */}
      {offre && (
        <div style={{ background:"rgba(249,168,37,0.12)", border:"1px solid rgba(249,168,37,0.4)", borderRadius:12, padding:"10px 12px", marginBottom:16, fontSize:12, color:"#ffe082", lineHeight:1.5, textAlign:"center" }}>
          {offre.nom === "hiver" ? "❄️ Offre d'hiver" : "☀️ Offre d'été"} : <strong>Premium 1 an à {enEuros(OFFRE.prixOffre)}</strong> au lieu de {enEuros(OFFRE.prixAnnuel)}, jusqu'au {offre.finLabel}.
        </div>
      )}
      <div style={{ display:"flex", gap:10, marginBottom:16 }}>
        {plans.map(p => (
          <button key={p.id} onClick={() => setSelected(p.id)} style={{
            flex:1, background: selected===p.id ? "rgba(76,175,80,0.2)" : "rgba(255,255,255,0.05)",
            border:`2px solid ${selected===p.id ? "#43a047" : "rgba(255,255,255,0.1)"}`,
            borderRadius:16, padding:"14px 8px", cursor:"pointer", color:"#e8f5e9", textAlign:"center", position:"relative",
          }}>
            {p.highlight && <div style={{ position:"absolute", top:-10, left:"50%", transform:"translateX(-50%)", background: offre ? "#f9a825" : "#43a047", borderRadius:20, padding:"2px 10px", fontSize:10, fontWeight:700, whiteSpace:"nowrap" }}>{offre ? `🎁 -${Math.round((1 - OFFRE.prixOffre / OFFRE.prixAnnuel) * 100)} %` : "⭐ Populaire"}</div>}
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
        <div style={{ fontSize:11, fontWeight:800, color:"#90caf9", letterSpacing:0.8, marginBottom:10, textTransform:"uppercase" }}>
          ⚖️ Avant de souscrire
        </div>

        {/* Récap de la commande */}
        <div style={{ background:"rgba(0,0,0,0.2)", borderRadius:10, padding:"10px 12px", marginBottom:14, fontSize:12, color:"#e8f5e9" }}>
          Vous allez souscrire à <strong style={{ color:"#a5d6a7" }}>Mongazon360<sup style={{ fontSize:7 }}>®</sup> Premium {selectedPlan.label}</strong> au prix de <strong style={{ color:"#a5d6a7" }}>{selectedPlan.price}{selectedPlan.period}</strong>{selected === "yearly" && offre && <>, puis {enEuros(OFFRE.prixAnnuel)}/an</>}.
          {selected === "monthly" ? " Renouvellement automatique chaque mois." : " Renouvellement automatique chaque année."} Résiliable à tout moment : Premium reste actif jusqu'à la fin de la période payée.
        </div>

        {/* ── Case 1 : CGV ────────────────────────────────────────────────── */}
        <div style={{ background: acceptedCgv ? "rgba(76,175,80,0.08)" : "rgba(255,255,255,0.03)", border: `1px solid ${acceptedCgv ? "#43a047" : "rgba(255,255,255,0.1)"}`, borderRadius:10, padding:"10px 12px", marginBottom:10 }}>
          <label style={{ display:"flex", gap:10, alignItems:"flex-start", cursor:"pointer" }}>
            <input type="checkbox" checked={acceptedCgv} onChange={() => setAcceptedCgv(p => !p)}
              style={{ marginTop:3, width:16, height:16, cursor:"pointer", flexShrink:0 }} />
            <div>
              <div style={{ fontSize:12, fontWeight:700, color:"#e8f5e9" }}>
                📋 J'accepte les CGV <span style={{ color:"#ef9a9a" }}>*</span>
              </div>
              <div style={{ fontSize:11, color:"#81c784", marginTop:3, lineHeight:1.5 }}>
                J'ai lu et j'accepte les{" "}
                <span onClick={(e) => { e.preventDefault(); navigate("/cgv"); }} style={{ color:"#a5d6a7", textDecoration:"underline", cursor:"pointer" }}>
                  Conditions Générales de Vente
                </span>{" "}de Mongazon360<sup style={{ fontSize:7 }}>®</sup>.
              </div>
            </div>
          </label>
        </div>

        {/* ── Case 2 : Renonciation droit de rétractation (mention 2 AVOCAT) ── */}
        <div style={{ background: acceptedRetractation ? "rgba(76,175,80,0.08)" : "rgba(245,158,11,0.05)", border: `1px solid ${acceptedRetractation ? "#43a047" : "rgba(245,158,11,0.3)"}`, borderRadius:10, padding:"10px 12px" }}>
          <label style={{ display:"flex", gap:10, alignItems:"flex-start", cursor:"pointer" }}>
            <input type="checkbox" checked={acceptedRetractation} onChange={() => setAcceptedRetractation(p => !p)}
              style={{ marginTop:3, width:16, height:16, cursor:"pointer", flexShrink:0 }} />
            <div>
              <div style={{ fontSize:12, fontWeight:700, color:"#e8f5e9" }}>
                ⚖️ Je renonce au droit de rétractation de 14 jours <span style={{ color:"#ef9a9a" }}>*</span>
              </div>
              <div style={{ fontSize:11, color:"#81c784", marginTop:3, lineHeight:1.5 }}>
                Je demande expressément la fourniture immédiate de Mongazon360<sup style={{ fontSize:7 }}>®</sup> Premium dès le paiement, et reconnais que cette demande entraîne la <strong style={{ color:"#fbbf24" }}>perte de mon droit de rétractation de 14 jours</strong> prévu à l'article L.221-28 du Code de la consommation.
                <br/><br/>
                <span style={{ color:"#81c784", fontStyle:"italic" }}>
                  Sans cette renonciation, l'abonnement ne peut pas démarrer immédiatement.
                </span>
              </div>
            </div>
          </label>
        </div>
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
          ? "⌛ Redirection vers Stripe..."
          : !canSubscribe
            ? "🔒 Acceptez les conditions ci-dessus"
            : `💳 S'abonner — ${selectedPlan.price}${selectedPlan.period}`
        }
      </button>

      {/* ── Mentions de paiement ────────────────────────────────────────────── */}
      <div style={{ textAlign:"center", fontSize:11, color:"#81c784", marginTop:10, opacity:0.7, lineHeight:1.6 }}>
        🔒 Paiement sécurisé par Stripe<br/>
        Résiliation possible à tout moment depuis vos Paramètres
      </div>

      {/* ── Champ obligatoire ──────────────────────────────────────────────── */}
      <div style={{ textAlign:"center", fontSize:10, color:"#4a7c5c", marginTop:8 }}>
        <span style={{ color:"#ef9a9a" }}>*</span> Champs obligatoires
      </div>

      {/* ── Mention marque déposée EUIPO ───────────────────────────────────── */}
      <div style={{ fontSize:9, color:"#3a5c44", textAlign:"center", marginTop:20, lineHeight:1.6 }}>
        © {new Date().getFullYear()} Mongazon360<sup style={{ fontSize:7 }}>®</sup> — Marque déposée et enregistrée à l'EUIPO
      </div>
    </div>
  );
}
