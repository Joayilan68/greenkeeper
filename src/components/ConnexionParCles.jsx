import { useState } from "react";
import { bouton, champ, explication, lien } from "../lib/stylesEquipements";
import { t, tn } from "../lib/langue";

// Connexion d'un équipement avec les clés créées par l'utilisateur chez sa marque (fiche de src/lib/arrosages.json ou de
// src/lib/cameras.json) : recherche des appareils du compte, puis choix de celui à connecter. rien : message quand le compte
// n'en a pas ; dejaEnregistrees : clés déjà données pour un autre équipement de la marque, à ne pas ressaisir.
export default function ConnexionParCles({ type, icone, chercherQuoi, rien, marque, fiche, dejaEnregistrees, action, envoi, setErreur, onConnecte }) {
  const { lien: site, aide, champs } = fiche;
  const [ressaisir, setRessaisir] = useState(false);
  const [cles, setCles] = useState({});
  const [trouves, setTrouves] = useState(null); // { appareils, jeton }
  const saisie = ressaisir || !dejaEnregistrees;
  const complet = !saisie || champs.every(c => cles[c.id]?.trim());
  const chercher = async () => {
    const d = await action({ action:"appareils", type, marque, cles: saisie ? cles : {} });
    if (!d) return;
    setTrouves(d);
    if (!d.appareils.length) setErreur(rien);
  };
  const connecter = async (id) => {
    if (await action({ action:"appareil", jeton: trouves.jeton, id })) onConnecte();
    else setTrouves(null);
  };
  return (
    <>
      {saisie ? (
        <>
          <div style={explication}>
            {aide.map((texte, i) => {
              const [avant, apres] = t(texte).split("{lien}");
              return <div key={i}>{avant}{apres !== undefined && <a href={site.url} target="_blank" rel="noopener noreferrer" style={{ color:"#a5d6a7" }}>{site.nom}</a>}{apres}</div>;
            })}
          </div>
          {champs.map(c => (
            <label key={c.id} style={{ display:"block", fontSize:11, color:"#81c784", marginBottom:8 }}>{t(c.nom)}
              <input value={cles[c.id] || ""} onChange={e => { setCles({ ...cles, [c.id]: e.target.value }); setTrouves(null); }} autoComplete="off" autoCapitalize="off" spellCheck={false} style={champ} />
            </label>
          ))}
        </>
      ) : (
        <div style={explication}>
          {t("Tes clés {nom} sont déjà enregistrées avec un autre de tes équipements : rien à saisir.", { nom: fiche.nom })}{" "}
          <button onClick={() => { setRessaisir(true); setTrouves(null); }} style={lien}>{t("Saisir d'autres clés")}</button>
        </div>
      )}
      {!trouves?.appareils.length ? (
        <button onClick={chercher} disabled={envoi || !complet} style={{ ...bouton, marginTop:4, opacity: complet ? 1 : 0.5 }}>
          {envoi ? t("Recherche…") : chercherQuoi}
        </button>
      ) : (
        <div style={{ marginTop:4 }}>
          <div style={{ fontSize:11, color:"#81c784", marginBottom:6 }}>{t("À connecter :")}</div>
          {trouves.appareils.map(a => (
            <button key={a.id} onClick={() => connecter(a.id)} disabled={envoi} style={{ ...bouton, display:"block", width:"100%", marginBottom:6 }}>
              {envoi ? t("Connexion…") : `${icone} ${a.nom}${a.zones ? ` (${tn("{n} zone", "{n} zones", a.zones)})` : ""}`}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
