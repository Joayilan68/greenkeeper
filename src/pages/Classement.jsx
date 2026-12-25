// src/pages/Classement.jsx
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useClassement, LIGUES } from "../lib/useClassement";
import { useGreenPoints } from "../lib/useGreenPoints";
import { useStreak } from "../lib/useStreak";
import { useProfile } from "../lib/useProfile";
import { useDiagnostics } from "../lib/useDiagnostics";
import { useSubscription } from "../lib/useSubscription";
import { card, cardTitle, scroll, header } from "../lib/styles";
import LiguesModal from "../components/LiguesModal";
import LigueHiver, { AnnonceLigue } from "../components/LigueHiver";
import { periodeLigue, ligueAffichee } from "../lib/ligueHiver";
import { localeActive, rang, T, t, tn } from "../lib/langue";

const nombreEntier = (v) => (v || 0).toLocaleString(localeActive());

export default function Classement() {
  const navigate = useNavigate();
  const { profile } = useProfile();
  const { diagnostics } = useDiagnostics();
  const { isPaid = false } = useSubscription() || {};
  const { historique, charge } = useGreenPoints();
  const { actuel: streak } = useStreak();

  const {
    classementActif, ligueActuelle, classement, position, totalJoueurs, promusJusqua, releguesApres,
    scoreUser, gpDuMois, coeff, completion, joursConnexion,
    enZonePromotion, enZoneRetrogradation, joursRestants,
    messageClassement, historiqueLigues,
  } = useClassement(historique, profile, isPaid, diagnostics);
  const coefficient = coeff.toLocaleString(localeActive(), { minimumFractionDigits:2, maximumFractionDigits:2 });

  // ── État modal Règles des Ligues (mention 7 avocat) ──────────────────────
  const [showRulesModal, setShowRulesModal] = useState(false);

  const zoneBg  = enZonePromotion ? "rgba(76,175,80,0.2)" : enZoneRetrogradation ? "rgba(230,81,0,0.2)" : "rgba(255,255,255,0.05)";
  const zoneTxt = enZonePromotion ? "#a5d6a7" : enZoneRetrogradation ? "#ef9a9a" : "#81c784";

  // ── Ligue d'hiver (de novembre à janvier, classement en pause) ──────────────
  const ligue = periodeLigue();
  if (ligueAffichee(classementActif, ligue)) return <LigueHiver />;

  // ── Mode hivernal ───────────────────────────────────────────────────────────
  if (!classementActif) {
    return (
      <div>
        <div style={header}>
          <div style={{ fontSize:11, color:"#81c784", letterSpacing:2, textTransform:"uppercase" }}>{t("🏆 Classement")}</div>
          <div style={{ fontSize:20, fontWeight:800, color:"#a5d6a7", marginTop:4 }}>{t("Saison en pause")}</div>
        </div>
        <div style={scroll}>
          <div style={card()}>
            <div style={{ textAlign:"center", padding:"16px 0" }}>
              <div style={{ fontSize:52, marginBottom:12 }}>❄️</div>
              <div style={{ fontSize:18, fontWeight:800, color:"#a5d6a7", marginBottom:8 }}>{t("Classement en pause")}</div>
              <div style={{ fontSize:13, color:"#81c784", lineHeight:1.6 }}>
                {tn("Le classement reprend en février. Ta série : {n} jour, à garder en ouvrant l'app chaque jour.",
                  "Le classement reprend en février. Ta série : {n} jours, à garder en ouvrant l'app chaque jour.", streak)}
              </div>
            </div>
          </div>
          <div style={card()}>
            <div style={cardTitle}><span>{t("🌿 Les ligues de la prochaine saison")}</span></div>
            {LIGUES.map(l => (
              <div key={l.id} style={{ display:"flex", alignItems:"center", gap:10, padding:"10px 0", borderBottom:"1px solid rgba(255,255,255,0.05)" }}>
                <span style={{ fontSize:22 }}>{l.icone}</span>
                <div>
                  <div style={{ fontWeight:600, color:"#a5d6a7", fontSize:13 }}>{t(l.nom)}</div>
                  <div style={{ fontSize:11, color:"#81c784" }}>{t(l.description)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ── Mode actif ──────────────────────────────────────────────────────────────
  return (
    <div>
      {/* Header */}
      <div style={{ padding:"48px 20px 16px" }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
          <div style={{ display:"flex", alignItems:"center", gap:10 }}>
            <img src="/mg360-mascot-transparent.png" alt="MG360" style={{ width:40, height:40, objectFit:"contain" }} />
            <div>
              <div style={{ fontSize:20, fontWeight:800, color:"#F1F8F2" }}>{t("Classement")}</div>
              <div style={{ fontSize:12, color:"#66BB6A", marginTop:2 }}>
                {ligueActuelle.icone} {t(ligueActuelle.nom)}
              </div>
            </div>
          </div>
          <div style={{ display:"flex", alignItems:"center", gap:8 }}>
            <button
              onClick={() => setShowRulesModal(true)}
              style={{ background:"rgba(255,255,255,0.08)", border:"1px solid rgba(165,214,167,0.25)", borderRadius:"50%", width:32, height:32, color:"#a5d6a7", fontSize:14, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", fontWeight:700 }}
              title={t("Comment fonctionnent les ligues ?")}
            >
              ℹ️
            </button>
            <div style={{ textAlign:"right" }}>
              <div style={{ fontSize:11, color:"#66BB6A", fontWeight:700 }}>{tn("{n}j restant", "{n}j restants", joursRestants)}</div>
              <div style={{ fontSize:10, color:"#4a7c5c" }}>{t("Fin du mois")}</div>
            </div>
          </div>
        </div>
      </div>

      <div style={scroll}>

        {ligue?.statut === "annonce" && <AnnonceLigue debut={ligue.debut} />}

        {/* ═══════════════════════════════════════════════════════════════ */}
        {/* MENTION 8 AVOCAT — Bannière joueurs simulés                     */}
        {/* ═══════════════════════════════════════════════════════════════ */}
        <div style={{ ...card(), background:"rgba(33,150,243,0.06)", border:"1px solid rgba(33,150,243,0.2)", padding:"10px 14px" }}>
          <div style={{ display:"flex", alignItems:"flex-start", gap:10 }}>
            <span style={{ fontSize:18, flexShrink:0 }}>🤖</span>
            <div style={{ fontSize:11, color:"#90caf9", lineHeight:1.5 }}>
              <T texte={"<0>Joueurs simulés actifs.</0> Tant que Mongazon360<1>®</1> compte moins de 100 utilisateurs actifs, les ligues sont complétées par des joueurs simulés pour rendre le classement vivant. Ces joueurs sont signalés par l'icône <2>🤖</2> à côté de leur nom."} balises={[<strong />, <sup style={{ fontSize:7 }} />, <strong />]} />
            </div>
          </div>
        </div>

        {/* Ma position */}
        <div style={{ ...card(), background:"linear-gradient(135deg,rgba(27,94,32,0.4),rgba(13,43,26,0.6))" }}>
          <div style={{ display:"flex", gap:12, alignItems:"center", marginBottom:12 }}>
            <div style={{ textAlign:"center", minWidth:64 }}>
              <div style={{ fontSize:42, fontWeight:800, color:"#F1F8F2", lineHeight:1 }}>{position}</div>
              <div style={{ fontSize:11, color:"#81c784" }}>/ {totalJoueurs}</div>
            </div>
            <div style={{ flex:1 }}>
              <div style={{ fontSize:13, fontWeight:700, color:"#a5d6a7", marginBottom:8 }}>{t("Ta position ce mois")}</div>
              <div style={{ display:"flex", gap:8 }}>
                {[
                  { val:scoreUser,                             label:t("score mois"),   icone:"🏆" },
                  { val:gpDuMois,                              label:t("pts gagnés"),   icone:"🌿" },
                  { val:`×${coefficient}`,                     label:t("coeff profil"), icone:"👤" },
                  { val:t("{n}j", { n: joursConnexion }),      label:t("connexions"),   icone:"📅" },
                ].map(({ val, label, icone }) => (
                  <div key={label} style={{ flex:1, background:"rgba(255,255,255,0.08)", borderRadius:10, padding:"6px 4px", textAlign:"center" }}>
                    <div style={{ fontSize:11 }}>{icone}</div>
                    <div style={{ fontSize:12, fontWeight:800 }}>{val}</div>
                    <div style={{ fontSize:9, color:"#81c784" }}>{label}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Formule score */}
          <div style={{ fontSize:11, color:"#4a7c5c", marginBottom:8, textAlign:"center" }}>
            <T texte={"Score = ({points} pts × {coefficient}) + {connexions} connexions = <0>{score} pts</0>"} vars={{ points: gpDuMois, coefficient, connexions: joursConnexion, score: scoreUser }} balises={[<strong style={{ color:"#a5d6a7" }} />]} />
          </div>

          <div style={{ padding:"10px 12px", background:zoneBg, borderRadius:10, color:zoneTxt, fontSize:12, fontWeight:500 }}>
            {messageClassement}
          </div>
        </div>

        {/* Complétude profil */}
        {completion < 90 && (
          <div style={{ ...card(), border:"1px solid rgba(244,162,97,0.3)", background:"rgba(244,162,97,0.06)" }}>
            <div style={{ display:"flex", alignItems:"center", gap:10 }}>
              <span style={{ fontSize:24 }}>👤</span>
              <div style={{ flex:1 }}>
                <div style={{ fontSize:13, fontWeight:700, color:"#f4a261", marginBottom:4 }}>
                  {t("Profil à {completion}% — Coefficient × {coefficient}", { completion, coefficient })}
                </div>
                <div style={{ fontSize:11, color:"#81c784" }}>
                  {t("Complète ton profil pour augmenter ton coefficient et grimper au classement.")}
                </div>
              </div>
            </div>
            <button onClick={() => navigate("/setup")} style={{ marginTop:10, width:"100%", background:"rgba(244,162,97,0.2)", color:"#f4a261", border:"1px solid rgba(244,162,97,0.3)", borderRadius:10, padding:9, fontSize:12, fontWeight:600, cursor:"pointer" }}>
              {t("👤 Compléter mon profil →")}
            </button>
          </div>
        )}

        {/* Conseil tant qu'aucun point n'est gagné ce mois-ci */}
        {charge && gpDuMois === 0 && (
          <div style={{ ...card(), border:"1px solid rgba(249,168,37,0.3)", background:"rgba(249,168,37,0.08)" }}>
            <div style={{ display:"flex", alignItems:"center", gap:10 }}>
              <span style={{ fontSize:24 }}>💡</span>
              <div>
                <div style={{ fontSize:13, fontWeight:700, color:"#f9a825", marginBottom:4 }}>{t("Enregistre tes actions pour grimper !")}</div>
                <div style={{ fontSize:12, color:"#81c784" }}>{t("Chaque action journalisée + connexion quotidienne = points de classement.")}</div>
              </div>
            </div>
            <button onClick={() => navigate("/today")} style={{ marginTop:12, width:"100%", background:"rgba(249,168,37,0.2)", color:"#f9a825", border:"1px solid rgba(249,168,37,0.3)", borderRadius:10, padding:9, fontSize:12, fontWeight:600, cursor:"pointer" }}>
              {t("📅 Journaliser maintenant →")}
            </button>
          </div>
        )}

        {/* Tableau classement */}
        <div style={card()}>
          <div style={cardTitle}>
            <span>{t("📊 Classement du mois")}</span>
            <span style={{ fontSize:10, color:"#4a7c5c" }}>{t("🤖 = joueur simulé")}</span>
          </div>
          {classement.map((joueur, idx) => {
            const place    = idx + 1;
            const isUser   = joueur.isUser;
            const isTop3   = place <= 3;
            const medailles = ["🥇","🥈","🥉"];
            const promo    = place <= promusJusqua;
            const retro    = place > releguesApres;

            return (
              <div key={joueur.id} style={{
                display:"flex", alignItems:"center", gap:10,
                padding:"10px", marginBottom:4, borderRadius:10,
                background: isUser ? "rgba(76,175,80,0.2)" : isTop3 ? "rgba(249,168,37,0.06)" : "rgba(255,255,255,0.03)",
                border: isUser ? "1px solid rgba(76,175,80,0.4)" : "1px solid transparent",
                position:"relative",
              }}>
                {promo && <div style={{ position:"absolute", left:0, top:"15%", width:3, height:"70%", background:"#43a047", borderRadius:"0 3px 3px 0" }}/>}
                {retro && <div style={{ position:"absolute", left:0, top:"15%", width:3, height:"70%", background:"#e65100", borderRadius:"0 3px 3px 0" }}/>}

                {/* Rang */}
                <div style={{ minWidth:28, textAlign:"center", fontSize:isTop3?20:13, fontWeight:700, color:"#81c784" }}>
                  {isTop3 ? medailles[place-1] : place}
                </div>

                {/* Avatar */}
                <div style={{
                  width:34, height:34, borderRadius:"50%",
                  background: isUser ? "linear-gradient(135deg,#43a047,#1b5e20)" : "rgba(255,255,255,0.1)",
                  display:"flex", alignItems:"center", justifyContent:"center",
                  fontSize:14, fontWeight:700, color:"white", flexShrink:0,
                  border: isUser ? "2px solid #43a047" : "1px solid rgba(255,255,255,0.1)",
                }}>
                  {isUser ? "🌿" : "🤖"}
                </div>

                {/* Nom */}
                <div style={{ flex:1 }}>
                  <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                    <span style={{ fontSize:13, fontWeight:isUser?700:500, color:isUser?"#a5d6a7":"#e8f5e9" }}>
                      {isUser ? t("Toi") : t("Jardinier #{numero}", { numero: String(joueur.numero).padStart(3, "0") })}
                    </span>
                    {joueur.isPaid && !joueur.isBot && <span style={{ fontSize:9, color:"#f9a825" }}>⭐</span>}
                  </div>
                  {isTop3 && <div style={{ fontSize:10, color:"#f9a825" }}>{place===1?t("Champion"):place===2?t("Finaliste"):t("Podium")}</div>}
                </div>

                {/* Score */}
                <div style={{ textAlign:"right" }}>
                  <div style={{ fontSize:14, fontWeight:700, color:isUser?"#a5d6a7":"#e8f5e9" }}>
                    {nombreEntier(joueur.score)}
                  </div>
                  <div style={{ fontSize:10, color:"#81c784" }}>{t("pts")}</div>
                </div>
              </div>
            );
          })}

          {/* Légende : zones de cette ligue */}
          <div style={{ display:"flex", gap:16, marginTop:10, paddingTop:10, borderTop:"1px solid rgba(255,255,255,0.06)" }}>
            {promusJusqua > 0 && <div style={{ display:"flex", alignItems:"center", gap:6 }}>
              <div style={{ width:3, height:14, background:"#43a047", borderRadius:2 }}/>
              <span style={{ fontSize:10, color:"#81c784" }}>{t("Zone promotion (top 50%)")}</span>
            </div>}
            {releguesApres < totalJoueurs && <div style={{ display:"flex", alignItems:"center", gap:6 }}>
              <div style={{ width:3, height:14, background:"#e65100", borderRadius:2 }}/>
              <span style={{ fontSize:10, color:"#81c784" }}>{t("Zone relégation (bas 25%)")}</span>
            </div>}
          </div>
        </div>

        {/* Toutes les ligues */}
        <div style={card()}>
          <div style={cardTitle}><span>{t("🌿 Toutes les ligues")}</span></div>
          {LIGUES.map(ligue => {
            const isActive = ligue.id === ligueActuelle?.id;
            return (
              <div key={ligue.id} style={{ display:"flex", alignItems:"center", gap:10, padding:"10px 12px", borderRadius:10, marginBottom:4, background:isActive?"rgba(76,175,80,0.15)":"rgba(255,255,255,0.03)", border:isActive?"1px solid rgba(76,175,80,0.3)":"1px solid transparent" }}>
                <span style={{ fontSize:22 }}>{ligue.icone}</span>
                <div style={{ flex:1 }}>
                  <div style={{ fontWeight:isActive?700:500, color:isActive?"#a5d6a7":"#81c784", fontSize:13 }}>
                    {t(ligue.nom)}
                    {isActive && <span style={{ marginLeft:8, fontSize:10, background:"rgba(76,175,80,0.2)", color:"#a5d6a7", borderRadius:10, padding:"1px 8px" }}>{t("Ta ligue")}</span>}
                  </div>
                  <div style={{ fontSize:11, color:"#4a7c5c" }}>{t(ligue.description)}</div>
                </div>
                <div style={{ fontSize:11, color:"#4a7c5c" }}>{t("{n} joueurs", { n: ligue.taille })}</div>
              </div>
            );
          })}
        </div>

        {/* Historique */}
        {historiqueLigues.length > 0 && (
          <div style={card()}>
            <div style={cardTitle}><span>{t("📈 Historique des mois")}</span></div>
            {historiqueLigues.slice(-5).reverse().map((h, i) => {
              const ligue = LIGUES.find(l => l.id === h.ligue_avant); // ligue jouée ; « mois » : son 1er jour, à l'heure universelle
              return (
                <div key={i} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"8px 0", borderBottom:"1px solid rgba(255,255,255,0.05)" }}>
                  <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                    <span style={{ fontSize:16 }}>{ligue?.icone||"🌿"}</span>
                    <div>
                      <div style={{ fontSize:12, color:"#81c784" }}>{ligue ? t(ligue.nom) : ""}</div>
                      <div style={{ fontSize:10, color:"#4a7c5c" }}>{new Date(h.mois).toLocaleDateString(localeActive(), { month:"long", year:"numeric", timeZone:"UTC" })}</div>
                    </div>
                  </div>
                  <div style={{ textAlign:"right" }}>
                    <div style={{ fontSize:12, fontWeight:600, color:"#a5d6a7" }}>{t("{n} pts", { n: nombreEntier(h.score) })}</div>
                    {h.position && <div style={{ fontSize:10, color:"#4a7c5c" }}>{rang(h.position)}</div>}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div style={{ textAlign:"center", padding:"8px 0 24px" }}>
          <div style={{ fontSize:10, color:"#4a7c5c", fontStyle:"italic" }}>
            {t("🌿 Classement remis à zéro le 1er de chaque mois — Bonne chance !")}
          </div>
        </div>
      </div>

      {/* ── Modal Règles des Ligues (mention 7 avocat) ─────────────────── */}
      {showRulesModal && <LiguesModal onClose={() => setShowRulesModal(false)} />}
    </div>
  );
}
