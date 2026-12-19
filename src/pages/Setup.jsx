// src/pages/Setup.jsx
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useProfile } from "../lib/useProfile";
import { appShell, btn } from "../lib/styles";
import { aTraduire, t } from "../lib/langue";

const OBJECTIFS_OPTIONS = [
  { v:"gazon_parfait", label:aTraduire("🏆 Gazon parfait"),         desc:aTraduire("Qualité visuelle maximale, suivi intensif") },
  { v:"fonctionnel",   label:aTraduire("⚽ Pelouse fonctionnelle"), desc:aTraduire("Résistance et facilité d'entretien") },
  { v:"naturel",       label:aTraduire("🌿 Gazon naturel"),         desc:aTraduire("Bio uniquement, biodiversité, zéro chimique") },
];

const STEPS = [
  { title:aTraduire("Votre objectif principal"), field:"objectif", options: OBJECTIFS_OPTIONS },
  { title:aTraduire("Usage de la pelouse (facultatif)"), field:"usages", isMulti:true, options:[
    { v:"enfants", label:aTraduire("👶 Enfants") },
    { v:"animaux", label:aTraduire("🐕 Chiens / animaux") },
    { v:"sport",   label:aTraduire("⚽ Sport / activité intense") },
    { v:"calme",   label:aTraduire("🪑 Peu utilisée") },
  ]},
  { title:aTraduire("Type de gazon"), field:"pelouse", options:[
    { v:"sport",       label:aTraduire("⚽ Sport / résistant"),      desc:aTraduire("Résistance au piétinement") },
    { v:"ornemental",  label:aTraduire("🌸 Ornemental"),             desc:aTraduire("Aspect parfait, usage limité") },
    { v:"ombre",       label:aTraduire("🌳 Ombre / Mi-ombre"),       desc:aTraduire("Zones peu ensoleillées") },
    { v:"sec",         label:aTraduire("🏜️ Sec / méditerranéen"),   desc:aTraduire("Résistant à la sécheresse") },
    { v:"universel",   label:aTraduire("🌿 Universel / mélange"),    desc:aTraduire("Polyvalent, standard") },
    { v:"chaud",       label:aTraduire("☀️ Gazon chaud"),           desc:aTraduire("Climat chaud, espèces adaptées") },
    { v:"inconnu",     label:aTraduire("🤷 Je ne sais pas"),         desc:aTraduire("Recommandation automatique") },
  ]},
  { title:aTraduire("Type de sol"), field:"sol", options:[
    { v:"argileux",  label:aTraduire("🏔️ Argileux"),      desc:aTraduire("Dense, retient l'eau") },
    { v:"limoneux",  label:aTraduire("🌱 Limoneux"),       desc:aTraduire("Équilibré, idéal") },
    { v:"sableux",   label:aTraduire("🏖️ Sableux"),       desc:aTraduire("Drainant, sèche vite") },
    { v:"calcaire",  label:aTraduire("🪨 Calcaire"),       desc:aTraduire("pH élevé, chlorose possible") },
    { v:"humifere",  label:aTraduire("🍂 Humifère"),       desc:aTraduire("Riche en matière organique") },
    { v:"compacte",  label:aTraduire("🧱 Compacté"),       desc:aTraduire("Aération recommandée") },
    { v:"inconnu",   label:aTraduire("🤷 Je ne sais pas"), desc:"" },
  ]},
  { title:aTraduire("Exposition du terrain"), field:"exposition", options:[
    { v:"ensoleille", label:aTraduire("☀️ Ensoleillé"),  desc:aTraduire("Plus de 6h de soleil/jour") },
    { v:"mi-ombre",   label:aTraduire("⛅ Mi-ombre"),    desc:aTraduire("3 à 6h de soleil/jour") },
    { v:"ombrage",    label:aTraduire("🌥️ Ombragé"),    desc:aTraduire("Moins de 3h de soleil/jour") },
  ]},
  { title:aTraduire("Surface de la pelouse"), field:"surface", isInput:true, placeholder:aTraduire("Ex : 200"), unit:"m²" },
  { title:aTraduire("Mode d'arrosage"), field:"arrosage", options:[
    { v:"automatique", label:aTraduire("🤖 Arrosage automatique"),       desc:aTraduire("Programmateur ou goutte-à-goutte") },
    { v:"manuel",      label:aTraduire("🪣 Tuyau / manuel"),              desc:aTraduire("Arrosage à la main") },
    { v:"aucun",       label:aTraduire("❌ Pas d'arrosage"),              desc:"" },
    { v:"rarement",    label:aTraduire("🤷 Rarement / je ne sais pas"),  desc:"" },
  ]},
  { title:aTraduire("Tondeuse disponible"), field:"tondeuse", isMulti:true, options:[
    { v:"electrique_filaire",  label:aTraduire("🔌 Électrique filaire") },
    { v:"electrique_batterie", label:aTraduire("🔋 Électrique batterie") },
    { v:"thermique",           label:aTraduire("⛽ Thermique") },
    { v:"robot",               label:aTraduire("🤖 Robot tondeuse") },
    { v:"helicoidale",         label:aTraduire("🔧 Hélicoïdale") },
    { v:"autoportee",          label:aTraduire("🚜 Autoportée / Rider") },
    { v:"inconnu",             label:aTraduire("🤷 Je ne sais pas") },
  ]},
  { title:aTraduire("Matériel disponible"), field:"materiel", isMulti:true, options:[
    { v:"scarificateur",    label:aTraduire("🔩 Scarificateur") },
    { v:"aerateur",         label:aTraduire("🌀 Aérateur") },
    { v:"debroussailleuse", label:aTraduire("✂️ Débroussailleuse") },
    { v:"epandeur",         label:aTraduire("🌱 Épandeur") },
    { v:"pulverisateur",    label:aTraduire("💧 Pulvérisateur") },
    { v:"rouleau",          label:aTraduire("🛞 Rouleau à gazon") },
    { v:"arroseur",         label:aTraduire("⏱️ Arroseur/programmateur") },
    { v:"souffleur",        label:aTraduire("💨 Souffleur") },
    { v:"aucun",            label:aTraduire("❌ Aucun matériel") },
  ]},
  { title:aTraduire("Budget entretien annuel"), field:"budget", options:[
    { v:"0-50",    label:aTraduire("💶 0–50 € / an"),        desc:"" },
    { v:"50-150",  label:aTraduire("💶 50–150 € / an"),      desc:"" },
    { v:"150-300", label:aTraduire("💶 150–300 € / an"),     desc:"" },
    { v:"300-600", label:aTraduire("💶 300–600 € / an"),     desc:"" },
    { v:"600+",    label:aTraduire("💶 Plus de 600 € / an"), desc:"" },
    { v:"inconnu", label:aTraduire("🤷 Je ne sais pas"),     desc:"" },
  ]},
];

