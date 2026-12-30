// src/components/EmailsSemaineCard.jsx
// Pilotage → Réseaux : email du vendredi « Le conseil de la semaine » (api/emailSemaine.cjs). Chaque jeudi, l'email du
// lendemain arrive ici ; Jordan le valide ou le refuse ; validé, il part le jour et à l'heure prévus (heure de Paris) à tous
// les abonnés ; jour passé : plus d'action possible. Hors production (STA), l'email validé part tout de suite (test).
// Programme (api/emailsProgramme.cjs) : emails de bienvenue automatiques, et emails de saison, qui arrivent dans la même liste
// « à valider » 10 jours avant leur date.
// Alertes « première tonte » (api/alerteTonte.cjs) : chiffres du printemps et exemples des emails, dans chaque langue ouverte.
// Chiffres des abonnés seulement : jamais d'adresse affichée.
import { useState, useEffect } from "react";
import { card, cardTitle } from "../lib/styles";

const small = { border:"none", borderRadius:8, padding:"7px 10px", fontSize:12, fontWeight:700, cursor:"pointer" };
const vert = { ...small, background:"linear-gradient(135deg,#43a047,#2e7d32)", color:"#fff" };
const gris = { ...small, background:"rgba(255,255,255,0.08)", color:"#c8e6c9" };
const STATUTS = {
  a_valider: { label:"À valider", color:"#f9a825" }, validee: { label:"Validé", color:"#90caf9" }, en_cours: { label:"Envoi en cours", color:"#90caf9" },
  envoyee: { label:"Envoyé", color:"#66bb6a" }, refusee: { label:"Refusé", color:"#9e9e9e" }, erreur: { label:"Erreur", color:"#ef9a9a" },
};
const jour = (d) => new Date(`${d}T12:00:00`).toLocaleDateString("fr-FR", { weekday:"short", day:"numeric", month:"short" });
const heure = (t) => { const [h, m] = t.split(":"); return `${+h} h${m === "00" ? "" : ` ${m}`}`; };
const LANGUES = { fr:"Français", en:"Anglais", de:"Allemand" };
const APERCU_ENVOYE = "Aperçu envoyé à contact@mongazon360.fr.";
const LIMITE_RESEND = 100; // emails par jour de l'offre gratuite de Resend (à vérifier sur le compte)

const Chiffre = ({ valeur, label, color = "#e8f5e9" }) => (
  <div style={{ background:"rgba(255,255,255,0.05)", borderRadius:10, padding:"8px 6px", textAlign:"center" }}>
    <div style={{ fontSize:18, fontWeight:800, color }}>{valeur}</div>
    <div style={{ fontSize:10, color:"#81c784", lineHeight:1.3 }}>{label}</div>
  </div>
);

const Apercu = ({ titre, html }) => (
  <details>
    <summary style={{ fontSize:11, color:"#a5d6a7", cursor:"pointer" }}>Voir l'email</summary>
    <iframe title={titre} srcDoc={html} sandbox="allow-popups allow-popups-to-escape-sandbox"
      style={{ width:"100%", height:620, border:"none", borderRadius:10, background:"#eef4ee", marginTop:6 }} />
  </details>
);

const visitesDuSite = (n) => `👀 ${n} visite${n > 1 ? "s" : ""} du site venue${n > 1 ? "s" : ""} de cet email`;

