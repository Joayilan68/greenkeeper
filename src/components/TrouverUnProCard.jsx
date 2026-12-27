// src/components/TrouverUnProCard.jsx
// Pilotage → Activité : « Trouver un pro » (api/prosPilotage.cjs). Prix des deux types de contact, entreprises partenaires de la
// demande reçue à l'espace ouvert (étape suivante proposée sur chaque fiche), demandes des particuliers sans leurs coordonnées,
// liste d'attente et couverture par département.
import { useState, useEffect } from "react";
import { card, cardTitle } from "../lib/styles";
import { ouvert } from "../lib/ouverture";
import { enProduction } from "../lib/platform";
import SERVICES from "../lib/servicesPartenaires.json";
import REGLES from "../lib/trouverUnPro.json";

const champ = { background:"rgba(255,255,255,0.08)", border:"1px solid rgba(255,255,255,0.12)", borderRadius:8, padding:"7px 8px", color:"#e8f5e9", fontSize:12, fontFamily:"inherit", minWidth:0, boxSizing:"border-box" };
const TONS = { vert: ["rgba(76,175,80,0.25)", "#c8e6c9"], neutre: ["rgba(255,255,255,0.08)", "#a5d6a7"], rouge: ["rgba(198,40,40,0.15)", "#ef9a9a"] };
const legende = { fontSize:11, color:"#81c784", lineHeight:1.6 }, titre = { fontSize:12, fontWeight:700, color:"#a5d6a7", margin:"16px 0 6px" };
const jour = (d) => new Date(d).toLocaleDateString("fr-FR", { timeZone:"Europe/Paris" });
const euros = (c) => `${(c / 100).toFixed(2).replace(".", ",").replace(",00", "")} €`;
const travaux = (l) => l.map(t => SERVICES[t]).join(", ");
const TYPES = Object.entries({ entretien: Object.keys(SERVICES).filter(s => !REGLES.projet.includes(s)), projet: REGLES.projet });

const etatPartenaire = (p) => p.statut === "nouvelle" ? ["🆕", "à étudier"] : p.statut === "refusee" ? ["🚫", "refusée"] : p.statut === "terminee" ? ["⬜", "partenariat terminé"]
  : p.statut === "contactee" ? (p.conditions_version ? ["📝", "conditions acceptées, à vérifier"] : ["✉️", "conditions envoyées"])
  : p.suspendu_le ? ["⛔", "suspendue"] : p.pause ? ["⏸️", "en pause"] : p.actif ? ["✅", "reçoit les demandes"] : ["⚠️", "assurance à renouveler"];

function Bouton({ ton = "neutre", ...props }) {
  const [background, color] = TONS[ton];
  return <button {...props} style={{ border:"none", borderRadius:8, padding:"8px 11px", fontSize:12, fontWeight:700, fontFamily:"inherit", cursor:"pointer", background, color }} />;
}

