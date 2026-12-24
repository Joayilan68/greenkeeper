// src/components/ChoixCommune.jsx
// Commune du jardin, choisie dans la fenêtre d'accueil et dans Paramètres : position du téléphone, nom ou code postal.
// commune : celle choisie (src/lib/communes.js), ou { nom, aVerifier: true } quand la recherche ne répond pas (texte tapé, à
// garder ou non par l'écran) ; panne : ce qu'il faut en dire.
import { useEffect, useRef, useState } from "react";
import { chercherCommunes, communeDeLaPosition, lieuDuProfil } from "../lib/communes";
import { paysCouvert, zoneClimatique } from "../lib/planEntretien";
import ZONES from "../lib/zonesGazon.json";
import { NoteJardin } from "./HorsCalendrier";
import { btn, card, cardTitle } from "../lib/styles";
import { aTraduire, t } from "../lib/langue";

const DOUX = "#95d5b2";
const BORD = "1px solid rgba(149,213,178,0.25)";
const lien = { background:"none", border:"none", color:DOUX, fontSize:12, cursor:"pointer", fontFamily:"inherit", whiteSpace:"nowrap", textDecoration:"underline", padding:4 };
const message = { fontSize:12, lineHeight:1.5, color:"#f4c88a", marginTop:8 };

// Codes d'erreur de la position (navigator.geolocation) : refusée, indisponible, trop lente
const ERREURS = {
  1: aTraduire("⚠️ Permission refusée — autorise la localisation dans tes paramètres"),
  2: aTraduire("📵 Position indisponible — GPS désactivé sur l'appareil ?"),
  3: aTraduire("⏱️ Délai dépassé — GPS lent, saisis ta ville"),
};

function CommuneChoisie({ lieu, detail, action, onAction }) {
  return (
    <div style={{ background:"rgba(82,183,136,0.15)", border:"1px solid rgba(82,183,136,0.4)", borderRadius:12, padding:"12px 14px", marginBottom:12, display:"flex", alignItems:"center", gap:10 }}>
      <span style={{ fontSize:20 }}>📍</span>
      <div style={{ flex:1, minWidth:0 }}>
        <div style={{ fontSize:14, fontWeight:700, color:"#e8f5e9" }}>{lieu}</div>
        {detail && <div style={{ fontSize:12, color:DOUX, marginTop:2 }}>{detail}</div>}
      </div>
      <button type="button" onClick={onAction} style={lien}>{action}</button>
    </div>
  );
}

