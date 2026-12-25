import { useNavigate } from "react-router-dom";
import { appShell, btn } from "../lib/styles";
import { t, T } from "../lib/langue";

// ════════════════════════════════════════════════════════════════════════════
// SUBSCRIBE SUCCESS — Page de confirmation après paiement Stripe réussi
// URL : /subscribe/success (cf. success_url dans api/create-checkout.js)
// ════════════════════════════════════════════════════════════════════════════

export default function SubscribeSuccess() {
  const navigate = useNavigate();

  return (
    <div style={{ ...appShell, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", padding:32, textAlign:"center" }}>
      <div style={{ fontSize:72, marginBottom:16 }}>🎉</div>

      <div style={{ fontSize:24, fontWeight:800, color:"#a5d6a7", marginBottom:8 }}><T texte={"Bienvenue dans Mongazon360<0>®</0> Premium !"} balises={[<sup style={{ fontSize:12 }} />]} /></div>

      <div style={{ fontSize:14, color:"#81c784", lineHeight:1.7, marginBottom:24, maxWidth:380 }}><T texte={"Votre abonnement est actif.<0/>Profitez dès maintenant de toutes les fonctionnalités Premium :"} balises={[<br/>]} /></div>

      {/* Liste des bénéfices Premium */}
      <div style={{ background:"rgba(76,175,80,0.08)", border:"1px solid rgba(76,175,80,0.25)", borderRadius:14, padding:"14px 18px", marginBottom:28, textAlign:"left", maxWidth:380, width:"100%" }}>
        {[
          t("🤖 Recommandations personnalisées de Bob"),
          t("📍 Météo temps réel + alertes"),
          t("💧 Calcul d'arrosage précis"),
          t("📅 Planning 7 jours adapté météo"),
          t("✅ Historique illimité"),
          t("⚠️ Alertes gel, canicule, orages"),
        ].map(f => (
          <div key={f} style={{ fontSize:13, color:"#e8f5e9", padding:"5px 0" }}>{f}</div>
        ))}
      </div>

      <button onClick={() => navigate("/")} style={{ ...btn.primary, width:"auto", padding:"14px 40px" }}>{t("🌿 Commencer")}</button>

      {/* Rappel résiliation */}
      <div style={{ fontSize:11, color:"#81c784", marginTop:16, opacity:0.8, lineHeight:1.6 }}><T texte={"Vous pouvez gérer ou résilier votre abonnement<0/>à tout moment depuis vos Paramètres.<0/>14 jours pour changer d'avis, remboursé en entier :<0/>bouton « Renoncer au contrat ici » de vos Paramètres."} balises={[<br/>]} /></div>

      {/* Mention marque déposée EUIPO */}
      <div style={{ fontSize:9, color:"#3a5c44", marginTop:32, lineHeight:1.6 }}><T texte={"© {annee} Mongazon360<0>®</0> — Marque déposée et enregistrée à l'EUIPO"} vars={{ annee: new Date().getFullYear() }} balises={[<sup style={{ fontSize:7 }} />]} /></div>
    </div>
  );
}
