// src/pages/PrintempsVisiteur.jsx
// Plan de printemps d'un visiteur, sans compte (29/12/2026 : le bouton « Voir mon plan de printemps » du site menait à la création de
// compte, où deux visiteurs s'étaient arrêtés la veille). Mêmes dates et même liste d'achats que la page du compte
// (src/lib/printemps.js), pour sa commune (celle de l'accueil et de la page « Le calendrier de ma pelouse », gardée sur son appareil)
// ou pour la région choisie sur cette page (?region=…). Ensuite seulement : le compte gratuit ou l'alerte par email.
import { useEffect, useState } from "react";
import AlerteTonte from "../components/AlerteTonte";
import BarreVisiteur from "../components/BarreVisiteur";
import BoutonAmazon from "../components/BoutonAmazon";
import ChoixCommune, { CommuneChoisie } from "../components/ChoixCommune";
import EtapesPrintemps from "../components/EtapesPrintemps";
import Lien from "../components/Lien";
import { communeVisiteur, garderCommuneVisiteur } from "../lib/communes";
import { insecables } from "../lib/conseilsApp";
import { euros } from "../lib/depenses";
import { trackFunnel } from "../lib/funnel";
import { langueActive, T, t } from "../lib/langue";
import { enMontagne, liensAmazon, paysCouvert, zoneMeteo } from "../lib/planEntretien";
import { compteARebours, planPrintemps } from "../lib/printemps";
import { appShell, btn, card } from "../lib/styles";
import ZONES from "../lib/zonesGazon.json";

const REGIONS = Object.keys(ZONES).filter(z => !ZONES[z].horsFrance);
const titre = { fontSize:15, fontWeight:800, color:"#F1F8F2", margin:"0 0 6px" };
const texte = { fontSize:13, lineHeight:1.55, color:"#A5D6A7", margin:"0 0 10px" };
const petit = { fontSize:11, lineHeight:1.5, color:"#81c784" };

// Région choisie sur la page « Le calendrier de ma pelouse », sinon commune déjà donnée sur cet appareil
function lieuDeDepart() {
  const region = new URLSearchParams(window.location.search).get("region");
  return REGIONS.includes(region) ? { regionChoisie: region } : communeVisiteur();
}

