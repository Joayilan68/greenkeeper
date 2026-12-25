import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { card, scroll } from "../lib/styles";
import { useEquipements } from "../lib/useEquipements";
import { useProfile } from "../lib/useProfile";
import { hasRobotTondeuse, hasArrosageAuto } from "../lib/planEntretien";
import CarteRobot from "../components/CarteRobot";
import CarteArrosage from "../components/CarteArrosage";
import { useSubscription } from "../lib/useSubscription";
import { isAndroidTWA } from "../lib/platform";
import { ouvert } from "../lib/ouverture";
import { marques as ARROSAGES } from "../lib/arrosages.json";
import { marques as BOXES } from "../lib/boxes.json";
import { marques as CAMERAS } from "../lib/cameras.json";
import SUR_DEMANDE from "../lib/marquesSurDemande.json";
import { bouton, champ, explication, lien, note } from "../lib/stylesEquipements";
import { aTraduire, localeActive, t, T, tMessage } from "../lib/langue";
import BoxDomotique from "../components/BoxDomotique";
import ChoixMarque from "../components/ChoixMarque";
import ConnexionParCles from "../components/ConnexionParCles";
import DemandeMarque from "../components/DemandeMarque";
import { dataActApplicable } from "../lib/demandeMarque";

const nombre = (v, u) => typeof v === "number" ? `${v.toLocaleString(localeActive(), { maximumFractionDigits: 1 })} ${u}` : "—";

// Retours des connexions chez le fabricant (api/objets.js → /equipements?husqvarna=…, ?gardena=…, ?netatmo=…)
const EXPIRE = aTraduire("La connexion a pris trop de temps, recommence.");
const REFUS = aTraduire("Connexion annulée : rien n'a été enregistré.");
const RETOURS_HUSQVARNA = {
  ok: aTraduire("✅ Robot connecté : « Aujourd'hui » te proposera de le mettre au repos ou de le relancer selon la météo et tes conseils."),
  aucun: aTraduire("Aucun robot trouvé sur ce compte Husqvarna."),
  expire: EXPIRE, refus: REFUS,
  erreur: aTraduire("La connexion Husqvarna a échoué, réessaie plus tard."),
};
const RETOURS_NETATMO = {
  ok: aTraduire("✅ Station Netatmo connectée : la pluie tombée, la température et le vent mesurés chez toi remplacent les prévisions de la journée."),
  aucun: aTraduire("Aucune station météo trouvée sur ce compte Netatmo."),
  expire: EXPIRE, refus: REFUS,
  erreur: aTraduire("La connexion Netatmo a échoué, réessaie plus tard."),
};

// Gardena : même compte Husqvarna Group (?gardena=… pour l'arrosage, ?gardena_robot=… pour le robot)
const ECHECS_GARDENA = {
  expire: EXPIRE, refus: REFUS,
  erreur: aTraduire("La connexion Gardena a échoué : l'accès Gardena n'est peut-être pas encore ouvert, réessaie plus tard."),
};
const TOUT_GARDENA = aTraduire("✅ Arrosage et robot Gardena connectés : « Aujourd'hui » te proposera d'arroser à la bonne dose le matin, de suspendre les programmes quand il pleut, et de mettre ton robot au repos ou de le relancer.");
const RETOURS_GARDENA = {
  ok: aTraduire("✅ Arrosage Gardena connecté : « Aujourd'hui » te proposera d'arroser à la bonne dose le matin, ou de suspendre les programmes quand il pleut."),
  ok_tout: TOUT_GARDENA,
  aucun: aTraduire("Aucun programmateur Gardena trouvé sur ce compte."),
  ...ECHECS_GARDENA,
};
const RETOURS_GARDENA_ROBOT = {
  ok: aTraduire("✅ Robot Gardena connecté : « Aujourd'hui » te proposera de le mettre au repos ou de le relancer selon la météo et tes conseils."),
  ok_tout: TOUT_GARDENA,
  aucun: aTraduire("Aucun robot Gardena trouvé sur ce compte."),
  ...ECHECS_GARDENA,
};

// Ce que les équipements connectés apportent avec Premium (mêmes promesses que les cartes de connexion) ; en production, une
// ligne pas encore ouverte (src/lib/enAttente.json) est annoncée pour le printemps
const AVEC_PREMIUM = [
  ["🌡️", aTraduire("Station météo : la pluie réellement tombée et la température de ton jardin remplacent les prévisions pour arroser, tondre ou protéger ton gazon du gel.")],
  ["🤖", aTraduire("Robot tondeuse : l'app te propose de le mettre au repos ou de le relancer, rien n'est envoyé sans ta validation.")],
  ["💧", aTraduire("Arrosage : la bonne dose le matin, et les programmes suspendus quand il pleut.")],
  ["📷", aTraduire("Caméra : quand tu le demandes, une photo de ta pelouse prise par ta caméra, analysée par Bob."), "camera"],
  ["🏠", aTraduire("Box domotique (Home Assistant, Jeedom) : les appareils du jardin qu'elle connaît, quelle que soit leur marque."), "box"],
];
const lignesPremium = (ouvertes) => AVEC_PREMIUM.filter(([, , quoi]) => ouvert(quoi) === ouvertes).map(([icone, texte]) => (
  <div key={icone} style={{ display:"flex", gap:8, fontSize:12, color:"#e8f5e9", lineHeight:1.5, padding:"3px 0" }}><span>{icone}</span><span>{t(texte)}</span></div>
));
const TYPES_EQUIPEMENT = { station:aTraduire("Station météo"), robot:aTraduire("Robot tondeuse"), arrosage:aTraduire("Arrosage"), camera:aTraduire("Caméra") };

