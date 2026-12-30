// src/pages/RapportMois.jsx
// Rapport du mois de Bob, « Ce qui a changé » (page /rapport, inclus dans Premium ; calcul : src/lib/rapportMois.js) : score santé avant et
// après, ce que chaque geste lui a apporté, photos comparées, priorités du mois qui vient. Un compte gratuit voit ce qu'il contient.
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useUser } from "@clerk/clerk-react";
import { useProfile } from "../lib/useProfile";
import { useWeather } from "../lib/useWeather";
import { useDiagnostics } from "../lib/useDiagnostics";
import { useParcours } from "../lib/useParcours";
import { useSubscription } from "../lib/useSubscription";
import { actionsEntre, nomActions } from "../lib/bilanSaison";
import { calculerRapport, JOURS_PHOTO, moisDuRapport, nombreDeRapports, rapportLu } from "../lib/rapportMois";
import { articleDeLAction } from "../lib/conseilsApp";
import { isAndroidTWA } from "../lib/platform";
import { btn, card, cardTitle, scroll } from "../lib/styles";
import { jourMois, nomMois, t, tn } from "../lib/langue";
import { AvantApres } from "../components/SuiviDiagnostic";
import NoteJardin from "../components/NoteJardin";

const JOUR = 86400000;
const texte = { fontSize:13, color:"#e8f5e9", lineHeight:1.6 };
const note = { fontSize:11, color:"#81c784", lineHeight:1.5, marginTop:10 };
const lien = { background:"none", border:"none", padding:0, fontFamily:"inherit", fontSize:12, fontWeight:800, color:"#66BB6A", cursor:"pointer" };
const Titre = ({ children }) => <div style={cardTitle}><span>{children}</span></div>;

export default function RapportMois() {
  const navigate = useNavigate();
  const { user } = useUser();
  const { profile } = useProfile();
  const { weather } = useWeather() || {};
  const { diagnostics = [] } = useDiagnostics() || {};
  const { parcours } = useParcours();
  const { isPaid = false, isLoading } = useSubscription() || {};
  const [actions, setActions] = useState(null);
  const [erreur, setErreur] = useState(false);
  const [recul, setRecul] = useState(0);
  const nombre = nombreDeRapports(user?.createdAt);

  useEffect(() => {
    if (!user?.id || !isPaid || !nombre) return;
    const jour = (d) => d.toLocaleDateString("fr-CA"), now = new Date();
    actionsEntre(user.id, jour(new Date(now.getFullYear(), now.getMonth() - 25, 1)), jour(new Date(now.getTime() + 2 * JOUR)))
      .then(setActions).catch(() => setErreur(true));
    rapportLu(true);
  }, [user?.id, isPaid, nombre]);

  if (!profile || !user || isLoading) return null;
  const debut = moisDuRapport(new Date(), recul), nom = (d) => nomMois(d.getMonth() + 1);
  const rapport = actions && calculerRapport({ debut, creation: user.createdAt, profile, weather, actions, diagnostics, parcours });
  const fleche = (vers, libelle) => <button onClick={() => { setRecul(vers); window.scrollTo(0, 0); }} style={{ ...lien, color:"#a5d6a7" }}>{libelle}</button>;

  return (
    <div>
      <div style={{ padding:"48px 20px 16px" }}>
        <div style={{ fontSize:20, fontWeight:800, color:"#F1F8F2" }}>{isPaid && nombre ? t("📋 Ce qui a changé en {mois}", { mois: nom(debut) }) : t("📋 Le rapport de Bob, chaque mois")}</div>
        <div style={{ fontSize:12, color:"#66BB6A", marginTop:2 }}>{t("Ta pelouse d'un mois à l'autre, vue par Bob")}</div>
        {isPaid && nombre > 1 && (
          <div style={{ display:"flex", justifyContent:"space-between", marginTop:10 }}>
            {recul < nombre - 1 ? fleche(recul + 1, `‹ ${nom(moisDuRapport(new Date(), recul + 1))}`) : <span />}
            {recul > 0 && fleche(recul - 1, `${nom(moisDuRapport(new Date(), recul - 1))} ›`)}
          </div>
        )}
      </div>
      <div style={scroll}>
        {!isPaid ? <Presentation onPremium={() => navigate("/subscribe")} />
          : !nombre ? <Bob>{t("Ton premier rapport arrive le {date}. D'ici là, note tes gestes dans « Aujourd'hui » et prends une photo de ta pelouse : tu verras ce que chacun t'apporte.",
              { date: jourMois(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1)) })}</Bob>
          : erreur ? <div style={{ ...card(), color:"#ef9a9a", fontSize:13 }}>{t("Impossible de charger tes actions pour le moment.")}</div>
          : !rapport ? <div style={{ ...card(), color:"#81c784", fontSize:13 }}>{t("Bob prépare ton rapport…")}</div>
          : <>
              <Bob>{rapport.mot}</Bob>
              <NoteJardin lieu={profile} />
              <Score rapport={rapport} />
              <Actions rapport={rapport} onAujourdhui={() => navigate("/today")} />
              <Photos rapport={rapport} mois={nom(debut)} onDiagnostic={() => navigate("/diagnostic")} />
              {rapport.priorites.length > 0 && <Priorites priorites={rapport.priorites} navigate={navigate} />}
            </>}
        <div onClick={() => navigate("/my-lawn")} style={{ textAlign:"center", fontSize:12, color:"#81c784", textDecoration:"underline", cursor:"pointer", margin:"8px 0 24px" }}>
          {t("Retour à Mon gazon")}
        </div>
      </div>
    </div>
  );
}

