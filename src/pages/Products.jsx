import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSubscription } from "../lib/useSubscription";
import { useProfile } from "../lib/useProfile";
import AMAZON_PRODUCTS from "../lib/amazonProducts";
import { card, scroll } from "../lib/styles";
import { ajouterAchat, achatsAnnee } from "../lib/depenses";
import { getBudgetTier, selectProduit, quantitePour, reperesTondeuse } from "../lib/selectionProduits";
import { liensAmazon, permisDansLePays } from "../lib/planEntretien";
import BoutonAmazon from "../components/BoutonAmazon";
import LigneBoutique from "../components/LigneBoutique";
import BudgetDepenses from "../components/BudgetDepenses";
import KitSaison from "../components/KitSaison";
import { aTraduire, T, t, tn } from "../lib/langue";

// ════════════════════════════════════════════════════════════════════════════
// PRODUCTS — Catalogue de produits Amazon partenaire, et tondeuses de la boutique LawnMaster (LigneBoutique)
// ════════════════════════════════════════════════════════════════════════════
// Conforme aux exigences avocat (Cabinet Victoris) :
//   Mention 4 — Mention affiliation Amazon visible et explicite
//   Mention 5 — Avertissement phytosanitaire EAJ pour catégorie "Traitements"
// ════════════════════════════════════════════════════════════════════════════

const CATEGORIES = [
  { id:"entretien",  label:aTraduire("Entretien courant"), icon:"🌱", keys:["engraisStarter","engraisEte","engraisAutomne","chaulage"] },
  { id:"traitement", label:aTraduire("Traitements"),       icon:"💊", keys:["antiMousse","biostimulant"], isPhyto: true },
  { id:"renovation", label:aTraduire("Rénovation"),        icon:"🌾", keys:["regarnissage","aeration","verticut"] },
  { id:"materiel",   label:aTraduire("Matériel"),          icon:"🛠️", keys:["desherbage","tonte"] },
];

// ── 1 ligne par type de produit, sélection auto selon budget ──────────────────
function ProductRow({ amazonKey, tier, profile, saveProfile }) {
  const [prixAchat, setPrixAchat] = useState(null); // saisie « Je l'ai acheté » ouverte
  const cat     = AMAZON_PRODUCTS[amazonKey];
  const produit = selectProduit(amazonKey, tier, profile);
  if (!cat || !produit) return null;

  const surface  = profile?.surface || 100;
  const quantite = quantitePour(cat, surface);

  const dejaNote = achatsAnnee(profile).some(a => a.cle === amazonKey);
  const noter = () => {
    const prix = Number(String(prixAchat).replace(",", "."));
    if (!(prix > 0)) return;
    saveProfile(ajouterAchat(profile, { label: `${cat.label} · ${produit.label}`, prix, cle: amazonKey }));
    setPrixAchat(null);
  };

  return (
    <div style={{ padding:"14px 0", borderBottom:"1px solid rgba(255,255,255,0.05)" }}>
      <div style={{ display:"flex", alignItems:"center", gap:12 }}>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ fontSize:13, fontWeight:700, color:"#e8f5e9", lineHeight:1.4, marginBottom:3 }}>
            {t(cat.label)}
          </div>
          <div style={{ fontSize:11, color:"#81c784" }}>
            {t(produit.label)}
          </div>
          {produit.coupe && <div style={{ fontSize:11, color:"#66BB6A", marginTop:3 }}>{reperesTondeuse(produit)}</div>}
          {quantite > 1 && (
            <div style={{ fontSize:11, color:"#66BB6A", marginTop:4 }}>
              {tn("📐 Pour {surface} m² : {n} unité", "📐 Pour {surface} m² : {n} unités", quantite, { surface })}
            </div>
          )}
        </div>
        <BoutonAmazon cle={amazonKey} produit={produit} profile={profile} />
      </div>
      {prixAchat === null ? (
        <button onClick={() => setPrixAchat(produit.prix ? String(Math.round(produit.prix * quantite * 100) / 100).replace(".", ",") : "")}
          style={{ background:"none", border:"none", padding:"6px 0 0", color: dejaNote ? "#66BB6A" : "#a5d6a7", fontSize:11, cursor:"pointer", textDecoration:"underline" }}>
          {dejaNote ? t("✓ Noté cette année · noter un autre achat") : t("✓ Je l'ai acheté")}
        </button>
      ) : (
        <div style={{ display:"flex", alignItems:"center", gap:6, marginTop:8 }}>
          <span style={{ fontSize:11, color:"#81c784" }}>{t("Prix payé")}</span>
          <input value={prixAchat} onChange={e => setPrixAchat(e.target.value)} inputMode="decimal" autoFocus
            style={{ width:70, background:"rgba(255,255,255,0.06)", border:"1px solid rgba(255,255,255,0.12)", borderRadius:8, padding:"6px 8px", color:"#e8f5e9", fontSize:12 }} />
          <span style={{ fontSize:11, color:"#81c784" }}>€</span>
          <button onClick={noter} style={{ background:"#43a047", border:"none", borderRadius:8, padding:"6px 12px", color:"#fff", fontSize:11, fontWeight:700, cursor:"pointer" }}>{t("Noter")}</button>
          <button onClick={() => setPrixAchat(null)} style={{ background:"none", border:"none", color:"#81c784", fontSize:11, cursor:"pointer" }}>{t("Annuler")}</button>
        </div>
      )}
      {amazonKey === "tonte" && <LigneBoutique gamme={tier} profile={profile} />}
    </div>
  );
}

