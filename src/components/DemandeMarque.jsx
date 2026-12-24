import { useState } from "react";
import EDITEUR from "../lib/editeur.json";
import MARQUES from "../lib/marquesSurDemande.json";
import { emailMarque } from "../lib/demandeMarque";
import { enFrance } from "../lib/planEntretien";
import { bouton, champ, explication, note } from "../lib/stylesEquipements";
import { t, T } from "../lib/langue";

const ARCEP = "https://www.arcep.fr/la-regulation/grands-dossiers-internet-et-numerique/les-donnees-des-objets-connectes.html";
const LIEN = { color:"#a5d6a7" };

// Robot d'une marque pas encore connectable : email prêt à envoyer par l'utilisateur à sa marque
// (src/lib/demandeMarque.js). Rien n'est envoyé ni gardé par l'app, sauf la marque et le modèle, comptés une fois sans
// son nom avec les équipements demandés. marque : clé de src/lib/marquesSurDemande.json, ou « autre » (nommée par l'utilisateur).
export default function DemandeMarque({ marque, action, profile }) {
  const fiche = MARQUES[marque];
  const [saisie, setSaisie] = useState({ marque: fiche?.nom || "", modele:"", serie:"", compte:"", nom:"" });
  const [comptee, setComptee] = useState(false);
  const [copie, setCopie] = useState("");
  const champs = [
    ...(fiche ? [] : [["marque", t("Marque de ton robot")]]),
    ["modele", t("Modèle")],
    ["serie", t("Numéro de série (sur le robot ou dans l'app de sa marque)")],
    ["compte", t("Email de ton compte chez cette marque")],
    ["nom", t("Ton prénom et ton nom")],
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
    try { await navigator.clipboard.writeText(texte); setCopie(fiche ? t("✅ Texte copié : colle-le dans un email à {email}.", { email: fiche.email }) : t("✅ Texte copié : colle-le dans un email.")); }
    catch { setCopie(t("Copie impossible ici : ouvre « Relire l'email » et copie le texte à la main.")); }
  };
  return (
    <>
      <div style={explication}>
        {t("{marque} n'est pas encore connectable à l'app. Une loi européenne, le Data Act, te donne le droit de demander à ta marque de partager les données de ton robot avec l'app de ton choix, sans frais pour toi. L'email est prêt : complète-le, relis-le, envoie-le. Si ta marque accepte, l'app pourra lire l'état de ton robot (sans le commander).", { marque: fiche ? fiche.nom : t("Cette marque") })}
      </div>
      {champs.map(([id, nom]) => (
        <label key={id} style={{ display:"block", fontSize:11, color:"#81c784", marginBottom:8 }}>{nom}
          <input value={saisie[id]} onChange={e => { setSaisie({ ...saisie, [id]: e.target.value }); setCopie(""); }} type={id === "compte" ? "email" : "text"} autoComplete="off" maxLength={80} style={champ} />
        </label>
      ))}
      {complet ? (
        <>
          <details style={{ margin:"4px 0 12px" }}>
            <summary style={{ fontSize:12, fontWeight:700, color:"#e8f5e9", cursor:"pointer" }}>{t("Relire l'email")}</summary>
            <div style={{ ...champ, whiteSpace:"pre-wrap", overflowWrap:"anywhere", fontSize:11, lineHeight:1.5, userSelect:"text" }}>
              <strong>{fiche ? t("À : {email}", { email: fiche.email }) : t("À : l'adresse « Data Act » ou le service client de ta marque")}<br/>{t("Objet : {objet}", { objet })}</strong>{"\n\n"}{texte}
            </div>
          </details>
          <div style={{ display:"flex", flexWrap:"wrap", gap:8 }}>
            <a href={`mailto:${fiche?.email || ""}?subject=${encodeURIComponent(objet)}&body=${encodeURIComponent(texte)}`} onClick={compter} style={{ ...bouton, textDecoration:"none" }}>{t("✉️ Ouvrir l'email")}</a>
            <button onClick={copier} style={{ ...bouton, background:"rgba(255,255,255,0.12)" }}>{t("📋 Copier le texte")}</button>
          </div>
        </>
      ) : <button disabled style={{ ...bouton, opacity:0.5 }}>{t("✉️ Ouvrir l'email")}</button>}
      {copie && <div role="status" style={{ ...explication, color:"#e8f5e9", margin:"10px 0 0" }}>{copie}</div>}
      <div style={note}>
        {t("L'email part de ta messagerie : l'app n'envoie rien et ne garde pas ce que tu écris ici. Elle compte seulement la marque et le modèle demandés, sans ton nom.")}
        {fiche && <>{" "}<T texte={"Adresse donnée par la <0>notice officielle</0> de la marque."} balises={[<a href={fiche.notice} target="_blank" rel="noopener noreferrer" style={LIEN} />]} /></>}
        <br/>{t("Ta marque répond ? Transfère sa réponse à {email}.", { email: EDITEUR.email })}{" "}
        {enFrance(profile) ? <T texte={"Elle refuse ou ne répond pas ? En France, l'<0>Arcep</0> renseigne les utilisateurs."} balises={[<a href={ARCEP} target="_blank" rel="noopener noreferrer" style={LIEN} />]} />
          : t("Elle refuse ou ne répond pas ? Tu peux t'adresser à l'autorité chargée du Data Act dans ton pays.")}
      </div>
    </>
  );
}