export default function PrintempsVisiteur() {
  const [lieu, setLieu] = useState(lieuDeDepart);
  const [enPanne, setEnPanne] = useState(null); // commune tapée quand la recherche ne répond pas
  const [meteo, setMeteo] = useState(null);
  const [saisie, setSaisie] = useState("100");
  const zone = lieu?.lat ? zoneMeteo(lieu) : null;

  // La 1re tonte ne suit la météo de la commune que du 1er février au 30 avril (api/premiereTonte.cjs)
  useEffect(() => {
    const mois = new Date().getMonth() + 1;
    if (!zone || zone === "hors" || mois < 2 || mois > 4) return;
    let actuel = true;
    fetch(`/api/weather?lat=${lieu.lat}&lon=${lieu.lon}&premium=false&zone=${zone}`).then(r => r.json())
      .then(({ daily }) => actuel && setMeteo({ premiere_tonte: daily.premiere_tonte })).catch(() => {}); // sinon, dates d'une année normale
    return () => { actuel = false; };
  }, [lieu?.lat, lieu?.lon, zone]);

  const choisir = (c) => {
    if (c?.aVerifier) return setEnPanne(c);
    if (c?.lat) garderCommuneVisiteur(c);
    setEnPanne(null); setMeteo(null); setLieu(c);
  };

  const surface = Math.min(5000, Math.max(10, Number(saisie) || 100));
  const plan = lieu && paysCouvert(lieu) ? planPrintemps({ ...lieu, surface }, "standard", meteo) : null;
  const jours = plan && !enMontagne(lieu) ? compteARebours(lieu, meteo)?.jours : 0;
  const region = lieu?.regionChoisie;

  return (
    <div style={{ ...appShell, minHeight:"100vh" }}>
      <main style={{ maxWidth:480, margin:"0 auto", padding:"24px 16px 110px" }}>
        <h1 style={{ fontSize:20, fontWeight:900, color:"#F1F8F2", margin:"0 2px 12px" }}>{plan ? t("🌱 Ton plan de printemps {annee}", { annee: plan.annee }) : t("🌱 Ton plan de printemps")}</h1>

        {region ? <CommuneChoisie lieu={plan.zone} detail={ZONES[region].regions} action={t("Modifier")} onAction={() => choisir(null)} />
          : <ChoixCommune commune={lieu || enPanne} onChange={choisir} panne={t("⚠️ La recherche ne répond pas : réessaie dans un instant.")} />}
        {!lieu && langueActive() === "fr" && (
          <div style={{ display:"flex", flexWrap:"wrap", alignItems:"center", gap:8, margin:"4px 0 14px" }}>
            <span style={{ fontSize:13, color:"#A5D6A7" }}>{t("ou ta région :")}</span>
            {REGIONS.map(z => (
              <button key={z} type="button" onClick={() => choisir({ regionChoisie: z })} style={{ ...btn.ghost, width:"auto", borderRadius:999, padding:"8px 14px", fontSize:13 }}>{t(ZONES[z].label)}</button>
            ))}
          </div>
        )}

        {plan && (
          <>
            <div style={card()}>
              <h2 style={titre}>{t("📅 Le calendrier")}</h2>
              <p style={{ ...petit, margin:"0 0 8px" }}>{plan.ecart === null
                ? t("Dates d'une année normale : un hiver doux les avance, un printemps froid les retarde.")
                : t("La 1re tonte et les gestes qui en dépendent sont ajustés chaque jour à la météo de ton jardin.")}</p>
              <EtapesPrintemps etapes={plan.etapes} />
            </div>

            <div data-tuile="visiteur-plan-garder" style={{ ...card(), background:"linear-gradient(135deg,rgba(46,125,50,0.35),rgba(13,43,26,0.9))", border:"1px solid rgba(102,187,106,0.45)" }}>
              <h2 style={titre}>{t("Garde ton plan")}</h2>
              <p style={texte}>{insecables(t("Avec un compte gratuit, il s'adapte à ton gazon et à ton matériel, et l'app te prévient le jour venu."))}</p>
              <Lien vers="/signup?encart=printemps-plan" onClick={() => trackFunnel("cta_click", { source:"printemps-plan", dest:"signup" })}
                style={{ ...btn.primary, boxSizing:"border-box", textAlign:"center" }}>{t("Créer mon compte gratuit")}</Lien>
              <p style={{ ...petit, textAlign:"center", margin:"8px 0 0" }}><T texte={"Sans carte bancaire · 1 clic avec Google<0/>et 7 jours de Premium offerts pour commencer"} balises={[<br />]} /></p>
              {jours > 0 && <AlerteTonte lieu={lieu} jours={jours} page="plan-printemps" onCommune={choisir} />}
            </div>

            <div style={card()}>
              <h2 style={titre}>{t("🛒 Ta liste d'achats")}</h2>
              <label style={{ display:"flex", alignItems:"center", gap:8, fontSize:13, color:"#e8f5e9", marginBottom:8 }}>
                {t("Surface de ta pelouse :")}
                <input type="number" inputMode="numeric" min="10" max="5000" value={saisie} onChange={(e) => setSaisie(e.target.value)}
                  style={{ width:84, boxSizing:"border-box", background:"rgba(255,255,255,0.08)", border:"1px solid rgba(165,214,167,0.35)", borderRadius:10, padding:"8px 10px", color:"#F1F8F2", fontSize:16, fontFamily:"inherit" }} /> m²
              </label>
              {liensAmazon(lieu) && <p style={{ fontSize:10, color:"#fde68a", margin:"0 0 6px", lineHeight:1.5 }}><T texte={"Liens partenaires Amazon : Mongazon360<0>®</0> perçoit une commission sur les achats éligibles, sans surcoût pour toi. Prix indicatifs, le prix réel est celui d'Amazon."} balises={[<sup style={{ fontSize:7 }} />]} /></p>}
              {plan.achats.map(a => (
                <div key={a.cle} style={{ display:"flex", alignItems:"center", gap:10, padding:"10px 0", borderBottom:"1px solid rgba(255,255,255,0.06)" }}>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:12, fontWeight:700, color:"#e8f5e9" }}>{t(a.label)}{a.quantite > 1 ? ` ×${a.quantite}` : ""}{a.optionnel && <span style={{ fontWeight:400, color:"#81c784" }}> · {t(a.optionnel)}</span>}</div>
                    <div style={{ fontSize:11, color:"#81c784", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{t(a.produit.label)}</div>
                    {a.zones && <div style={{ fontSize:10, color:"#66BB6A" }}>{t("Pour les zones abîmées (~30 % de la pelouse)")}</div>}
                    {a.phyto && <div style={{ fontSize:10, color:"#ef9a9a" }}>{t("Lire l'étiquette et respecter les doses (gamme jardin EAJ)")}</div>}
                  </div>
                  <span style={{ fontSize:12, color:"#a5d6a7", fontWeight:700, whiteSpace:"nowrap" }}>~{euros(a.prix)}</span>
                  <BoutonAmazon cle={a.cle} produit={a.produit} profile={lieu} />
                </div>
              ))}
              <p style={{ fontSize:13, fontWeight:800, color:"#F1F8F2", margin:"10px 0 0" }}>{t("Environ {montant} en tout, moins ce que tu as déjà", { montant: euros(plan.achats.reduce((s, a) => s + a.prix, 0)) })}</p>
            </div>
          </>
        )}
      </main>
      <BarreVisiteur />
    </div>
  );
}
