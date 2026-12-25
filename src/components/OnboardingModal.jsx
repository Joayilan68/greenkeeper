// src/components/OnboardingModal.jsx
import { useState, useEffect } from "react";
import ChoixCommune from "./ChoixCommune";
import { communeVisiteur, lieuDuProfil } from "../lib/communes";
import EXPERIENCE from "../lib/experienceJardinier.json";
import { aTraduire, T, t } from "../lib/langue";

// ── Palette MG360 ─────────────────────────────────────────────────────────────
const C = {
  deepGreen:  "#2d6a4f",
  freshGreen: "#52b788",
  lightGreen: "#95d5b2",
  orange:     "#f4a261",
  bg:         "#0f2419",
  bgCard:     "rgba(255,255,255,0.05)",
  border:     "rgba(149,213,178,0.18)",
  borderSel:  "#52b788",
  text:       "#e8f5e9",
  textSoft:   "#95d5b2",
  textMuted:  "#4a7c5c",
};

const btn = {
  primary: {
    width: "100%", padding: "14px 20px", borderRadius: 14,
    background: `linear-gradient(135deg, ${C.deepGreen}, ${C.freshGreen})`,
    color: "#fff", fontWeight: 800, fontSize: 15, border: "none",
    cursor: "pointer", fontFamily: "inherit", letterSpacing: 0.3,
    boxShadow: "0 4px 20px rgba(82,183,136,0.3)", transition: "all 0.2s",
  },
  ghost: {
    padding: "14px 20px", borderRadius: 14,
    background: "rgba(255,255,255,0.05)",
    color: C.textSoft, fontWeight: 700, fontSize: 14,
    border: `1px solid ${C.border}`, cursor: "pointer",
    fontFamily: "inherit", transition: "all 0.2s",
  },
};

// ── Data ──────────────────────────────────────────────────────────────────────
const OBJECTIFS = [
  { id: "parfait",     icon: "🏆", label: aTraduire("Gazon parfait"),         desc: aTraduire("Dense, vert, impeccable") },
  { id: "fonctionnel", icon: "⚽", label: aTraduire("Pelouse fonctionnelle"), desc: aTraduire("Résistante, facile d'entretien") },
  { id: "naturel",     icon: "🌿", label: aTraduire("Gazon naturel"),         desc: aTraduire("Écologique, peu d'entretien") },
];

// ── Composants utilitaires ────────────────────────────────────────────────────
function ProgressBar({ step, total }) {
  return (
    <div style={{ display: "flex", gap: 5, marginBottom: 28 }}>
      {Array.from({ length: total }).map((_, i) => (
        <div key={i} style={{
          flex: 1, height: 4, borderRadius: 4,
          background: i < step
            ? `linear-gradient(90deg, ${C.deepGreen}, ${C.freshGreen})`
            : "rgba(255,255,255,0.1)",
          transition: "background 0.4s",
        }} />
      ))}
    </div>
  );
}

const STEP_LABELS = {
  1: aTraduire("Ton objectif"),
  3: aTraduire("Ton jardin"),
  6: aTraduire("Récapitulatif"),
};

function StepLabel({ label, current, total }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
      <div style={{ fontSize: 11, color: C.lightGreen, fontWeight: 700 }}>
        {label || ""}
      </div>
      <div style={{ fontSize: 11, color: C.textMuted, fontWeight: 600 }}>
        {current} / {total}
      </div>
    </div>
  );
}

function OptionCard({ selected, onClick, icon, label, desc, multi = false }) {
  return (
    <div onClick={onClick} style={{
      background: selected ? "rgba(82,183,136,0.18)" : C.bgCard,
      border: `1.5px solid ${selected ? C.borderSel : C.border}`,
      borderRadius: 14, padding: "12px 14px", cursor: "pointer",
      display: "flex", alignItems: "center", gap: 12, transition: "all 0.2s",
    }}>
      <span style={{ fontSize: 22, minWidth: 30 }}>{icon}</span>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: selected ? C.lightGreen : C.text }}>{label}</div>
        {desc && <div style={{ fontSize: 11, color: C.textSoft, marginTop: 2 }}>{desc}</div>}
      </div>
      <div style={{
        width: 20, height: 20, borderRadius: multi ? 6 : "50%",
        border: `2px solid ${selected ? C.freshGreen : C.border}`,
        background: selected ? C.freshGreen : "transparent",
        display: "flex", alignItems: "center", justifyContent: "center",
        transition: "all 0.2s", flexShrink: 0,
      }}>
        {selected && <span style={{ fontSize: 11, color: "#fff", fontWeight: 900 }}>✓</span>}
      </div>
    </div>
  );
}

