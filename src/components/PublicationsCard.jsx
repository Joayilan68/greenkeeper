// src/components/PublicationsCard.jsx
// Pilotage → Réseaux : lots de comm Facebook et Instagram préparés chaque samedi (api/reseaux.cjs).
// Jordan valide ou refuse chaque publication ; une publication validée part le jour et à l'heure prévus (heure de Paris) ;
// jour passé : plus d'action possible. Vidéo : publiée en Reel, couverture en aperçu. Test de la connexion Meta (et de la
// vidéo du prochain Reel) sans rien publier. Statistiques (go de Jordan du 20/12/2026) : résultats de chaque publication et
// abonnés, relus chaque soir (api/reseaux.cjs) ou tout de suite avec « Relire les résultats ».
import { useState, useEffect } from "react";
import { card, cardTitle } from "../lib/styles";

const small = { border:"none", borderRadius:8, padding:"7px 10px", fontSize:12, fontWeight:700, cursor:"pointer" };
const vert = { ...small, background:"linear-gradient(135deg,#43a047,#2e7d32)", color:"#fff" };
const gris = { ...small, background:"rgba(255,255,255,0.08)", color:"#c8e6c9" };
const styleMsg = (m) => ({ fontSize:12, color: m.startsWith("✅") ? "#a5d6a7" : "#ef9a9a", lineHeight:1.5 });
const STATUTS = {
  a_valider: { label:"À valider", color:"#f9a825" }, validee: { label:"Validée", color:"#90caf9" }, en_cours: { label:"En cours", color:"#90caf9" },
  traitement: { label:"En traitement", color:"#90caf9" },
  publiee: { label:"Publiée", color:"#66bb6a" }, refusee: { label:"Refusée", color:"#9e9e9e" }, erreur: { label:"Erreur", color:"#ef9a9a" },
};
const jour = (d) => new Date(`${d}T12:00:00`).toLocaleDateString("fr-FR", { weekday:"short", day:"numeric", month:"short" });
const heure = (t) => { const [h, m] = t.split(":"); return `${+h} h${m === "00" ? "" : ` ${m}`}`; };
// Visuel et vidéo servis par le site lui-même (aperçu aussi visible sur STA)
const apercu = (url) => url.replace(/^https:\/\/mongazon360\.fr(?=\/)/, "");
const nb = (n) => (n === null || n === undefined ? "–" : Number(n).toLocaleString("fr-FR"));
const dateHeure = (iso) => new Date(iso).toLocaleString("fr-FR", { timeZone:"Europe/Paris", day:"numeric", month:"short", hour:"2-digit", minute:"2-digit" });
// Mesures affichées, dans l'ordre (icône, sens au survol)
const MESURES = [
  ["portee", "👁", "personnes touchées"], ["vues", "▶️", "vues"], ["clics", "🔗", "clics"], ["reactions", "👍", "réactions"],
  ["likes", "❤️", "j'aime"], ["commentaires", "💬", "commentaires"], ["partages", "↗️", "partages"], ["enregistrements", "🔖", "enregistrements"],
];
function LigneStats({ reseau, valeurs }) {
  const presentes = MESURES.filter(([cle]) => valeurs?.[cle] !== undefined);
  if (!presentes.length) return null;
  return (
    <div style={{ fontSize:11, color:"#c8e6c9" }}>
      <b>{reseau}</b>{" "}
      {presentes.map(([cle, icone, sens], i) => <span key={cle} title={sens}>{i ? " · " : ""}{icone} {nb(valeurs[cle])}</span>)}
    </div>
  );
}