const Bob = ({ children }) => (
  <div data-tuile="rapport-mot-de-bob" style={{ ...card(), display:"flex", alignItems:"center", gap:12 }}>
    <img src="/mg360-mascot-transparent.png" alt="Bob" style={{ width:54, height:54, objectFit:"contain", flexShrink:0 }} />
    <div style={{ ...texte, fontSize:14, fontWeight:700 }}>{children}</div>
  </div>
);

// Compte gratuit : ce que contient le rapport ; jamais d'offre dans l'app Android
function Presentation({ onPremium }) {
  return (
    <div style={{ ...card(), textAlign:"center" }}>
      <div style={{ fontSize:14, fontWeight:800, color:"#ffe082", marginBottom:6 }}>{t("⭐ Inclus dans Premium")}</div>
      <div style={{ ...texte, fontSize:12, color:"#c8e6c9", marginBottom: isAndroidTWA() ? 0 : 12 }}>
        {t("Chaque 1er du mois, Bob compare ta pelouse au mois d'avant : ton score, ce que chacun de tes gestes lui a apporté, tes photos, et tes 3 priorités pour le mois qui commence.")}
      </div>
      {!isAndroidTWA() && <button onClick={onPremium} style={btn.primary}>{t("Découvrir Premium")}</button>}
    </div>
  );
}

function Score({ rapport: { score: { avant, apres, ecart, sansActions }, depart, fin } }) {
  const couleur = ecart > 0 ? "#66bb6a" : ecart < 0 ? "#ef9a9a" : "#a5d6a7";
  const cote = (date, s) => (
    <div style={{ flex:1, textAlign:"center" }}>
      <div style={{ fontSize:11, color:"#81c784" }}>{jourMois(date)}</div>
      <div style={{ fontSize:32, fontWeight:900, color:s.color, lineHeight:1.15 }}>{s.score}<span style={{ fontSize:12, color:"#c8e6c9" }}>/100</span></div>
      <div style={{ fontSize:11, fontWeight:700, color:s.color }}>{s.label}</div>
    </div>
  );
  const liste = (titre, l) => l.length > 0 && (
    <div style={{ marginTop:10 }}>
      <div style={{ fontSize:12, fontWeight:800, color:"#F1F8F2" }}>{titre}</div>
      {l.map(x => <div key={x.label} style={{ fontSize:12, color:"#c8e6c9", padding:"2px 0", lineHeight:1.45 }}>{x.icon} {x.label}</div>)}
    </div>
  );
  return (
    <div data-tuile="rapport-score" style={card()}>
      <Titre>{t("💚 Ton score santé")}</Titre>
      <div style={{ display:"flex", alignItems:"center" }}>
        {cote(depart, avant)}
        <div style={{ textAlign:"center", color:couleur }}>
          <div style={{ fontSize:18 }}>→</div>
          <div style={{ fontSize:15, fontWeight:900 }}>{ecart > 0 ? `+${ecart}` : ecart}</div>
        </div>
        {cote(fin, apres)}
      </div>
      {apres.repos && <div style={{ fontSize:12, color:"#90caf9", textAlign:"center", marginTop:8 }}>{t("❄️ Repos d'hiver : score figé au {repos}", { repos: apres.repos })}</div>}
      {sansActions !== null && sansActions < apres.score && (
        <div style={{ ...texte, fontWeight:700, textAlign:"center", marginTop:10 }}>{t("Sans tes actions du mois, il serait à {n}/100.", { n: sansActions })}</div>
      )}
      {!apres.repos && <>{liste(t("Ce qui va bien"), apres.strengths)}{liste(t("Ce qui pèse encore"), apres.issues)}</>}
      <div style={note}>{t("Calculé sans la météo du jour, qui fait bouger le score de l'accueil : seul compte ici ce qui dépend de ton jardin.")}</div>
    </div>
  );
}

