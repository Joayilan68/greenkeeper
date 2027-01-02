// src/pages/AccueilVisiteur.jsx
// Accueil d'un visiteur sans compte (refonte, décisions de Jordan du 26/10/2026 ; remplace la présentation et la démo) :
// il utilise l'app tout de suite — météo du jour de sa commune, conseil de Bob du jour, diagnostic photo d'essai,
// articles de saison — et crée un compte gratuit quand il veut garder son plan ou recevoir les alertes.
// Aussi écrit dans la page au build (scripts/accueilStatique.mjs), pour Google et pour s'afficher sans attendre l'app : rien
// de propre au navigateur (window, document, localStorage) hors des effets, des clics et des lectures protégées.
import { useEffect, useState } from "react";
import { trackFunnel, trackFunnelOncePerSession } from "../lib/funnel";
import { codeDePro, codeRecu } from "../lib/codeParrainage";
import { periodeLigue, dateLongue } from "../lib/ligueHiver";
import { campagneDeLaVisite } from "../lib/useUTMCapture";
import { RESEAUX } from "../lib/reseaux";
import { articlesVisiteur, chargerListe, insecables } from "../lib/conseilsApp";
import { getWMO } from "../lib/lawn";
import { compteARebours } from "../lib/printemps";
import { enFrance, enMontagne, paysCouvert, zoneMeteo } from "../lib/planEntretien";
import { ouvert } from "../lib/ouverture";
import { chercherCommunes, communeEvidente, communeDeLaPosition, communeDuPoint, communeVisiteur, garderCommuneVisiteur } from "../lib/communes";
import NIVEAUX from "../lib/niveaux.json";
import CONSEILS_BOB from "../lib/conseilsBob.json";
import { THEMES } from "../lib/themesApp";
import AlerteTonte from "../components/AlerteTonte";
import BarreVisiteur from "../components/BarreVisiteur";
import Lien from "../components/Lien";
import LiensContrat from "../components/LiensContrat";
import NoteJardin from "../components/NoteJardin";
import { aTraduire, jourMois, langueActive, T, t } from "../lib/langue";

const G = {
  bg:     "linear-gradient(165deg,#0F2F1F 0%,#164a2b 45%,#0d2519 100%)",
  text:   "#F1F8F2",
  muted:  "#A5D6A7",
  soft:   "#81C784",
  faint:  "#4a7c5c",
  card:   "rgba(255,255,255,0.06)",
  border: "1px solid rgba(165,214,167,0.18)",
  accent: "#66BB6A",
};
const carte = { background:G.card, border:G.border, borderRadius:18, padding:16, marginBottom:14 };
// « Ce que fait l'app » : thèmes du catalogue en cours, sauf la météo (déjà en tête de cette page)
const aujourdhui = new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
const THEMES_APP = THEMES.filter(th => th.cible !== "/" && (!th.fin || th.fin >= aujourdhui));
const boutonVert = { background:"linear-gradient(135deg,#43A047,#2E7D32)", color:"#fff", border:"none", borderRadius:12, fontWeight:800, cursor:"pointer", fontFamily:"inherit" };
const titreCarte = { fontSize:15, fontWeight:800 };
const centre = { display:"flex", alignItems:"center", justifyContent:"center" };

// Lus dans la page écrite au build, que l'app remplace : commune déjà tapée et articles du moment (en français)
const dansLaPage = (id) => typeof document === "undefined" ? null : document.getElementById(id);
const articlesDeLaPage = () => { try { return langueActive() === "fr" ? JSON.parse(dansLaPage("articles-du-moment").textContent) : []; } catch { return []; } };

const jourParis = () => new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
const SAISONS = { 12:"hiver", 1:"hiver", 2:"hiver", 3:"printemps", 4:"printemps", 5:"printemps", 6:"ete", 7:"ete", 8:"ete", 9:"automne", 10:"automne", 11:"automne" };
const TITRE_SAISON = { hiver:aTraduire("Conseils d'hiver"), printemps:aTraduire("Conseils de printemps"), ete:aTraduire("Conseils d'été"), automne:aTraduire("Conseils d'automne") };