export default function PublicationsCard({ getToken }) {
  const [pubs, setPubs]     = useState(null);
  const [compte, setCompte] = useState(null);
  const [busy, setBusy]     = useState(false);
  const [msg, setMsg]       = useState("");
  const [stats, setStats]   = useState(null);  // dernière lecture des statistiques (system_status « stats_reseaux »)
  const [enBas, setEnBas]   = useState(null);  // « tester » ou « stats » : attente et résultat affichés sous les boutons

  async function call(body) {
    setBusy(true); setMsg(""); setEnBas(["tester", "stats"].includes(body?.action) ? body.action : null);
    try {
      const token = await getToken();
      const res   = await fetch("/api/stats?type=publications", {
        method:  body ? "POST" : "GET",
        headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const data = await res.json();
      if ("stats" in data) setStats(data.stats);
      if (!data.success) throw new Error(data.error || `HTTP ${res.status}`);
      setPubs(data.publications);
      if (data.compte) setCompte(data.compte);
      return data;
    } catch (e) {
      setMsg("❌ " + e.message);
      return null;
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => { call(); }, []); // eslint-disable-line

  const tester = async () => {
    const d = await call({ action:"tester" });
    if (!d) return;
    const v = d.compte.video;
    setMsg(`✅ Connexion Meta valide : page ${d.compte.page}${d.compte.instagram ? ` et Instagram @${d.compte.instagram}` : ", mais aucun compte Instagram professionnel relié"}.${v
      ? ` Vidéo « ${v.titre} » (${jour(v.jour)}) acceptée par Facebook${d.compte.instagram ? (v.instagram ? " et Instagram" : ", Instagram la traite encore") : ""}.` : ""} Rien n'a été publié.`);
  };

  const relire = async () => {
    const d = await call({ action:"stats" });
    if (d) setMsg(`✅ Résultats relus : ${d.stats?.publications ?? 0} publication${d.stats?.publications > 1 ? "s" : ""} et les abonnés.`);
  };

  const aujourdhui = new Date().toLocaleDateString("sv-SE", { timeZone:"Europe/Paris" });
  const resume = stats?.resume;
  const lots = [...new Set((pubs || []).map(p => p.lot))].sort().reverse();
  const aValider = (pubs || []).filter(p => p.statut === "a_valider").length;

  return (
    <div style={card()}>
      <div style={cardTitle}><span>📣 Publications Facebook et Instagram</span><span style={{ fontSize:11, color:"#f9a825" }}>{pubs ? `${aValider} à valider` : "…"}</span></div>
      <div style={{ fontSize:11, color:"#81c784", lineHeight:1.6, marginBottom:8 }}>
        Chaque samedi, le lot de la semaine suivante arrive ici. Une publication validée part toute seule le jour et à l'heure prévus sur la page Facebook et le compte Instagram de Mongazon360.
      </div>
      {msg && !enBas && <div style={{ ...styleMsg(msg), marginBottom:8 }}>{msg}</div>}
      {pubs && !pubs.length && <div style={{ fontSize:12, color:"#a5d6a7", marginBottom:8 }}>Aucune publication pour l'instant : le prochain lot arrive samedi.</div>}

      {lots.map(lot => {
        const duLot = pubs.filter(p => p.lot === lot);
        const enAttente = duLot.filter(p => p.statut === "a_valider").length;
        return (
          <div key={lot} style={{ marginBottom:12 }}>
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:8, margin:"6px 0" }}>
              <span style={{ fontSize:12, fontWeight:800, color:"#e8f5e9" }}>Semaine du {jour(lot)}</span>
              {enAttente > 1 && <button onClick={() => call({ action:"valider_lot", lot })} disabled={busy} style={vert}>Tout valider ({enAttente})</button>}
            </div>
            {duLot.map(p => {
              const s = STATUTS[p.statut];
              return (
                <div key={p.id} style={{ display:"flex", gap:10, padding:"8px 0", borderTop:"1px solid rgba(255,255,255,0.06)" }}>
                  <img src={apercu(p.visuel)} alt="" width="64" height="80" loading="lazy" style={{ width:64, height:80, objectFit:"cover", borderRadius:8, flexShrink:0 }} />
                  <div style={{ minWidth:0, flex:1, display:"grid", gap:4 }}>
                    <div style={{ display:"flex", justifyContent:"space-between", gap:6, alignItems:"baseline" }}>
                      <span style={{ fontSize:11, color:"#81c784" }}>{jour(p.date_publication)} · {heure(p.heure)}</span>
                      <span style={{ fontSize:11, fontWeight:700, color:s.color, whiteSpace:"nowrap" }}>{s.label}</span>
                    </div>
                    <div style={{ fontSize:13, fontWeight:700, color:"#e8f5e9" }}>{p.titre}</div>
                    {p.video && <a href={apercu(p.video)} target="_blank" rel="noopener noreferrer" style={{ fontSize:11, color:"#a5d6a7" }}>🎬 Vidéo (Reel) : voir</a>}
                    {p.collaboration && <div style={{ fontSize:11, color:"#ffd54f" }}>🤝 Collaboration commerciale : mention posée sur Instagram</div>}
                    {p.erreur && <div style={{ fontSize:11, color:"#ef9a9a" }}>⚠️ {p.erreur}</div>}
                    {p.statut === "publiee" && p.stats && <>
                      <LigneStats reseau="Facebook" valeurs={p.stats.facebook} />
                      <LigneStats reseau="Instagram" valeurs={p.stats.instagram} />
                    </>}
                    <details>
                      <summary style={{ fontSize:11, color:"#a5d6a7", cursor:"pointer" }}>Voir les textes</summary>
                      <div style={{ fontSize:11, color:"#c8e6c9", whiteSpace:"pre-wrap", overflowWrap:"anywhere", margin:"6px 0" }}><b>Facebook</b>{"\n"}{p.texte_facebook}</div>
                      <div style={{ fontSize:11, color:"#c8e6c9", whiteSpace:"pre-wrap", overflowWrap:"anywhere" }}><b>Instagram</b>{"\n"}{p.texte_instagram}</div>
                    </details>
                    {p.date_publication >= aujourdhui && <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
                      {p.statut === "a_valider" && <>
                        <button onClick={() => call({ action:"valider", id:p.id })} disabled={busy} style={vert}>Valider</button>
                        <button onClick={() => call({ action:"refuser", id:p.id })} disabled={busy} style={gris}>Refuser</button>
                      </>}
                      {(p.statut === "validee" || p.statut === "refusee") && <button onClick={() => call({ action:"remettre", id:p.id })} disabled={busy} style={gris}>Remettre à valider</button>}
                      {p.statut === "erreur" && <>
                        <button onClick={() => call({ action:"reessayer", id:p.id })} disabled={busy} style={vert}>Réessayer</button>
                        <button onClick={() => call({ action:"refuser", id:p.id })} disabled={busy} style={gris}>Abandonner</button>
                      </>}
                    </div>}
                  </div>
                </div>
              );
            })}
          </div>
        );
      })}

      {stats && (
        <div style={{ fontSize:11, color:"#81c784", lineHeight:1.6, margin:"4px 0 10px", padding:"8px 10px", background:"rgba(255,255,255,0.04)", borderRadius:8 }}>
          {stats.erreur
            ? <div style={{ color:"#ef9a9a" }}>⚠️ Dernière lecture des résultats en échec ({dateHeure(stats.lu_le)}) : {stats.erreur}</div>
            : <>
              <div><b style={{ color:"#e8f5e9" }}>📊 Résultats</b> lus le {dateHeure(stats.lu_le)}{stats.complet === false ? " (la suite au prochain passage)" : ""}, publications des 30 derniers jours.</div>
              {stats.comptes?.length > 0 && <div>👥 Abonnés : {stats.comptes.map(c => `${c.compte} (${c.plateforme === "instagram" ? "Instagram" : "Facebook"}) ${nb(c.followers)}`).join(" · ")}</div>}
              {resume && (resume.images.publications > 0 || resume.videos.publications > 0) && <div>
                Images ({resume.images.publications}) : portée médiane {nb(resume.images.portee)}, clics médians {nb(resume.images.clics)}
                {" · "}Vidéos ({resume.videos.publications}) : portée médiane {nb(resume.videos.portee)}, vues médianes {nb(resume.videos.vues)}
              </div>}
              <div style={{ color:"#4a7c5c" }}>👁 personnes touchées · ▶️ vues · 🔗 clics · 👍 réactions · ❤️ j'aime · 💬 commentaires · ↗️ partages · 🔖 enregistrements. Facebook et Instagram additionnés dans les médianes.</div>
              {stats.manquants?.length > 0 && (
                <details>
                  <summary style={{ color:"#f9a825", cursor:"pointer" }}>⚠️ {stats.manquants.length} mesure{stats.manquants.length > 1 ? "s" : ""} refusée{stats.manquants.length > 1 ? "s" : ""} par Meta</summary>
                  {stats.manquants.map(m => <div key={m.quoi} style={{ overflowWrap:"anywhere" }}>• {m.quoi} : {m.message}</div>)}
                  {!stats.a_ajouter?.length && <div>Sans doute une autorisation de statistiques à ajouter sur la clé Meta : demande à Claude la marche à suivre.</div>}
                </details>
              )}
              {stats.a_ajouter?.length > 0 && (
                <div style={{ color:"#f9a825", overflowWrap:"anywhere" }}>🔑 Autorisations à ajouter à la clé Meta : <b>{stats.a_ajouter.join(", ")}</b>.
                  {stats.autorisations && <span style={{ color:"#81c784" }}> Autorisations actuelles de la clé (à recocher sur la nouvelle) : {stats.autorisations.join(", ")}.</span>}
                </div>
              )}
            </>}
        </div>
      )}

      <div style={{ display:"flex", alignItems:"center", gap:10, flexWrap:"wrap", marginTop:4 }}>
        <button onClick={tester} disabled={busy} style={gris}>{busy && enBas === "tester" ? "Test en cours (jusqu'à 1 minute)…" : "Tester la connexion Meta"}</button>
        <button onClick={relire} disabled={busy} style={gris}>{busy && enBas === "stats" ? "Lecture des résultats (jusqu'à 1 minute)…" : "Relire les résultats"}</button>
        {compte && <span style={{ fontSize:11, color:"#81c784" }}>Page {compte.page}{compte.instagram ? ` · @${compte.instagram}` : ""}</span>}
      </div>
      {msg && enBas && <div style={{ ...styleMsg(msg), marginTop:8 }}>{msg}</div>}
    </div>
  );
}