export default function Setup() {
  const navigate = useNavigate();
  const { profile, saveProfile } = useProfile();
  const [step, setStep] = useState(0);
  const [tmp, setTmp] = useState(profile || {
    objectif:"", pelouse:"", sol:"", exposition:"", surface:"",
    arrosage:"", tondeuse:[], materiel:[], budget:"", usages:[]
  });

  const stepsActifs = STEPS;
  const totalSteps  = stepsActifs.length;
  const stepActuel  = stepsActifs[step];
  const canNext     = stepActuel?.isMulti || !!tmp[stepActuel?.field];
  const progress    = (step / totalSteps) * 100;

  const toggleMulti = (field, val) => {
    setTmp(p => {
      const arr = p[field] || [];
      if (val === "aucun") return { ...p, [field]: ["aucun"] };
      const filtered = arr.filter(x => x !== "aucun");
      return { ...p, [field]: filtered.includes(val) ? filtered.filter(x => x !== val) : [...filtered, val] };
    });
  };

  const finish = () => {
    const p2Fields = [
      tmp.sol && tmp.sol !== "N/A",
      tmp.exposition,
      tmp.arrosage && tmp.arrosage !== "N/A",
      tmp.tondeuse?.length > 0,
      tmp.materiel?.length > 0,
      tmp.budget,
    ];
    const p2Done     = p2Fields.filter(Boolean).length;
    const completion = Math.min(90, 40 + Math.round((p2Done / 6) * 50));
    saveProfile({ ...tmp, profileCompletion: completion });
    navigate("/");
  };

  if (!stepActuel) return null;

  return (
    <div style={{ ...appShell, fontFamily:"'Nunito','Segoe UI',sans-serif" }}>
      <div style={{ padding:"48px 20px 16px" }}>
        <div style={{ display:"flex", alignItems:"center", gap:10 }}>
          <img src="/mg360-mascot-transparent.png" alt="MG360" style={{ width:40, height:40, objectFit:"contain" }} />
          <div>
            <div style={{ fontSize:20, fontWeight:800, color:"#F1F8F2" }}>
              {profile ? t("Compléter mon profil") : t("Configuration")}
            </div>
            <div style={{ fontSize:12, color:"#66BB6A", marginTop:2 }}>{t("Étape {etape} / {total}", { etape: step + 1, total: totalSteps })}</div>
          </div>
        </div>
        <div style={{ height:4, background:"rgba(255,255,255,0.1)", borderRadius:2, margin:"14px 0 0" }}>
          <div style={{ height:"100%", width:`${progress}%`, background:"linear-gradient(90deg,#43a047,#66BB6A)", borderRadius:2, transition:"width 0.4s" }} />
        </div>
      </div>

      <div style={{ padding:"0 16px 100px" }}>
        <div style={{ background:"rgba(255,255,255,0.06)", borderRadius:20, border:"1px solid rgba(165,214,167,0.15)", padding:18, marginBottom:16 }}>
          <div style={{ fontSize:16, fontWeight:800, marginBottom:16 }}>{t(stepActuel.title)}</div>

          {stepActuel.isInput ? (
            <div style={{ display:"flex", alignItems:"center", gap:10 }}>
              <input
                type="number" min={1}
                placeholder={t(stepActuel.placeholder)}
                value={tmp[stepActuel.field] || ""}
                onChange={e => setTmp(p => ({ ...p, [stepActuel.field]: e.target.value }))}
                style={{ flex:1, background:"rgba(255,255,255,0.08)", border:"1px solid rgba(165,214,167,0.3)", borderRadius:12, padding:"14px 16px", color:"#e8f5e9", fontSize:18, fontWeight:700, outline:"none", fontFamily:"inherit" }}
              />
              <span style={{ fontSize:16, color:"#81c784", fontWeight:700 }}>{stepActuel.unit}</span>
            </div>

          ) : stepActuel.isMulti ? (
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8 }}>
              {stepActuel.options.map(o => {
                const sel = (tmp[stepActuel.field] || []).includes(o.v);
                return (
                  <button key={o.v} onClick={() => toggleMulti(stepActuel.field, o.v)}
                    style={{ background:sel?"rgba(76,175,80,0.25)":"rgba(255,255,255,0.06)", border:`1px solid ${sel?"#43a047":"rgba(255,255,255,0.1)"}`, borderRadius:12, padding:"10px 8px", color:"#e8f5e9", cursor:"pointer", fontSize:12, fontWeight:600, textAlign:"center", fontFamily:"inherit" }}>
                    {t(o.label)}
                  </button>
                );
              })}
            </div>

          ) : (
            <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
              {stepActuel.options.map(o => {
                const sel = tmp[stepActuel.field] === o.v;
                return (
                  <button key={o.v} onClick={() => setTmp(p => ({ ...p, [stepActuel.field]: o.v }))}
                    style={{ background:sel?"rgba(76,175,80,0.2)":"rgba(255,255,255,0.04)", border:`1px solid ${sel?"#43a047":"rgba(255,255,255,0.08)"}`, borderRadius:14, padding:"14px 16px", color:"#e8f5e9", cursor:"pointer", textAlign:"left", display:"flex", alignItems:"center", justifyContent:"space-between", fontFamily:"inherit" }}>
                    <div>
                      <div style={{ fontWeight:700, fontSize:14 }}>{t(o.label)}</div>
                      {o.desc && <div style={{ fontSize:11, color:"#81c784", marginTop:2 }}>{t(o.desc)}</div>}
                    </div>
                    {sel && <span style={{ color:"#43a047", fontSize:18 }}>✓</span>}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div style={{ display:"flex", gap:10 }}>
          {step > 0 && (
            <button onClick={() => setStep(s => s - 1)} style={{ ...btn.ghost, flex:1, width:"auto" }}>{t("← Retour")}</button>
          )}
          <button
            onClick={() => step < totalSteps - 1 ? setStep(s => s + 1) : finish()}
            disabled={!canNext}
            style={{ ...btn.primary, flex:2, width:"auto", opacity:canNext ? 1 : 0.4 }}
          >
            {step < totalSteps - 1 ? t("Suivant →") : t("Enregistrer ✓")}
          </button>
        </div>

        {profile && (
          <button onClick={() => navigate("/")} style={{ marginTop:12, width:"100%", background:"none", border:"none", color:"#4a7c5c", fontSize:12, cursor:"pointer", fontFamily:"inherit" }}>{t("Annuler")}</button>
        )}
      </div>
    </div>
  );
}
