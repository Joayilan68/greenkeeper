import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useProfile } from "../lib/useProfile";
import { useSubscription } from "../lib/useSubscription";
import { useWeather } from "../lib/useWeather";
import { useHistory } from "../lib/useHistory";
import BoutonAmazon from "../components/BoutonAmazon";
import EtapesPrintemps from "../components/EtapesPrintemps";
import MentionAmazon from "../components/MentionAmazon";
import NoteJardin from "../components/NoteJardin";
import PrixPaye from "../components/PrixPaye";
import { liensAmazon } from "../lib/planEntretien";
import { getBudgetTier } from "../lib/selectionProduits";
import { planPrintemps, faitsPlan, marquerPlan } from "../lib/printemps";
import { ajouterAchat, budgetAPrevoir, retirerAchat, totalAnnee, plafondBudget, euros } from "../lib/depenses";
import { card, scroll } from "../lib/styles";
import { jourMois, t } from "../lib/langue";

// Plan de printemps : calendrier et liste d'achats (liens partenaires Amazon), du tableau de bord
// (compte à rebours), de l'onglet Produits en hiver et de la notification de fin d'hiver
export default function Printemps() {
  const navigate = useNavigate();
  const { isPaid } = useSubscription();
  const { profile, saveProfile } = useProfile();
  const { weather } = useWeather();
  const { history } = useHistory();
  const [achat, setAchat] = useState(null); // ligne dont « Je l'ai acheté » est ouvert
  if (!profile) return null;

  const tier = isPaid ? getBudgetTier(profile.budget) : "standard";
  const plan = planPrintemps(profile, tier, weather, history);
  const faits = faitsPlan(profile, plan.annee);
  const aAcheter = plan.achats.filter(a => !faits[a.cle]);
  const reste = aAcheter.reduce((s, a) => s + a.prix, 0), budget = budgetAPrevoir(aAcheter);
  const plafond = plafondBudget(profile);
  const budgetRestant = plafond === null ? null
    : plan.annee === new Date().getFullYear() ? Math.max(0, plafond - totalAnnee(profile)) : plafond;

  // Acheté : noté dans les dépenses avec le prix payé, ou seulement coché
  const acheter = (a, prix) => {
    const p = prix > 0 ? ajouterAchat(profile, {
      label: `${a.label} · ${a.produit.label}${a.quantite > 1 ? ` ×${a.quantite}` : ""}`, prix, cle: a.cle, kit: `printemps-${plan.annee}`,
    }) : profile;
    saveProfile(marquerPlan(p, plan.annee, a.cle, { statut: "achete", ...(prix > 0 && { achat: p.achats[p.achats.length - 1].id }) }));
    setAchat(null);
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
        <div style={{ fontSize:12, color:"#66BB6A", marginTop:2 }}>{plan.zone} · {plan.surface} m²</div>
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
          <NoteJardin lieu={profile} decalage />
          <EtapesPrintemps etapes={plan.etapes} />
        </div>

        <div style={card()}>
          <div style={{ fontSize:14, fontWeight:800, color:"#F1F8F2", marginBottom:4 }}>{t("🛒 Ma liste d'achats")}</div>
          <div style={{ fontSize:11, color:"#81c784", marginBottom:6, lineHeight:1.5 }}>{isPaid ? t("Quantités pour {surface} m², gamme selon ton budget. Coche ce que tu as déjà : la liste et le budget s'ajustent.", { surface: plan.surface }) : t("Quantités pour {surface} m², gamme selon le catalogue standard. Coche ce que tu as déjà : la liste et le budget s'ajustent.", { surface: plan.surface })}</div>
          {liensAmazon(profile) && <MentionAmazon style={{ marginBottom:6 }} />}
          {plan.achats.map(a => {
            const fait = faits[a.cle];
            return (
              <div key={a.cle} style={{ padding:"10px 0", borderBottom:"1px solid rgba(255,255,255,0.06)" }}>
                <div style={{ display:"flex", alignItems:"center", gap:10, opacity: fait ? 0.5 : 1 }}>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:12, fontWeight:700, color:"#e8f5e9", textDecoration: fait ? "line-through" : "none" }}>
                      {t(a.label)}{a.quantite > 1 ? ` ×${a.quantite}` : ""}{a.optionnel ? <span style={{ fontWeight:400, color:"#81c784" }}> · {t(a.optionnel)}</span> : null}
                    </div>
                    <div style={{ fontSize:11, color:"#81c784", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{t(a.produit.label)}</div>
                    {a.zones && <div style={{ fontSize:10, color:"#66BB6A" }}>{t("Pour les zones abîmées (~30 % de la pelouse)")}</div>}
                    {a.phyto && <div style={{ fontSize:10, color:"#ef9a9a" }}>{t("Lire l'étiquette et respecter les doses (gamme jardin EAJ)")}</div>}
                  </div>
                  {!fait && <BoutonAmazon cle={a.cle} produit={a.produit} profile={profile} />}
                </div>
                {!fait && achat === a.cle ? <PrixPaye facultatif onNoter={(prix) => acheter(a, prix)} onAnnuler={() => setAchat(null)} /> : (
                  <div style={{ display:"flex", gap:14, marginTop:6 }}>
                    {fait ? (
                      <>
                        <span style={{ fontSize:11, color:"#66BB6A", fontWeight:700 }}>
                          {fait.achat ? t("✓ Acheté, noté dans tes dépenses") : fait.statut === "achete" ? t("✓ Acheté") : a.optionnel ? t("✓ Pas besoin ou déjà là") : t("✓ Tu en as déjà")}
                        </span>
                        <button onClick={() => annuler(a)} style={lien}>{t("Annuler")}</button>
                      </>
                    ) : (
                      <>
                        <button onClick={() => setAchat(a.cle)} style={lien}>{t("✓ Je l'ai acheté")}</button>
                        <button onClick={() => saveProfile(marquerPlan(profile, plan.annee, a.cle, { statut: "deja" }))} style={lien}>
                          {a.optionnel ? t("Pas besoin / j'en ai déjà") : t("J'en ai déjà")}
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {!aAcheter.length && <div style={{ marginTop:10, fontSize:13, fontWeight:800, color:"#F1F8F2" }}>{t("✅ Tout est prêt pour le printemps")}</div>}
          {budget && (
            <div style={{ marginTop:10 }}>
              <div style={{ fontSize:13, fontWeight:800, color:"#F1F8F2" }}>{t("Budget à prévoir : {min} à {max}", budget)}</div>
              <div style={{ fontSize:10, color:"#81c784", marginTop:2 }}>{t("Estimation : les prix changent selon la marque et le vendeur.")}</div>
            </div>
          )}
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