export default function Products() {
  const navigate    = useNavigate();
  const { isPaid }  = useSubscription();
  const { profile, saveProfile } = useProfile();
  const [activeTab, setActiveTab] = useState("entretien");

  const tier        = isPaid ? getBudgetTier(profile?.budget) : "standard";
  const cat         = CATEGORIES.find(c => c.id === activeTab) || CATEGORIES[0];
  const isPhytoCat  = cat.isPhyto === true;
  const amazon      = liensAmazon(profile);
  // Anti-mousse : seulement dans les pays où les particuliers peuvent l'utiliser
  const cles        = cat.keys.filter(key => key !== "antiMousse" || permisDansLePays("antimousse", profile));

  return (
    <div>
      <div style={{ padding:"48px 20px 16px" }}>
        <div style={{ display:"flex", alignItems:"center", gap:10 }}>
          <img src="/mg360-mascot-transparent.png" alt="Mongazon360" style={{ width:40, height:40, objectFit:"contain" }} />
          <div>
            <div style={{ fontSize:20, fontWeight:800, color:"#F1F8F2" }}>{t("Produits")}</div>
            <div style={{ fontSize:12, color:"#66BB6A", marginTop:2 }}>
              <T texte="Mongazon360<0>®</0> · Sélection adaptée" balises={[<sup style={{ fontSize:7 }} />]} />{amazon && ` · ${t("Recherche Amazon en direct")}`}
            </div>
          </div>
        </div>
      </div>

      <div style={scroll}>

        {/* ═══════════════════════════════════════════════════════════════ */}
        {/* MENTION 4 AVOCAT — BANDEAU AFFILIATION AMAZON (en haut, visible) */}
        {/* ═══════════════════════════════════════════════════════════════ */}
        {amazon && <div style={{
          ...card(),
          background:"rgba(255,153,0,0.06)",
          border:"1px solid rgba(255,153,0,0.25)",
          padding:"12px 14px",
        }}>
          <div style={{ display:"flex", alignItems:"flex-start", gap:10 }}>
            <span style={{ fontSize:18, flexShrink:0 }}>ℹ️</span>
            <div style={{ fontSize:11, color:"#fde68a", lineHeight:1.6 }}>
              <T texte="<0>Liens partenaires Amazon.</0> En tant que Partenaire Amazon, Mongazon360<1>®</1> perçoit une commission sur les achats éligibles, sans surcoût pour vous. Prix et disponibilités gérés par Amazon." balises={[<strong style={{ color:"#fbbf24" }} />, <sup style={{ fontSize:7 }} />]} />
            </div>
          </div>
        </div>}

        {isPaid && profile?.budget && profile.budget !== "inconnu" && (
          <div style={{ ...card(), background:"rgba(76,175,80,0.08)", border:"1px solid rgba(76,175,80,0.2)", padding:"10px 14px" }}>
            <div style={{ fontSize:12, color:"#a5d6a7" }}>
              <T texte="✅ Sélection adaptée à votre budget <0>{budget}€/an</0>" vars={{ budget: profile.budget }} balises={[<strong />]} />
              {profile?.surface ? ` · ${t("Surface {surface} m²", { surface: profile.surface })}` : ""}
            </div>
          </div>
        )}

        {!isPaid && (
          <div style={{ ...card(), background:"rgba(249,168,37,0.08)", border:"1px solid rgba(249,168,37,0.25)", textAlign:"center", padding:14 }}>
            <div style={{ fontSize:13, color:"#f9a825", fontWeight:700, marginBottom:6 }}>
              {t("⭐ Premium — Sélection ajustée à votre budget")}
            </div>
            <div style={{ fontSize:12, color:"#81c784", marginBottom:10 }}>
              {t("Les membres Premium voient une sélection adaptée à leur budget annuel et à la surface de leur gazon")}
            </div>
            <button onClick={() => navigate("/subscribe")} style={{ background:"linear-gradient(135deg,#F59E0B,#D97706)", color:"#1a1a1a", fontWeight:800, border:"none", borderRadius:10, padding:"8px 20px", fontSize:12, cursor:"pointer", width:"auto" }}>
              {t("Passer Premium")}
            </button>
          </div>
        )}

        <KitSaison profile={profile} saveProfile={saveProfile} tier={tier} />
        <BudgetDepenses profile={profile} saveProfile={saveProfile} />

        {/* ── Tabs catégories ── */}
        <div style={{ display:"flex", gap:6, overflowX:"auto", padding:"0 0 4px", marginBottom:8 }}>
          {CATEGORIES.map(c => (
            <button key={c.id} onClick={() => setActiveTab(c.id)} style={{
              background:   activeTab === c.id ? "rgba(76,175,80,0.3)" : "rgba(255,255,255,0.05)",
              border:       `1px solid ${activeTab === c.id ? "#43a047" : "rgba(255,255,255,0.1)"}`,
              borderRadius: 20, padding:"6px 14px",
              color:        activeTab === c.id ? "#a5d6a7" : "#81c784",
              fontSize:     12, fontWeight: activeTab === c.id ? 700 : 400,
              cursor:"pointer", whiteSpace:"nowrap", flexShrink:0,
            }}>
              {c.icon} {t(c.label)}
            </button>
          ))}
        </div>

        {/* ═══════════════════════════════════════════════════════════════ */}
        {/* MENTION 5 AVOCAT — AVERTISSEMENT PHYTOSANITAIRE EAJ              */}
        {/* Affiché uniquement sur la catégorie "Traitements"                */}
        {/* ═══════════════════════════════════════════════════════════════ */}
        {isPhytoCat && (
          <div style={{
            ...card(),
            background:"rgba(198,40,40,0.06)",
            border:"1px solid rgba(198,40,40,0.3)",
            padding:"14px 16px",
            marginBottom:8,
          }}>
            <div style={{ display:"flex", alignItems:"flex-start", gap:10 }}>
              <span style={{ fontSize:22, flexShrink:0 }}>⚠️</span>
              <div>
                <div style={{ fontSize:12, fontWeight:800, color:"#ef9a9a", marginBottom:6 }}>
                  {t("Produits phytosanitaires — Utilisation responsable obligatoire")}
                </div>
                <div style={{ fontSize:11, color:"#fecaca", lineHeight:1.6 }}>
                  {t("Les produits de cette catégorie peuvent contenir des substances actives soumises à autorisation (gamme EAJ — Emploi Autorisé dans les Jardins).")}
                  <br/><br/>
                  <strong style={{ color:"#fee2e2" }}>{t("Avant utilisation :")}</strong>
                  <ul style={{ margin:"4px 0 0 0", paddingLeft:18, lineHeight:1.7 }}>
                    <li>{t("Lisez attentivement l'étiquette et la notice d'emploi")}</li>
                    <li>{t("Respectez les doses, le matériel d'application et les délais de rentrée")}</li>
                    <li>{t("Portez les équipements de protection individuelle (EPI) recommandés")}</li>
                    <li>{t("Tenez hors de portée des enfants et des animaux domestiques")}</li>
                    <li>{t("Respectez les délais avant récolte si proche d'un potager")}</li>
                  </ul>
                  <div style={{ marginTop:8, fontSize:10, fontStyle:"italic", color:"#fca5a5" }}>
                    <T texte="Mongazon360<0>®</0> n'est pas responsable d'une mauvaise utilisation. En cas de doute, consultez un professionnel ou les fiches <1>e-Phy de l'ANSES</1>." balises={[<sup style={{ fontSize:7 }} />, <a href="https://ephy.anses.fr/" target="_blank" rel="noopener noreferrer" style={{ color:"#fbbf24" }} />]} />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── Liste produits ── */}
        <div style={card()}>
          <div style={{ fontSize:14, fontWeight:800, color:"#F1F8F2", marginBottom:4 }}>{cat.icon} {t(cat.label)}</div>
          {amazon && <div style={{ fontSize:11, color:"#81c784", marginBottom:12 }}>
            {t("Résultats actualisés en temps réel sur Amazon · Prix et disponibilités gérés par Amazon")}
          </div>}
          {cles.map(key => (
            <ProductRow key={key} amazonKey={key} tier={tier} profile={profile} saveProfile={saveProfile} />
          ))}
        </div>

        {/* ── Footer affiliation rappel + marque déposée ── */}
        <div style={{ ...card(), textAlign:"center", padding:16, background:"rgba(255,255,255,0.03)" }}>
          <div style={{ fontSize:12, color:"#81c784", marginBottom:4 }}>{t("💡 Produits sélectionnés selon votre profil")}</div>
          {amazon && <div style={{ fontSize:11, color:"#81c784", opacity:0.7, lineHeight:1.5 }}>
            <T texte="En tant que Partenaire Amazon, Mongazon360<0>®</0> perçoit une commission sur les achats éligibles · Prix et disponibilités gérés par Amazon" balises={[<sup style={{ fontSize:7 }} />]} />
          </div>}
          <div style={{ fontSize:9, color:"#3a5c44", marginTop:10, lineHeight:1.6 }}>
            <T texte="© {annee} Mongazon360<0>®</0> — Marque déposée et enregistrée à l'EUIPO" vars={{ annee: new Date().getFullYear() }} balises={[<sup style={{ fontSize:7 }} />]} />
          </div>
        </div>

      </div>
    </div>
  );
}