function Actions({ rapport: { actions, score }, onAujourdhui }) {
  const gagnes = actions.lignes.some(l => l.points > 0);
  return (
    <div data-tuile="rapport-actions" style={card()}>
      <Titre>{t("🌱 Tes gestes du mois")}</Titre>
      {actions.lignes.map(l => (
        <div key={l.cle} style={{ display:"flex", alignItems:"baseline", gap:8, padding:"4px 0", ...texte }}>
          <span>{l.icone}</span>
          <span style={{ flex:1 }}><b>{l.n}</b> {nomActions(l)}</span>
          {l.points > 0 && <span style={{ fontWeight:800, color:"#66bb6a", whiteSpace:"nowrap" }}>{tn("+{n} point", "+{n} points", l.points)}</span>}
        </div>
      ))}
      {gagnes ? <div style={note}>{t("Les points : ce que ton score aurait perdu sans ce geste.")}</div>
        : actions.total === 0 && !score.apres.repos && (
          <>
            <div style={texte}>{t("Aucune action notée ce mois-là. Note tes gestes dans « Aujourd'hui » : tu verras ici ce que chacun apporte à ton score.")}</div>
            <button onClick={onAujourdhui} style={{ ...lien, marginTop:8 }}>{t("Ouvrir « Aujourd'hui » ›")}</button>
          </>
        )}
      {actions.total === 0 && score.apres.repos && <div style={texte}>{t("Aucun geste à noter : la pelouse était au repos.")}</div>}
    </div>
  );
}

function Photos({ rapport: { photo, score }, mois, onDiagnostic }) {
  // Une photo de diagnostic est gardée 90 jours : ensuite, seul son résultat reste
  const vue = (d) => ({ src: Date.now() - d.le < JOURS_PHOTO * JOUR ? d.image_url : null, legende: jourMois(d.le), score: d.analysis.score_visuel });
  const { derniere, precedente } = photo || {};
  return (
    <div data-tuile="rapport-photos" style={card()}>
      <Titre>{t("📸 Tes photos")}</Titre>
      {precedente ? (
        <>
          <AvantApres avant={vue(precedente)} apres={vue(derniere)} ecart={photo.ecart} regles={photo.regles} restants={photo.restants} nouveaux={photo.nouveaux} titreRegles={t("✅ Plus visible :")} />
          <div style={note}>{t("La comparaison est juste si les deux photos montrent le même endroit, à la même distance.")}</div>
        </>
      ) : derniere ? (
        <div style={texte}>{t("Ta photo du {date} ({score}/100) est ton point de départ : Bob la comparera à la suivante, prise au même endroit.", { date: jourMois(derniere.le), score: derniere.analysis.score_visuel })}</div>
      ) : (
        <>
          <div style={texte}>{t("Pas de photo en {mois}. Une photo par mois, toujours au même endroit, montre ce qui change mieux que tout le reste.", { mois })}
            {!score.apres.repos && score.apres.score === 88 && ` ${t("Et sans photo récente, ton score ne dépasse pas 88.")}`}</div>
          <button onClick={onDiagnostic} style={{ ...lien, marginTop:8 }}>{t("Prendre une photo ›")}</button>
        </>
      )}
    </div>
  );
}

function Priorites({ priorites, navigate }) {
  return (
    <div data-tuile="rapport-priorites" style={card()}>
      <Titre>{t("🎯 Tes priorités en {mois}", { mois: nomMois(new Date().getMonth() + 1) })}</Titre>
      {priorites.map((p, i) => {
        const slug = articleDeLAction(p.id, p.mois);
        const raison = { fontSize:12, color:"#ffe082", lineHeight:1.5 };
        return (
          <div key={p.id} style={{ display:"flex", gap:10, padding:"10px 0", borderTop: i ? "1px solid rgba(255,255,255,0.08)" : "none" }}>
            <span style={{ width:24, height:24, borderRadius:12, background:"rgba(102,187,106,0.22)", color:"#a5d6a7", fontWeight:900, fontSize:13, display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>{i + 1}</span>
            <div style={{ flex:1, minWidth:0 }}>
              <div style={{ fontSize:14, fontWeight:800, color:"#F1F8F2" }}>{p.icone} {p.titre}</div>
              {p.quand && <div style={{ fontSize:12, fontWeight:700, color:"#90caf9" }}>{p.plusTard ? t("📅 À préparer : {quand}", { quand: p.quand }) : `📅 ${p.quand}`}</div>}
              {p.photo && <div style={raison}>{t("📸 Vu sur ta photo du {date} : {problemes}", { date: jourMois(p.photo.date), problemes: p.photo.problemes.join(", ") })}</div>}
              {p.points > 0 && <div style={raison}>{tn("📈 {n} point de ton score en dépend", "📈 {n} points de ton score en dépendent", p.points)}</div>}
              <div style={{ fontSize:12, color:"#a5d6a7", lineHeight:1.5, marginTop:2 }}>{p.detail}</div>
              {p.fait && <div style={{ fontSize:12, fontWeight:800, color:"#66bb6a", marginTop:2 }}>{p.fait.revient ? tn("✅ Noté {n} fois ce mois-ci", "✅ Noté {n} fois ce mois-ci", p.fait.n) : t("✅ Fait le {date}", { date: jourMois(p.fait.le) })}</div>}
              {p.id === "parcours" ? <button onClick={() => navigate("/parcours")} style={{ ...lien, marginTop:4 }}>{t("Voir mon parcours ›")}</button>
                : slug && <button onClick={() => navigate(`/lire/${slug}`)} style={{ ...lien, marginTop:4 }}>{t("Lire l'article ›")}</button>}
            </div>
          </div>
        );
      })}
      <div style={note}>{t("Le bon jour pour chaque geste, d'après ta météo : dans « Aujourd'hui ».")}</div>
    </div>
  );
}
