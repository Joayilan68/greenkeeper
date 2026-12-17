// src/components/ExperienceJardinier.jsx
// Expérience au jardin (src/lib/experienceJardinier.json) : choix (Paramètres) et question posée une fois sur l'accueil
// aux comptes qui n'ont pas répondu à l'inscription. Bob, Aujourd'hui et les notifications s'y adaptent.
import EXPERIENCE from "../lib/experienceJardinier.json";
import { t } from "../lib/langue";

export const NIVEAUX_EXPERIENCE = EXPERIENCE.niveaux;
export const experienceDe = (profile) =>
  NIVEAUX_EXPERIENCE.some(n => n.id === profile?.experience) ? profile.experience : EXPERIENCE.defaut;

export function ChoixExperience({ valeur, onChoix }) {
  return (
    <div style={{ display:"flex", flexDirection:"column", gap:6 }}>
      {NIVEAUX_EXPERIENCE.map(n => {
        const choisi = valeur === n.id;
        return (
          <div key={n.id} role="button" onClick={() => onChoix(n.id)} style={{ display:"flex", alignItems:"center", gap:10,
            padding:"9px 12px", borderRadius:10, cursor:"pointer", background: choisi ? "rgba(102,187,106,0.18)" : "rgba(255,255,255,0.04)",
            border:`1px solid ${choisi ? "rgba(102,187,106,0.6)" : "rgba(255,255,255,0.1)"}` }}>
            <span style={{ fontSize:20 }}>{n.icone}</span>
            <div style={{ flex:1 }}>
              <div style={{ fontSize:13, fontWeight:700, color: choisi ? "#a5d6a7" : "#e8f5e9" }}>{t(n.label)}</div>
              <div style={{ fontSize:11, color:"#81c784" }}>{t(n.desc)}</div>
            </div>
            {choisi && <span style={{ color:"#66BB6A", fontWeight:900 }}>✓</span>}
          </div>
        );
      })}
    </div>
  );
}

// Accueil : une seule fois, tant que le profil n'a pas d'expérience (✕ = « J'ai les bases », modifiable dans Paramètres)
export default function QuestionExperience({ profile, saveProfile }) {
  if (!profile || profile.experience) return null;
  const choisir = (id) => saveProfile({ ...profile, experience: id });
  return (
    <div data-tuile="accueil-experience" style={{ background:"linear-gradient(135deg,rgba(27,94,32,0.5),rgba(13,43,26,0.8))",
      border:"1px solid rgba(102,187,106,0.35)", borderRadius:14, padding:"14px 16px", marginBottom:4 }}>
      <div style={{ display:"flex", alignItems:"flex-start", gap:10, marginBottom:10 }}>
        <span style={{ fontSize:22 }}>🎓</span>
        <div style={{ flex:1 }}>
          <div style={{ fontSize:13, fontWeight:800, color:"#F1F8F2" }}>{t("Et toi, au jardin ?")}</div>
          <div style={{ fontSize:12, color:"#81c784", lineHeight:1.5 }}>{t("Bob, Aujourd'hui et tes notifications s'adaptent à ton expérience.")}</div>
        </div>
        <button onClick={() => choisir(EXPERIENCE.defaut)} aria-label={t("Plus tard")} style={{ background:"none", border:"none",
          color:"#81c784", fontSize:16, cursor:"pointer", padding:0 }}>✕</button>
      </div>
      <ChoixExperience valeur={null} onChoix={choisir} />
    </div>
  );
}
