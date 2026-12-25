import { useState } from "react";
import { useAuth, useUser } from "@clerk/clerk-react";
import { btn, card, cardTitle } from "../lib/styles";
import { dateEcrite, localeActive, T, t, tMessage } from "../lib/langue";
import { enEuros } from "../lib/offreSaison";
import { encorePossible } from "../lib/retractation.mjs";

// « Renoncer au contrat ici » (CGV, article 8 ; réponses de Jordan du 25/12/2026) : 14 jours après l'abonnement Premium, avec un
// remboursement en entier. Contrat gardé dans le compte par le webhook Stripe (publicMetadata.contrat) ; déclaration (nom,
// contrat, adresse de l'accusé de réception), puis confirmation, traitées par api/contratPremium.cjs. Libellés demandés par la loi.
const champ = { width:"100%", boxSizing:"border-box", background:"rgba(255,255,255,0.08)", border:"1px solid rgba(165,214,167,0.3)",
  borderRadius:10, padding:"10px 12px", color:"#e8f5e9", fontSize:14, fontFamily:"inherit", marginTop:4 };
const etiquette = { display:"block", fontSize:12, fontWeight:700, color:"#a5d6a7", marginBottom:10 };
const longue = (date) => dateEcrite(new Date(date), { day:"numeric", month:"long", year:"numeric" });

export default function RenoncerContrat() {
  const { getToken } = useAuth();
  const { user } = useUser();
  const [saisie, setSaisie] = useState(null); // { nom, email } une fois la fenêtre ouverte
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  const [recu, setRecu] = useState(null); // déclaration enregistrée : reste affichée, le compte étant déjà repassé en gratuit
  const contrat = user?.publicMetadata?.contrat;
  if (!recu && !encorePossible(contrat?.renoncer)) return null;

  const ouvrir = () => setSaisie({ nom: user.fullName || user.firstName || "", email: user.primaryEmailAddress?.emailAddress || "" });
  const noter = (cle) => (e) => setSaisie((s) => ({ ...s, [cle]: e.target.value }));
  const confirmer = async (e) => {
    e.preventDefault();
    setEnvoi(true);
    setErreur("");
    try {
      const r = await fetch("/api/send?type=retractation", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${await getToken()}` },
        body: JSON.stringify(saisie),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setRecu(d);
      user.reload(); // retour au compte gratuit dans toute l'app
    } catch (err) {
      setErreur(err.message ? tMessage(err.message) : t("Erreur réseau."));
    }
    setEnvoi(false);
  };

  return (
    <div style={{ ...card(), background:"rgba(33,150,243,0.04)", border:"1px solid rgba(33,150,243,0.2)", fontSize:12, color:"#e8f5e9", lineHeight:1.6 }}>
      <div style={cardTitle}><span>{recu ? t("✅ Ta rétractation est enregistrée") : t("↩️ 14 jours pour changer d'avis")}</span></div>
      {recu ? (
        <div role="status">
          {t("Reçue le {date} à {heure}. L'accusé de réception part à {email}.", { date: longue(recu.le), email: saisie.email,
            heure: new Date(recu.le).toLocaleTimeString(localeActive(), { hour:"2-digit", minute:"2-digit" }) })}{" "}
          {recu.montant > 0
            ? t("Premium est arrêté et on te rembourse {montant} sur ta carte : selon ta banque, compte 5 à 10 jours ouvrés.", { montant: enEuros(recu.montant) })
            : t("Premium est arrêté.")}
        </div>
      ) : <>
        <div style={{ marginBottom:12 }}>
          <T texte={"Premium ne te convient pas ? Jusqu'au <0>{date}</0>, tu peux renoncer à ton abonnement sans donner de raison : il s'arrête tout de suite et on te rembourse en entier."}
            vars={{ date: longue(`${contrat.renoncer}T12:00:00`) }} balises={[<strong style={{ color:"#90caf9" }} />]} />
        </div>
        {!saisie ? (
          <button onClick={ouvrir} style={{ ...btn.ghost, fontSize:13, padding:12 }}>{t("Renoncer au contrat ici")}</button>
        ) : (
          <form onSubmit={confirmer}>
            <div style={{ marginBottom:10 }}>{contrat.formule === "annuel"
              ? <T texte={"Contrat : <0>Mongazon360 Premium annuel</0>, souscrit le {date}"} vars={{ date: longue(contrat.le) }} balises={[<strong />]} />
              : <T texte={"Contrat : <0>Mongazon360 Premium mensuel</0>, souscrit le {date}"} vars={{ date: longue(contrat.le) }} balises={[<strong />]} />}</div>
            <label style={etiquette}>{t("Ton nom")}<input value={saisie.nom} onChange={noter("nom")} autoComplete="name" maxLength={120} style={champ} /></label>
            <label style={etiquette}>{t("Email où recevoir l'accusé de réception")}
              <input type="email" required value={saisie.email} onChange={noter("email")} autoComplete="email" maxLength={200} style={champ} /></label>
            {erreur && <div role="alert" style={{ color:"#ef9a9a", marginBottom:10 }}>⚠️ {erreur}</div>}
            <button type="submit" disabled={envoi} style={{ ...btn.primary, opacity: envoi ? 0.6 : 1 }}>{envoi ? t("⏳ Envoi…") : t("Confirmer la rétractation")}</button>
            <button type="button" onClick={() => setSaisie(null)} disabled={envoi} style={{ ...btn.ghost, fontSize:13, padding:12, marginTop:8 }}>{t("Annuler")}</button>
          </form>
        )}
      </>}
    </div>
  );
}