// Fiche d'une entreprise : ce qu'elle a déclaré, puis l'étape suivante
function Partenaire({ p, agir, occupe }) {
  const [siret, setSiret] = useState(p.siret || "");
  const [fiche, setFiche] = useState({ assurance_fin: p.assurance_fin || "", agrement: p.agrement || "", services_personne: p.services_personne, rayon_km: p.rayon_km || "" });
  const [motif, setMotif] = useState(null); // motif de suspension en cours de saisie
  const [icone, libelle] = etatPartenaire(p), suivie = ["contactee", "acceptee"].includes(p.statut);
  const set = (cle) => (e) => setFiche(f => ({ ...f, [cle]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const bouton = (texte, action, corps, ton) => <Bouton ton={ton} disabled={occupe} onClick={() => agir({ action, id: p.id, ...corps })}>{texte}</Bouton>;
  return (
    <details style={{ padding:"8px 0", borderBottom:"1px solid rgba(255,255,255,0.06)" }}>
      <summary style={{ cursor:"pointer", fontSize:12.5, color:"#e8f5e9", lineHeight:1.5 }}>{icone} <b>{p.entreprise}</b> · {p.commune || p.code_postal} · <span style={{ color:"#a5d6a7" }}>{libelle}</span></summary>
      <div style={{ ...legende, margin:"8px 0" }}>
        {p.contact} · <a href={`mailto:${p.email}`} style={{ color:"#a5d6a7" }}>{p.email}</a> · <a href={`tel:${p.telephone}`} style={{ color:"#a5d6a7" }}>{p.telephone}</a><br />
        {travaux(p.services)} · {p.rayon_km ? `${p.rayon_km} km autour de` : "rayon non précisé,"} {p.code_postal}<br />
        Demande du {jour(p.created_at)}{p.source ? ` (${p.source}${p.campagne ? `, ${p.campagne}` : ""})` : ""}{p.conditions_envoyees_le && ` · conditions envoyées le ${jour(p.conditions_envoyees_le)}`}{p.conditions_acceptees_le && `, acceptées le ${jour(p.conditions_acceptees_le)}`}
        {p.message && <><br />« {p.message} »</>}
        {p.annuaire && <><br />Annuaire officiel : {p.annuaire.actif ? `✅ ${p.annuaire.nom}, ${p.annuaire.commune} (${p.annuaire.activite})` : "❌ établissement introuvable ou fermé"}</>}
        {p.proposes > 0 && <><br />{p.proposes} demande(s) proposée(s), {p.payes} acceptée(s), {p.appeles} appel(s), {p.rembourses} remboursée(s), {euros(p.encaisse)} encaissés</>}
        {p.clients > 0 && <><br />{p.clients} client(s) inscrit(s) avec son lien « un an de Premium »</>}
        {p.suspension_motif && <><br />Motif de la suspension : {p.suspension_motif}</>}
      </div>
      {suivie && (
        <div style={{ display:"grid", gap:8, marginBottom:8 }}>
          <div style={{ display:"flex", gap:6 }}>
            <input value={siret} onChange={e => setSiret(e.target.value)} placeholder="SIRET (14 chiffres)" inputMode="numeric" aria-label="SIRET" style={{ ...champ, flex:1 }} />
            {bouton("Vérifier le SIRET", "verifier", { siret })}
          </div>
          <div style={{ display:"flex", flexWrap:"wrap", gap:8, alignItems:"center", ...legende }}>
            <label>Assurance jusqu'au <input type="date" value={fiche.assurance_fin} onChange={set("assurance_fin")} style={champ} /></label>
            <label>Rayon (km) <input type="number" min="1" max="300" value={fiche.rayon_km} onChange={set("rayon_km")} style={{ ...champ, width:64 }} /></label>
            <label>Agrément (traitements) <input value={fiche.agrement} onChange={set("agrement")} style={{ ...champ, width:120 }} /></label>
            <label><input type="checkbox" checked={fiche.services_personne} onChange={set("services_personne")} /> services à la personne</label>
            {bouton("Enregistrer", "noter", fiche)}
          </div>
        </div>
      )}
      <div style={{ display:"flex", flexWrap:"wrap", gap:8 }}>
        {["nouvelle", "contactee"].includes(p.statut) && !p.conditions_version && bouton(p.conditions_envoyees_le ? "Renvoyer les conditions et les tarifs" : "Envoyer les conditions et les tarifs", "conditions", {}, "vert")}
        {(p.statut === "contactee" || p.suspendu_le) && bouton(p.suspendu_le ? "Rouvrir son espace" : "Ouvrir son espace", "ouvrir", {}, "vert")}
        {p.statut === "nouvelle" && bouton("Refuser", "refuser", {}, "rouge")}
        {p.statut === "acceptee" && !p.suspendu_le && motif === null && <Bouton ton="rouge" onClick={() => setMotif("")}>Suspendre</Bouton>}
      </div>
      {motif !== null && (
        <div style={{ display:"grid", gap:6, marginTop:8 }}>
          <textarea rows={3} value={motif} onChange={e => setMotif(e.target.value)} placeholder="Les faits et le motif : ce texte lui est envoyé par email" aria-label="Motif de la suspension" style={champ} />
          <div style={{ display:"flex", gap:8 }}><Bouton ton="rouge" disabled={occupe} onClick={async () => { if (await agir({ action:"suspendre", id: p.id, motif })) setMotif(null); }}>Suspendre et l'en informer</Bouton><Bouton onClick={() => setMotif(null)}>Annuler</Bouton></div>
        </div>
      )}
    </details>
  );
}

export default function TrouverUnProCard({ getToken }) {
  const [etat, setEtat] = useState(null);
  const [prix, setPrix] = useState(null);
  const [occupe, setOccupe] = useState(false);
  const [msg, setMsg] = useState("");

  async function agir(corps) {
    setOccupe(true); setMsg("");
    try {
      const token = await getToken();
      const res   = await fetch("/api/stats?type=trouver_un_pro", { method: corps ? "POST" : "GET", headers: { Authorization: `Bearer ${token}`, ...(corps && { "Content-Type": "application/json" }) }, ...(corps && { body: JSON.stringify(corps) }) });
      const data  = await res.json();
      if (!data.success) throw new Error(data.error || `HTTP ${res.status}`);
      setEtat(data); setPrix(null);
      if (corps) setMsg("✅ C'est fait");
      return true;
    } catch (e) { setMsg("❌ " + e.message); } finally { setOccupe(false); }
  }
  useEffect(() => { agir(); }, []); // eslint-disable-line

  const saisie = prix || Object.fromEntries(TYPES.map(([type]) => [type, etat?.tarifs ? euros(etat.tarifs[type]).replace(" €", "") : ""]));
  const t = etat?.total, actifs = etat?.partenaires.filter(p => p.actif).length;
  const [enCours, finis] = [false, true].map(fini => (etat?.partenaires || []).filter(p => ["refusee", "terminee"].includes(p.statut) === fini));
  const attendus = Object.entries(etat?.attente.travaux || {}).sort((a, b) => b[1] - a[1]);
  return (
    <div style={card()}>
      <div style={cardTitle}><span>🧑‍🌾 Trouver un pro</span>
        <span style={{ fontSize:11, color:"#81c784" }}>{etat ? `${etat.attente.total} en attente · ${actifs} partenaire${actifs > 1 ? "s" : ""}` : "…"}</span></div>
      {msg && <div role="status" style={{ fontSize:12, color: msg.startsWith("✅") ? "#a5d6a7" : "#ef9a9a", marginBottom:8 }}>{msg}</div>}
      {etat && <>
        {!ouvert("trouverUnPro", "demandes") && <div style={legende}>🔒 Le formulaire des particuliers est fermé sur mongazon360.fr : la liste d'attente reste ouverte.</div>}

        <div style={titre}>💶 Prix d'un contact</div>
        <div style={{ display:"flex", flexWrap:"wrap", gap:8, alignItems:"end" }}>
          {TYPES.map(([type]) => <label key={type} style={{ ...legende, display:"grid", gap:3 }}>Contact « {type} », en €<input value={saisie[type]} inputMode="decimal" onChange={e => setPrix({ ...saisie, [type]: e.target.value })} style={{ ...champ, width:120 }} /></label>)}
          <Bouton ton="vert" disabled={occupe || !prix} onClick={() => agir({ action:"tarifs", ...prix })}>Enregistrer les prix</Bouton>
        </div>
        <div style={{ ...legende, marginTop:6 }}>
          {TYPES.map(([type, liste]) => <div key={type}>« {type} » : {travaux(liste)}</div>)}
          {!etat.tarifs && <b style={{ color:"#ffcc80" }}>Sans ces deux prix, aucune demande ne peut partir chez un pro.</b>}
        </div>

        <div style={titre}>📊 Depuis l'ouverture</div>
        <div style={legende}>
          {t.confirmees} demande(s) confirmée(s) sur {t.demandes} · {t.proposes} proposée(s) à un pro · {t.payes} acceptée(s) et payée(s) · {t.appeles} appel(s) · {t.rembourses} remboursée(s)<br />
          <b style={{ color:"#e8f5e9" }}>{euros(t.encaisse)} encaissés</b> · {t.annees} année(s) de Premium offerte(s) · {t.avis ? `${t.avis} avis, ${t.moyenne.toFixed(1).replace(".", ",")} sur 5` : "aucun avis"}{t.contestes > 0 && ` · ⚠️ ${t.contestes} désaccord(s) sur un appel`}
        </div>

        <div style={titre}>🌿 Entreprises ({enCours.length})</div>
        {enCours.length ? enCours.map(p => <Partenaire key={p.id} p={p} agir={agir} occupe={occupe} />) : <div style={legende}>Aucune demande pour l'instant (page « Devenir partenaire »).</div>}
        {finis.length > 0 && <details style={{ marginTop:8 }}><summary style={{ ...legende, cursor:"pointer" }}>Refusées ou terminées ({finis.length})</summary>{finis.map(p => <Partenaire key={p.id} p={p} agir={agir} occupe={occupe} />)}</details>}

        {etat.demandes.length > 0 && <>
          <div style={titre}>📨 Dernières demandes</div>
          {etat.demandes.map(d => (
            <div key={d.id} style={{ ...legende, padding:"4px 0", borderBottom:"1px solid rgba(255,255,255,0.05)" }}>
              <b style={{ color:"#e8f5e9" }}>{jour(d.created_at)} · {d.commune} ({d.departement})</b> · {travaux(d.travaux)}<br />
              {{ a_confirmer:"pas encore confirmée", annulee:"annulée", confirmee:`${d.proposes} pro(s) prévenu(s), ${d.payes} acceptée(s), ${d.appeles} appel(s)` }[d.statut]}{d.source && ` · ${d.source}`}
            </div>
          ))}
        </>}

        <div style={titre}>📍 Par département</div>
        {etat.departements.length ? (
          <div style={{ display:"grid", gridTemplateColumns:"1fr auto auto auto", gap:"4px 14px", fontSize:12, color:"#a5d6a7" }}>
            {["Département", "En attente", "Demandes", "Pros"].map(x => <span key={x} style={{ color:"#81c784" }}>{x}</span>)}
            {etat.departements.map(d => [d.departement, d.particuliers, d.demandes, `${d.pros}${d.actifs ? ` (${d.actifs} ✓)` : ""}`].map((v, i) => <span key={`${d.departement}-${i}`} style={i ? { textAlign:"right" } : { color:"#e8f5e9", fontWeight:700 }}>{v}</span>))}
          </div>
        ) : <div style={legende}>Aucune inscription ni demande pour l'instant.</div>}
        {attendus.length > 0 && <div style={{ ...legende, marginTop:8 }}>Travaux de la liste d'attente : {attendus.map(([cle, n]) => `${SERVICES[cle] || cle} (${n})`).join(" · ")}{etat.attente.prevenus > 0 && ` · ${etat.attente.prevenus} prévenu(s) de l'ouverture`}</div>}

        {!enProduction() && <div style={{ marginTop:14 }}><Bouton disabled={occupe} onClick={() => agir({ action:"passage" })}>Essai : lancer le passage du matin</Bouton></div>}
      </>}
    </div>
  );
}
