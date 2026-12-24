import { useState } from "react";
import { card } from "../lib/styles";
import { marques as BOXES } from "../lib/boxes.json";
import { bouton, champ, choixListe, explication, lien, note } from "../lib/stylesEquipements";
import ChoixMarque from "./ChoixMarque";
import { aTraduire, t, tMessage } from "../lib/langue";

const ICONES = { robot:"🤖", arrosage:"💧", camera:"📷" };
const CHOIX = [ // appareils à choisir dans une liste : contenu de la box, champ du choix, type d'équipement, question
  ["robots", "robot", "robot", aTraduire("🤖 Ton robot tondeuse")],
  ["capteurs", "capteur", "arrosage", aTraduire("🌱 Le capteur d'humidité du sol de ta pelouse")],
  ["temperatures", "temperature", "arrosage", aTraduire("🌡️ La température du sol (facultatif)")],
  ["cameras", "camera", "camera", aTraduire("📷 La caméra qui voit ta pelouse")],
];
const AUTRE_BOX = aTraduire("Ta box n'est pas encore connectable : indique-la tout en bas de cette page, dans « Ton équipement n'est pas dans la liste ? ».");

// Box domotique (src/lib/boxes.json) : connexion, puis choix des appareils que l'app utilise, quelle que soit leur marque.
// Un type d'équipement déjà connecté chez sa marque garde sa place : il n'est pas proposé.
export default function BoxDomotique({ equipements, action, envoi, onChange }) {
  const lignes = equipements.filter(e => BOXES[e.marque]);
  const connectee = lignes[0]?.marque;
  const enErreur = lignes.find(e => e.statut === "erreur");
  const [choisie, setChoisie] = useState(null);
  const [acces, setAcces] = useState({ adresse:"", cle:"" });
  const [trouve, setTrouve] = useState(null); // { contenu, jeton }
  const [choix, setChoix] = useState(null);
  const marque = connectee || choisie, box = BOXES[marque];
  const occupe = (type) => equipements.some(e => e.type === type && !BOXES[e.marque]);

  const chercher = async () => {
    const d = await action({ action:"box", marque, ...acces });
    if (d) { setTrouve(d); setChoix(d.choix); }
  };
  const connecter = async () => {
    if (!await action({ action:"box_choix", jeton: trouve.jeton, ...choix })) return;
    setTrouve(null); setAcces({ adresse:"", cle:"" });
    onChange();
  };
  const deconnecter = async () => {
    for (const e of lignes) if (!await action({ action:"retirer", id: e.id })) break;
    onChange();
  };
  const cocher = (id) => setChoix({ ...choix, vannes: choix.vannes.includes(id) ? choix.vannes.filter(v => v !== id) : [...choix.vannes, id] });

  const contenu = trouve?.contenu;
  const vannes = contenu && [...contenu.vannes, ...contenu.interrupteurs.filter(i => choix.vannes.includes(i.id))];
  const autres = contenu?.interrupteurs.filter(i => !choix.vannes.includes(i.id)) || [];
  const pris = contenu ? [["robot", t("ton robot"), contenu.robots], ["arrosage", t("ton arrosage"), [...vannes, ...contenu.capteurs]], ["camera", t("ta caméra"), contenu.cameras]]
    .filter(([type, , l]) => l.length && occupe(type)).map(([, nom]) => nom) : [];
  const rien = contenu && !Object.values(contenu).some(l => l.length);
  const saisi = acces.adresse.trim() && acces.cle.trim();

  return (
    <div data-tuile="equipements-box" style={card()}>
      <div style={{ fontSize:14, fontWeight:800, color:"#F1F8F2" }}>{t("🏠 Box domotique")}</div>
      {connectee ? (
        <div style={{ margin:"6px 0 10px" }}>
          <div style={{ fontSize:12, color: enErreur ? "#f9a825" : "#a5d6a7" }}>{box.nom} · {enErreur ? `⚠️ ${tMessage(enErreur.erreur)}` : t("✓ connectée")}</div>
          {lignes.map(e => <div key={e.id} style={{ fontSize:12, color:"#e8f5e9", marginTop:4 }}>{ICONES[e.type]} {e.nom}</div>)}
        </div>
      ) : (
        <>
          <div style={{ fontSize:12, color:"#a5d6a7", lineHeight:1.6, margin:"6px 0 10px" }}>
            {t("Ta box réunit déjà tes appareils connectés, quelle que soit leur marque ? Connecte-la une fois : l'app utilise le robot, les vannes d'arrosage, le capteur de sol et la caméra que tu choisis.")}
          </div>
          <ChoixMarque question={t("Quelle est ta box ?")} vide={t("Choisis ta box…")} choix={choisie}
            marques={[...Object.entries(BOXES).map(([id, b]) => [id, b.nom]), ["autre", t("Autre box")]]}
            onChoix={(m) => { setChoisie(m); setTrouve(null); }} />
          {choisie === "autre" && <div style={explication}>{t(AUTRE_BOX)}</div>}
        </>
      )}

      {box && (!connectee || enErreur) && !trouve && (
        <>
          <div style={explication}>{box.aide.map((texte, i) => <div key={i}>{t(texte)}</div>)}</div>
          {[["adresse", t("Adresse de ta box"), box.exemple], ["cle", t(box.cle), ""]].map(([id, nom, exemple]) => (
            <label key={id} style={{ display:"block", fontSize:11, color:"#81c784", marginBottom:8 }}>{nom}
              <input value={acces[id]} onChange={e => setAcces({ ...acces, [id]: e.target.value })} placeholder={exemple}
                autoComplete="off" autoCapitalize="off" spellCheck={false} style={champ} />
            </label>
          ))}
        </>
      )}
      {box && !trouve && (
        <button onClick={chercher} disabled={envoi || !(saisi || connectee)} style={{ ...bouton, marginTop:4, opacity: saisi || connectee ? 1 : 0.5 }}>
          {envoi ? t("Lecture de ta box…") : !connectee ? t("Voir ce que contient ma box") : !enErreur ? t("Choisir d'autres appareils") : saisi ? t("Reconnecter ma box") : t("Réessayer")}
        </button>
      )}

      {trouve && (
        <>
          {rien && <div style={explication}>{t("Aucun robot tondeuse, vanne, capteur de sol ni caméra trouvé dans ta box.")}</div>}
          {!occupe("arrosage") && (vannes.length > 0 || autres.length > 0) && (
            <div style={{ marginBottom:12 }}>
              <div style={{ fontSize:12, fontWeight:700, color:"#e8f5e9" }}>{t("💧 Ce qui ouvre l'eau de ta pelouse")}</div>
              {vannes.map(v => (
                <label key={v.id} style={{ display:"flex", gap:8, alignItems:"center", fontSize:12, color:"#e8f5e9", padding:"7px 0 0", cursor:"pointer" }}>
                  <input type="checkbox" checked={choix.vannes.includes(v.id)} onChange={() => cocher(v.id)} style={{ width:18, height:18, accentColor:"#43a047" }} />{v.nom}
                </label>
              ))}
              {autres.length > 0 && (
                <select aria-label={t("Ajouter une prise ou un interrupteur")} value="" onChange={e => cocher(e.target.value)} style={choixListe}>
                  <option value="">{t("Ajouter une prise ou un interrupteur qui commande l'arrosage…")}</option>
                  {autres.map(i => <option key={i.id} value={i.id}>{i.nom}</option>)}
                </select>
              )}
              {choix.vannes.length > 0 && (
                <div style={note}>
                  {t("L'app programme l'arrêt avant d'ouvrir l'eau. Si ta box est coupée d'internet à ce moment-là, l'arrêt ne lui parvient pas et l'app te prévient au bout de 5 minutes : règle aussi, si tu peux, une durée maximale dans ta vanne ou ta box.")}
                </div>
              )}
            </div>
          )}
          {CHOIX.filter(([quoi, , type]) => contenu[quoi].length && !occupe(type) && (quoi !== "temperatures" || choix.capteur)).map(([quoi, id, , question]) => (
            <label key={id} style={{ display:"block", fontSize:12, fontWeight:700, color:"#e8f5e9", marginBottom:12 }}>{t(question)}
              <select value={choix[id]} onChange={e => setChoix({ ...choix, [id]: e.target.value })} style={choixListe}>
                <option value="">{t("Aucun")}</option>
                {contenu[quoi].map(x => <option key={x.id} value={x.id}>{x.nom}</option>)}
              </select>
            </label>
          ))}
          {pris.length > 0 && <div style={explication}>{t("Déjà connecté chez sa marque : {appareils}. Déconnecte-le plus haut si tu préfères passer par ta box.", { appareils: pris.join(", ") })}</div>}
          {!rien && <button onClick={connecter} disabled={envoi} style={{ ...bouton, width:"100%" }}>{envoi ? t("Connexion…") : t("Utiliser ces appareils")}</button>}
          <div style={{ marginTop:10 }}><button onClick={() => setTrouve(null)} disabled={envoi} style={lien}>{t("Annuler")}</button></div>
        </>
      )}

      {box && !connectee && <div style={note}>{t(box.note)}</div>}
      {connectee && !trouve && <div style={{ marginTop:10 }}><button onClick={deconnecter} disabled={envoi} style={lien}>{t("Déconnecter la box (l'accès est effacé)")}</button></div>}
    </div>
  );
}
