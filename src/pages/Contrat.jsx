import { useState } from "react";
import { useLocation } from "react-router-dom";
import { useAuth, useUser } from "@clerk/clerk-react";
import Lien from "../components/Lien";
import { btn, card, scroll } from "../lib/styles";
import { dateEcrite, langueActive, localeActive, t, tMessage, T } from "../lib/langue";
import { enEuros } from "../lib/offreSaison";
import EDITEUR from "../lib/editeur.json";

// /resilier (« Résilier mon contrat ») et /renoncer (« Renoncer au contrat ici ») : résiliation et rétractation ouvertes à tous, sans
// connexion (CGV, articles 5 d et 8), traitées par api/contratPremium.cjs. Libellés et étapes demandés par la loi : récapitulatif à
// vérifier avant « Confirmer la résiliation » (articles L. 215-1-1 et D. 215-1 et suivants du Code de la consommation), sauf en
// allemand, où le formulaire porte lui-même « jetzt kündigen » (§ 312k du BGB) ; rétractation en une étape (article L. 221-21 du même
// code, § 356a du BGB) ; déclaration que la personne peut garder. Compte connecté : champs déjà remplis. Moins de 14 jours après
// l'abonnement, le remboursement complet est proposé là où l'on résilie, nom et adresse repris d'une page à l'autre.
const texte = { fontSize:14, lineHeight:1.6, color:"#e8f5e9", margin:"0 0 14px" };
const aide = { display:"block", fontSize:12.5, fontWeight:400, color:"#a5d6a7", marginTop:4 };
const etiquette = { ...texte, display:"block", fontWeight:700 };
const champ = { width:"100%", boxSizing:"border-box", background:"rgba(255,255,255,0.08)", border:"1px solid rgba(165,214,167,0.4)",
  borderRadius:10, padding:"11px 12px", color:"#F1F8F2", fontSize:16, fontFamily:"inherit", marginTop:5, colorScheme:"dark" };
const choix = { ...texte, margin:0, display:"flex", gap:10, alignItems:"flex-start", padding:"8px 0", cursor:"pointer" };
const lien = { color:"#90caf9", fontWeight:700 };
const longue = (date) => dateEcrite(new Date(date), { day:"numeric", month:"long", year:"numeric", timeZone:"Europe/Paris" });