const TYPES_DEMANDE = [["robot", aTraduire("Robot tondeuse")], ["arrosage", aTraduire("Arrosage")], ["station", aTraduire("Station météo")], ["capteur", aTraduire("Capteur de sol")], ["autre", aTraduire("Caméra ou autre")]];
const NOMS_STATION = { netatmo:"Netatmo", ecowitt:"Ecowitt", davis:"Davis" };
const NOMS_ROBOT = { husqvarna:"Husqvarna Automower", gardena:"Gardena SILENO" };
// Marques pas encore ouvertes en production (src/lib/enAttente.json) : cachées
const MARQUES_STATION = [["netatmo", "Netatmo"], ["ecowitt", "Ecowitt"], ["davis", "Davis"], ["autre", aTraduire("Autre marque")]]
  .filter(([m]) => ouvert("station", m));
const NOTES_STATION = {
  netatmo: aTraduire("Tu te connectes sur le site de Netatmo : Mongazon360 ne voit jamais ton mot de passe ; accès en lecture seule, retirable dans ton compte Netatmo."),
  ecowitt: aTraduire("Ce sont tes propres clés, créées sur ton compte Ecowitt : Mongazon360 lit ta station seulement avec elles. Chiffrées, supprimables sur ecowitt.net."),
  davis: aTraduire("Clés chiffrées, régénérables sur weatherlink.com."),
};
const marquesRobot = (demande) => [["husqvarna", "Husqvarna Automower"], ["gardena", "Gardena SILENO"],
  ...Object.entries(ouvert("demandeMarque") ? SUR_DEMANDE : {}).map(([id, m]) => [id, demande ? t("{marque} (sur demande)", { marque: m.nom }) : m.nom]), ["autre", demande ? t("Autre marque (sur demande)") : t("Autre marque")]];
const NOTES_ROBOT = {
  husqvarna: aTraduire("Tu te connectes sur le site du groupe Husqvarna : Mongazon360 ne voit jamais ton mot de passe."),
  gardena: aTraduire("Tu te connectes sur le site du groupe Husqvarna : Mongazon360 ne voit jamais ton mot de passe ; si ton arrosage Gardena est sur le même compte, il est connecté en même temps."),
};
const marquesArrosage = () => [...Object.entries(ARROSAGES).filter(([id, m]) => !m.box && ouvert("arrosage", id)).map(([id, m]) => [id, m.modeles ? `${m.nom} (${t(m.modeles)})` : m.nom]), ["autre", t("Autre marque")]];
const MARQUES_CAMERA = [...Object.entries(CAMERAS).map(([id, m]) => [id, m.nom]), ["autre", aTraduire("Autre marque")]];
const AUTRE_MARQUE = aTraduire("Ta marque n'est pas encore connectable : indique-la avec ton modèle tout en bas de cette page, dans « Ton équipement n'est pas dans la liste ? ». Nous ajoutons en priorité les marques les plus demandées.");
const parBox = () => ouvert("box") && t("Relié à une box domotique ({boxes}) ? Connecte-la dans la carte « Box domotique », plus bas : elle marche avec toutes les marques.", { boxes: Object.values(BOXES).map(b => b.nom).join(", ") });

