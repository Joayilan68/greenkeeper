import { useNavigate } from "react-router-dom";
import { useProfile } from "../lib/useProfile";
import { useSubscription } from "../lib/useSubscription";
import { useWeather } from "../lib/useWeather";
import { useHistory } from "../lib/useHistory";
import { trackAmazonClick } from "../lib/useAmazonProducts";
import { getBudgetTier } from "../lib/selectionProduits";
import { planPrintemps, faitsPlan, marquerPlan } from "../lib/printemps";
import { ajouterAchat, retirerAchat, totalAnnee, plafondBudget, euros } from "../lib/depenses";
import { card, scroll } from "../lib/styles";
import { jourMois, localeActive, T, t } from "../lib/langue";

// Nom du mois (1 à 12) dans la langue choisie : « janvier » en français
const nomMois = (m) => new Date(2000, m - 1, 1).toLocaleDateString(localeActive(), { month: "long" });
const quand = (e) => e.date
  ? t("vers le {date}", { date: jourMois(e.date, "short") })
  : e.mois.length > 1 ? `${nomMois(e.mois[0])}-${nomMois(e.mois[e.mois.length - 1])}` : t("en {mois}", { mois: nomMois(e.mois[0]) });

// Plan de printemps : calendrier et liste d'achats (liens partenaires Amazon), du tableau de bord
// (compte à rebours), de l'onglet Produits en hiver et de la notification de fin d'hiver
export default function Printemps() {
  const navigate = useNavigate();
  const { isPaid } = useSubscription();
  const { profile, saveProfile } = useProfile();
  const { weather } = useWeather();
  const { history } = useHistory();
  if (!profile) return null;

  const tier = isPaid ? getBudgetTier(profile.budget) : "standard";
  const plan = planPrintemps(profile, tier, weather, history);
  const faits = faitsPlan(profile, plan.annee);
  const aAcheter = plan.achats.filter(a => !faits[a.cle]);
  const reste = Math.round(aAcheter.reduce((s, a) => s + a.prix, 0) * 100) / 100;
  const plafond = plafondBudget(profile);
  const budgetRestant = plafond === null ? null
    : plan.annee === new Date().getFullYear() ? Math.max(0, plafond - totalAnnee(profile)) : plafond;

  const acheter = (a) => {
    const p = ajouterAchat(profile, {
      label: `${a.label} · ${a.produit.label}${a.quantite > 1 ? ` ×${a.quantite}` : ""}`, prix: a.prix, cle: a.cle, kit: `printemps-${plan.annee}`,
    });
    saveProfile(marquerPlan(p, plan.annee, a.cle, { statut: "achete", achat: p.achats[p.achats.length - 1].id }));
  };
  const annuler = (a) => {
    const p = faits[a.cle]?.achat ? retirerAchat(profile, faits[a.cle].achat) : profile;
    saveProfile(marquerPlan(p, plan.annee, a.cle, null));
  };

  const lien = { background:"none", border:"none", padding:0, color:"#a5d6a7", fontSize:11, cursor:"pointer", textDecoration:"underline" };

  return (
    <div>
      <div style={{ padding:"48px 20px 16px" }}>
        <div style={{ fontSize:20, fontWeight:800, color:"#F1F8F2" }}>{t("🌱 Mon plan de printemps {annee}", { annee: plan.annee })}</div>
        <div style={{ fontSize:12, color:"#66BB6A", marginTop:2 }}>{t("Zone {zone} · {surface} m²", { zone: plan.zone, surface: plan.surface })}</div>
      </div>
      <div style={scroll}>
        <div style={card()}>
          <div style={{ fontSize:14, fontWeight:800, color:"#F1F8F2", marginBottom:4 }}>{t("📅 Le calendrier")}</div>
          <div style={{ fontSize:11, color:"#81c784", marginBottom:8, lineHeight:1.5 }}>
            {plan.faite ? t("Dates calculées à partir de ta 1re tonte, notée le {date}.", { date: jourMois(plan.tonte) })
              : plan.ecart === null
              ? t("Dates d'une année normale dans ta zone. À partir du 1er février, la 1re tonte et les gestes qui en dépendent s'ajustent à la météo de ton jardin.")
              : t("La 1re tonte et les gestes qui en dépendent sont ajustés chaque jour à la météo de ton jardin.")}
            {" "}{t("Le jour venu, « Aujourd'hui » te dit si le temps s'y prête.")}
          </div>
          {plan.etapes.map(e => (
            <div key={e.cle} style={{ display:"flex", gap:10, padding:"8px 0", borderBottom:"1px solid rgba(255,255,255,0.06)", opacity: e.passee ? 0.45 : 1 }}>
              <span style={{ fontSize:18 }}>{e.icone}</span>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ display:"flex", justifyContent:"space-between", gap:8 }}>
                  <span style={{ fontSize:13, fontWeight:700, color:"#e8f5e9" }}>{t(e.label)}</span>
                  <span style={{ fontSize:11, fontWeight:700, color:"#a5d6a7", whiteSpace:"nowrap" }}>{quand(e)}</span>
                </div>
                <div style={{ fontSize:11, color:"#81c784", lineHeight:1.5, marginTop:2 }}>{t(e.detail, e.vars)}</div>
              </div>
            </div>
          ))}
        </div>

        <div style={card()}>
          <div style={{ fontSize:14, fontWeight:800, color:"#F1F8F2", marginBottom:4 }}>{t("🛒 Ma liste d'achats")}</div>
          <div style={{ fontSize:11, color:"#81c784", marginBottom:6, lineHeight:1.5 }}>{isPaid ? t("Quantités pour {surface} m², gamme selon ton budget. Coche ce que tu as déjà : la liste et le budget s'ajustent.", { surface: plan.surface }) : t("Quantités pour {surface} m², gamme selon le catalogue standard. Coche ce que tu as déjà : la liste et le budget s'ajustent.", { surface: plan.surface })}</div>
          <div style={{ fontSize:10, color:"#fde68a", marginBottom:6, lineHeight:1.5 }}><T texte={"Liens partenaires Amazon : Mongazon360<0>®</0> perçoit une commission sur les achats éligibles, sans surcoût pour toi. Prix indicatifs, le prix réel est celui d'Amazon."} balises={[<sup style={{ fontSize:7 }} />]} /></div>
          {plan.achats.map(a => {
            const fait = faits[a.cle];
            return (
              <div key={a.cle} style={{ padding:"10px 0", borderBottom:"1px solid rgba(255,255,255,0.06)" }}>
                <div style={{ display:"flex", alignItems:"center", gap:10, opacity: fait ? 0.5 : 1 }}>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:12, fontWeight:700, color:"#e8f5e9", textDecoration: fait ? "line-through" : "none" }}>
                      {a.label}{a.quantite > 1 ? ` ×${a.quantite}` : ""}{a.optionnel ? <span style={{ fontWeight:400, color:"#81c784" }}> · {t(a.optionnel)}</span> : null}
                    </div>
                    <div style={{ fontSize:11, color:"#81c784", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{a.produit.label}</div>
                    {a.zones && <div style={{ fontSize:10, color:"#66BB6A" }}>{t("Pour les zones abîmées (~30 % de la pelouse)")}</div>}
                    {a.phyto && <div style={{ fontSize:10, color:"#ef9a9a" }}>{t("Lire l'étiquette et respecter les doses (gamme jardin EAJ)")}</div>}
                  </div>
                  <span style={{ fontSize:12, color:"#a5d6a7", fontWeight:700, whiteSpace:"nowrap" }}>~{euros(a.prix)}</span>
                  {!fait && (
                    <button onClick={() => { trackAmazonClick(a.cle, null, 0); window.open(a.produit.url, "_blank", "noopener,noreferrer"); }}
                      style={{ background:"#FF9900", border:"none", borderRadius:8, padding:"7px 10px", color:"#111", fontSize:11, fontWeight:700, cursor:"pointer", whiteSpace:"nowrap" }}>{t("🛒 Amazon")}</button>
                  )}
                </div>
                <div style={{ display:"flex", gap:14, marginTop:6 }}>
                  {fait ? (
                    <>
                      <span style={{ fontSize:11, color:"#66BB6A", fontWeight:700 }}>
                        {fait.statut === "achete" ? t("✓ Acheté, noté dans tes dépenses") : a.optionnel ? t("✓ Pas besoin ou déjà là") : t("✓ Tu en as déjà")}
                      </span>
                      <button onClick={() => annuler(a)} style={lien}>{t("Annuler")}</button>
                    </>
                  ) : (
                    <>
                      <button onClick={() => acheter(a)} style={lien}>{t("✓ Je l'ai acheté")}</button>
                      <button onClick={() => saveProfile(marquerPlan(profile, plan.annee, a.cle, { statut: "deja" }))} style={lien}>
                        {a.optionnel ? t("Pas besoin / j'en ai déjà") : t("J'en ai déjà")}
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
          <div style={{ marginTop:10, fontSize:13, fontWeight:800, color:"#F1F8F2" }}>
            {aAcheter.length ? t("Reste à acheter ~{montant}", { montant: euros(reste) }) : t("✅ Tout est prêt pour le printemps")}
          </div>
          {budgetRestant !== null && (
            <div style={{ fontSize:11, color: reste > budgetRestant ? "#f9a825" : "#81c784", marginTop:4, lineHeight:1.5 }}>
              {plan.annee === new Date().getFullYear()
                ? t("Budget restant cette année : {montant}.", { montant: euros(budgetRestant) })
                : t("Ton budget {annee} : {montant}.", { annee: plan.annee, montant: euros(plafond) })}
              {reste > budgetRestant && aAcheter.length ? " " + t("La liste le dépasse : l'essentiel d'abord (engrais, semences), le matériel peut attendre ou s'emprunter.") : ""}
            </div>
          )}
        </div>

        <div onClick={() => navigate("/")} style={{ textAlign:"center", fontSize:12, color:"#81c784", textDecoration:"underline", cursor:"pointer", margin:"8px 0 24px" }}>{t("Retour au tableau de bord")}</div>
      </div>
    </div>
  );
}