export default function Contrat({ geste }) {
  const { getToken, isSignedIn } = useAuth();
  const { user } = useUser();
  const { state } = useLocation(); // nom et adresse déjà tapés sur l'autre page
  const [champs, setChamps] = useState(state?.champs || {}); // ce que la personne a tapé ou choisi
  const [verifie, setVerifie] = useState(false); // récapitulatif affiché
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  const [recu, setRecu] = useState(null); // déclaration reçue
  const resilier = geste === "resilier";
  const saisie = { nom: user?.fullName || user?.firstName || "", email: user?.primaryEmailAddress?.emailAddress || "", contrat: "Mongazon360 Premium",
    fin: "tot", date: "", motif: "", piege: "", ...champs };
  const noter = (cle) => (e) => setChamps((c) => ({ ...c, [cle]: e.target.value }));
  const bouton = resilier ? t("Confirmer la résiliation") : t("Confirmer la rétractation");
  const fins = { tot: t("Au plus tôt, à la fin de la période déjà payée"), date: t("Plus tard, à une date précise"), motif: t("Tout de suite, pour un motif légitime") };
  const contenu = [[t("Nom"), saisie.nom], [t("Email"), saisie.email], [t("Contrat"), saisie.contrat],
    resilier && [t("Fin demandée"), saisie.fin === "date" ? longue(saisie.date) : fins[saisie.fin]],
    resilier && saisie.fin === "motif" && [t("Motif"), saisie.motif]].filter(Boolean);
  const reprise = { champs: { nom: saisie.nom, email: saisie.email } };
  const recueLe = recu && t("{date} à {heure} (heure de Paris)", { date: longue(recu.le),
    heure: new Date(recu.le).toLocaleTimeString(localeActive(), { hour:"2-digit", minute:"2-digit", timeZone:"Europe/Paris" }) });

  const envoyer = async (e) => {
    e.preventDefault();
    if (resilier && !verifie && langueActive() !== "de") { setVerifie(true); window.scrollTo(0, 0); return; }
    setEnvoi(true);
    setErreur("");
    try {
      const r = await fetch("/api/send?type=contrat", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(isSignedIn && { Authorization: `Bearer ${await getToken()}` }) },
        body: JSON.stringify({ geste, ...saisie, langue: langueActive() }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setRecu(d);
      window.scrollTo(0, 0);
      user?.reload(); // Premium arrêté : compte gratuit dans toute l'app
    } catch (err) {
      setErreur(err.message ? tMessage(err.message) : t("Erreur réseau."));
    }
    setEnvoi(false);
  };
  const garder = () => { // la déclaration, sa date et le bouton appuyé, dans un fichier
    const lignes = [`Mongazon360 — ${resilier ? t("Résiliation") : t("Rétractation")}`, "",
      t("Déclaration envoyée le {quand} avec le bouton « {bouton} » de la page {page}.", { quand: recueLe, bouton, page: `https://mongazon360.fr/${geste}` }), "",
      ...contenu.map(([nom, valeur]) => `${nom} : ${valeur}`), "", `${EDITEUR.nom}, ${EDITEUR.adresse}, ${EDITEUR.email}`];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([lignes.join("\r\n")], { type: "text/plain;charset=utf-8" }));
    a.download = `mongazon360-${geste}-${recu.le.slice(0, 10)}.txt`;
    a.click();
  };
  const recapitulatif = (
    <dl style={{ ...texte, margin:"0 0 16px" }}>
      {contenu.map(([nom, valeur]) => (
        <div key={nom} style={{ padding:"8px 0", borderBottom:"1px solid rgba(255,255,255,0.08)" }}>
          <dt style={{ fontSize:12.5, color:"#a5d6a7" }}>{nom}</dt>
          <dd style={{ margin:0, fontWeight:700, overflowWrap:"anywhere" }}>{valeur}</dd>
        </div>
      ))}
    </dl>
  );

  return (
    <main>
      <h1 style={{ fontSize:22, fontWeight:800, color:"#F1F8F2", margin:0, padding:"48px 20px 16px" }}>
        {recu ? t("✅ Votre déclaration est enregistrée") : resilier ? t("Résilier mon contrat") : t("Renoncer au contrat ici")}
      </h1>
      <div style={scroll}>
        {recu ? (
          <div role="status" style={card()}>
            <p style={texte}>{t("Reçue le {quand}. Un accusé de réception part à {email} : il dit la suite donnée à votre demande.", { quand: recueLe, email: saisie.email })}</p>
            {recu.fin && <p style={texte}>{t("Premium reste actif jusqu'au {date}, puis plus rien n'est prélevé.", { date: longue(recu.fin) })}</p>}
            {recu.montant >= 0 && <p style={texte}>{recu.montant ? t("Premium est arrêté et nous vous remboursons {montant} sur votre carte : selon votre banque, comptez 5 à 10 jours ouvrés.", { montant: enEuros(recu.montant) }) : t("Premium est arrêté.")}</p>}
            {recu.delai && <p style={texte}>{t("Le délai de 14 jours pour changer d'avis s'est terminé le {date} : votre abonnement continue.", { date: longue(recu.delai) })}</p>}
            {resilier && recu.renoncer !== null && !(recu.montant >= 0) && (
              <div style={{ border:"1px solid rgba(255,204,128,0.5)", borderRadius:12, padding:"12px 14px", marginBottom:16 }}>
                <p style={texte}>{recu.renoncer
                  ? t("Jusqu'au {date} inclus, vous pouvez aussi être remboursé en entier, sans donner de raison : Premium s'arrête alors tout de suite.", { date: longue(recu.renoncer) })
                  : t("Abonné depuis moins de 14 jours ? Vous pouvez aussi être remboursé en entier, sans donner de raison : Premium s'arrête alors tout de suite.")}</p>
                <Lien vers="/renoncer" state={reprise} style={{ ...btn.ghost, display:"block", textAlign:"center", textDecoration:"none", boxSizing:"border-box" }}>{t("Renoncer au contrat ici")}</Lien>
              </div>
            )}
            {recapitulatif}
            <button onClick={garder} style={btn.ghost}>{t("💾 Enregistrer ma déclaration")}</button>
          </div>
        ) : (
          <form onSubmit={envoyer} style={card()}>
            {verifie ? <>
              <p style={texte}>{t("Vérifiez votre demande avant de la confirmer.")}</p>
              {recapitulatif}
            </> : <>
              <p style={{ ...texte, marginBottom:18 }}>{resilier
                ? t("Arrêtez ici votre abonnement Mongazon360 Premium, sans vous connecter et sans préavis. Premium reste actif jusqu'à la fin de la période déjà payée, puis plus rien n'est prélevé.")
                : t("Après votre abonnement à Mongazon360 Premium, vous avez 14 jours pour changer d'avis, sans donner de raison : il s'arrête tout de suite et nous vous remboursons en entier.")}</p>
              <label style={etiquette}>{t("Nom")}
                <input required value={saisie.nom} onChange={noter("nom")} autoComplete="name" maxLength={120} style={champ} /></label>
              <label style={etiquette}>{t("Email de votre compte Mongazon360")}
                <input type="email" required value={saisie.email} onChange={noter("email")} autoComplete="email" maxLength={200} style={champ} />
                <span style={aide}>{t("L'accusé de réception y est envoyé tout de suite.")}</span></label>
              <label style={etiquette}>{t("Contrat")}
                <input required value={saisie.contrat} onChange={noter("contrat")} maxLength={120} style={champ} />
                <span style={aide}>{t("Vous pouvez ajouter un numéro de facture.")}</span></label>
              {resilier && (
                <fieldset style={{ border:"none", margin:"0 0 14px", padding:0 }}>
                  <legend style={{ ...texte, margin:0, fontWeight:700, padding:0 }}>{t("Quand arrêter l'abonnement ?")}</legend>
                  {Object.entries(fins).map(([cle, nom]) => (
                    <label key={cle} style={choix}>
                      <input type="radio" name="fin" value={cle} checked={saisie.fin === cle} onChange={noter("fin")} style={{ width:18, height:18, flex:"none", margin:"2px 0 0", accentColor:"#66BB6A" }} />{nom}</label>
                  ))}
                  {saisie.fin === "date" && <input type="date" required aria-label={fins.date} min={new Date().toLocaleDateString("fr-CA")} value={saisie.date} onChange={noter("date")} style={champ} />}
                  {saisie.fin === "motif" && <p style={{ ...texte, margin:"6px 0 10px" }}>
                    <T texte={"Abonné depuis moins de 14 jours ? Pas besoin de motif pour être remboursé en entier : <0>Renoncer au contrat ici</0>"}
                      balises={[<Lien vers="/renoncer" state={reprise} style={lien} />]} /></p>}
                  {saisie.fin === "motif" && <label style={{ ...etiquette, margin:"6px 0 0" }}>{t("Motif")}
                    <textarea required rows={4} maxLength={500} value={saisie.motif} onChange={noter("motif")} style={champ} />
                    <span style={aide}>{t("Un justificatif à joindre ? Répondez à l'accusé de réception.")}</span></label>}
                </fieldset>
              )}
              <input name="piege" tabIndex={-1} autoComplete="off" aria-hidden="true" value={saisie.piege} onChange={noter("piege")} style={{ position:"absolute", left:-9999 }} />
            </>}
            {erreur && <div role="alert" style={{ ...texte, color:"#ef9a9a", marginBottom:12 }}>⚠️ {erreur}</div>}
            <button type="submit" disabled={envoi} style={{ ...btn.primary, opacity: envoi ? 0.6 : 1 }}>
              {envoi ? t("⏳ Envoi…") : resilier && !verifie && langueActive() !== "de" ? t("Vérifier ma demande") : bouton}</button>
            {verifie && <button type="button" onClick={() => setVerifie(false)} disabled={envoi} style={{ ...btn.ghost, marginTop:10 }}>{t("Modifier")}</button>}
          </form>
        )}
        {(resilier ? !recu && (verifie || saisie.fin !== "motif") : !(recu?.montant >= 0)) && <p style={{ ...texte, padding:"0 4px" }}>
          {resilier
            ? <T texte={"Abonné depuis moins de 14 jours ? Vous pouvez être remboursé en entier : <0>Renoncer au contrat ici</0>"} balises={[<Lien vers="/renoncer" state={reprise} style={lien} />]} />
            : <T texte={"Les 14 jours sont passés ? <0>Résilier mon contrat</0>"} balises={[<Lien vers="/resilier" state={reprise} style={lien} />]} />}
        </p>}
        <p style={{ ...texte, padding:"0 4px" }}>{t("Une question : écrivez-nous à {email}.", { email: EDITEUR.email })}</p>
        <Lien vers="/" style={{ ...lien, display:"block", padding:"0 4px 24px", fontSize:14 }}>{t("← Retour à l'accueil")}</Lien>
      </div>
    </main>
  );
}