export default function ChoixCommune({ commune, onChange, panne }) {
  const [texte, setTexte] = useState(commune?.aVerifier ? commune.nom : "");
  const [propositions, setPropositions] = useState([]);
  const [etat, setEtat] = useState(""); // "" | "position" | "recherche" | "introuvable"
  const [erreur, setErreur] = useState(""); // position non obtenue
  const demande = useRef(0); // seule la dernière demande compte
  useEffect(() => () => { demande.current += 1; }, []);

  const localiser = () => {
    const n = ++demande.current;
    setErreur(""); setPropositions([]); setEtat("position");
    const echec = (e) => { if (n === demande.current) { setEtat(""); setErreur(ERREURS[e?.code] || ERREURS[2]); } };
    if (!navigator.geolocation) return echec();
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      const trouvee = await communeDeLaPosition(coords);
      if (n === demande.current) { setEtat(""); onChange(trouvee); }
    }, echec, { timeout: 15000, maximumAge: 60000 });
  };

  const saisir = async (saisie) => {
    const n = ++demande.current, nom = saisie.trim();
    setTexte(saisie); setErreur(""); setPropositions([]); setEtat(nom.length < 2 ? "" : "recherche");
    if (commune) onChange(null);
    if (nom.length < 2) return;
    await new Promise((fini) => { setTimeout(fini, 350); }); // frappe terminée
    if (n !== demande.current) return;
    const trouvees = await chercherCommunes(nom).catch(() => null);
    if (n !== demande.current) return;
    setPropositions(trouvees || []);
    setEtat(trouvees && !trouvees.length ? "introuvable" : "");
    if (!trouvees) onChange({ nom, aVerifier: true });
  };

  if (commune && !commune.aVerifier) return (
    <>
      <CommuneChoisie lieu={commune.nom} detail={commune.detail} action={t("Modifier")} onAction={() => { setTexte(""); setPropositions([]); onChange(null); }} />
      <NoteJardin lieu={commune} />
    </>
  );

  return (
    <div style={{ marginBottom:12 }}>
      <button type="button" onClick={localiser} disabled={etat === "position"} style={{ ...btn.ghost, fontSize:14, padding:"13px 16px" }}>
        {etat === "position" ? t("⌛ Détection en cours...") : t("📍 Détecter ma position automatiquement")}
      </button>
      {erreur && <div role="alert" style={message}>{t(erreur)}</div>}
      <div style={{ display:"flex", alignItems:"center", gap:10, margin:"12px 0" }}>
        <div style={{ flex:1, borderTop:BORD }} />
        <span style={{ fontSize:12, color:"#6fa585" }}>{t("ou saisir manuellement")}</span>
        <div style={{ flex:1, borderTop:BORD }} />
      </div>
      <input type="text" value={texte} onChange={(e) => saisir(e.target.value)} placeholder={t("Ta commune ou ton code postal")} aria-label={t("Ta commune ou ton code postal")}
        autoComplete="off" style={{ width:"100%", boxSizing:"border-box", background:"rgba(255,255,255,0.07)", border:BORD, borderRadius:12, padding:"12px 16px",
          color:"#e8f5e9", fontSize:16, outline:"none", fontFamily:"inherit" }} />
      {propositions.length > 0 && (
        <div style={{ background:"#1a3d2b", border:BORD, borderRadius:12, marginTop:6, overflow:"hidden" }}>
          {propositions.map((c, i) => (
            <button key={`${c.lat},${c.lon}`} type="button" onClick={() => onChange(c)} style={{ display:"block", width:"100%", textAlign:"left", background:"none", border:"none",
              borderTop: i ? BORD : "none", padding:"11px 14px", color:"#e8f5e9", fontSize:14, fontFamily:"inherit", cursor:"pointer" }}>
              <b>{c.nom}</b> <span style={{ color:DOUX, fontSize:12 }}>{c.detail}</span>
            </button>
          ))}
        </div>
      )}
      {etat === "introuvable" && <div role="alert" style={message}>{t("Commune introuvable : vérifie l'orthographe.")}</div>}
      {commune?.aVerifier && <div role="alert" style={message}>{panne}</div>}
    </div>
  );
}

// Paramètres : commune enregistrée dans le profil dès qu'elle est choisie
export function CommuneDuJardin({ profile, saveProfile }) {
  const [ouvert, setOuvert] = useState(false);
  const [saisie, setSaisie] = useState(null); // texte tapé quand la recherche ne répond pas
  const carte = useRef(null);
  useEffect(() => { // lien « Changer de commune » d'un autre écran
    if (window.location.hash !== "#commune") return;
    setOuvert(true);
    carte.current?.scrollIntoView();
  }, []);

  const choisir = (c) => {
    if (!c || c.aVerifier) return setSaisie(c);
    saveProfile({ ...profile, ...lieuDuProfil(c) });
    setSaisie(null);
    setOuvert(false);
  };
  const connue = profile.lat && profile.lon;
  const zone = connue && paysCouvert(profile) && t("Zone climatique : {zone}", { zone: t(ZONES[zoneClimatique(profile)].label) });
  return (
    <div id="commune" ref={carte} style={card()}>
      <div style={cardTitle}><span>{t("📍 La commune de mon jardin")}</span></div>
      <div style={{ fontSize:12, color:"#81c784", marginBottom:10, lineHeight:1.5 }}>{t("Elle décide de ta météo, de ta zone climatique et de toutes tes dates.")}</div>
      {!ouvert && (
        <CommuneChoisie lieu={profile.ville || t("Non définie")} detail={connue ? zone : t("Pas encore localisée")} action={t("Changer")} onAction={() => setOuvert(true)} />
      )}
      {ouvert && <ChoixCommune commune={saisie} onChange={choisir} panne={t("⚠️ La recherche ne répond pas : réessaie dans un instant.")} />}
      {!ouvert && connue && <NoteJardin lieu={profile} style={{ marginBottom:0 }} />}
    </div>
  );
}