// Conseil de Bob du jour : même liste et même rotation que les notifications (api/notificationEngine.cjs)
function conseilDuJour() {
  const jour = jourParis(), mois = Number(jour.slice(5, 7));
  const liste = CONSEILS_BOB.filter(c => !c.mois || c.mois.includes(mois));
  return liste[Math.floor(Date.parse(jour) / 86400000) % liste.length];
}

export default function AccueilVisiteur({ articlesDuMoment }) {
  const code = codeRecu(); // arrivé par un lien de parrainage, de créateur ou de paysagiste
  // Ligue d'hiver : montrée à qui vient d'une de ses publications ou d'un résultat de quiz partagé, à personne d'autre
  const ligue = campagneDeLaVisite() === "ligue-hiver" ? periodeLigue() : null;
  const saison = SAISONS[Number(jourParis().slice(5, 7))];
  const conseil = conseilDuJour();

  const [commune, setCommune] = useState(communeVisiteur);
  const [saisie, setSaisie] = useState(() => communeVisiteur()?.nom || dansLaPage("commune")?.value || "");
  const zone = commune && zoneMeteo(commune);
  const [suggestions, setSuggestions] = useState([]);
  const [meteo, setMeteo] = useState(null);
  const [etat, setEtat] = useState(""); // "" | "recherche" | "introuvable" | "erreur"
  const [articles, setArticles] = useState(articlesDuMoment || articlesDeLaPage);

  // Haut d'entonnoir : le prospect (non connecté) voit l'accueil
  useEffect(() => { trackFunnelOncePerSession("landing_view"); }, []);

  // Articles Conseils du moment, à jour (/conseils.json ; dans une autre langue, les articles traduits)
  useEffect(() => {
    (langueActive() === "fr" ? fetch("/conseils.json").then(r => r.json()) : chargerListe())
      .then(liste => setArticles(articlesVisiteur(liste)))
      .catch(() => {});
  }, [saison]);

  // Météo du jour de la commune (même service que l'app : api/weather.js, sans les données Premium)
  useEffect(() => {
    if (!commune) return;
    setMeteo(null);
    fetch(`/api/weather?lat=${commune.lat}&lon=${commune.lon}&premium=false&zone=${zone}&alt=${commune.alt ?? ""}`).then(r => r.json())
      .then(({ daily }) => setMeteo({ code: daily.weathercode[0], max: daily.temperature_2m_max[0], min: daily.temperature_2m_min[0], premiere_tonte: daily.premiere_tonte }))
      .catch(() => setEtat("erreur"));
  }, [commune?.lat, commune?.lon, zone]);

  const garder = (c) => { setCommune(c); garderCommuneVisiteur(c); };
  const choisir = (c) => { garder(c); setSaisie(c.nom); setSuggestions([]); setEtat(""); };

  // Commune gardée par une ancienne visite, sans son pays : complétée, ses coordonnées restent
  useEffect(() => {
    if (!commune || commune.pays !== undefined) return;
    communeDuPoint(commune.nom, commune.lat, commune.lon)
      .then(c => c && garder({ ...c, lat: commune.lat, lon: commune.lon })).catch(() => {});
  }, []);

  const chercher = async (e) => {
    e?.preventDefault();
    if (saisie.trim().length < 2) return;
    setEtat("recherche"); setSuggestions([]);
    try {
      const trouvees = await chercherCommunes(saisie);
      if (!trouvees.length) return setEtat("introuvable");
      setEtat("");
      const evidente = communeEvidente(saisie, trouvees);
      if (evidente) choisir(evidente); else setSuggestions(trouvees);
    } catch { setEtat("erreur"); }
  };

  const localiser = () => {
    if (!navigator.geolocation) return setEtat("erreur");
    setEtat("recherche");
    navigator.geolocation.getCurrentPosition(async ({ coords }) => choisir(await communeDeLaPosition(coords)), () => setEtat(""));
  };

  // Liens d'action, comptés avec leur emplacement
  const versEssai = (source) => ({ vers: "/essai", onClick: () => trackFunnel("cta_click", { source, dest: "essai" }) });
  const planOuvert = ouvert("planVisiteur");
  const versSignup = (source) => ({ vers: "/signup", onClick: () => trackFunnel("cta_click", { source, dest: "signup" }) });
  const versSignin = (source) => ({ vers: "/login", onClick: () => trackFunnel("cta_click", { source, dest: "signin" }) });
  const wmo = meteo ? getWMO(meteo.code) : null;
  // Promesse d'hiver (levier d'activation, décision de Jordan du 10/12/2026) : date de la 1re tonte dans la commune (compte à
  // rebours du printemps de l'app, du 1er novembre à la 1re tonte), une fois sa météo reçue, qui l'ajuste, et le plan de
  // printemps du compte gratuit
  const printemps = commune && paysCouvert(commune) && (meteo || etat === "erreur") ? compteARebours(commune, meteo) : null;

  return (
    <div style={{ background:G.bg, minHeight:"100vh", color:G.text, fontFamily:"'Nunito','Segoe UI',sans-serif" }}>
      <main style={{ maxWidth:480, margin:"0 auto", padding:"0 16px 110px" }}>

        {/* ── En-tête ── */}
        <header style={{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"20px 2px 14px" }}>
          <div style={{ display:"flex", alignItems:"center", gap:9 }}>
            <img src="/mg360-mascot-transparent.png" alt={t("Bob, la mascotte")} style={{ width:38, height:38, objectFit:"contain" }} />
            <span style={{ fontSize:19, fontWeight:800, color:G.muted }}>Mongazon360<sup style={{ fontSize:9, marginLeft:1, color:G.soft }}>®</sup></span>
          </div>
          <Lien {...versSignin("header")} style={{ background:"rgba(255,255,255,0.08)", border:"1px solid rgba(165,214,167,0.25)",
            color:"#e8f5e9", borderRadius:10, padding:"10px 14px", fontSize:13, fontWeight:700 }}>{t("Se connecter")}</Lien>
        </header>

        {/* ── Présentation ── */}
        <h1 style={{ fontSize:"clamp(19px,5.6vw,24px)", fontWeight:900, lineHeight:1.2, margin:"0 2px 6px", maxWidth:"15.5em" }}>{t("Le bon geste, au bon moment, pour ta pelouse")}</h1>
        <p style={{ fontSize:14, lineHeight:1.5, color:G.muted, margin:"0 2px 16px" }}>{t("L'app d'entretien du gazon : Bob te dit quoi faire et quand, selon ta météo et ta région. Gratuit.")}</p>

        {/* ── Code reçu par lien ── */}
        {code && (
          <Lien data-tuile="visiteur-code" {...versSignup("code")} style={{ ...carte, display:"block", background:"linear-gradient(135deg,rgba(249,168,37,0.22),rgba(13,43,26,0.6))",
            border:"1px solid rgba(249,168,37,0.45)", textAlign:"center" }}>
            <div style={{ fontSize:14, fontWeight:800, color:"#ffe082" }}>{codeDePro(code) ? t("🎁 Cadeau de ton paysagiste : 1 an de Premium offert") : t("🎁 Code {code} : 1 mois de Premium offert", { code })}</div>
            <div style={{ fontSize:12, color:G.muted, marginTop:3 }}>{codeDePro(code) ? t("Crée ton compte, l'année offerte s'active toute seule.") : t("Crée ton compte, le mois offert s'active tout seul.")}</div>
          </Lien>
        )}

        {/* ── Ligue d'hiver : annoncée 7 jours avant le départ, puis jusqu'à fin janvier ── */}
        {ligue && ligue.statut !== "terminee" && langueActive() === "fr" && enFrance(commune) && (
          <Lien data-tuile="visiteur-ligue" {...versSignup("ligue_hiver")} style={{ ...carte, display:"block",
            background:"linear-gradient(135deg,rgba(100,181,246,0.18),rgba(13,43,26,0.6))", border:"1px solid rgba(144,202,249,0.4)" }}>
            <div style={{ fontSize:15, fontWeight:900, display:"flex", justifyContent:"space-between", alignItems:"center" }}>
              <span>❄️ Ligue d'hiver : 1 an de Premium à gagner</span><span style={{ fontSize:18 }}>→</span>
            </div>
            <div style={{ fontSize:12.5, fontWeight:700, marginTop:3, color:G.muted }}>
              {ligue.statut === "annonce" ? `Départ le dimanche ${dateLongue(ligue.debut)} : ` : ""}un défi et un quiz gazon par semaine, gratuits, jusqu'à fin janvier.
            </div>
          </Lien>
        )}

        {/* ── Météo du jour de sa commune ── */}
        <div data-tuile="visiteur-meteo" style={carte}>
          <form onSubmit={chercher}>
            <label htmlFor="commune" style={{ display:"block", fontSize:13, fontWeight:700, color:G.muted, marginBottom:8 }}>{t("Ta pelouse aujourd'hui, à")}</label>
            <div style={{ display:"flex", gap:8 }}>
              <input id="commune" value={saisie} onChange={e => setSaisie(e.target.value)} placeholder={t("Commune ou code postal")} autoComplete="address-level2"
                style={{ flex:1, minWidth:0, height:44, boxSizing:"border-box", borderRadius:12, border:"1px solid rgba(165,214,167,0.35)",
                  background:"rgba(255,255,255,0.08)", color:G.text, fontFamily:"inherit", fontSize:15, padding:"0 12px" }} />
              <button type="submit" style={{ ...boutonVert, height:44, padding:"0 16px", fontSize:14 }}>{t("Voir")}</button>
            </div>
          </form>
          {suggestions.length > 0 && (
            <div style={{ marginTop:8, display:"flex", flexDirection:"column", gap:6 }}>
              {suggestions.map(s => (
                <button key={`${s.lat},${s.lon}`} onClick={() => choisir(s)} style={{ textAlign:"left", background:"rgba(255,255,255,0.06)", border:"1px solid rgba(165,214,167,0.2)",
                  borderRadius:10, padding:"9px 12px", color:G.text, fontFamily:"inherit", fontSize:13, cursor:"pointer" }}>
                  <b>{s.nom}</b> <span style={{ color:G.soft }}>{s.detail}</span>
                </button>
              ))}
            </div>
          )}
          {etat === "introuvable" && <div style={{ fontSize:12, color:"#ffcc80", marginTop:8 }}>{t("Commune introuvable : vérifie l'orthographe.")}</div>}
          {etat === "erreur" && <div style={{ fontSize:12, color:"#ffcc80", marginTop:8 }}>{t("Météo indisponible pour le moment, réessaie dans un instant.")}</div>}
          {commune && meteo && wmo ? (
            <div style={{ display:"flex", alignItems:"center", gap:14, marginTop:14 }}>
              <span style={{ fontSize:40 }} aria-hidden="true">{wmo.icon}</span>
              <div>
                <div style={{ fontSize:30, fontWeight:900, lineHeight:1 }}>{Math.round(meteo.max)}°<span style={{ fontSize:15, color:G.soft, fontWeight:700 }}> / {Math.round(meteo.min)}°</span></div>
                <div style={{ fontSize:13, color:G.muted, marginTop:3 }}>{t("{temps} à {commune}", { temps: t(wmo.label), commune: commune.nom })}</div>
              </div>
            </div>
          ) : !commune && (
            <button onClick={localiser} style={{ marginTop:10, background:"none", border:"none", color:G.accent, fontWeight:800, fontSize:13, cursor:"pointer", fontFamily:"inherit", padding:0 }}>
              📍 {etat === "recherche" ? t("Recherche…") : t("Utiliser ma position")}
            </button>
          )}
          {printemps?.jours > 0 && (
            <Lien {...(planOuvert ? { vers:"/printemps?encart=visiteur-printemps" } : versSignup("visiteur-printemps"))} style={{ display:"block", marginTop:12, background:"rgba(67,160,71,0.18)",
              border:"1px solid rgba(129,199,132,0.35)", borderRadius:12, padding:"10px 12px", color:G.text, fontSize:13, lineHeight:1.5 }}>
              <T texte={planOuvert ? aTraduire("🌱 À {nom}, 1re tonte vers le {date}. <0>Voir ton plan de printemps</0> : tes dates et ta liste d'achats, sans compte ›")
                : aTraduire("🌱 À {nom}, 1re tonte vers le {date}. <0>Ton plan de printemps</0> (dates qui s'ajustent à ta météo, et liste d'achats) avec un compte gratuit ›")}
                vars={{ nom: commune.nom, date: jourMois(printemps.tonte) }} balises={[<b />]} />
            </Lien>
          )}
          {printemps?.jours > 0 && !enMontagne(commune) && ouvert("alerteTonte") && <AlerteTonte key={commune.nom} lieu={commune} jours={printemps.jours} />}
          {commune && <NoteJardin lieu={commune} decalage style={{ margin:"12px 0 0" }} />}
        </div>

        {/* ── Diagnostic photo d'essai : avant le conseil du jour, pour que son bouton se voie dès l'arrivée ── */}
        <div data-tuile="visiteur-diagnostic" style={{ ...carte, padding:0, overflow:"hidden" }}>
          <img src="/gazon-avant.jpg" alt={t("Pelouse à diagnostiquer")} style={{ width:"100%", height:130, objectFit:"cover", display:"block" }} onError={(e) => { e.currentTarget.style.display = "none"; }} />
          <div style={{ padding:"14px 16px 16px", display:"flex", flexDirection:"column", gap:10 }}>
            <h2 style={{ fontSize:16, fontWeight:800 }}>{t("Diagnostic photo gratuit")}</h2>
            <div style={{ fontSize:13, color:G.muted, lineHeight:1.5 }}>{t("Bob note ta pelouse sur 100 et repère ce qui ne va pas. Un essai, sans compte.")}</div>
            <Lien {...versEssai("accueil_visiteur")} style={{ ...boutonVert, ...centre, height:48, fontSize:15 }}>{t("📸 Prendre une photo")}</Lien>
          </div>
        </div>

        {/* ── Le conseil de Bob du jour ── */}
        <div data-tuile="visiteur-conseil-bob" style={{ ...carte, display:"flex", gap:12, alignItems:"flex-start" }}>
          <img src="/mg360-mascot-transparent.png" alt="" style={{ width:34, height:50, objectFit:"contain", flexShrink:0 }} />
          <div>
            <h2 style={{ fontSize:13, fontWeight:800, color:G.muted, marginBottom:4 }}>{t("Le conseil de Bob du jour")}</h2>
            <div style={{ fontSize:14, lineHeight:1.5 }}>{t(conseil.body)}</div>
          </div>
        </div>

        {/* ── Conseils de saison, lus dans l'app (/lire) ; adresse du site pour Google et un nouvel onglet ── */}
        <div data-tuile="visiteur-articles" style={{ ...carte, display:"flex", flexDirection:"column", gap:4 }}>
          <h2 style={{ ...titreCarte, marginBottom:4 }}>{t(TITRE_SAISON[saison])}</h2>
          {articles.map(a => (
            <Lien key={a.slug} vers={`/lire/${a.slug}`} web={langueActive() === "fr" ? `/conseils/${a.slug}` : undefined} style={{ fontSize:14, lineHeight:1.45, color:G.muted, padding:"8px 0", borderBottom:"1px solid rgba(255,255,255,0.06)" }}>{insecables(a.title)}</Lien>
          ))}
          <Lien vers="/lire" web={langueActive() === "fr" ? "/conseils" : undefined} style={{ fontSize:13, fontWeight:800, color:G.accent, paddingTop:8 }}>{t("Tous les conseils gazon →")}</Lien>
        </div>

        {/* ── Ce que fait l'app : catalogue unique des arguments, aussi sur les pages Conseils (src/lib/argumentsApp.json) ── */}
        <div style={carte}>
          <h2 style={{ ...titreCarte, marginBottom:10 }}>{t("Ce que fait l'app")}</h2>
          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8 }}>
            {THEMES_APP.map(theme => (
              <Lien key={theme.id} data-tuile={`visiteur-app-${theme.id}`} vers={theme.cible} style={{ background:"rgba(255,255,255,0.04)",
                border:"1px solid rgba(165,214,167,0.14)", borderRadius:12, padding:10, color:G.text }}>
                <span aria-hidden="true" style={{ display:"block", fontSize:20 }}>{theme.icone}</span>
                <span style={{ display:"block", fontSize:13, fontWeight:800, marginTop:4 }}>{t(theme.court)}</span>
                <span style={{ display:"block", fontSize:12, color:G.soft, lineHeight:1.4, marginTop:2 }}>{t(theme.ligne)}</span>
              </Lien>
            ))}
          </div>
        </div>

        {/* ── Compte gratuit ── */}
        <div data-tuile="visiteur-compte-gratuit" style={{ ...carte, background:"linear-gradient(135deg,rgba(46,125,50,0.35),rgba(13,43,26,0.9))", border:"1px solid rgba(102,187,106,0.45)" }}>
          <h2 style={{ fontSize:16, fontWeight:900, marginBottom:8 }}>{t("Avec un compte gratuit")}</h2>
          <ul style={{ listStyle:"none" }}>{NIVEAUX.gratuit.avantages.map(a => <li key={a} style={{ fontSize:14, padding:"3px 0" }}>✔ {t(a)}</li>)}</ul>
          <Lien {...versSignup("compte_gratuit")} style={{ ...centre, height:50, marginTop:12, borderRadius:12, background:"#e8f5e9", color:"#0d2b1a",
            fontSize:15, fontWeight:900 }}>{t("Créer mon compte gratuit")}</Lien>
          <div style={{ fontSize:12, color:G.muted, textAlign:"center", marginTop:8, lineHeight:1.5 }}><T texte={"Sans carte bancaire · 1 clic avec Google<0/>et 7 jours de Premium offerts pour commencer"} balises={[<br />]} /></div>
        </div>

        {/* ── Pied de page ── */}
        <footer style={{ marginTop:28, paddingTop:18, borderTop:"1px solid rgba(165,214,167,0.14)", textAlign:"center" }}>
          {langueActive() === "fr" && (
            <>
              <div style={{ display:"flex", gap:"8px 16px", justifyContent:"center", flexWrap:"wrap", fontSize:13, fontWeight:700, color:G.muted, marginBottom:12 }}>
                <a href="/conseils">Conseils gazon</a>
                <a href="/calendrier-pelouse">Calendrier de ma pelouse</a>
                <a href="/telecharger">Télécharger l'app</a>
                {ouvert("trouverUnPro", "demandes") && <a href="/trouver-un-pro">Trouver un paysagiste</a>}
                <a href="/a-propos">Qui sommes-nous</a>
                <a href="/presse">Presse</a>
              </div>
              <a href="/partenaires" style={{ display:"inline-block", fontSize:12.5, fontWeight:700, color:G.soft, marginBottom:12 }}>🌿 Paysagistes, jardiniers : devenez partenaire</a>
            </>
          )}
          <div style={{ display:"flex", gap:16, justifyContent:"center", flexWrap:"wrap", fontSize:12 }}>
            <a href="/mentions-legales" style={{ color:G.soft, textDecoration:"none" }}>{t("Mentions légales")}</a>
            <a href="/confidentialite" style={{ color:G.soft, textDecoration:"none" }}>{t("Confidentialité")}</a>
            <a href="/cgu" style={{ color:G.soft, textDecoration:"none" }}>{t("CGU")}</a>
          </div>
          <LiensContrat />
          <div style={{ display:"flex", gap:16, justifyContent:"center", flexWrap:"wrap", fontSize:12, marginTop:10 }}>
            {RESEAUX.map(r => (
              <a key={r.nom} href={r.url} target="_blank" rel="me noopener" style={{ color:G.soft, textDecoration:"none" }}>{r.nom}</a>
            ))}
          </div>
          <div style={{ fontSize:10.5, color:G.faint, lineHeight:1.6, maxWidth:360, margin:"14px auto 0" }}>{t("Mongazon360® est une marque déposée et enregistrée à l'EUIPO — protégée dans les 27 pays de l'Union européenne.")}</div>
        </footer>
      </main>
      <BarreVisiteur />
    </div>
  );
}