export default function EmailsSemaineCard({ getToken }) {
  const [etat, setEtat] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg]   = useState("");

  async function call(body, reussite) {
    setBusy(true); setMsg("");
    try {
      const token = await getToken();
      const res   = await fetch("/api/stats?type=emails", {
        method:  body ? "POST" : "GET",
        headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || `HTTP ${res.status}`);
      setEtat(data);
      if (reussite) setMsg("✅ " + reussite);
    } catch (e) {
      setMsg("❌ " + e.message);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => { call(); }, []); // eslint-disable-line

  const aujourdhui = new Date().toLocaleDateString("sv-SE", { timeZone:"Europe/Paris" });
  const a = etat?.abonnes;
  const emails = etat?.emails || [], programme = etat?.programme, alertes = etat?.alertes;
  const aValider = emails.filter(e => e.statut === "a_valider").length;

  return (
    <div style={card()}>
      <div style={cardTitle}><span>📬 Email du vendredi</span><span style={{ fontSize:11, color:"#f9a825" }}>{etat ? `${aValider} à valider` : "…"}</span></div>
      <div style={{ fontSize:11, color:"#81c784", lineHeight:1.6, marginBottom:8 }}>
        « Le conseil de la semaine » : chaque jeudi, l'email du lendemain arrive ici. Validé, il part le vendredi à l'heure prévue à tous les abonnés (inscrits depuis les articles Conseils, adresse confirmée).
        {etat && !etat.production && " Sur STA, un email validé part tout de suite (test)."}
      </div>

      {a && <>
        <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:6, marginBottom:8 }}>
          <Chiffre valeur={a.abonnes} label="abonnés" color="#a5d6a7" />
          <Chiffre valeur={`+${a.nouveaux7j}`} label="sur 7 jours" />
          <Chiffre valeur={a.aConfirmer} label="à confirmer" color="#f9a825" />
          <Chiffre valeur={a.desinscrits7j} label="désinscrits sur 7 jours" color="#ef9a9a" />
        </div>
        {a.abonnes >= LIMITE_RESEND * 0.8 && <div style={{ fontSize:11, color:"#f9a825", lineHeight:1.5, marginBottom:8 }}>
          ⚠️ Au-delà de {LIMITE_RESEND} emails par jour, l'offre gratuite de Resend ne suffit plus : vérifie ton offre avant le prochain envoi.
        </div>}
        {etat.confirmations.enAttente > 0 && <div style={{ fontSize:11, color:"#f9a825", lineHeight:1.5, marginBottom:8 }}>
          ⏳ {etat.confirmations.enAttente} email{etat.confirmations.enAttente > 1 ? "s" : ""} de confirmation en attente ({etat.confirmations.envoyes} emails partis aujourd'hui, {etat.confirmations.max} au plus) : envoi automatique entre 8 h et 22 h, aucune adresse n'est perdue.
        </div>}
        {a.parPage.length > 0 && <details style={{ marginBottom:8 }}>
          <summary style={{ fontSize:11, color:"#a5d6a7", cursor:"pointer" }}>Abonnés par page d'inscription</summary>
          {a.parPage.map(p => (
            <div key={p.page} style={{ display:"flex", justifyContent:"space-between", gap:8, fontSize:11, color:"#c8e6c9", padding:"3px 0" }}>
              <span style={{ overflowWrap:"anywhere" }}>{p.page}</span><b>{p.nombre}</b>
            </div>
          ))}
        </details>}
      </>}

      {msg && <div style={{ fontSize:12, color: msg.startsWith("✅") ? "#a5d6a7" : "#ef9a9a", lineHeight:1.5, marginBottom:8 }}>{msg}</div>}
      {etat && !emails.length && <div style={{ fontSize:12, color:"#a5d6a7" }}>Aucun email pour l'instant : le prochain arrive jeudi.</div>}

      {emails.map(e => {
        const s = STATUTS[e.statut] || { label:e.statut, color:"#c8e6c9" };
        const modifiable = e.date_envoi >= aujourdhui;
        return (
          <div key={e.id} style={{ padding:"8px 0", borderTop:"1px solid rgba(255,255,255,0.06)", display:"grid", gap:4 }}>
            <div style={{ display:"flex", justifyContent:"space-between", gap:6, alignItems:"baseline" }}>
              <span style={{ fontSize:11, color:"#81c784" }}>{jour(e.date_envoi)} · {heure(e.heure)}</span>
              <span style={{ fontSize:11, fontWeight:700, color:s.color, whiteSpace:"nowrap" }}>{s.label}{e.envoyes ? ` · ${e.envoyes} envoyé${e.envoyes > 1 ? "s" : ""}` : ""}</span>
            </div>
            <div style={{ fontSize:13, fontWeight:700, color:"#e8f5e9" }}>{e.objet}</div>
            {e.statut === "envoyee" && <div style={{ fontSize:11, color:"#81c784" }}>{visitesDuSite(e.visites)}</div>}
            {e.erreur && <div style={{ fontSize:11, color:"#ef9a9a" }}>⚠️ {e.erreur}</div>}
            {e.apercuErreur && <div style={{ fontSize:11, color:"#ef9a9a" }}>⚠️ {e.apercuErreur}</div>}
            {e.apercu && <Apercu titre={`Email du ${jour(e.date_envoi)}`} html={e.apercu} />}
            {modifiable && <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
              {e.statut === "a_valider" && <>
                <button onClick={() => call({ action:"valider", id:e.id }, etat?.production ? "Validé : il partira à l'heure prévue." : "Validé et envoyé aux abonnés de la STA.")} disabled={busy} style={vert}>Valider</button>
                <button onClick={() => call({ action:"refuser", id:e.id })} disabled={busy} style={gris}>Refuser</button>
              </>}
              {(e.statut === "validee" || e.statut === "refusee") && <button onClick={() => call({ action:"remettre", id:e.id })} disabled={busy} style={gris}>Remettre à valider</button>}
              {e.statut === "erreur" && <>
                <button onClick={() => call({ action:"reessayer", id:e.id }, "Remis à envoyer : il repart au prochain passage (15 min au plus), sans doublon.")} disabled={busy} style={vert}>Réessayer</button>
                <button onClick={() => call({ action:"refuser", id:e.id })} disabled={busy} style={gris}>Abandonner</button>
              </>}
              {["a_valider", "validee"].includes(e.statut) &&
                <button onClick={() => call({ action:"apercu", id:e.id }, APERCU_ENVOYE)} disabled={busy} style={gris}>Recevoir un aperçu</button>}
            </div>}
          </div>
        );
      })}

      {programme && [
        { titre:"👋 Emails de bienvenue", texte:"Automatiques après la confirmation, pour les abonnés qui ont accepté nos nouveautés et nos offres.", emails:programme.bienvenue },
        { titre:"📅 Emails de saison à venir", texte:`Chacun arrive dans la liste ci-dessus, « À valider », ${programme.avance} jours avant sa date.`, emails:programme.saison },
        alertes && { titre:`🔔 Alertes « première tonte », printemps ${alertes.saison}`, texte:`Envoyées toutes seules de février à juin, d'après la météo de chaque commune : 3 emails au plus par personne, puis son adresse est effacée. En cours : ${alertes.actives} ; à confirmer : ${alertes.aConfirmer} ; terminées : ${alertes.terminees} ; arrêtées : ${alertes.arretees}.${
          alertes.parPage.length ? ` Demandes par page : ${alertes.parPage.map(x => `${x.page} ${x.nombre}`).join(", ")}.` : ""}`, emails:alertes.emails },
      ].filter(Boolean).map(({ titre, texte, emails: prevus }) => (
        <details key={titre} style={{ marginTop:10, paddingTop:10, borderTop:"1px solid rgba(255,255,255,0.12)" }}>
          <summary style={{ fontSize:13, fontWeight:800, color:"#e8f5e9", cursor:"pointer" }}>{titre} ({prevus.length})</summary>
          <div style={{ fontSize:11, color:"#81c784", lineHeight:1.5, margin:"4px 0 6px" }}>{texte}</div>
          {prevus.map(m => (
            <div key={m.cle} style={{ padding:"7px 0", borderTop:"1px solid rgba(255,255,255,0.06)", display:"grid", gap:4 }}>
              <div style={{ display:"flex", justifyContent:"space-between", gap:6, alignItems:"baseline", fontSize:11, color:"#81c784" }}>
                <span>{m.langue ? LANGUES[m.langue] : m.jours ? `${m.jours} jours après la confirmation` : jour(m.cle)}</span>
                {m.envoyes !== undefined && <b style={{ whiteSpace:"nowrap" }}>{m.envoyes} envoyé{m.envoyes > 1 ? "s" : ""}</b>}
              </div>
              <div style={{ fontSize:13, fontWeight:700, color:"#e8f5e9" }}>{m.objet}</div>
              {m.envoyes > 0 && <div style={{ fontSize:11, color:"#81c784" }}>{visitesDuSite(m.visites)}</div>}
              {m.attente && <div style={{ fontSize:11, color:"#f9a825" }}>⏳ En attente : {m.attente}</div>}
              {m.apercu && <>
                <Apercu titre={m.objet} html={m.apercu} />
                <div><button onClick={() => call({ action:"apercu", programme:m.cle }, APERCU_ENVOYE)} disabled={busy} style={gris}>Recevoir un aperçu</button></div>
              </>}
            </div>
          ))}
        </details>
      ))}
    </div>
  );
}
