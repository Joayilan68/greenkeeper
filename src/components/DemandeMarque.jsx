import { useState } from "react";
import EDITEUR from "../lib/editeur.json";
import MARQUES from "../lib/marquesSurDemande.json";
import { emailMarque } from "../lib/demandeMarque";
import { bouton, champ, explication, note } from "../lib/stylesEquipements";

const ARCEP = "https://www.arcep.fr/la-regulation/grands-dossiers-internet-et-numerique/les-donnees-des-objets-connectes.html";
const LIEN = { color:"#a5d6a7" };

// Robot d'une marque pas encore connectable : email prêt à envoyer par l'utilisateur à sa marque
// (src/lib/demandeMarque.js). Rien n'est envoyé ni gardé par l'app, sauf la marque et le modèle, comptés une fois sans
// son nom avec les équipements demandés. marque : clé de src/lib/marquesSurDemande.json, ou « autre » (nommée par l'utilisateur).
export default function DemandeMarque({ marque, action }) {
  const fiche = MARQUES[marque];
  const [saisie, setSaisie] = useState({ marque: fiche?.nom || "", modele:"", serie:"", compte:"", nom:"" });
  const [comptee, setComptee] = useState(false);
  const [copie, setCopie] = useState("");
  const champs = [
    ...(fiche ? [] : [["marque", "Marque de ton robot"]]),
    ["modele", "Modèle"],
    ["serie", "Numéro de série (sur le robot ou dans l'app de sa marque)"],
    ["compte", "Email de ton compte chez cette marque"],
    ["nom", "Ton prénom et ton nom"],
  ];
  const valeurs = Object.fromEntries(Object.entries(saisie).map(([k, v]) => [k, v.trim()]));
  const complet = Object.values(valeurs).every(Boolean);
  const { objet, texte } = emailMarque(valeurs);
  const compter = () => {
    if (comptee) return;
    setComptee(true);
    action({ action:"demande_equipement", type:"robot", marque: valeurs.marque, modele: valeurs.modele });
  };
  const copier = async () => {
    compter();
    try { await navigator.clipboard.writeText(texte); setCopie(`✅ Texte copié : colle-le dans un email${fiche ? ` à ${fiche.email}` : ""}.`); }
    catch { setCopie("Copie impossible ici : ouvre « Relire l'email » et copie le texte à la main."); }
  };
  return (
    <>
      <div style={explication}>
        {fiche ? fiche.nom : "Cette marque"} n'est pas encore connectable à l'app. Une loi européenne, le Data Act, te donne le droit de demander à ta marque
        de partager les données de ton robot avec l'app de ton choix, sans frais pour toi. L'email est prêt : complète-le, relis-le, envoie-le.
        Si ta marque accepte, l'app pourra lire l'état de ton robot (sans le commander).
      </div>
      {champs.map(([id, nom]) => (
        <label key={id} style={{ display:"block", fontSize:11, color:"#81c784", marginBottom:8 }}>{nom}
          <input value={saisie[id]} onChange={e => { setSaisie({ ...saisie, [id]: e.target.value }); setCopie(""); }} type={id === "compte" ? "email" : "text"} autoComplete="off" maxLength={80} style={champ} />
        </label>
      ))}
      {complet ? (
        <>
          <details style={{ margin:"4px 0 12px" }}>
            <summary style={{ fontSize:12, fontWeight:700, color:"#e8f5e9", cursor:"pointer" }}>Relire l'email</summary>
            <div style={{ ...champ, whiteSpace:"pre-wrap", overflowWrap:"anywhere", fontSize:11, lineHeight:1.5, userSelect:"text" }}>
              <strong>{fiche ? `À : ${fiche.email}` : "À : l'adresse « Data Act » ou le service client de ta marque"}<br/>Objet : {objet}</strong>{"\n\n"}{texte}
            </div>
          </details>
          <div style={{ display:"flex", flexWrap:"wrap", gap:8 }}>
            <a href={`mailto:${fiche?.email || ""}?subject=${encodeURIComponent(objet)}&body=${encodeURIComponent(texte)}`} onClick={compter} style={{ ...bouton, textDecoration:"none" }}>✉️ Ouvrir l'email</a>
            <button onClick={copier} style={{ ...bouton, background:"rgba(255,255,255,0.12)" }}>📋 Copier le texte</button>
          </div>
        </>
      ) : <button disabled style={{ ...bouton, opacity:0.5 }}>✉️ Ouvrir l'email</button>}
      {copie && <div role="status" style={{ ...explication, color:"#e8f5e9", margin:"10px 0 0" }}>{copie}</div>}
      <div style={note}>
        L'email part de ta messagerie : l'app n'envoie rien et ne garde pas ce que tu écris ici. Elle compte seulement la marque et le modèle demandés, sans ton nom.
        {fiche && <> Adresse donnée par la <a href={fiche.notice} target="_blank" rel="noopener noreferrer" style={LIEN}>notice officielle</a> de la marque.</>}
        <br/>Ta marque répond ? Transfère sa réponse à {EDITEUR.email}. Elle refuse ou ne répond pas ? En France, l'<a href={ARCEP} target="_blank" rel="noopener noreferrer" style={LIEN}>Arcep</a> renseigne les utilisateurs.
      </div>
    </>
  );
}