// Mes équipements (depuis Mon Gazon) : station météo Netatmo, Ecowitt ou Davis, robot Husqvarna ou Gardena, arrosage
// (marques de src/lib/arrosages.json), caméra (src/lib/cameras.json) et box domotique (src/lib/boxes.json) connectés ;
// demande à la marque d'un robot pas encore connectable (src/lib/marquesSurDemande.json) ; équipement non listé à signaler
export default function Equipements() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { profile, saveProfile } = useProfile();
  const { donnees, erreur, setErreur, envoi, charger, action } = useEquipements();
  const { isPaid = false, isLoading: subLoading = true } = useSubscription() || {};
  const [cles, setCles] = useState({ applicationKey:"", apiKey:"" });
  const [stations, setStations] = useState(null);
  const [clesDavis, setClesDavis] = useState({ apiKey:"", apiSecret:"" });
  const [stationsDavis, setStationsDavis] = useState(null);
  const [demande, setDemande] = useState({ type:"robot", marque:"", modele:"" });
  const [demandeEnvoyee, setDemandeEnvoyee] = useState(false);
  const retourHq = RETOURS_HUSQVARNA[params.get("husqvarna")] || RETOURS_GARDENA[params.get("gardena")]
    || RETOURS_GARDENA_ROBOT[params.get("gardena_robot")] || RETOURS_NETATMO[params.get("netatmo")];
  const [marqueStation, setMarqueStation] = useState(params.get("netatmo") ? "netatmo" : null);
  const [marqueRobot, setMarqueRobot] = useState(params.get("husqvarna") ? "husqvarna" : params.get("gardena_robot") ? "gardena" : null);
  const [marqueArrosage, setMarqueArrosage] = useState(params.get("gardena") ? "gardena" : null);
  const [marqueCamera, setMarqueCamera] = useState(null);

  const chercher = async () => {
    const d = await action({ action:"stations", ...cles });
    if (!d) return;
    setStations(d.stations);
    if (!d.stations.length) setErreur(t("Aucune station météo sur ce compte Ecowitt."));
  };
  const connecter = async (s) => {
    if (!await action({ action:"ajouter", ...cles, mac: s.mac, nom: s.nom })) return;
    setCles({ applicationKey:"", apiKey:"" }); setStations(null); charger();
  };
  const retirer = async (id) => { if (await action({ action:"retirer", id })) charger(); };
  // Connexion sur le site du fabricant (husqvarna, gardena, gardena_robot, netatmo), qui revient sur cette page
  const connexion = async (objet) => {
    const d = await action({ action: objet });
    if (d?.url) window.location.href = d.url;
  };
  const chercherDavis = async () => {
    const d = await action({ action:"davis_stations", ...clesDavis });
    if (!d) return;
    setStationsDavis(d.stations);
    if (!d.stations.length) setErreur(t("Aucune station sur ce compte WeatherLink."));
  };
  const connecterDavis = async (s) => {
    if (!await action({ action:"davis", ...clesDavis, station: s.id, nom: s.nom })) return;
    setClesDavis({ apiKey:"", apiSecret:"" }); setStationsDavis(null); charger();
  };
  const envoyerDemande = async () => {
    if (await action({ action:"demande_equipement", ...demande })) setDemandeEnvoyee(true);
  };

  // Robot ou arrosage connecté : déclaré aussi dans le profil (rappels et conseils adaptés à l'équipement)
  const robot = donnees?.robot;
  const arrosage = donnees?.arrosage;
  useEffect(() => {
    if (!profile) return;
    if (robot && !hasRobotTondeuse(profile)) {
      saveProfile({ ...profile, tondeuse: [...(profile.tondeuse || []).filter(x => x !== "aucun"), "robot"] });
    } else if (arrosage?.zones.length && !hasArrosageAuto(profile)) {
      saveProfile({ ...profile, arrosage: "automatique" });
    }
  }, [robot, arrosage, profile]); // eslint-disable-line

  const eq = donnees?.equipements?.find(e => e.type === "station");
  const eqRobot = donnees?.equipements?.find(e => e.type === "robot");
  const eqArrosage = donnees?.equipements?.find(e => e.type === "arrosage");
  const eqCamera = donnees?.equipements?.find(e => e.type === "camera");
  const demandeMarque = ouvert("demandeMarque") && dataActApplicable(profile); // email à la marque d'un robot
  const m = donnees?.station || eq?.mesures;
  const parCles = (marque) => ({ marque, action, envoi, setErreur, onConnecte: charger, dejaEnregistrees: donnees?.equipements?.some(e => e.marque === marque) });

  // Compte gratuit : les équipements connectés sont inclus dans Premium (niveaux.json), connexions et commandes refusées
  // par le serveur ; un équipement déjà connecté (essai, abonnement terminé) reste visible pour être déconnecté ; pas de
  // demande d'équipement non listé (décision de Jordan du 29/10/2026)
  if (!subLoading && !isPaid) return (
    <div>
      <div style={{ padding:"48px 20px 16px" }}>
        <div style={{ fontSize:20, fontWeight:800, color:"#F1F8F2" }}>{t("📡 Mes équipements")}</div>
        <div style={{ fontSize:12, color:"#66BB6A", marginTop:2 }}>{t("Tes appareils au service de ta pelouse")}</div>
      </div>
      <div style={scroll}>
        {erreur && <div style={{ ...card(), color:"#ef9a9a", fontSize:12 }}>⚠️ {erreur}</div>}
        <div data-tuile="equipements-premium" style={{ ...card(), background:"linear-gradient(135deg,rgba(245,158,11,0.18),rgba(13,43,26,0.85))", border:"1px solid rgba(245,158,11,0.45)" }}>
          <div style={{ fontSize:14, fontWeight:900, color:"#ffe082", marginBottom:8 }}>{t("⭐ Inclus dans Premium")}</div>
          {lignesPremium(true)}
          {!isAndroidTWA() && (
            <button onClick={() => navigate("/subscribe")} style={{ ...bouton, width:"100%", marginTop:10, background:"linear-gradient(135deg,#F59E0B,#D97706)", color:"#1a1a1a" }}>
              {t("Découvrir Premium")}
            </button>
          )}
        </div>
        {donnees?.equipements?.length > 0 && (
          <div style={card()}>
            <div style={{ fontSize:14, fontWeight:800, color:"#F1F8F2", marginBottom:4 }}>{t("Tes équipements déjà connectés")}</div>
            <div style={{ fontSize:11, color:"#a5d6a7", lineHeight:1.6, marginBottom:6 }}>{t("Sans Premium, l'app ne les utilise plus : tu peux les déconnecter, ou les retrouver en passant Premium.")}</div>
            {donnees.equipements.map(e => (
              <div key={e.id} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", gap:8, padding:"7px 0", borderTop:"1px solid rgba(255,255,255,0.06)" }}>
                <span style={{ fontSize:12, color:"#e8f5e9" }}>{t(TYPES_EQUIPEMENT[e.type] || aTraduire("Équipement"))} · {e.nom}</span>
                <button onClick={() => retirer(e.id)} disabled={envoi} style={{ background:"none", border:"none", padding:0, color:"#81c784", fontSize:11, cursor:"pointer", textDecoration:"underline", whiteSpace:"nowrap" }}>
                  {t("Déconnecter")}
                </button>
              </div>
            ))}
          </div>
        )}
        <div onClick={() => navigate("/my-lawn")} style={{ textAlign:"center", fontSize:12, color:"#81c784", textDecoration:"underline", cursor:"pointer", margin:"8px 0 24px" }}>
          {t("Retour à Mon Gazon")}
        </div>
      </div>
    </div>
  );

  return (
    <div>
      <div style={{ padding:"48px 20px 16px" }}>
        <div style={{ fontSize:20, fontWeight:800, color:"#F1F8F2" }}>{t("📡 Mes équipements")}</div>
        <div style={{ fontSize:12, color:"#66BB6A", marginTop:2 }}>{t("Tes appareils au service de ta pelouse")}</div>
      </div>
      <div style={scroll}>
        {retourHq && <div style={{ ...card(), color:"#a5d6a7", fontSize:12, lineHeight:1.6 }}>{t(retourHq)}</div>}
        {erreur && <div style={{ ...card(), color:"#ef9a9a", fontSize:12 }}>⚠️ {erreur}</div>}

        <div style={card()}>
          <div style={{ fontSize:14, fontWeight:800, color:"#F1F8F2" }}>{t("🌡️ Station météo")}</div>
          {!donnees && !erreur && <div style={{ fontSize:12, color:"#81c784", marginTop:8 }}>{t("Chargement…")}</div>}

          {eq && (
            <>
              <div style={{ fontSize:12, color: eq.statut === "erreur" ? "#f9a825" : "#a5d6a7", margin:"6px 0 10px" }}>
                {eq.nom} · {NOMS_STATION[eq.marque]} · {eq.statut === "erreur" ? `⚠️ ${tMessage(eq.erreur)}` : t("✓ connectée")}
              </div>
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8 }}>
                {[["🌡️", nombre(m?.temp, "°C"), t("Température")], ["💧", nombre(m?.pluie_jour, "mm"), t("Pluie aujourd'hui")],
                  ["💦", nombre(m?.humidite, "%"), t("Humidité de l'air")], ["💨", nombre(m?.vent, "km/h"), t("Vent")],
                  ...(typeof m?.sol_humidite === "number" ? [["🌱", nombre(m.sol_humidite, "%"), t("Humidité du sol")]] : []),
                ].map(([i, v, l]) => (
                  <div key={l} style={{ background:"rgba(255,255,255,0.06)", borderRadius:10, padding:"10px 8px", textAlign:"center" }}>
                    <div style={{ fontSize:18 }}>{i}</div>
                    <div style={{ fontSize:16, fontWeight:900, color:"#F1F8F2" }}>{v}</div>
                    <div style={{ fontSize:10, color:"#81c784" }}>{l}</div>
                  </div>
                ))}
              </div>
              {m?.at && <div style={{ fontSize:10, color:"#66BB6A", marginTop:6 }}>{t("Relevé à {heure}", { heure: new Date(m.at).toLocaleTimeString(localeActive(), { hour:"2-digit", minute:"2-digit" }) })}</div>}
              <div style={{ fontSize:11, color:"#a5d6a7", lineHeight:1.6, margin:"10px 0" }}>
                {t("La pluie tombée, la température et le vent mesurés chez toi remplacent les prévisions pour la journée : arrosage, tonte, alertes gel, notifications et Bob s'appuient sur ton jardin.")}
              </div>
              {eq.statut === "erreur" && eq.marque === "netatmo" && (
                <button onClick={() => connexion("netatmo")} disabled={envoi} style={{ ...bouton, display:"block", marginBottom:10 }}>{t("Reconnecter ma station Netatmo")}</button>
              )}
              <button onClick={() => retirer(eq.id)} disabled={envoi} style={lien}>
                {t("Déconnecter la station (l'accès est effacé)")}
              </button>
            </>
          )}

          {donnees && !eq && (
            <>
              <div style={{ fontSize:12, color:"#a5d6a7", lineHeight:1.6, margin:"6px 0 10px" }}>
                {t("Connecte ta station : la pluie réellement tombée et la température de ton jardin remplacent les prévisions pour décider d'arroser, de tondre ou de protéger ton gazon du gel.")}
              </div>
              <ChoixMarque question={t("Quelle est la marque de ta station ?")} marques={MARQUES_STATION} choix={marqueStation} onChoix={setMarqueStation} />
              {marqueStation === "netatmo" && (
                <>
                  <div style={explication}>{t("Station Météo Netatmo avec module extérieur ou pluviomètre : tu te connectes sur le site de Netatmo, puis tu reviens ici.")}</div>
                  <button onClick={() => connexion("netatmo")} disabled={envoi} style={bouton}>{envoi ? t("Ouverture…") : t("Connecter ma station Netatmo")}</button>
                </>
              )}
              {marqueStation === "ecowitt" && (
                <>
                  <div style={explication}>
                    <T texte={"Station reliée à ecowitt.net.<0/>1. Sur <1>ecowitt.net</1> (le site : l'app Ecowitt ne le permet pas), connecte-toi, puis touche l'icône de ton compte en haut à droite : sur ta page de profil, crée tes deux clés, une <2>Application Key</2> et une <3>API Key</3>.<4/>2. Colle-les ci-dessous, puis choisis ta station."} balises={[<br/>, <a href="https://www.ecowitt.net/home/user" target="_blank" rel="noopener noreferrer" style={{ color:"#a5d6a7" }} />, <strong />, <strong />, <br/>]} />
                  </div>
                  <label style={{ fontSize:11, color:"#81c784" }}>Application Key
                    <input value={cles.applicationKey} onChange={e => setCles({ ...cles, applicationKey: e.target.value })} autoComplete="off" style={champ} />
                  </label>
                  <div style={{ height:8 }} />
                  <label style={{ fontSize:11, color:"#81c784" }}>API Key
                    <input value={cles.apiKey} onChange={e => setCles({ ...cles, apiKey: e.target.value })} autoComplete="off" style={champ} />
                  </label>
                  {!stations?.length ? (
                    <button onClick={chercher} disabled={envoi || !cles.applicationKey || !cles.apiKey} style={{ ...bouton, marginTop:12, opacity: cles.applicationKey && cles.apiKey ? 1 : 0.5 }}>
                      {envoi ? t("Recherche…") : t("Trouver ma station")}
                    </button>
                  ) : (
                    <div style={{ marginTop:12 }}>
                      <div style={{ fontSize:11, color:"#81c784", marginBottom:6 }}>{t("Station à connecter :")}</div>
                      {stations.map(s => (
                        <button key={s.mac} onClick={() => connecter(s)} disabled={envoi} style={{ ...bouton, display:"block", width:"100%", marginBottom:6 }}>
                          {envoi ? t("Connexion…") : `📡 ${s.nom}`}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
              {marqueStation === "davis" && (
                <>
                  <div style={explication}>
                    <T texte={"Vantage Pro2 ou Vantage Vue, avec WeatherLink Live ou console WeatherLink.<0/>1. Sur <1>weatherlink.com</1>, ouvre ton compte et touche « Generate v2 Key » : une <2>API Key v2</2> et un <3>API Secret</3> s'affichent.<4/>2. Colle-les ci-dessous, puis choisis ta station."} balises={[<br/>, <a href="https://www.weatherlink.com/account" target="_blank" rel="noopener noreferrer" style={{ color:"#a5d6a7" }} />, <strong />, <strong />, <br/>]} />
                  </div>
                  <label style={{ fontSize:11, color:"#81c784" }}>API Key v2
                    <input value={clesDavis.apiKey} onChange={e => setClesDavis({ ...clesDavis, apiKey: e.target.value })} autoComplete="off" style={champ} />
                  </label>
                  <div style={{ height:8 }} />
                  <label style={{ fontSize:11, color:"#81c784" }}>API Secret
                    <input value={clesDavis.apiSecret} onChange={e => setClesDavis({ ...clesDavis, apiSecret: e.target.value })} autoComplete="off" style={champ} />
                  </label>
                  {!stationsDavis?.length ? (
                    <button onClick={chercherDavis} disabled={envoi || !clesDavis.apiKey || !clesDavis.apiSecret} style={{ ...bouton, marginTop:12, opacity: clesDavis.apiKey && clesDavis.apiSecret ? 1 : 0.5 }}>
                      {envoi ? t("Recherche…") : t("Trouver ma station Davis")}
                    </button>
                  ) : (
                    <div style={{ marginTop:12 }}>
                      <div style={{ fontSize:11, color:"#81c784", marginBottom:6 }}>{t("Station à connecter :")}</div>
                      {stationsDavis.map(s => (
                        <button key={s.id} onClick={() => connecterDavis(s)} disabled={envoi} style={{ ...bouton, display:"block", width:"100%", marginBottom:6 }}>
                          {envoi ? t("Connexion…") : `📡 ${s.nom}`}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
              {marqueStation === "autre" && <div style={explication}>{t(AUTRE_MARQUE)}</div>}
              {NOTES_STATION[marqueStation] && <div style={note}>{t(NOTES_STATION[marqueStation])} {t("Tu peux déconnecter la station ici à tout moment.")}</div>}
            </>
          )}
        </div>

        {eqRobot && robot && <CarteRobot robot={robot} profile={profile} />}
        <div style={card()}>
          <div style={{ fontSize:14, fontWeight:800, color:"#F1F8F2" }}>{t("🤖 Robot tondeuse")}</div>
          {eqRobot ? (
            <>
              <div style={{ fontSize:12, color: eqRobot.statut === "erreur" ? "#f9a825" : "#a5d6a7", margin:"6px 0 8px" }}>
                {eqRobot.nom} · {NOMS_ROBOT[eqRobot.marque] || BOXES[eqRobot.marque].nom} · {eqRobot.statut === "erreur" ? `⚠️ ${tMessage(eqRobot.erreur)}` : t("✓ connecté")}
              </div>
              <div style={{ fontSize:11, color:"#a5d6a7", lineHeight:1.6, marginBottom:10 }}>
                {BOXES[eqRobot.marque]
                  ? t("Dans « Aujourd'hui », l'app te propose de renvoyer ton robot à sa base quand il ne faut pas tondre (pluie, gel, vent, semis en cours, hors saison), ou de lancer une tonte quand elle est conseillée : rien n'est envoyé au robot sans ta validation. Son planning reste dans l'app de sa marque.")
                  : t("Dans « Aujourd'hui », l'app te propose de mettre ton robot au repos (pluie, gel, vent, semis en cours, hors saison) ou de relancer son planning : rien n'est envoyé au robot sans ta validation.")}
              </div>
              {eqRobot.statut === "erreur" && !BOXES[eqRobot.marque] && (
                <button onClick={() => connexion(eqRobot.marque === "gardena" ? "gardena_robot" : "husqvarna")} disabled={envoi} style={{ ...bouton, marginBottom:10 }}>{t("Reconnecter mon robot")}</button>
              )}
              <div>
                <button onClick={() => retirer(eqRobot.id)} disabled={envoi} style={lien}>
                  {BOXES[eqRobot.marque] ? t("Déconnecter le robot") : t("Déconnecter le robot (l'accès est révoqué)")}
                </button>
              </div>
            </>
          ) : donnees && (
            <>
              <div style={{ fontSize:12, color:"#a5d6a7", lineHeight:1.6, margin:"6px 0 10px" }}>
                {t("Connecte ton robot : l'app te propose de le mettre au repos quand il pleut, gèle ou pendant un semis, et de le relancer quand les conditions sont bonnes.")}
              </div>
              <ChoixMarque question={t("Quelle est la marque de ton robot ?")} marques={marquesRobot(demandeMarque)} choix={marqueRobot} onChoix={setMarqueRobot} />
              {marqueRobot === "husqvarna" && (
                <>
                  <div style={explication}>{t("Robot Automower relié à l'application Automower Connect : tu te connectes sur le site du groupe Husqvarna, puis tu reviens ici.")}</div>
                  <button onClick={() => connexion("husqvarna")} disabled={envoi} style={bouton}>{envoi ? t("Ouverture…") : t("Connecter mon Automower")}</button>
                </>
              )}
              {marqueRobot === "gardena" && (
                <>
                  <div style={explication}>{t("Robot SILENO relié à l'application GARDENA smart system : tu te connectes sur le site du groupe Husqvarna, puis tu reviens ici.")}</div>
                  <button onClick={() => connexion("gardena_robot")} disabled={envoi} style={bouton}>{envoi ? t("Ouverture…") : t("Connecter mon robot Gardena")}</button>
                </>
              )}
              {(SUR_DEMANDE[marqueRobot] || marqueRobot === "autre") && (
                <>
                  {parBox() && <div style={explication}>{parBox()}</div>}
                  {demandeMarque ? <DemandeMarque key={marqueRobot} marque={marqueRobot} action={action} profile={profile} />
                    : <div style={explication}>{t(AUTRE_MARQUE)}</div>}
                </>
              )}
              {NOTES_ROBOT[marqueRobot] && <div style={note}>{t(NOTES_ROBOT[marqueRobot])}</div>}
            </>
          )}
        </div>

        {eqArrosage && arrosage && (
          <CarteArrosage arrosage={arrosage} envoi={envoi} onFin={charger}
            onCommande={async ({ commande, zone }) => { if (await action({ action:"arrosage", commande, zone })) charger(); }} />
        )}
        <div style={card()}>
          <div style={{ fontSize:14, fontWeight:800, color:"#F1F8F2" }}>{t("💧 Arrosage connecté")}</div>
          {eqArrosage ? (
            <>
              <div style={{ fontSize:12, color: eqArrosage.statut === "erreur" ? "#f9a825" : "#a5d6a7", margin:"6px 0 8px" }}>
                {eqArrosage.nom} · {ARROSAGES[eqArrosage.marque].nom} · {eqArrosage.statut === "erreur" ? `⚠️ ${tMessage(eqArrosage.erreur)}` : t("✓ connecté")}
              </div>
              <div style={{ fontSize:11, color:"#a5d6a7", lineHeight:1.6, marginBottom:10 }}>
                {arrosage && !arrosage.zones.length ? t("L'humidité mesurée dans ta pelouse guide l'arrosage conseillé : sol encore humide, pas d'arrosage ; sol sec, arrosage le matin.")
                  : ARROSAGES[eqArrosage.marque].commandes.includes("suspendre")
                  ? t("Dans « Aujourd'hui », l'app te propose d'arroser chaque zone à la dose du jour (le matin seulement), de suspendre les programmes quand la pluie suffit, ou de mettre l'arrosage en veille l'hiver : rien n'est envoyé sans ta validation.")
                  : t("Dans « Aujourd'hui », l'app te propose d'arroser chaque zone à la dose du jour (le matin seulement), et te dit quand la pluie suffit : rien n'est ouvert sans ta validation, et l'arrêt est programmé avant d'ouvrir l'eau.")}
              </div>
              {eqArrosage.statut === "erreur" && eqArrosage.marque === "gardena" && (
                <button onClick={() => connexion("gardena")} disabled={envoi} style={{ ...bouton, marginBottom:10 }}>{t("Reconnecter Gardena")}</button>
              )}
              <button onClick={() => retirer(eqArrosage.id)} disabled={envoi} style={lien}>
                {BOXES[eqArrosage.marque] ? t("Déconnecter l'arrosage") : t("Déconnecter l'arrosage (l'accès est effacé)")}
              </button>
            </>
          ) : donnees && (
            <>
              <div style={{ fontSize:12, color:"#a5d6a7", lineHeight:1.6, margin:"6px 0 10px" }}>
                {t("Connecte ton programmateur : l'app te propose d'arroser à la bonne dose le matin et de suspendre les programmes quand il pleut.")}
              </div>
              <ChoixMarque question={t("Quelle est la marque de ton programmateur ?")} marques={marquesArrosage()} choix={marqueArrosage} onChoix={setMarqueArrosage} />
              {marqueArrosage === "gardena" && (
                <>
                  <div style={explication}>{t("Gardena smart system (Water Control, Smart Irrigation Control) : tu te connectes sur le site du groupe Husqvarna, puis tu reviens ici.")}</div>
                  <button onClick={() => connexion("gardena")} disabled={envoi} style={bouton}>{envoi ? t("Ouverture…") : t("Connecter mon arrosage Gardena")}</button>
                </>
              )}
              {ARROSAGES[marqueArrosage]?.champs && (
                <ConnexionParCles key={marqueArrosage} type="arrosage" icone="💧" chercherQuoi={t("Trouver mon arrosage")} fiche={ARROSAGES[marqueArrosage]}
                  rien={t("Aucun programmateur ni vanne sur ce compte {marque}.", { marque: ARROSAGES[marqueArrosage].nom })} {...parCles(marqueArrosage)} />
              )}
              {marqueArrosage === "autre" && <div style={explication}>{parBox()}{parBox() && <br/>}{t(AUTRE_MARQUE)}</div>}
              {ARROSAGES[marqueArrosage] && <div style={note}>{t(ARROSAGES[marqueArrosage].note)}</div>}
            </>
          )}
        </div>

        {ouvert("camera") && <div data-tuile="equipements-camera" style={card()}>
          <div style={{ fontSize:14, fontWeight:800, color:"#F1F8F2" }}>{t("📷 Caméra")}</div>
          {eqCamera ? (
            <>
              <div style={{ fontSize:12, color: eqCamera.statut === "erreur" ? "#f9a825" : "#a5d6a7", margin:"6px 0 8px" }}>
                {eqCamera.nom} · {(CAMERAS[eqCamera.marque] || BOXES[eqCamera.marque]).nom} · {eqCamera.statut === "erreur" ? `⚠️ ${tMessage(eqCamera.erreur)}` : t("✓ connectée")}
              </div>
              <div style={{ fontSize:11, color:"#a5d6a7", lineHeight:1.6, marginBottom:10 }}>
                {t("Dans « Diagnostic », touche « Photo de ma caméra » : Bob analyse ta pelouse vue de ta caméra. L'app ne prend une photo que quand tu la demandes.")}
              </div>
              <button onClick={() => navigate("/diagnostic")} style={{ ...bouton, marginBottom:10 }}>{t("Ouvrir le diagnostic")}</button>
              <div>
                <button onClick={() => retirer(eqCamera.id)} disabled={envoi} style={lien}>
                  {BOXES[eqCamera.marque] ? t("Déconnecter la caméra") : t("Déconnecter la caméra (l'accès est effacé)")}
                </button>
              </div>
            </>
          ) : donnees && (
            <>
              <div style={{ fontSize:12, color:"#a5d6a7", lineHeight:1.6, margin:"6px 0 10px" }}>
                {t("Une caméra voit ta pelouse ? Connecte-la : dans « Diagnostic », tu lui demandes une photo et Bob l'analyse. L'app ne prend une photo que quand tu la demandes.")}
              </div>
              <ChoixMarque question={t("Quelle est la marque de ta caméra ?")} marques={MARQUES_CAMERA} choix={marqueCamera} onChoix={setMarqueCamera} />
              {CAMERAS[marqueCamera] && (
                <>
                  <ConnexionParCles key={marqueCamera} type="camera" icone="📷" chercherQuoi={t("Trouver ma caméra")} fiche={CAMERAS[marqueCamera]}
                    rien={t(CAMERAS[marqueCamera].aucune)} {...parCles(marqueCamera)} />
                  <div style={note}>{t(CAMERAS[marqueCamera].note)}</div>
                </>
              )}
              {marqueCamera === "autre" && (
                <div style={explication}>{t("Ta caméra est dans Home Assistant ? Connecte-le dans la carte « Box domotique », plus bas : l'app utilise la caméra que tu choisis, quelle que soit sa marque.")}<br/>{t(AUTRE_MARQUE)}</div>
              )}
            </>
          )}
        </div>}

        {donnees && ouvert("box") && <BoxDomotique equipements={donnees.equipements} action={action} envoi={envoi} onChange={charger} />}
        {lignesPremium(false).length > 0 && (
          <div data-tuile="equipements-a-venir" style={card()}>
            <div style={{ fontSize:14, fontWeight:800, color:"#F1F8F2", marginBottom:6 }}>{t("🔜 Au printemps 2027")}</div>
            {lignesPremium(false)}
          </div>
        )}

        <div style={card()}>
          <div style={{ fontSize:14, fontWeight:800, color:"#F1F8F2", marginBottom:4 }}>{t("🙋 Ton équipement n'est pas dans la liste ?")}</div>
          {demandeEnvoyee ? (
            <div style={{ fontSize:12, color:"#a5d6a7", lineHeight:1.6 }}>{t("✅ Merci, c'est noté : les équipements les plus demandés seront connectés en priorité.")}</div>
          ) : (
            <>
              <div style={{ fontSize:11, color:"#a5d6a7", lineHeight:1.6, marginBottom:8 }}>
                <T texte={"Dis-nous lequel : les équipements les plus demandés seront connectés en priorité. Envoi anonyme. En attendant, indique-le dans <0>ton profil</0> : l'app adapte déjà ses conseils."} balises={[<span onClick={() => navigate("/setup")} style={{ textDecoration:"underline", cursor:"pointer" }} />]} />
              </div>
              <label style={{ fontSize:11, color:"#81c784" }}>{t("Type")}
                <select value={demande.type} onChange={e => setDemande({ ...demande, type: e.target.value })} style={champ}>
                  {TYPES_DEMANDE.map(([valeur, libelle]) => <option key={valeur} value={valeur}>{t(libelle)}</option>)}
                </select>
              </label>
              <div style={{ height:8 }} />
              <label style={{ fontSize:11, color:"#81c784" }}>{t("Marque")}
                <input value={demande.marque} onChange={e => setDemande({ ...demande, marque: e.target.value })} maxLength={60} placeholder={t("ex. Worx, Bosch, Rain Bird")} style={champ} />
              </label>
              <div style={{ height:8 }} />
              <label style={{ fontSize:11, color:"#81c784" }}>{t("Modèle (facultatif)")}
                <input value={demande.modele} onChange={e => setDemande({ ...demande, modele: e.target.value })} maxLength={80} style={champ} />
              </label>
              <button onClick={envoyerDemande} disabled={envoi || !demande.marque.trim()} style={{ ...bouton, marginTop:12, opacity: demande.marque.trim() ? 1 : 0.5 }}>
                {envoi ? t("Envoi…") : t("Envoyer")}
              </button>
            </>
          )}
        </div>

        <div onClick={() => navigate("/my-lawn")} style={{ textAlign:"center", fontSize:12, color:"#81c784", textDecoration:"underline", cursor:"pointer", margin:"8px 0 24px" }}>
          {t("Retour à Mon Gazon")}
        </div>
      </div>
    </div>
  );
}