function SectionTitle({ children }) {
  return (
    <div style={{ fontSize: 13, fontWeight: 800, color: C.lightGreen, marginBottom: 10, letterSpacing: 0.2 }}>
      {children}
    </div>
  );
}

// ── Composant principal : première connexion d'un compte ──────────────────────
// onTermine(profil) : l'accueil garde le profil et ouvre la page des consentements (/register)
export default function OnboardingModal({ onTermine }) {
  const [step, setStep]               = useState(1);
  const [objectif, setObjectif]       = useState("");
  const [experience, setExperience]   = useState(""); // facultatif : sinon demandé une fois sur l'accueil
  const [surface, setSurface]         = useState("");
  const [surfaceErr, setSurfaceErr]   = useState("");
  // Commune du jardin (ChoixCommune) ; celle déjà donnée sur l'accueil visiteur ou la page calendrier est proposée
  const [commune, setCommune]         = useState(() => { const c = communeVisiteur(); return c?.pays ? c : null; });

  const canNext1      = objectif !== "";
  const canNext3      = surface !== "" && !surfaceErr && commune !== null;

  const handleSurface = (v) => {
    setSurface(v);
    const n = parseInt(v);
    if (!v || isNaN(n) || n < 1 || n > 50000) setSurfaceErr(t("Entre 1 et 50 000 m²"));
    else setSurfaceErr("");
  };

  const terminer = () => onTermine({
    objectif, ...(experience ? { experience } : {}), pelouse: "inconnu", surface: parseInt(surface), usages: [],
    ...(commune.aVerifier ? { ville: commune.nom, lat: null, lon: null, cityVerified: false } : lieuDuProfil(commune)),
    sol:        null,
    exposition: null,
    arrosage:   null,
    tondeuse:   [],
    materiel:   [],
    budget:     null,
    profileCompletion: 40,
    onboarding_done: true,
  });

  const inputStyle = (hasError, isValid) => ({
    width: "100%", background: "rgba(255,255,255,0.07)",
    border: `1.5px solid ${hasError ? "#ef5350" : isValid ? C.freshGreen : C.border}`,
    borderRadius: 12, padding: "12px 16px", color: C.text,
    fontSize: 15, outline: "none", fontFamily: "inherit",
    boxSizing: "border-box", transition: "border-color 0.2s",
  });

  const [animKey, setAnimKey] = useState(0);

  // Injecter les keyframes CSS une seule fois
  useEffect(() => {
    const id = "mg360-onboarding-anim";
    if (document.getElementById(id)) return;
    const style = document.createElement("style");
    style.id = id;
    style.textContent = `
      @keyframes mg360StepIn {
        from { opacity: 0; transform: translateX(18px); }
        to   { opacity: 1; transform: translateX(0); }
      }
    `;
    document.head.appendChild(style);
  }, []);

  const goToStep = (n) => {
    setStep(n);
    setAnimKey(k => k + 1);
  };

  // ── Flux adaptatif : onboarding reduit au strict necessaire (entretenir) ──
  // 1 = Objectif · 3 = Jardin (surface + commune) · 6 = Récapitulatif
  const FLOW      = [1, 3, 6];
  const flowPos   = Math.max(0, FLOW.indexOf(step));
  const totalFlow = FLOW.length;
  const goNext    = () => goToStep(FLOW[Math.min(FLOW.length - 1, flowPos + 1)]);
  const goPrev    = () => goToStep(FLOW[Math.max(0, flowPos - 1)]);

  return (
    <div style={{
      position: "fixed", inset: 0, zIndex: 9999,
      background: "rgba(0,0,0,0.95)",
      display: "flex", alignItems: "flex-end", justifyContent: "center",
    }}>
      <div style={{
        width: "100%", maxWidth: 480,
        background: `linear-gradient(180deg, #1a3d2b 0%, ${C.bg} 100%)`,
        borderRadius: "24px 24px 0 0", padding: "20px 20px 44px",
        maxHeight: "94vh", overflowY: "auto",
      }}>
        <div style={{ width: 36, height: 4, background: "rgba(255,255,255,0.18)", borderRadius: 4, margin: "0 auto 20px" }} />
        <StepLabel label={t(STEP_LABELS[step])} current={flowPos + 1} total={totalFlow} />
        <ProgressBar step={flowPos + 1} total={totalFlow} />

        {/* Wrapper animé — se re-monte à chaque changement d'étape */}
        <div key={animKey} style={{ animation: "mg360StepIn 0.25s ease-out" }}>

        {/* ══ ÉTAPE 1 — Bienvenue + Objectif ══════════════════════════════ */}
        {step === 1 && (
          <div>
            <div style={{ textAlign: "center", marginBottom: 28 }}>
              <img
                src="/mg360-mascot-transparent.png"
                alt="Mongazon360"
                style={{ width: 72, height: 72, objectFit: "contain", display: "block", margin: "0 auto 10px" }}
              />
              <div style={{ fontSize: 22, fontWeight: 900, color: C.lightGreen, marginBottom: 4 }}>{t("Bienvenue sur Mongazon360 !")}</div>
              <div style={{ fontSize: 11, color: C.textMuted, fontStyle: "italic", marginBottom: 12 }}>{t("Tant qu'il y a gazon, il y a match")}</div>
              <div style={{ fontSize: 13, color: C.textSoft, lineHeight: 1.7 }}>
                {t("{nombre} étapes rapides pour personnaliser ton expérience et calculer le score santé de ta pelouse.", { nombre: totalFlow })}</div>
            </div>
            <SectionTitle>{t("🎯 Quel est ton objectif principal ?")}</SectionTitle>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 20 }}>
              {OBJECTIFS.map(o => (
                <OptionCard key={o.id} selected={objectif === o.id} onClick={() => setObjectif(o.id)} icon={o.icon} label={t(o.label)} desc={t(o.desc)} />
              ))}
            </div>
            <SectionTitle><T texte={"🎓 Ton expérience au jardin <0>(facultatif)</0>"} balises={[<span style={{ fontWeight: 600, color: C.textMuted }} />]} /></SectionTitle>
            <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 28 }}>
              {EXPERIENCE.niveaux.map(n => (
                <OptionCard key={n.id} selected={experience === n.id} onClick={() => setExperience(experience === n.id ? "" : n.id)}
                  icon={n.icone} label={t(n.label)} desc={t(n.desc)} />
              ))}
            </div>
            <button onClick={() => goNext()} disabled={!canNext1} style={{ ...btn.primary, opacity: canNext1 ? 1 : 0.4 }}>{t("Continuer →")}</button>
          </div>
        )}

        {/* ══ ÉTAPE 3 — Surface + Commune ═════════════════════════════════ */}
        {step === 3 && (
          <div>
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 20, fontWeight: 900, color: C.lightGreen, marginBottom: 4 }}>{t("📍 Ton jardin")}</div>
              <div style={{ fontSize: 12, color: C.textSoft, lineHeight: 1.6 }}>{t("Surface et localisation pour des conseils météo adaptés à ta région.")}</div>
            </div>

            <SectionTitle>{t("📐 Surface de ta pelouse (m²)")}</SectionTitle>
            <input type="number" placeholder={t("Ex : 150")} value={surface} onChange={e => handleSurface(e.target.value)} style={inputStyle(!!surfaceErr, surface && !surfaceErr)} />
            {surfaceErr
              ? <div style={{ color: "#ef9a9a", fontSize: 11, margin: "4px 0 12px" }}>{surfaceErr}</div>
              : surface && !surfaceErr
                ? <div style={{ color: C.freshGreen, fontSize: 11, margin: "4px 0 12px" }}>{t("✓ {surface} m² enregistré", { surface })}</div>
                : <div style={{ height: 16, marginBottom: 12 }} />
            }

            <div style={{ height: 1, background: C.border, margin: "8px 0 20px" }} />
            <SectionTitle>{t("🗺️ Localisation de ton jardin")}</SectionTitle>

            {/* Recherche sans réponse : texte gardé, vérifié à une prochaine ouverture (src/lib/useProfile.js) */}
            <ChoixCommune commune={commune} onChange={setCommune} panne={t("⚠️ La recherche ne répond pas : ta commune sera vérifiée à ta prochaine visite.")} />

            <div style={{ fontSize: 11, color: C.textMuted, textAlign: "center", margin: "12px 0" }}>{t("🔒 Pour ta météo et tes dates — jamais transmise avec ton nom ni ton email")}</div>

            <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <button onClick={() => goPrev()} style={{ ...btn.ghost, flex: 1 }}>{t("← Retour")}</button>
              <button onClick={() => goNext()} disabled={!canNext3} style={{ ...btn.primary, flex: 2, opacity: canNext3 ? 1 : 0.4 }}>{t("Continuer →")}</button>
            </div>
          </div>
        )}

        {/* ══ ÉTAPE 6 — Récapitulatif ═════════════════════════════════════ */}
        {step === 6 && (
          <div>
            <div style={{ textAlign: "center", marginBottom: 28 }}>
              <div style={{ fontSize: 48, marginBottom: 10 }}>✅</div>
              <div style={{ fontSize: 20, fontWeight: 900, color: C.lightGreen, marginBottom: 8 }}>{t("Ton profil est prêt")}</div>
              <div style={{ fontSize: 13, color: C.textSoft, lineHeight: 1.7 }}>{t("Il est gardé dans ton compte : tu le retrouves sur tous tes appareils, et tu peux le changer quand tu veux.")}</div>
            </div>

            <div style={{ background: C.bgCard, border: `1px solid ${C.border}`, borderRadius: 16, padding: 16, marginBottom: 20 }}>
              <div style={{ fontSize: 12, fontWeight: 800, color: C.lightGreen, marginBottom: 12 }}>{t("📋 Ton profil en cours")}</div>
              {[
                [t("🎯 Objectif"), t(OBJECTIFS.find(o => o.id === objectif)?.label) || "—"],
                [t("📐 Surface"),  surface ? `${surface} m²` : "—"],
                [t("📍 Commune"),  [commune?.nom, commune?.detail].filter(Boolean).join(", ") || "—"],
              ].map(([label, val]) => (
                <div key={label} style={{ display: "flex", justifyContent: "space-between", padding: "5px 0", borderBottom: "1px solid rgba(255,255,255,0.05)", fontSize: 12 }}>
                  <span style={{ color: C.textSoft }}>{label}</span>
                  <span style={{ fontWeight: 700, color: C.text, maxWidth: "55%", textAlign: "right" }}>{val}</span>
                </div>
              ))}
            </div>

            <div style={{ background: "rgba(82,183,136,0.08)", border: `1px solid ${C.border}`, borderRadius: 12, padding: "12px 16px", marginBottom: 24 }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8, fontSize: 12 }}>
                <span style={{ color: C.textSoft, fontWeight: 700 }}>{t("Complétude du profil")}</span>
                <span style={{ color: C.orange, fontWeight: 800 }}>40%</span>
              </div>
              <div style={{ height: 6, background: "rgba(255,255,255,0.08)", borderRadius: 4 }}>
                <div style={{ width: "40%", height: "100%", borderRadius: 4, background: `linear-gradient(90deg, ${C.deepGreen}, ${C.freshGreen})`, transition: "width 0.6s" }} />
              </div>
              <div style={{ fontSize: 11, color: C.textMuted, marginTop: 8, lineHeight: 1.5 }}>{t("🔓 Complète ton profil jusqu'à 90% — le diagnostic photo Premium débloque les 10% restants.")}</div>
            </div>

            <div style={{ marginBottom: 12 }}>
              <button onClick={terminer} style={btn.primary}>{t("Continuer →")}</button>
            </div>

            <button onClick={() => goPrev()} style={{ ...btn.ghost, width: "100%", marginTop: 8 }}>{t("← Retour")}</button>
          </div>
        )}
        </div>{/* fin animation wrapper */}
      </div>
    </div>
  );
}
