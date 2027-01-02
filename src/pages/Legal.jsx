import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import ChoixCookieBoutique from "../components/ChoixCookieBoutique";
import { card, scroll, btn } from "../lib/styles";
import MAJ from "../lib/textesLegaux.json";
import EDITEUR from "../lib/editeur.json";
import TROUVER_UN_PRO from "../lib/trouverUnPro.json";
import { dateEcrite, langueActive, t, T } from "../lib/langue";
import { ouvert } from "../lib/ouverture";

// Textes légaux : mentions légales, confidentialité, CGU, CGV, cookies. Écrits à partir des documents du cabinet d'avocats
// (juin 2026), tenus à jour par nous depuis (décision de Jordan du 10/11/2026) ; ils ne disent que ce que l'app fait vraiment.
// Le français est la version de référence ; traductions à part, chargées avec ces pages : src/lib/traductions/legal.
// Équipements, boutiques et services cités : seulement ceux qui sont ouverts ici (src/lib/enAttente.json).
// Écrits aussi en anglais et en allemand sur mongazon360.com, sans leurs boutons : scripts/legalStatique.mjs.

// Date de mise à jour de chaque texte : src/lib/textesLegaux.json (celle des CGV est aussi la version notée avec chaque
// abonnement, api/create-checkout.js)
const miseAJour = (texte) => t("Mise à jour : {date}", { date: dateEcrite(new Date(MAJ[texte] + "T12:00:00"), { day:"numeric", month:"long", year:"numeric" }) });

// « 1er mars 2027 »
const leJour = (jour) => dateEcrite(new Date(jour + "T12:00:00"), { day:"numeric", month:"long", year:"numeric" });
const PRO = { ...TROUVER_UN_PRO.offre, n: TROUVER_UN_PRO.maxPros };

// « a, b ou c »
const ou = (noms) => {
  const liste = noms.filter(Boolean);
  return liste.length < 2 ? liste.join("") : t("{debut} ou {fin}", { debut: liste.slice(0, -1).join(", "), fin: liste.at(-1) });
};

// Balises des textes (<T>)
const FORT = <strong style={{ color:"#a5d6a7" }} />;
const GRAS = <strong />;
const MARQUE = <sup style={{ fontSize:8 }} />;
const EM = <em />;

// ── Composants communs ────────────────────────────────────────────────────────
function PageHeader({ emoji, title, subtitle }) {
  useEffect(() => { // lien vers une partie de la page : /cookies#boutiques, /confidentialite#professionnels…
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, []);
  return (
    <div style={{ padding:"48px 20px 16px" }}>
      <div style={{ display:"flex", alignItems:"center", gap:10 }}>
        <img src="/mg360-mascot-transparent.png" alt="Mongazon360" style={{ width:40, height:40, objectFit:"contain" }} />
        <div>
          <h1 style={{ margin:0, fontSize:20, fontWeight:800, color:"#F1F8F2" }}>{emoji} {title}</h1>
          {subtitle && <div style={{ fontSize:12, color:"#66BB6A", marginTop:2 }}>{subtitle}</div>}
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div style={card()}>
      <h2 style={{ margin:"0 0 10px", fontSize:13, fontWeight:700, color:"#66BB6A", letterSpacing:0.5 }}>{title}</h2>
      <div style={{ fontSize:12, lineHeight:1.8, color:"#e8f5e9" }}>{children}</div>
    </div>
  );
}

function SubSection({ id, title, children }) {
  return (
    <div id={id} style={{ marginTop:14, marginBottom:6 }}>
      <h3 style={{ margin:"0 0 6px", fontSize:12, fontWeight:700, color:"#a5d6a7" }}>{title}</h3>
      <div style={{ fontSize:12, lineHeight:1.8, color:"#e8f5e9" }}>{children}</div>
    </div>
  );
}

function BackToSettings() {
  const navigate = useNavigate();
  return (
    <button onClick={() => navigate("/parametres")} style={{ ...btn.ghost, marginTop:16, marginBottom:24, padding:"10px", fontSize:13 }}>
      {t("← Retour aux paramètres")}
    </button>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// MENTIONS LÉGALES
// ════════════════════════════════════════════════════════════════════════════
export function MentionsLegales() {
  return (
    <div>
      <PageHeader emoji="📋" title={t("Mentions Légales")} subtitle={miseAJour("mentionsLegales")} />
      <div style={scroll}>

        <Section title={t("Identité de l'éditeur du site internet")}>
          <T texte={"L'éditeur du site internet est : <0>{nom}</0> exerçant en {forme}."} vars={{ nom: EDITEUR.nom, forme: EDITEUR.forme }} balises={[FORT]} /><br/><br/>
          <T texte={"Nom de l'entreprise : <0>Mongazon360</0>"} balises={[GRAS]} /><br/>
          {t("Numéro d'immatriculation professionnelle (SIRET) : {siret}", { siret: EDITEUR.siret })}<br/>
          {t("Adresse officielle de l'entreprise : {adresse}", { adresse: EDITEUR.adresse })}<br/>
          {t("Email de contact : {email}", { email: EDITEUR.email })}<br/>
          {t("Téléphone : {telephone}", { telephone: EDITEUR.telephone })}<br/><br/>
          {t("L'éditeur du site n'est pas assujetti à la TVA (article 293B du Code général des impôts).")}<br/><br/>
          <T texte={"Mongazon360<0>®</0> est une marque de l'Union européenne n° 019373252, déposée le 30 mai 2026 et enregistrée le 22 septembre 2026 à l'EUIPO (European Union Intellectual Property Office) — Classes 9, 42, 44 — protection sur 27 pays de l'Union européenne."} balises={[MARQUE]} />
        </Section>

        <Section title={t("Activités exercées")}>
          <T texte={"L'éditeur du site internet exerce les activités suivantes : développement de l'application web et mobile progressive Mongazon360<0>®</0>."} balises={[MARQUE]} /><br/><br/>
          {t("Mongazon360 permet aux utilisateurs de suivre et d'optimiser l'entretien de leur gazon (ci-après l'« Application »). L'Application intègre un assistant conversationnel alimenté par intelligence artificielle et un système de diagnostic photo par IA.")}<br/><br/>
          {t("L'Application s'adresse à toute personne physique agissant à titre non professionnel, qu'elle dispose d'un compte gratuit ou d'un compte payant par abonnement.")}
        </Section>

        <Section title={t("Directeur de la publication")}>
          <T texte={"Le Directeur de la publication est : <0>{nom}</0>"} vars={{ nom: EDITEUR.nom }} balises={[FORT]} />
        </Section>

        <Section title={t("Hébergement du site internet")}>
          {t("Le site internet est hébergé par :")}<br/><br/>
          <strong style={{ color:"#a5d6a7" }}>{t("Vercel Inc.")}</strong><br/>
          {t("440 N Barranca Avenue #4133")}<br/>
          {t("Covina, California 91723, États-Unis")}<br/>
          {t("Téléphone : +1 559 288 7060")}<br/>
          {t("Site internet : vercel.com")}
        </Section>

        <Section title={t("Propriété intellectuelle")}>
          {t("Le site internet est susceptible de reproduire des œuvres de propriété intellectuelle. Ces œuvres peuvent appartenir à l'éditeur du site ou à des tiers. Dans ce dernier cas, les œuvres sont reproduites par l'éditeur avec l'autorisation de ces tiers.")}<br/><br/>
          {t("Toute reproduction, représentation, modification, publication, adaptation de tout ou partie des œuvres représentées sur le site, quel que soit le moyen ou le procédé utilisé, est interdite, sauf autorisation écrite préalable de l'éditeur du site internet.")}<br/><br/>
          {t("Toute exploitation non autorisée des œuvres ou de l'un quelconque des éléments que le site contient pourra être considérée comme constitutive d'une contrefaçon et poursuivie conformément aux dispositions des articles L.335-2 et suivants du Code de Propriété Intellectuelle.")}
        </Section>

        <Section title={t("Sources et attributions")}>
          <T texte={"Les données météorologiques affichées dans l'application (température, précipitations, humidité, vent, évapotranspiration, données de sol) sont fournies par <0>Open-Meteo.com</0> et sont mises à disposition sous licence <0>Creative Commons Attribution 4.0 International (CC BY 4.0)</0>."} balises={[GRAS]} /><br/><br/>
          <T texte={"Conformément à cette licence, Mongazon360 crédite Open-Meteo comme source de ces données. La licence complète est consultable à l'adresse <0>creativecommons.org/licenses/by/4.0</0> et les données sont accessibles via <1>open-meteo.com</1>."} balises={[<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" style={{ color:"#a5d6a7" }} />, <a href="https://open-meteo.com" target="_blank" rel="noopener noreferrer" style={{ color:"#a5d6a7" }} />]} />
        </Section>

        <Section title={t("Obligations des utilisateurs")}>
          {t("Les utilisateurs s'engagent à utiliser le présent site internet dans les conditions suivantes :")}<br/><br/>
          {t("• ne pas utiliser le site aux fins d'entraver ou altérer son fonctionnement, notamment en l'encombrant, volontairement ou involontairement, par le transfert intempestif de contenus, en dehors des cas d'utilisation prévus ;")}<br/>
          {t("• ne pas extraire, copier, dupliquer, des éléments et graphismes du site internet, sur lesquels l'éditeur dispose des droits de propriété intellectuelle ;")}<br/>
          {t("• ne pas introduire de fichiers/programmes malveillants, ou contenant des virus informatiques ;")}<br/>
          {t("• ne pas stocker, transmettre du contenu non autorisé, qui serait illégal ou qui pourrait être constitutif d'incitation à la réalisation de crimes et délits, de diffamations et injures, d'atteinte à la vie privée, ou encore d'actes mettant en péril des mineurs ;")}<br/>
          {t("• ne pas transmettre de contenu qui violerait le droit à l'image, tout droit de propriété intellectuelle tout autre droit appartenant à autrui.")}
        </Section>

        <Section title={t("Responsabilité de l'éditeur")}>
          {t("L'utilisateur est seul responsable des choix qu'il fait. Ainsi, la responsabilité de l'éditeur ne saurait être engagée en raison de l'inadaptation des services du site internet aux besoins et informations exprimés par l'utilisateur.")}<br/><br/>
          {t("L'éditeur n'est pas non plus responsable des conséquences dommageables liées au réseau de communication et des défaillances d'accès à Internet et de sécurité informatique de l'utilisateur.")}
        </Section>

        <Section title={t("Protection des données personnelles")}>
          {t("L'éditeur est susceptible de traiter des données personnelles dans le cadre de l'exploitation de son site internet.")}<br/><br/>
          {t("Dans ce cadre, il s'engage à respecter la Loi n°78-17 du 6 janvier 1978 (dite « Loi informatique et libertés » ou « LIL ») et le Règlement Général sur la protection des Données Personnelles (« RGPD ») n°2016/679.")}<br/><br/>
          {t("Pour plus de détails, consultez notre Politique de confidentialité.")}
        </Section>

        <Section title={t("Démarchage téléphonique")}>
          {t("Mongazon360 ne demande pas leur numéro de téléphone aux utilisateurs de l'Application et ne pratique aucun démarchage téléphonique auprès des consommateurs.")}<br/><br/>
          {t("Depuis le 11 août 2026, le démarchage téléphonique d'un consommateur qui n'a pas donné son accord au préalable est interdit (article L. 223-1 du Code de la consommation).")}
        </Section>

        <BackToSettings />
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// POLITIQUE DE CONFIDENTIALITÉ (RGPD)
// ════════════════════════════════════════════════════════════════════════════
export function Confidentialite() {
  return (
    <div>
      <PageHeader emoji="🔒" title={t("Politique de confidentialité")} subtitle={miseAJour("confidentialite")} />
      <div style={scroll}>

        <Section title={t("1. Préambule")}>
          <T texte={"Mongazon360<0>®</0> est une application web (PWA), accessible sur mobile et sur navigateur, qui permet aux utilisateurs de suivre et d'optimiser l'entretien de leur gazon. L'application intègre un assistant conversationnel alimenté par intelligence artificielle et un système de diagnostic photo par IA."} balises={[MARQUE]} /><br/><br/>
          {t("Dans le cadre de l'exploitation de l'application, Mongazon360 traite des données personnelles en qualité de responsable de traitement.")}<br/><br/>
          {t("Cette politique de protection des données personnelles est rédigée conformément à la loi n°78-17 du 6 janvier 1978 (dite « Loi informatique et libertés » ou « LIL ») et au Règlement Général sur la protection des Données Personnelles (« RGPD ») n°2016/679.")}
        </Section>

        <Section title={t("2. À qui s'adresse cette politique ?")}>
          {t("Cette politique s'adresse aux Utilisateurs de l'application : toute personne physique ayant créé un compte sur l'application Mongazon360 (gratuit ou payant) et bénéficiant de droits sur l'application conformément aux Conditions Générales d'Utilisation.")}
        </Section>

        <Section title={t("3. Fonctionnalités d'intelligence artificielle")}>
          {t("L'application intègre des fonctionnalités reposant sur des technologies d'intelligence artificielle, notamment :")}<br/><br/>
          {t("• un assistant conversationnel (« Bob ») destiné à répondre aux questions des utilisateurs sur l'entretien du gazon, en s'appuyant sur une base de connaissances intégrée ;")}<br/>
          {t("• un système de diagnostic photo permettant d'analyser une photo du gazon prise par l'utilisateur pour identifier les problèmes éventuels (maladies, carences, mauvaises herbes) et proposer des actions correctives ;")}<br/>
          {t("• un système de recommandations personnalisées adapté au profil gazon de l'utilisateur (type de gazon, sol, exposition, historique d'interventions).")}<br/><br/>
          {t("Ces fonctionnalités fournissent des suggestions et recommandations destinées à faciliter l'entretien du gazon par l'utilisateur. Elles ne se substituent pas à l'appréciation de l'utilisateur et n'emportent aucune décision automatique à l'égard des personnes concernées.")}<br/><br/>
          <T texte={"<0>Information relative à l'assistant conversationnel :</0> lorsque vous utilisez l'assistant conversationnel de l'application, vous êtes informé que vous échangez avec un système d'intelligence artificielle et non avec une personne physique."} balises={[<strong style={{ color:"#fbbf24" }} />]} /><br/><br/>
          <T texte={"<0>Utilisation des données par le prestataire d'IA :</0> les données transmises à Groq Inc. dans le cadre de l'assistant conversationnel « Bob » et de l'analyse des photos de diagnostic sont utilisées uniquement pour générer la réponse demandée. Conformément aux conditions d'utilisation de Groq, ces données ne sont pas utilisées pour entraîner ou améliorer ses modèles d'intelligence artificielle."} balises={[FORT]} />
        </Section>

        <Section title={t("4. Responsable du traitement")}>
          {t("Le responsable du traitement est, au sens du RGPD, la personne qui détermine les moyens et les finalités du traitement.")}<br/><br/>
          <T texte={"<0>Mongazon360<1>®</1></0> est le responsable du traitement."} balises={[FORT, MARQUE]} /><br/>
          {t("Siège : {adresse}", { adresse: EDITEUR.adresse })}<br/>
          {t("SIRET : {siret}", { siret: EDITEUR.siret })}<br/>
          {t("Email de contact : {email}", { email: EDITEUR.email })}
        </Section>

        <Section title={t("5. Traitements de données personnelles réalisés")}>
          {t("Mongazon360 réalise les traitements de données personnelles suivants dans le cadre de l'exploitation de l'application.")}

          <SubSection title={t("5.1 Finalités et bases légales des traitements")}>
            <T texte={"• <0>Création et gestion du compte utilisateur</0> — Base légale : exécution du contrat (CGU/CGV)"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Souscription et gestion de l'abonnement Premium</0>, résiliation et rétractation en ligne comprises — Base légale : exécution du contrat et obligation légale"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Fourniture des fonctionnalités d'entretien du gazon</0> (journal, GreenScore, recommandations) — Base légale : exécution du contrat"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Ligue d'hiver</0> (défis, quiz et désignation du gagnant de la dotation, CGU article 6 g) — Base légale : exécution du contrat"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Envoi d'emails liés au service</0> (bienvenue, confirmation, conseils et rappels d'entretien, alertes météo ; désactivables dans Paramètres ou depuis chaque email) — Base légale : exécution du contrat"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Envoi d'emails de prospection commerciale</0> — Base légale : consentement (case optionnelle à l'inscription)"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Emails sans compte</0> : « Le conseil de la semaine », avec un calendrier à imprimer offert, puis les nouveautés et les offres de Mongazon360 (inscription depuis les articles Conseils ou la page « Le calendrier de ma pelouse », article 5.7) — Base légale : consentement"} balises={[GRAS]} /><br/>
            {ouvert("alerteTonte") && <><T texte={"• <0>Alerte « première tonte » par email, sans compte</0> (article 5.9) — Base légale : consentement"} balises={[GRAS]} /><br/></>}
            <T texte={"• <0>Notifications push</0> — Base légale : consentement"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Géolocalisation</0> (météo locale) — Base légale : consentement"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Connexion d'équipements</0> ({equipements}, à la demande de l'utilisateur dans « Mes équipements ») — Base légale : exécution du contrat"}
              vars={{ equipements: ou([t("station météo"), t("robot tondeuse"), t("arrosage¦équipement"), ouvert("camera") && t("caméra"), ouvert("box") && t("box domotique")]) }} balises={[GRAS]} /><br/>
            {ouvert("trouverUnPro", "demandes") && <><T texte={"• <0>« Trouver un pro »</0> (transmission de votre demande de travaux à des paysagistes partenaires, qui vous appellent, article 5.6) — Base légale : consentement"} balises={[GRAS]} /><br/></>}
            <T texte={"• <0>Partage de données anonymisées avec partenaires jardinage</0> — Base légale : consentement"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Mesure d'audience anonyme</0> (Vercel Web Analytics et compteurs internes, sans cookie ; en France seulement, identifiant de visite effacé à la fermeture de l'onglet) — Base légale : intérêt légitime"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Mesure de l'efficacité de nos messages</0> (ouverture des notifications et clics sur les liens de nos emails, rattachés au compte, pour améliorer leur contenu et leur fréquence) — Base légale : intérêt légitime"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Avis sur l'application</0> (question facultative posée dans l'application, article 5.8) — Base légale : intérêt légitime"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Contact de professionnels et de rédactions</0> (proposition de partenariat ou de sujet d'article, article 5.10) — Base légale : intérêt légitime"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Gestion des demandes RGPD</0> (accès, rectification, suppression) — Base légale : obligation légale"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Lutte contre la fraude et sécurité</0> — Base légale : intérêt légitime"} balises={[GRAS]} />
          </SubSection>

          <SubSection title={t("5.2 Données personnelles collectées")}>
            <T texte={"<0>Données d'identification :</0> nom, prénom, adresse email, mot de passe chiffré (via Clerk)."} balises={[GRAS]} /><br/><br/>
            <T texte={"<0>Données de profil gazon :</0> type de gazon, surface, type de sol, exposition, commune de votre jardin (avec son pays, son département ou sa province, et son altitude), objectifs d'entretien, budget, expérience au jardin (débutant, j'ai les bases, passionné) et préférences de notification (thèmes reçus, rythme, heure des conseils du matin)."} balises={[GRAS]} /><br/><br/>
            <T texte={"<0>Données d'activité :</0> historique des interventions, GreenPoints, streak, classement, défis faits et réponses au quiz de la Ligue d'hiver, photos de diagnostic, messages envoyés (notifications et emails) avec leur ouverture ou le clic sur leur lien, et votre avis sur l'application si vous répondez à la question qu'elle vous pose (article 5.8)."} balises={[GRAS]} /><br/><br/>
            <T texte={"<0>Données techniques :</0> identifiants techniques, journaux de connexion, adresse IP, type de navigateur et d'appareil (iPhone, Android ou ordinateur), application installée ou non (écran d'accueil ou Google Play), langue, origine de votre inscription (lien suivi, site ou application d'où vous veniez)."} balises={[GRAS]} /><br/><br/>
            <T texte={"<0>Données de paiement :</0> en cas d'abonnement Premium, les données de paiement sont traitées directement par Stripe — Mongazon360 n'a pas accès aux numéros de carte bancaire."} balises={[GRAS]} /><br/><br/>
            <T texte={"<0>Données de résiliation ou de rétractation</0> (seulement si vous utilisez ces fonctions) : nom, adresse email, contrat indiqué, date et heure de la déclaration, fin souhaitée et motif éventuel."} balises={[GRAS]} /><br/><br/>
            <T texte={"<0>Données de géolocalisation :</0> coordonnées GPS approximatives (avec votre consentement uniquement)."} balises={[GRAS]} /><br/><br/>
            <T texte={"<0>Données de parrainage :</0> votre code de parrainage, le code utilisé à votre inscription et sa date, le nombre de vos filleuls et les mois offerts. Un créateur partenaire ne reçoit que des chiffres globaux (nombre d'inscrits, d'abonnés, montant de sa commission), jamais votre identité."} balises={[GRAS]} />{ouvert("trouverUnPro", "partenaires") && <>{" "}{t("Un paysagiste partenaire voit seulement le nombre de comptes créés avec son lien.")}</>}<br/><br/>
            {ouvert("trouverUnPro", "demandes") && <><T texte={"<0>Données de votre demande de travaux</0> (seulement si vous utilisez « Trouver un pro », article 5.6) : prénom, téléphone, adresse email, commune et code postal du jardin, travaux souhaités, surface, délai et précisions."} balises={[GRAS]} /><br/><br/></>}
            <T texte={"<0>Données d'équipements connectés</0> (seulement si vous en connectez un) : marque, nom et identifiant de l'appareil, clés ou jetons d'accès à votre compte chez le fabricant{box} (conservés chiffrés){virgule} et dernier relevé (température, humidité, pluie, vent, humidité du sol ; pour un robot : activité, batterie, prochaine tonte, hauteur de coupe ; pour un arrosage : nom et état des zones)."}
              vars={{ box: ouvert("box") && t(", ou adresse et clé de votre box domotique"), virgule: ouvert("box") && "," }} balises={[GRAS]} />
          </SubSection>

          <SubSection title={t("5.3 Durées de conservation des données")}>
            <T texte={"• <0>Compte actif :</0> tant que le compte est actif"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Compte inactif :</0> 24 mois après dernière connexion, puis suppression après notification par email et 45 jours sans réponse"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Données de facturation :</0> 10 ans (obligation comptable)"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Déclarations de résiliation ou de rétractation :</0> 5 ans, dans notre messagerie, comme preuve de votre demande"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Données de prospection commerciale :</0> 3 ans à compter du dernier contact"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Logs techniques :</0> 1 an"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Compteurs d'utilisation</0> (questions posées à Bob, diagnostics photo) : 1 an, et supprimés avec le compte"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Ligue d'hiver :</0> défis faits et réponses au quiz jusqu'au 31 juillet qui suit la fin de la saison, puis suppression automatique"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Historique des messages envoyés</0> (et de leur ouverture ou clic) : tant que le compte existe, puis supprimé avec lui"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Photos de diagnostic :</0> 90 jours, puis suppression automatique (le résultat de l'analyse reste attaché au compte)"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Diagnostic photo d'essai sans compte :</0> photo, résultat et identifiant de l'appareil 90 jours, puis suppression automatique (le résultat est rattaché au compte s'il est créé) ; adresse IP, utilisée pour limiter les essais : 48 heures"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Parrainage :</0> tant que le compte est actif (supprimé avec le compte)"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Équipements connectés :</0> jusqu'à leur déconnexion ou la suppression du compte ; seule la dernière mesure est conservée (chaque relevé remplace le précédent)"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Emails sans compte (« Le conseil de la semaine », nouveautés et offres) :</0> jusqu'à la désinscription, et 3 ans au plus après la confirmation ; demande non confirmée : 30 jours ; après la désinscription, adresse effacée au bout de 30 jours (article 5.7)"} balises={[GRAS]} /><br/>
            {ouvert("alerteTonte") && <><T texte={"• <0>Alerte « première tonte » :</0> demande non confirmée 30 jours ; adresse email et commune effacées dès le dernier email ou l'arrêt de l'alerte, au plus tard le 30 juin (article 5.9)"} balises={[GRAS]} /><br/></>}
            {ouvert("trouverUnPro", "demandes") && <><T texte={"• <0>« Trouver un pro » :</0> demande non confirmée 30 jours, demande confirmée 12 mois, puis suppression automatique (article 5.6)"} balises={[GRAS]} /><br/></>}
            <T texte={"• <0>Avis sur l'application :</0> 2 ans après la réponse, puis suppression automatique ; supprimé avec le compte (article 5.8)"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Professionnels et rédactions que nous contactons :</0> 3 ans au plus après la collecte ou leur dernière réponse ; en cas de refus, seule l'adresse est gardée, pour ne plus l'utiliser (article 5.10)"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Copies de sauvegarde :</0> chaque nuit, une copie chiffrée de la base de données est faite pour pouvoir la remettre en état après une panne ; elle est gardée 30 jours. Une donnée supprimée de l'application disparaît donc aussi des copies, 30 jours plus tard au plus"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Statistiques de mesure d'audience (anonymes) :</0> 25 mois"} balises={[GRAS]} />
          </SubSection>

          <SubSection title={t("5.4 Origine et modalités de collecte des données")}>
            {t("Les données personnelles des Utilisateurs sont collectées directement auprès d'eux par Mongazon360, dans le cadre de la création de leur compte, de l'utilisation de l'application et de la souscription d'un abonnement. Certaines données sont collectées indirectement via le compte Google de l'utilisateur.")}<br/><br/>
            <T texte={"<0>Caractère obligatoire des données :</0> les données collectées présentent un caractère obligatoire pour réaliser les finalités de traitement, à l'exception de la géolocalisation GPS qui est optionnelle."} balises={[GRAS]} />
          </SubSection>

          <SubSection title={t("5.5 Demandes de partenariat des professionnels")}>
            {t("Les professionnels (paysagistes, jardiniers) qui demandent à devenir partenaires depuis la page « Devenir partenaire » (mongazon360.fr/partenaires) nous transmettent : nom de l'entreprise, SIRET (facultatif), nom de la personne à contacter, email, téléphone, code postal, rayon d'intervention, services proposés, message éventuel et page ou campagne d'origine de la demande.")}<br/><br/>
            {ouvert("trouverUnPro", "partenaires") ? <>
            {t("Quand un partenariat est conclu, nous y ajoutons : le résultat de la vérification de l'entreprise dans l'annuaire officiel des entreprises, la fin de validité de son assurance, son agrément pour les traitements, la date et la version des conditions acceptées, les demandes proposées et acceptées, les paiements et leurs factures, et le nombre de comptes créés avec le lien que l'entreprise offre à ses clients.")}<br/><br/>
            <T texte={"<0>Finalités :</0> étudier la demande, y répondre avec nos conditions et nos tarifs, puis gérer le partenariat (demandes proposées, contacts payés ou remboursés, vérifications) — Base légale : mesures précontractuelles prises à la demande du professionnel, puis exécution du contrat."} balises={[GRAS]} /><br/><br/>
            <T texte={"<0>Conservation :</0> 3 ans à compter de la demande ou, si un partenariat est conclu, de sa fin, puis suppression automatique (factures : 10 ans)."} balises={[GRAS]} /><br/><br/>
            <T texte={"<0>Destinataires :</0> l'équipe Mongazon360, avec ses prestataires techniques Supabase (base de données), Resend (envoi des emails) et Stripe (paiements et factures). Le nom et la commune des entreprises partenaires figurent sur la page « Trouver un pro » ; leur nom, leur commune et leur téléphone sont donnés aux personnes dont elles ont accepté la demande."} balises={[GRAS]} />
            </> : <>
            <T texte={"<0>Finalité :</0> étudier la demande, y répondre avec nos conditions et nos tarifs, puis gérer le partenariat — Base légale : mesures précontractuelles prises à la demande du professionnel."} balises={[GRAS]} /><br/><br/>
            <T texte={"<0>Conservation :</0> 3 ans à compter de la demande, puis suppression automatique ; si le partenariat est conclu, pendant sa durée, puis selon nos obligations légales (factures : 10 ans)."} balises={[GRAS]} /><br/><br/>
            <T texte={"<0>Destinataires :</0> l'équipe Mongazon360 uniquement, avec ses prestataires techniques Supabase (base de données) et Resend (envoi des emails)."} balises={[GRAS]} />
            </>}
          </SubSection>

          {ouvert("trouverUnPro", "demandes") ? <SubSection id="trouver-un-pro" title={t("5.6 « Trouver un pro » : demandes de travaux des particuliers")}>
            {t("Les personnes qui font une demande sur la page « Trouver un pro » (mongazon360.fr/trouver-un-pro) nous transmettent : prénom, téléphone, adresse email, commune et code postal du jardin, travaux souhaités, délai et, si elles le souhaitent, surface et précisions. Nous enregistrons aussi le texte de la case cochée, la date de la demande et celle de sa confirmation, la page et l'origine de la visite, les entreprises qui ont reçu ou accepté la demande, l'appel confirmé ou non, l'avis de la personne si elle en donne un et, quand un avantage Premium lui est offert, l'identifiant du compte qui porte son adresse.")}<br/><br/>
            <T texte={"<0>Finalités :</0> proposer la demande à des entreprises partenaires du secteur, transmettre les coordonnées à celles qui l'acceptent, vérifier que l'appel a eu lieu, donner l'avantage Premium et compter les demandes par département (chiffres globaux) — Base légale : consentement à être appelé (case non cochée par défaut, puis confirmation par un clic dans l'email reçu)."} balises={[GRAS]} /><br/><br/>
            <T texte={"<0>Destinataires :</0> avant d'accepter, une entreprise voit seulement la commune et le code postal du jardin, les travaux, la surface, le délai et les précisions, sans prénom, numéro ni adresse email. Trois entreprises au plus peuvent accepter la demande : elles seules reçoivent le prénom, le téléphone et l'adresse email, pour cette demande uniquement. La liste des entreprises partenaires est sur la page « Trouver un pro ». En dehors d'elles : l'équipe Mongazon360, avec ses prestataires techniques Supabase (base de données) et Resend (envoi des emails). Le prestataire de paiement des entreprises ne reçoit rien sur la personne."} balises={[GRAS]} /><br/><br/>
            <T texte={"<0>Vos choix :</0> le lien reçu par email permet à tout moment de corriger le numéro ou d'annuler la demande, qui n'est alors plus proposée ; pour la faire effacer, ou pour toute question : contact@mongazon360.fr. Une entreprise qui a déjà reçu les coordonnées est responsable de l'usage qu'elle en fait : elle doit les effacer si la personne le lui demande."} balises={[GRAS]} /><br/><br/>
            <T texte={"<0>Conservation :</0> demande non confirmée : 30 jours ; demande confirmée : 12 mois ; puis suppression automatique. Les personnes inscrites à la liste d'attente du service sont prévenues de son ouverture, et leur inscription est effacée 30 jours après cet email."} balises={[GRAS]} />
          </SubSection> : <SubSection title={t("5.6 Liste d'attente « Trouver un pro »")}>
            {t("Les personnes qui demandent à être prévenues de l'ouverture de « Trouver un pro » (encart « Besoin d'un pro ? » des articles Conseils ou du résultat d'un diagnostic) nous transmettent : adresse email, code postal, travaux souhaités, page d'origine et, si elles sont connectées, l'identifiant de leur compte.")}<br/><br/>
            <T texte={"<0>Finalités :</0> les prévenir par email de l'ouverture du service, et compter les demandes par département et par type de travaux (chiffres globaux, sans coordonnées) pour recruter des professionnels là où ils sont attendus — Base légale : consentement (inscription volontaire, retirable à tout moment en répondant à l'email de confirmation ou en écrivant à contact@mongazon360.fr)."} balises={[GRAS]} /><br/><br/>
            <T texte={"<0>Conservation :</0> jusqu'à l'ouverture du service, et 12 mois au plus après l'inscription, puis suppression automatique."} balises={[GRAS]} /><br/><br/>
            <T texte={"<0>Destinataires :</0> l'équipe Mongazon360 uniquement, avec ses prestataires techniques Supabase (base de données) et Resend (envoi des emails). Les coordonnées ne sont jamais transmises à un professionnel : à l'ouverture, chacun fait lui-même sa demande."} balises={[GRAS]} />
          </SubSection>}

          <SubSection title={t("5.7 Emails sans compte : « Le conseil de la semaine », nouveautés et offres")}>
            {t("Les personnes qui s'inscrivent à nos emails sans créer de compte (encart des articles Conseils, sur le site ou dans l'application, ou de la page « Le calendrier de ma pelouse ») nous transmettent leur adresse email. Nous enregistrons aussi le texte de la case cochée, la date de la demande et celle de la confirmation, la page et l'origine de l'inscription (par exemple un moteur de recherche ou un réseau social), la date du dernier email reçu, le nombre d'emails de bienvenue reçus et, le cas échéant, la date et le moyen de la désinscription.")}<br/><br/>
            <T texte={"<0>Finalités :</0> envoyer chaque vendredi un email de conseils d'entretien de la pelouse, envoyer le calendrier de la pelouse à imprimer offert avec l'inscription, présenter l'application, ses nouveautés et ses offres (trois emails de bienvenue dans les semaines qui suivent l'inscription, puis quelques emails de saison par an), et compter les inscriptions par article (chiffres globaux, sans adresse) — Base légale : consentement (case non cochée par défaut, puis confirmation par un clic dans l'email reçu). Les personnes qui avaient accepté l'email hebdomadaire seul ne reçoivent que lui. La région indiquée sur la page « Le calendrier de ma pelouse » sert seulement à envoyer le bon calendrier : elle n'est pas gardée dans notre base."} balises={[GRAS]} /><br/><br/>
            <T texte={"<0>Désinscription :</0> à tout moment, en un clic, par le lien présent dans chaque email ou par le bouton de désinscription de votre messagerie, ou en écrivant à contact@mongazon360.fr. Les visites du site venues de ces emails sont comptées sans être rattachées à votre adresse."} balises={[GRAS]} /><br/><br/>
            <T texte={"<0>Conservation :</0> demande non confirmée : 30 jours, puis suppression automatique ; abonnement : jusqu'à la désinscription, et 3 ans au plus après la confirmation (une nouvelle inscription reste possible) ; après la désinscription, l'adresse est effacée au bout de 30 jours, et seules restent des dates et la page d'inscription, sans donnée permettant de vous identifier."} balises={[GRAS]} /><br/><br/>
            <T texte={"<0>Destinataires :</0> l'équipe Mongazon360 uniquement, avec ses prestataires techniques Supabase (base de données) et Resend (envoi des emails). Votre adresse n'est jamais vendue ni transmise à un partenaire."} balises={[GRAS]} />
          </SubSection>

          <SubSection title={t("5.8 Avis sur l'application")}>
            {t("Après deux semaines d'utilisation, l'application vous demande si elle vous aide (note de 1 à 5) et ce qui vous y manque (commentaire facultatif). Répondre est facultatif : « Plus tard » repose la question un mois après, trois fois au plus. Si vous répondez, nous enregistrons votre note, votre commentaire, la date, la langue de l'application, l'ancienneté de votre compte, si vous aviez alors accès à Premium et l'identifiant de votre compte (pour ne poser la question qu'une fois et supprimer votre avis avec votre compte).")}<br/><br/>
            <T texte={"<0>Finalité :</0> améliorer l'application et ses offres, à partir de chiffres globaux et de la lecture des commentaires par l'équipe, sans votre nom ni votre email — Base légale : intérêt légitime. N'écrivez pas d'informations personnelles dans le commentaire."} balises={[GRAS]} /><br/><br/>
            <T texte={"<0>Conservation :</0> 2 ans après la réponse, puis suppression automatique ; votre avis est supprimé avec votre compte."} balises={[GRAS]} /><br/><br/>
            <T texte={"<0>Destinataires :</0> l'équipe Mongazon360 uniquement, avec son prestataire technique Supabase (base de données). Votre avis n'est jamais publié."} balises={[GRAS]} />
          </SubSection>

          {ouvert("alerteTonte") && <SubSection title={t("5.9 Alerte « première tonte » par email, sans compte")}>
            {t("Les personnes qui demandent à être prévenues de leur première tonte, sans créer de compte (page « Le calendrier de ma pelouse » ou accueil de l'application), nous transmettent leur adresse email et leur commune. Nous enregistrons aussi les coordonnées, l'altitude, le pays et la zone climatique de cette commune, la langue de la page, les dates de la demande, de la confirmation et des emails envoyés, la page et l'origine de la visite et, si la case facultative est cochée, l'inscription au « Conseil de la semaine » (article 5.7).")}<br/><br/>
            <T texte={"<0>Finalité :</0> envoyer trois emails au plus au printemps, au bon moment d'après la météo de la commune (préparer la tondeuse, première tonte, semis) ; ces emails présentent aussi l'application — Base légale : consentement (demande de la personne, puis confirmation par un clic dans l'email reçu)."} balises={[GRAS]} /><br/><br/>
            <T texte={"<0>Arrêt :</0> à tout moment, en un clic, par le lien présent dans chaque email ou par le bouton de désinscription de votre messagerie, ou en écrivant à contact@mongazon360.fr. Les visites du site venues de ces emails sont comptées sans être rattachées à votre adresse."} balises={[GRAS]} /><br/><br/>
            <T texte={"<0>Conservation :</0> demande non confirmée : 30 jours, puis suppression automatique ; alerte confirmée : l'adresse email, la commune et ses coordonnées sont effacées dès le dernier email ou l'arrêt de l'alerte, au plus tard le 30 juin. Seules restent alors des dates, la langue, le pays, la zone climatique et la page de la demande, sans donnée permettant de vous identifier."} balises={[GRAS]} /><br/><br/>
            <T texte={"<0>Destinataires :</0> l'équipe Mongazon360 uniquement, avec ses prestataires techniques Supabase (base de données) et Resend (envoi des emails). Open-Meteo reçoit seulement les coordonnées de la commune, pour sa météo, jamais votre adresse. Votre adresse n'est jamais vendue ni transmise à un partenaire."} balises={[GRAS]} />
          </SubSection>}

          <SubSection id="professionnels" title={t("5.10 Professionnels et rédactions que nous contactons")}>
            {t("Nous écrivons à des entreprises du paysage pour leur proposer un partenariat, et à des rédactions pour leur proposer un sujet d'article. Nous utilisons pour cela des informations qu'elles publient elles-mêmes sur leur site ou leurs réseaux sociaux : nom, activité, commune, adresse email ou formulaire de contact. Pour une entreprise, le nom, l'activité et la commune viennent aussi de l'annuaire officiel des entreprises (annuaire-entreprises.data.gouv.fr). Nous y ajoutons la date de nos messages et la réponse reçue.")}<br/><br/>
            <T texte={"<0>Finalités :</0> proposer un partenariat ou un sujet d'article en rapport avec leur activité, répondre, et ne plus jamais écrire à celles qui ont refusé — Base légale : intérêt légitime (faire connaître notre service aux professionnels qu'il concerne)."} balises={[GRAS]} /><br/><br/>
            <T texte={"<0>Refus :</0> chaque message dit qui nous sommes et, pour une entreprise, où nous avons trouvé son adresse. Une simple réponse suffit pour ne plus rien recevoir : un refus est définitif."} balises={[GRAS]} /><br/><br/>
            <T texte={"<0>Conservation :</0> 3 ans au plus après la collecte ou leur dernière réponse (une demande de partenariat suit l'article 5.5) ; en cas de refus, seule l'adresse est gardée, uniquement pour ne plus l'utiliser."} balises={[GRAS]} /><br/><br/>
            <T texte={"<0>Destinataires :</0> l'équipe Mongazon360 uniquement, avec ses prestataires techniques Google (messagerie) et Anthropic (assistant Claude, qui aide à préparer la liste et les messages). Ces informations ne sont jamais vendues ni transmises."} balises={[GRAS]} />
          </SubSection>
        </Section>

        <Section title={t("6. Destinataires de vos données")}>
          {t("Les données personnelles sont réservées à l'usage de Mongazon360. Elles peuvent être transmises aux catégories de destinataires suivantes, dans le cadre des finalités décrites à l'article 5.")}

          <SubSection title={t("6.1 Sous-traitants")}>
            {t("Mongazon360 fait appel aux prestataires techniques suivants, qui traitent des données personnelles pour son compte et sur ses instructions, en qualité de sous-traitants au sens de l'article 28 du RGPD :")}<br/><br/>
            <T texte={"• <0>Supabase Inc.</0> (base de données — UE, Irlande)"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Clerk Inc.</0> (authentification)"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Stripe Inc.</0> (traitement des paiements)"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Groq Inc.</0> (inférence IA : assistant conversationnel, analyse des photos de diagnostic, génération des recommandations personnalisées)"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Cloudinary Ltd</0> (hébergement et traitement des photos de diagnostic ; conservation des copies de sauvegarde de la base de données, chiffrées et illisibles pour ce prestataire)"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Plus Five Five Inc. (Resend)</0> (envoi des emails transactionnels)"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Vercel Inc.</0> (hébergement frontend et mesure d'audience anonyme sans cookie)"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Open-Meteo</0> (données météorologiques et recherche de commune : notre serveur lui transmet le nom ou le code postal que vous tapez et les coordonnées de votre jardin, sans lien avec votre compte)"} balises={[GRAS]} /><br/>
            <T texte={"• <0>OpenStreetMap Foundation</0> (service Nominatim : nom de votre commune à partir de votre position, uniquement si vous activez la géolocalisation ; la position est transmise sans lien avec votre compte)"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Google LLC</0> (authentification Google, support email)"} balises={[GRAS]} /><br/><br/>
            <T texte={"Mongazon360 utilise aussi l'assistant d'intelligence artificielle <0>Claude</0> d'<0>Anthropic, PBC</0> (États-Unis) pour la maintenance de l'application, le calcul de ses statistiques et la préparation des messages aux professionnels et aux rédactions (article 5.10) : il peut accéder ponctuellement à la base de données, avec le réglage qui exclut l'utilisation de ces échanges pour entraîner ses modèles."} balises={[GRAS]} />
          </SubSection>

          <SubSection title={t("6.2 Tiers responsables de traitement")}>
            <T texte={"<0>Amazon (Programme Partenaires)</0> : l'application propose des recommandations de produits d'entretien avec des liens d'affiliation vers Amazon dans un format spécifique contenant un identifiant propre à Mongazon360 (ci-après les « Liens d'Affiliation »). Lorsque vous cliquez sur un lien d'affiliation, vous quittez l'application et êtes redirigé vers le site Amazon.fr."} balises={[FORT]} /><br/><br/>
            {t("Amazon est alors susceptible de déposer des cookies ou d'utiliser des technologies similaires sur votre terminal afin d'attribuer les achats réalisés dans le cadre du Programme Partenaires Amazon. Ce traitement est effectué par Amazon en qualité de responsable de traitement indépendant, conformément à sa propre politique de confidentialité.")}<br/><br/>
            {t("Mongazon360 ne reçoit d'Amazon aucune donnée personnelle relative aux achats effectués par l'utilisateur sur le site Amazon.fr. Les seules données communiquées par Amazon à Mongazon360 sont des rapports de commissions agrégés (montants, nombre de clics, taux de conversion), qui ne constituent pas des données personnelles.")}
            {ouvert("boutique") && <>
            <br/><br/><T texte={"<0>Awin (réseau d'affiliation ; boutique LawnMaster)</0> : l'application et les articles Conseils proposent aussi des tondeuses LawnMaster, avec des liens vers la boutique en ligne de leur fabricant (eu.cleva.com). Au premier clic, Mongazon360 vous demande si vous acceptez le cookie du réseau Awin, qui sert à compter la commission versée à Mongazon360 si un achat suit."} balises={[FORT]} /><br/><br/>
            <T texte={"Si vous acceptez, le lien passe par <0>AWIN AG</0> (Otto-Ostrowski-Straße 1A, 10249 Berlin, Allemagne), qui dépose des cookies sur votre terminal et traite des données pseudonymes (clic et sa date, site et produit d'origine, pays, appareil, montant d'une éventuelle commande) afin d'attribuer l'achat. Ce traitement est effectué par Awin en qualité de responsable de traitement indépendant, conformément à <1>sa politique de confidentialité</1>. Si vous refusez, la boutique s'ouvre directement : Mongazon360 ne transmet rien à Awin."} balises={[GRAS, <a href="https://www.awin.com/fr/politique-de-confidentialite" target="_blank" rel="noopener noreferrer" style={{ color:"#a5d6a7", textDecoration:"underline" }} />]} /><br/><br/>
            {t("Mongazon360 reçoit d'Awin des relevés de clics et de commissions (dates, montants), qui ne lui permettent pas de vous identifier. La boutique est responsable des données que vous lui confiez pour un achat. Le détail des cookies et le moyen de changer votre choix figurent dans la Politique de cookies.")}
            </>}
            {ouvert("trouverUnPro", "demandes") && <><br/><br/><T texte={"<0>Paysagistes et jardiniers partenaires (« Trouver un pro »)</0> : si vous faites une demande de travaux, les entreprises partenaires qui l'acceptent, trois au plus, reçoivent vos coordonnées pour vous appeler (article 5.6). Chacune est responsable de ses propres traitements ; nos conditions lui interdisent tout autre usage."} balises={[FORT]} /></>}
          </SubSection>

          <SubSection title={t("6.3 Fabricants des équipements connectés")}>
            <T texte={"Si vous connectez un équipement (par exemple une station météo <0>Ecowitt</0>, un robot tondeuse <0>Husqvarna</0> ou <0>Gardena</0>, un arrosage {arrosages}), Mongazon360 interroge le service en ligne du fabricant avec l'accès que vous lui avez donné (clés créées sur votre compte, ou connexion sur le site du fabricant), pour lire l'état et les mesures de votre appareil et, pour un robot ou un arrosage, lui transmettre les commandes que vous validez (mise au repos, reprise ou hauteur de coupe du robot ; arrosage d'une zone et son arrêt{automatique} ; suspension ou reprise des programmes)."}
              vars={{ arrosages: ou(["Gardena", "Rachio", "Ecowitt", "LinkTap", "Netro", "OpenSprinkler"].filter((m) => ouvert("arrosage", m.toLowerCase())).map((m) => `<0>${m}</0>`)),
                automatique: ouvert("arrosage", "ecowitt") && t(", automatique pour une vanne ouverte sans durée") }} balises={[FORT]} />
            {ouvert("box") && <>{" "}<T texte={"Si vous connectez une box domotique (<0>Home Assistant</0> ou <0>Jeedom</0>), Mongazon360 interroge directement votre box, à l'adresse et avec la clé que vous avez saisies, pour lire l'état des seuls appareils que vous avez choisis et leur transmettre les commandes que vous validez (retour du robot à sa base ou lancement d'une tonte, ouverture et fermeture d'une vanne) ; la liste des autres appareils de votre box est lue uniquement pour vous laisser choisir, sans être conservée."} balises={[FORT]} /></>}
            {ouvert("camera") && <>{" "}<T texte={"Si vous connectez une caméra (<0>Ecowitt</0>, <0>UniFi Protect</0>, <0>Imou</0> ou celle de votre box), Mongazon360 lui demande une photo uniquement lorsque vous touchez « Photo de ma caméra » dans le diagnostic ; cette photo vous est montrée et n'est conservée que si vous lancez l'analyse, comme toute photo de diagnostic ; aucune vidéo n'est lue."} balises={[FORT]} /></>}
            {" "}{t("Le fabricant traite les données de votre appareil en qualité de responsable de traitement indépendant, selon sa propre politique de confidentialité, et ses serveurs peuvent être situés hors de l'Union européenne. Vous pouvez déconnecter l'équipement à tout moment dans « Mes équipements » : ses clés d'accès sont alors effacées ; vous pouvez aussi les révoquer directement sur votre compte chez le fabricant.")}
          </SubSection>

          <SubSection title={t("6.4 Autorités compétentes")}>
            {t("En cas d'obligation légale, vos données peuvent être communiquées aux autorités compétentes, notamment l'administration fiscale, les juridictions, les forces de l'ordre et la Commission Nationale de l'Informatique et des Libertés (CNIL).")}
          </SubSection>
        </Section>

        <Section title={t("7. Transferts de données hors Union européenne")}>
          {t("Les données personnelles des Utilisateurs sont stockées en Union européenne (Supabase, Irlande).")}<br/><br/>
          <T texte={"Des transferts de données personnelles en dehors de l'Union européenne ne peuvent cependant être totalement exclus dans le cadre de l'utilisation de l'application, par l'intermédiaire des sous-traitants suivants notamment : <0>Clerk Inc.</0> (authentification), <0>Stripe LLC</0> (paiement), <0>Groq Inc.</0> (inférence IA : assistant conversationnel, analyse des photos de diagnostic, recommandations personnalisées), <0>Cloudinary Ltd</0> (traitement d'images, copies de sauvegarde chiffrées), <0>Plus Five Five, Inc./Resend</0> (envoi d'emails), <0>Vercel Inc.</0> (hébergement frontend et mesure d'audience), <0>Google LLC/Gmail</0> (support email) et <0>Anthropic, PBC</0> (assistant d'intelligence artificielle de maintenance). Des données personnelles pourraient alors être stockées et/ou des transferts de données pourraient intervenir en dehors de l'Union européenne, notamment aux États-Unis."} balises={[GRAS]} /><br/><br/>
          <T texte={"De plus, <0>Supabase Inc.</0> est une société de droit américain. Bien que les données soient hébergées en Union européenne (Irlande), un accès distant depuis les États-Unis ou Singapour ne peut être exclu (support, maintenance)."} balises={[GRAS]} /><br/><br/>
          {t("Le responsable de traitement s'engage à ce que ces transferts soient réalisés :")}<br/>
          {t("• vers des pays présentant un niveau de protection dit adéquat au sens des autorités européennes de protection des données, ou")}<br/>
          {t("• avec des garanties appropriées en application de l'article 46 du RGPD (notamment des clauses contractuelles types adoptées par la Commission européenne), ou")}<br/>
          {t("• dans le respect de l'article 49 du RGPD.")}
        </Section>

        <Section title={t("8. Prise de décision automatisée")}>
          {t("Aucune prise de décision entièrement automatisée produisant des effets juridiques ou affectant significativement les personnes concernées n'est réalisée dans le cadre de l'exploitation de l'application, au sens de l'article 22 du RGPD.")}<br/><br/>
          {t("L'assistant conversationnel IA et le diagnostic photo sont des outils d'aide à l'entretien du gazon. Les résultats qu'ils produisent sont destinés à être examinés et utilisés par l'utilisateur et ne constituent pas des décisions automatisées au sens du RGPD.")}<br/><br/>
          {t("Le GreenScore est calculé automatiquement à partir de vos actions d'entretien et de votre profil. Ce score sert uniquement à alimenter un classement ludique entre utilisateurs et ne produit aucun effet juridique ni aucune décision vous concernant.")}
        </Section>

        <Section title={t("9. Mesures de sécurité")}>
          {t("Le responsable de traitement met en œuvre les mesures techniques et organisationnelles appropriées afin de garantir un niveau de sécurité adapté au risque.")}<br/><br/>
          {t("Le responsable de traitement prend des mesures afin de garantir que toute personne physique agissant sous son autorité ou sous celle du sous-traitant, qui a accès à des données à caractère personnel, ne les traite pas, à moins d'y être obligée.")}<br/><br/>
          {t("Une copie de la base de données est faite chaque nuit. Elle est chiffrée avant d'être confiée à un autre prestataire (article 6.1), qui n'a pas la clé pour la lire, puis elle est relue et contrôlée.")}<br/><br/>
          {t("En cas de violation de données à caractère personnel, Mongazon360 procède à la notification de la violation à la CNIL dans les conditions prévues par l'article 33 du RGPD. Lorsque la violation est susceptible d'engendrer un risque élevé pour les droits et libertés des personnes concernées, celles-ci en sont également informées conformément à l'article 34 du RGPD.")}
        </Section>

        <Section title={t("10. Vos droits sur vos données personnelles")}>
          {t("La personne concernée par un traitement peut définir des directives relatives à la conservation, à l'effacement et à la communication de ses données personnelles après son décès. Ces directives peuvent être générales ou particulières.")}<br/><br/>
          {t("La personne concernée par un traitement bénéficie également :")}<br/>
          <T texte={"• d'un <0>droit d'accès</0>,"} balises={[GRAS]} /><br/>
          <T texte={"• d'un <0>droit d'opposition</0>,"} balises={[GRAS]} /><br/>
          <T texte={"• d'un <0>droit de rectification</0>,"} balises={[GRAS]} /><br/>
          <T texte={"• d'un <0>droit de suppression</0>,"} balises={[GRAS]} /><br/>
          <T texte={"• d'un <0>droit à la portabilité</0> de ses données (sous conditions),"} balises={[GRAS]} /><br/>
          <T texte={"• du droit de <0>retirer son consentement</0> à tout moment."} balises={[GRAS]} /><br/><br/>
          {t("Pour les traitements fondés sur l'intérêt légitime de Mongazon360, la personne concernée dispose du droit de s'opposer à tout moment au traitement de ses données. En cas d'opposition, Mongazon360 devra démontrer l'existence de motifs légitimes et impérieux pour la poursuite du traitement, qui prévalent sur les intérêts, droits et libertés de la personne concernée, ou établir que le traitement est nécessaire à la constatation, à l'exercice ou à la défense de droits en justice.")}<br/><br/>
          {t("Le droit à la portabilité s'applique uniquement aux données fournies par la personne concernée dans le cadre de traitements fondés sur le contrat ou le consentement. Dans le cadre de l'application Mongazon360, ce droit concerne notamment les données du compte utilisateur et les données du profil gazon.")}<br/><br/>
          {t("La demande indique les nom et prénom de la personne concernée, et l'adresse email ou postale où lui répondre. Un justificatif d'identité n'est demandé qu'en cas de doute raisonnable sur l'identité de la personne (article 12 du RGPD). Mongazon360 s'engage à répondre dans un délai d'un mois à compter de la réception de la demande. Ce délai peut être prorogé de deux mois supplémentaires en cas de demande complexe ou de nombre élevé de demandes ; la personne concernée en sera informée dans le mois suivant la réception.")}<br/><br/>
          <T texte={"<0>Exercice des droits</0> :"} balises={[FORT]} /><br/>
          {t("Email : contact@mongazon360.fr")}<br/><br/>
          <T texte={"Vous pouvez également exporter et supprimer vos données directement depuis l'application : <0>Paramètres → Mes données</0>."} balises={[EM]} />
        </Section>

        <Section title={t("11. Réclamation")}>
          {t("La personne concernée par un traitement a le droit d'introduire une réclamation auprès de l'autorité de protection des données, celle du pays où elle vit ou celle de la France :")}<br/><br/>
          • <a href="https://www.cnil.fr/fr/plaintes" target="_blank" rel="noopener noreferrer" style={{ color:"#a5d6a7", textDecoration:"underline" }}>
            {t("CNIL — Commission Nationale de l'Informatique et des Libertés")}
          </a><br/>
          • <a href={`https://www.edpb.europa.eu/about-edpb/our-members_${langueActive()}`} target="_blank" rel="noopener noreferrer" style={{ color:"#a5d6a7", textDecoration:"underline" }}>
            {t("Autorités des autres pays de l'Union européenne et de l'Espace économique européen")}
          </a><br/>
          • <a href={`https://www.edoeb.admin.ch/${langueActive()}`} target="_blank" rel="noopener noreferrer" style={{ color:"#a5d6a7", textDecoration:"underline" }}>
            {t("Suisse : Préposé fédéral à la protection des données et à la transparence")}
          </a>
        </Section>

        <BackToSettings />
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// CGU — Conditions Générales d'Utilisation
// ════════════════════════════════════════════════════════════════════════════
export function CGU() {
  const navigate = useNavigate();
  return (
    <div>
      <PageHeader emoji="📜" title={t("Conditions Générales d'Utilisation")} subtitle={miseAJour("cgu")} />
      <div style={scroll}>

        <div style={{ ...card(), background:"rgba(33,150,243,0.06)", border:"1px solid rgba(33,150,243,0.2)" }}>
          <div style={{ fontSize:12, color:"#90caf9", lineHeight:1.6 }}>
            <T texte={"ℹ️ Les présentes CGU/CGV sont un document unique. Les sections 1 à 4, 6, 7, 10 à 18 constituent les <0>Conditions Générales d'Utilisation (CGU)</0> applicables à tout utilisateur. Les sections 5, 8 et 9 constituent les <0>Conditions Générales de Vente (CGV)</0> applicables aux abonnements Premium — <1>voir les CGV</1>."} balises={[GRAS, <span onClick={() => navigate("/cgv")} style={{ color:"#a5d6a7", textDecoration:"underline", cursor:"pointer" }} />]} />
          </div>
        </div>

        <Section title={t("1. Présentation de l'Application Mongazon360®")}>
          <T texte={"Mongazon360<0>®</0> est une application web (PWA), accessible sur mobile et sur navigateur, qui permet aux utilisateurs de suivre et d'optimiser l'entretien de leur gazon (ci-après l'« Application »). L'Application intègre un assistant conversationnel alimenté par intelligence artificielle et un système de diagnostic photo par IA."} balises={[MARQUE]} /><br/><br/>
          {t("L'Application s'adresse à toute personne physique agissant à titre non professionnel (ci-après l'« Utilisateur »), qu'elle dispose d'un compte gratuit (ci-après « Compte Free ») ou d'un compte payant par abonnement (ci-après « Compte Premium »).")}
        </Section>

        <Section title={t("2. Éditeur de l'Application")}>
          <T texte={"L'Application Mongazon360 est éditée par <0>{nom}</0> ({forme}), dont le siège est situé {adresse}, immatriculé sous le numéro SIRET {siret}."} vars={{ nom: EDITEUR.nom, forme: EDITEUR.forme, adresse: EDITEUR.adresse, siret: EDITEUR.siret }} balises={[FORT]} /><br/><br/>
          {t("Email de contact : {email}", { email: EDITEUR.email })}<br/>
          {t("Téléphone : {telephone}", { telephone: EDITEUR.telephone })}
        </Section>

        <Section title={t("3. Compte utilisateur")}>
          {t("L'accueil, les articles et un diagnostic photo d'essai sont accessibles sans compte. Pour utiliser le reste de l'Application Mongazon360, l'Utilisateur crée un compte utilisateur, à l'adresse https://mongazon360.fr/signup ou depuis l'application disponible sur Google Play :")}<br/><br/>
          <T texte={"<0>1/</0> en renseignant son adresse email (vérifiée par un code), un mot de passe robuste et, s'il le souhaite, son prénom, ou en se connectant via son compte Google ;"} balises={[GRAS]} /><br/>
          <T texte={"<0>2/</0> en acceptant les documents contractuels (CGU/CGV et politique de confidentialité)."} balises={[GRAS]} /><br/><br/>
          {t("L'Utilisateur pourra mettre à jour ses informations personnelles à tout moment depuis son espace utilisateur.")}<br/><br/>
          {t("Les identifiants de connexion sont personnels et confidentiels. L'Utilisateur est seul responsable de leur conservation et de leur protection contre la perte et l'accès non autorisé. Toute utilisation de l'Application réalisée à partir des identifiants de l'Utilisateur est réputée effectuée par ce dernier.")}<br/><br/>
          {t("L'Utilisateur s'engage à informer Mongazon360, par tout moyen et dans les meilleurs délais, en cas de vol ou de perte de ses identifiants, ou en cas de vol ou de perte de son terminal, pouvant permettre à un tiers d'accéder à l'Application par le biais de ses identifiants.")}<br/><br/>
          {t("L'Utilisateur peut supprimer son compte à tout moment depuis l'Application (Paramètres → Supprimer définitivement mon compte) : la suppression est immédiate. Il peut aussi la demander par email à l'adresse contact@mongazon360.fr : elle est faite sans retard, et au plus tard un mois après la demande. La suppression du compte met fin aussitôt à l'abonnement Premium en cours, sans remboursement de la période déjà payée, sauf rétractation (article 8 des CGV).")}<br/><br/>
          {t("Lorsque l'abonnement Premium aura été souscrit par l'intermédiaire de l'Apple App Store ou du Google Play Store, ces canaux de souscription étant rendus disponibles dans l'Application, la suppression du compte n'emportera pas résiliation de l'abonnement. L'Utilisateur devra procéder séparément à la résiliation de son abonnement depuis les réglages de la plateforme concernée, conformément à l'article 5d des présentes.")}<br/><br/>
          {t("En cas d'inactivité du compte pendant une durée de 24 mois, Mongazon360 adresse un email à l'Utilisateur pour l'informer de la suppression prochaine de son compte. En l'absence de réponse dans un délai de 45 jours, le compte et les données associées sont supprimés.")}
        </Section>

        <Section title={t("4. Documents contractuels")}>
          {t("Les documents contractuels (ci-après le « Contrat ») que l'Utilisateur est invité à accepter lors de la création de son compte sur l'Application sont les suivants :")}<br/><br/>
          {t("— les présentes CGU/CGV,")}<br/>
          {t("— la politique de confidentialité,")}<br/>
          {t("— le cas échéant, la confirmation de la commande de l'abonnement Premium adressée par email à l'Utilisateur.")}<br/><br/>
          {t("En cas de contradiction entre ces documents, le document de rang supérieur dans l'ordre ci-dessus prévaudra.")}
        </Section>

        <Section title={t("6. Description du service")}>
          <SubSection title={t("a. Fonctionnalités accessibles avec un Compte Free")}>
            {t("Le Compte Free permet notamment à l'Utilisateur de bénéficier des fonctionnalités suivantes :")}<br/><br/>
            {t("• création et gestion d'un profil gazon (questionnaire d'onboarding, type de gazon, sol, exposition) ;")}<br/>
            {t("• journalisation des interventions d'entretien ;")}<br/>
            {t("• calcul du GreenScore et participation au classement mensuel par ligues ;")}<br/>
            {t("• participation à la Ligue d'hiver (défi et quiz de la semaine, de novembre à janvier, article 6 g) ;")}<br/>
            {t("• recommandations de produits d'entretien avec liens d'affiliation ;")}<br/>
            {t("• partage social de l'état de son jardin ;")}<br/>
            {t("• notifications push et emails d'alerte et de conseil (alertes météo, conseils d'entretien, notifications de gamification).")}<br/><br/>
            {t("La liste des fonctionnalités accessibles dans le cadre du Compte Free est celle disponible au sein de l'Application à la date de son téléchargement par l'Utilisateur. Cette liste est fournie à titre indicatif et est susceptible d'évoluer à tout moment, sans préavis ni compensation, dans le cadre des mises à jour de l'Application. L'Éditeur se réserve le droit de modifier, suspendre ou supprimer certaines fonctionnalités gratuites, ou d'en soumettre l'accès à la souscription d'un abonnement Premium.")}
          </SubSection>

          <SubSection title={t("b. Fonctionnalités supplémentaires accessibles avec un Compte Premium")}>
            {t("En complément des fonctionnalités du Compte Free, le Compte Premium donne notamment accès aux fonctionnalités suivantes :")}<br/><br/>
            <T texte={"• assistant conversationnel <0>« Bob »</0>, alimenté par intelligence artificielle, répondant aux questions de l'Utilisateur sur l'entretien du gazon ;"} balises={[GRAS]} /><br/>
            {t("• diagnostic photo par IA permettant d'analyser une photo du gazon pour identifier les problèmes éventuels (maladies, carences, mauvaises herbes) et proposer des actions correctives ;")}<br/>
            {t("• recommandations personnalisées adaptées au profil gazon de l'Utilisateur.")}<br/><br/>
            {t("La liste des fonctionnalités accessibles dans le cadre du Compte Premium est celle disponible au sein de l'Application à la date de souscription de l'abonnement par l'Utilisateur. Cette liste est fournie à titre indicatif et est susceptible d'évoluer dans le cadre des mises à jour de l'Application. L'Éditeur se réserve le droit de modifier, enrichir ou remplacer certaines fonctionnalités Premium, sous réserve de maintenir un niveau de service globalement équivalent.")}
          </SubSection>

          <SubSection title={t("c. Fonctionnalités d'intelligence artificielle")}>
            {t("L'Application intègre des fonctionnalités reposant sur des technologies d'intelligence artificielle. Ces fonctionnalités fournissent des suggestions et recommandations destinées à faciliter l'entretien du gazon par l'Utilisateur. Elles ne se substituent pas à l'appréciation de l'Utilisateur et n'emportent aucune garantie de résultat.")}<br/><br/>
            {t("Lorsque l'Utilisateur utilise l'assistant conversationnel, il est informé qu'il échange avec un système d'intelligence artificielle et non avec une personne physique.")}<br/><br/>
            {t("Les données que l'Utilisateur transmet à l'assistant IA « Bob » et au système de diagnostic photo ne sont pas utilisées pour entraîner les modèles d'intelligence artificielle du prestataire technique (Groq Inc.).")}
          </SubSection>

          <SubSection title={t("d. Recommandations de produits et liens d'affiliation")}>
            {t("L'Application propose à l'Utilisateur des recommandations de produits d'entretien du gazon, sélectionnées en fonction de son profil gazon. Ces recommandations prennent la forme de liens vers des pages du site Amazon.fr présentant des produits correspondant à la catégorie d'entretien concernée (par exemple : engrais, traitements, matériel de tonte).")}<br/><br/>
            <T texte={"Ces liens sont des <0>liens d'affiliation</0> intégrés dans le cadre du Programme Partenaires Amazon. Mongazon360 perçoit une commission sur les achats remplissant les conditions requises, effectués par l'Utilisateur après avoir cliqué sur ces liens. Cette commission n'influence pas la sélection des catégories recommandées, qui est déterminée par le profil gazon de l'Utilisateur."} balises={[GRAS]} /><br/><br/>
            {t("Mongazon360 ne commercialise pas directement les produits affichés sur les pages Amazon. L'ordre d'affichage des produits sur le site Amazon est déterminé par Amazon selon ses propres critères de classement. L'achat est réalisé directement auprès d'Amazon ou du vendeur tiers référencé sur Amazon, qui est seul responsable de la vente, de la livraison, de la garantie et du service après-vente.")}<br/><br/>
            {ouvert("boutique") && <>
            {t("L'Application propose aussi des tondeuses de la marque LawnMaster, choisies selon le type de gazon, la surface et le budget indiqués par l'Utilisateur, avec des liens d'affiliation vers la boutique en ligne de leur fabricant (eu.cleva.com), par le réseau Awin. Mongazon360 perçoit une commission sur les achats remplissant les conditions requises, sans surcoût pour l'Utilisateur ; elle n'est comptée que si l'Utilisateur a accepté le cookie d'Awin (cf. Politique de cookies). L'achat est conclu avec la boutique, seule responsable de la vente, de la livraison, de la garantie et du service après-vente ; les prix affichés dans l'Application sont indicatifs.")}<br/><br/>
            </>}
            <T texte={"<0>Produits phytosanitaires :</0> l'Utilisateur est informé que certains produits accessibles via les pages Amazon vers lesquelles l'Application renvoie sont susceptibles de contenir des substances phytopharmaceutiques. Conformément à l'article L. 253-7, III du Code rural et de la pêche maritime, la mise sur le marché, la délivrance, l'utilisation et la détention de produits phytopharmaceutiques pour un usage non professionnel sont interdites depuis le 1er janvier 2019, à l'exception des produits de biocontrôle, des produits qualifiés à faible risque et des produits dont l'usage est autorisé dans le cadre de l'agriculture biologique (art. L. 253-7, IV). En pratique, les produits accessibles aux utilisateurs non professionnels portent la mention <1>« emploi autorisé dans les jardins » (EAJ)</1>. Il appartient à l'Utilisateur de vérifier, avant tout achat, que le produit relève de l'une de ces catégories autorisées."} balises={[<strong style={{ color:"#fbbf24" }} />, GRAS]} />
          </SubSection>

          <SubSection title={t("e. GreenScore")}>
            <T texte={"L'Application attribue à chaque Utilisateur un score dénommé <0>« GreenScore »</0>, reflétant son engagement dans l'entretien de son gazon. Le GreenScore repose sur l'accumulation de GreenPoints attribués pour les actions suivantes :"} balises={[GRAS]} /><br/><br/>
            {t("• connexion à l'Application (10 points, une fois par jour) ;")}<br/>
            {t("• actions d'entretien enregistrées dans l'Application (tonte, arrosage, engrais, désherbage, aération, scarification, traitement anti-mousse/fongicide, regarnissage/semis, biostimulant, verticut), chaque action étant assortie d'un nombre de points, d'un nombre maximal par période et d'un délai minimum entre deux enregistrements ;")}<br/>
            {t("• étapes d'un parcours de semis ou de regarnissage (sol préparé, semis) ;")}<br/>
            {t("• Ligue d'hiver : défi de la semaine (50 points) et quiz de la semaine (30 points), une fois par semaine chacun (article 6 g).")}<br/><br/>
            {t("De novembre à janvier, pendant le repos du gazon, seules la connexion du jour et la Ligue d'hiver rapportent des GreenPoints.")}<br/><br/>
            {t("Chaque GreenPoint est enregistré une seule fois sur le compte de l'Utilisateur, quel que soit l'appareil utilisé. Les GreenPoints totaux s'accumulent indéfiniment et ne sont pas remis à zéro.")}<br/><br/>
            {t("Le GreenScore ne constitue pas une évaluation de la personne de l'Utilisateur. Il vise exclusivement à animer l'engagement dans l'entretien du gazon et ne produit aucun effet juridique ni aucune décision à l'égard de l'Utilisateur.")}
          </SubSection>

          <SubSection title={t("f. Gamification : ligues et classement")}>
            <T texte={"L'Application intègre un système de classement mensuel organisé en cinq ligues : <0>Semis</0> (ligue de départ, tous les nouveaux utilisateurs), <0>Pousse</0> (top 50 % de Semis en fin de mois, 30 joueurs maximum), <0>Gazon</0> (top 50 % de Pousse, 20 joueurs maximum), <0>Champion</0> (top 50 % de Gazon, 10 joueurs maximum) et <0>Légende</0> (top 50 % de Champion, 5 joueurs maximum)."} balises={[GRAS]} /><br/><br/>
            {t("Le classement repose sur un score mensuel, distinct des GreenPoints totaux, calculé selon la formule suivante :")}<br/>
            <em>{t("score final = (GreenPoints du mois × coefficient de complétion du profil) + points de connexion")}</em>.<br/>
            {t("Seuls les GreenPoints accumulés entre le 1er et le dernier jour du mois comptent pour le classement mensuel.")}<br/><br/>
            {t("Le coefficient de complétion du profil varie en fonction du niveau de complétion du profil de l'Utilisateur : × 0,40 lorsque seul l'onboarding est terminé, jusqu'à × 1,00 lorsque le profil est complet et qu'un diagnostic photo a été réalisé (réservé Premium). Le coefficient maximal ne peut donc être atteint que par les titulaires d'un Compte Premium.")}<br/><br/>
            {t("Les points de connexion correspondent à 1 point par jour de connexion à l'Application au cours du mois (maximum de 30 ou 31 points selon le mois).")}<br/><br/>
            {t("Le classement est figé le dernier jour du mois à minuit. Les Utilisateurs classés dans le top 50 % de leur ligue sont promus à la ligue supérieure, les Utilisateurs classés entre 25 % et 50 % restent dans leur ligue, et les Utilisateurs classés dans les 25 % inférieurs sont relégués à la ligue inférieure. Les Utilisateurs de la ligue Semis ne peuvent pas être relégués et les Utilisateurs de la ligue Légende ne peuvent pas être promus.")}<br/><br/>
            {t("En cas d'égalité de score, les critères de départage s'appliquent dans l'ordre suivant : premièrement, le type de compte (Premium devant Free) ; deuxièmement, l'ancienneté (compte le plus ancien favorisé).")}<br/><br/>
            {t("Le 1er de chaque mois, le score mensuel de chaque Utilisateur est remis à zéro, les promotions et relégations de la période précédente sont appliquées et les points de connexion sont remis à zéro. Les GreenPoints totaux (paliers) ne sont pas remis à zéro et s'accumulent indéfiniment.")}<br/><br/>
            {t("La participation au classement implique que le prénom et le GreenScore de l'Utilisateur soient visibles par les autres Utilisateurs de la même ligue. L'Utilisateur en accepte le principe en acceptant les présentes CGU/CGV.")}<br/><br/>
            {t("Un nouvel Utilisateur inscrit en cours de mois intègre la ligue Semis avec un score de 0 et ne peut pas être relégué lors de son premier mois. En cas de passage d'un Compte Free à un Compte Premium en cours de mois, le coefficient de complétion du profil est recalculé immédiatement et le type de compte Premium s'applique au départage dès le lendemain.")}<br/><br/>
            <T texte={"<0>Profils simulés (bots) :</0> tant qu'une ligue compte moins de 10 utilisateurs réels actifs sur le mois, des profils simulés (bots) complètent automatiquement le classement. Les profils simulés sont nommés « Jardinier #001 », « Jardinier #002 », etc., et identifiés par un pictogramme distinctif <1>🤖</1>. Leurs scores sont générés aléatoirement dans une plage réaliste correspondant à la ligue. Les profils simulés ne génèrent jamais de promotion ou de relégation réelle. Ils sont supprimés automatiquement lorsque la ligue atteint 100 utilisateurs réels actifs sur le mois."} balises={[<strong style={{ color:"#90caf9" }} />, GRAS]} />
          </SubSection>

          <SubSection title={t("g. Ligue d'hiver 2026-2027 et dotation")}>
            <T texte={"Du dimanche 1er novembre 2026 au samedi 30 janvier 2027, pendant la pause du classement, l'Application propose la <0>Ligue d'hiver</0>, organisée par l'Éditeur (article 2). Chaque semaine, du dimanche au samedi (heure de Paris), l'Utilisateur peut relever un défi (un geste d'entretien ou une fonctionnalité de l'Application, qu'il déclare avoir fait) et répondre à un quiz de trois questions. Un défi ou un quiz qui n'a pas été fait pendant sa semaine ne peut plus l'être ensuite. Le quiz se fait en une seule tentative : une fois commencé, l'Utilisateur dispose d'une minute pour répondre aux trois questions ; une question sans réponse dans ce délai est comptée comme fausse, et le quiz compte comme fait dès qu'il est commencé. La Ligue d'hiver ne comporte pas de classement."} balises={[GRAS]} /><br/><br/>
            <T texte={"<0>Participation :</0> gratuite et sans obligation d'achat, ouverte à toute personne physique majeure résidant en France titulaire d'un Compte Free ou d'un Compte Premium. Sont exclus de la dotation les comptes de test et d'administration, l'Éditeur, les personnes qui participent à l'organisation de la Ligue d'hiver et les membres de leur foyer. Une seule participation est admise par personne : l'utilisation de plusieurs comptes ou de tout procédé automatisé entraîne l'exclusion."} balises={[FORT]} /><br/><br/>
            <T texte={"<0>GreenPoints et badge :</0> chaque défi rapporte 50 GreenPoints et chaque quiz 30 GreenPoints ; ils s'ajoutent aux GreenPoints totaux et ne comptent pas pour le classement mensuel. Le badge « Gardien de l'hiver 2026-2027 » récompense au moins 10 semaines sur 13 dont le défi et le quiz ont été faits ; il ne peut plus être obtenu après la saison."} balises={[FORT]} /><br/><br/>
            <T texte={"<0>Dotation :</0> le participant qui totalise le plus de points d'assiduité le samedi 30 janvier 2027 à 23 h 59 (heure de Paris) gagne un an d'abonnement Premium (valeur : 24,99 €). Un point est attribué pour chaque défi et pour chaque quiz faits pendant leur semaine, soit 26 points au maximum ; le nombre de bonnes réponses n'est pas pris en compte. En cas d'égalité, les critères de départage s'appliquent dans l'ordre suivant : premièrement, le type de compte constaté le 30 janvier 2027 à 23 h 59 (un compte disposant de l'accès Premium, par abonnement, essai ou Premium offert, passe devant un Compte Free) ; deuxièmement, l'ancienneté (compte le plus ancien favorisé). Le gagnant est désigné au plus tard le 7 février 2027 et prévenu par email, à l'adresse de son compte, au plus tard le 10 février 2027 ; sans réponse de sa part dans les 30 jours, la dotation est attribuée au participant suivant, désigné selon les mêmes règles. Si le gagnant est déjà abonné, les douze prochains mois de son abonnement lui sont offerts. La dotation est personnelle : elle ne peut être ni échangée contre sa valeur en argent, ni cédée."} balises={[FORT]} /><br/><br/>
            <T texte={"<0>Données :</0> les défis faits et les réponses au quiz sont conservés jusqu'au 31 juillet 2027, puis supprimés. Le prénom du gagnant n'est publié qu'avec son accord. L'Éditeur peut modifier ou interrompre la Ligue d'hiver en cas de force majeure ou de fraude ; les Utilisateurs en sont alors informés dans l'Application."} balises={[FORT]} />
          </SubSection>

          {ouvert("trouverUnPro", "demandes") && <SubSection title={t("h. « Trouver un pro » : mise en relation avec un paysagiste")}>
            {t("Sur la page « Trouver un pro » (mongazon360.fr/trouver-un-pro), une personne majeure peut décrire les travaux souhaités pour un jardin situé en France métropolitaine, avec ou sans compte. Une fois confirmée par email, sa demande est proposée à des entreprises partenaires de son secteur ; {n} au plus peuvent l'accepter et l'appeler. Le service est gratuit pour elle et ne l'engage à rien.", { n: PRO.n })}<br/><br/>
            <T texte={"<0>Rôle de Mongazon360 :</0> Mongazon360 transmet la demande et n'est pas partie au contrat conclu avec l'entreprise. Le devis, les travaux, leur paiement, les garanties et l'assurance relèvent de l'entreprise seule. Avant d'ouvrir le service à une entreprise, Mongazon360 vérifie son activité dans l'annuaire officiel des entreprises, son assurance de responsabilité civile professionnelle et, pour les traitements, son agrément. Mongazon360 ne garantit ni la disponibilité d'une entreprise, ni le résultat des travaux."} balises={[FORT]} /><br/><br/>
            <T texte={"<0>Choix des entreprises et rémunération :</0> chaque entreprise paie à Mongazon360 un prix fixe par demande acceptée, jamais une part des travaux. La demande est proposée d'abord aux entreprises qui font le plus de travaux demandés, puis à celles qui ont reçu le moins de demandes au cours des 30 derniers jours, puis aux plus proches. Aucune ne peut payer pour passer devant."} balises={[FORT]} /><br/><br/>
            <T texte={"<0>Avantage Premium :</0> pour une demande envoyée du {debut} au {fin}, un an d'accès Premium est offert dès que l'appel d'une entreprise est confirmé, par elle ou par la personne ; si aucune entreprise n'a accepté la demande après cinq jours ouvrés, un mois est offert. L'avantage est donné au Compte qui porte l'adresse email de la demande, une seule fois par foyer, sans moyen de paiement ni renouvellement ; un Compte déjà abonné reçoit un crédit équivalent, déduit de ses prochaines factures. Il n'est ni cessible ni convertible en argent, et peut être refusé en cas d'abus (demandes fictives, adresses multiples)."}
              vars={{ debut: leJour(PRO.debut), fin: leJour(PRO.fin) }} balises={[FORT]} /><br/><br/>
            <T texte={"<0>Réclamation :</0> toute difficulté avec une entreprise peut être signalée à contact@mongazon360.fr ; Mongazon360 peut suspendre une entreprise qui ne tient pas ses engagements. La personne peut aussi saisir le médiateur de la consommation dont relève l'entreprise."} balises={[FORT]} />
          </SubSection>}
        </Section>

        <Section title={t("7. Évolution du service")}>
          {t("Mongazon360 se réserve la possibilité de faire évoluer les fonctionnalités de l'Application, notamment d'ajouter, de modifier ou de supprimer des fonctionnalités, ou de faire évoluer leurs caractéristiques.")}<br/><br/>
          {t("Concernant les abonnements Premium en cours, l'Utilisateur est informé par courrier électronique de toute modification de nature à dégrader ou diminuer de manière substantielle les fonctionnalités du service, au moins un mois avant la mise en œuvre de la modification. L'Utilisateur pourra dans ce cas résilier son abonnement dans les conditions prévues à l'article 5 des présentes.")}
        </Section>

        <Section title={t("10. Obligations de Mongazon360")}>
          {t("Mongazon360 s'engage à apporter toute la diligence et tout le soin nécessaires à la fourniture d'un service de qualité et à tenir informé l'Utilisateur des difficultés ou incidents pouvant survenir lors du fonctionnement de l'Application.")}<br/><br/>
          {t("Mongazon360 fournit les mises à jour nécessaires au maintien de la conformité du service numérique pendant toute la durée de sa fourniture, conformément à l'article L. 224-25-25 du Code de la consommation.")}<br/><br/>
          {t("Mongazon360 met en œuvre les mesures techniques et organisationnelles appropriées afin de garantir la sécurité de l'Application et des données des Utilisateurs.")}<br/><br/>
          {t("Mongazon360 ne garantit pas la compatibilité totale de l'Application avec l'ensemble des terminaux, systèmes d'exploitation ou navigateurs utilisés par l'Utilisateur. Il appartient à l'Utilisateur de vérifier la compatibilité de son environnement numérique avec l'Application.")}
        </Section>

        <Section title={t("11. Obligations de l'Utilisateur")}>
          {t("L'Utilisateur s'engage à utiliser l'Application conformément à sa destination et aux présentes CGU/CGV.")}<br/><br/>
          {t("L'Application est destinée à un usage strictement personnel. L'Utilisateur s'interdit d'en faire un usage commercial, professionnel ou collectif.")}<br/><br/>
          <T texte={"L'Utilisateur demeure seul responsable de l'adéquation de l'Application avec ses besoins. Il est également seul responsable de l'utilisation qu'il fait de l'Application, des finalités pour lesquelles il l'utilise, de l'utilisation des résultats fournis par les fonctionnalités de l'Application ainsi que des contenus qu'il met en ligne sur l'Application. <0>Les informations fournies par l'Application ne se substituent pas aux conseils d'un professionnel du jardinage ou de l'agronomie.</0>"} balises={[<strong style={{ color:"#fbbf24" }} />]} /><br/><br/>
          {t("L'Utilisateur s'engage à ne pas utiliser l'Application aux fins d'entraver ou d'altérer son fonctionnement, notamment en l'encombrant volontairement ou involontairement par le transfert intempestif de contenus, en dehors des cas d'utilisation prévus.")}<br/><br/>
          {t("L'Utilisateur s'engage à ne pas tenter d'accéder de manière non autorisée aux systèmes informatiques de Mongazon360, ni de procéder à l'extraction ou la réutilisation non autorisée des données de l'Application.")}<br/><br/>
          {t("L'Utilisateur s'engage à ce que les contenus qu'il met en ligne sur l'Application (photos, messages adressés au chatbot, informations de profil) ne contreviennent pas aux lois et réglementations en vigueur, et notamment :")}<br/><br/>
          {t("• ne portent pas atteinte aux droits des tiers, en particulier aux droits de propriété intellectuelle et aux droits de la personnalité ;")}<br/>
          {t("• ne contiennent aucun contenu illicite, diffamatoire, injurieux, discriminatoire, violent ou contraire à l'ordre public et aux bonnes mœurs.")}
        </Section>

        <Section title={t("12. Propriété intellectuelle")}>
          {t("L'Application Mongazon360, ses composants logiciels, son interface graphique, ses contenus rédactionnels, ses bases de données ainsi que l'ensemble des éléments qui la composent sont protégés par les dispositions du Code de la propriété intellectuelle et par toute législation applicable en matière de propriété intellectuelle.")}<br/><br/>
          <T texte={"Mongazon360<0>®</0> est par ailleurs une marque de l'Union européenne n° 019373252, déposée le 30 mai 2026 et enregistrée le 22 septembre 2026 à l'EUIPO (Classes 9, 42, 44), protégée sur 27 pays de l'Union européenne."} balises={[MARQUE]} /><br/><br/>
          {t("L'Utilisateur reconnaît que les présentes CGU/CGV ne lui confèrent aucun droit de propriété intellectuelle sur l'Application. La mise à disposition de l'Application dans les conditions prévues aux présentes ne saurait être analysée comme la cession d'un quelconque droit de propriété intellectuelle, au sens du Code de la propriété intellectuelle.")}<br/><br/>
          {t("L'Utilisateur s'engage à ne pas reproduire, copier, modifier, adapter, distribuer, représenter ou exploiter de quelque manière que ce soit tout ou partie de l'Application, de ses contenus ou de ses fonctionnalités, sans l'autorisation préalable et écrite de Mongazon360.")}<br/><br/>
          {t("L'Utilisateur demeure titulaire des droits sur les contenus qu'il met en ligne sur l'Application (photos de gazon, informations de profil). Aucune disposition des présentes ne le prive des droits que l'Utilisateur détient sur son propre contenu.")}<br/><br/>
          {t("En mettant en ligne ces contenus, l'Utilisateur concède à Mongazon360 une licence non exclusive, transférable, sous-licenciable, gratuite et mondiale pour héberger, utiliser, modifier, exécuter, copier, représenter. Cette licence prend fin à la suppression du contenu des systèmes de Mongazon360.")}
        </Section>

        <Section title={t("13. Responsabilité")}>
          <SubSection title={t("a. Responsabilité de Mongazon360")}>
            {t("Mongazon360 est soumise à une obligation générale de moyens dans le cadre de la fourniture du service.")}<br/><br/>
            {t("Conformément à l'article L. 221-15 du Code de la consommation, Mongazon360 est responsable de plein droit à l'égard de l'Utilisateur de la bonne exécution des obligations résultant du Contrat conclu à distance. Toutefois, elle peut s'exonérer de tout ou partie de sa responsabilité en apportant la preuve que l'inexécution ou la mauvaise exécution du Contrat est imputable soit à l'Utilisateur, soit au fait, imprévisible et insurmontable, d'un tiers au Contrat, soit à un cas de force majeure.")}<br/><br/>
            {t("Mongazon360 met en œuvre tous les efforts raisonnables pour assurer la disponibilité de l'Application. Mongazon360 pourra interrompre l'accès à l'Application, occasionnellement, pour des travaux de maintenance ou d'amélioration. Mongazon360 ne saurait être tenue responsable des interruptions liées à un dysfonctionnement du réseau Internet, à une défaillance de l'environnement numérique de l'Utilisateur ou à tout événement échappant à son contrôle.")}<br/><br/>
            <T texte={"<0>Fonctionnalités IA :</0> les fonctionnalités d'intelligence artificielle intégrées à l'Application (assistant conversationnel « Bob », diagnostic photo, recommandations) fournissent des résultats à titre informatif. Ces résultats sont générés automatiquement à partir des données fournies par l'Utilisateur et d'une base de connaissances. Mongazon360 ne garantit pas l'exactitude, l'exhaustivité ou la pertinence des résultats produits par ces fonctionnalités. L'Utilisateur reste seul juge de l'opportunité de suivre les recommandations formulées."} balises={[<strong style={{ color:"#fbbf24" }} />]} />
          </SubSection>

          <SubSection title={t("b. Responsabilité de l'Utilisateur")}>
            {t("L'Utilisateur demeure seul responsable de l'adéquation de l'Application avec ses besoins. Il est également seul responsable de l'utilisation qu'il fait de l'Application, des finalités pour lesquelles il l'utilise, de l'utilisation des résultats fournis par les fonctionnalités de l'Application ainsi que des contenus qu'il met en ligne sur l'Application.")}<br/><br/>
            {t("L'Utilisateur assume et garantit Mongazon360 contre l'ensemble des risques et conséquences liés à un contenu ne respectant pas les présentes CGU/CGV.")}
          </SubSection>
        </Section>

        <Section title={t("14. Force majeure")}>
          {t("Mongazon360 ne pourra être tenue pour responsable de tout retard ou manquement dans l'exécution de l'une quelconque de ses obligations au titre du présent Contrat, si ledit retard ou manquement est dû à la survenance d'un cas de force majeure habituellement reconnu par la jurisprudence des cours et tribunaux français.")}<br/><br/>
          {t("Nonobstant les cas de force majeure habituellement reconnus par la jurisprudence des cours et tribunaux français, de convention expresse entre les parties, sont considérés comme cas de force majeure : les actes de terrorisme, les guerres, les grèves totales ou partielles et lock-out d'entreprises tierces impactant la prestation, les intempéries, épidémies, blocage des voies de circulation, des moyens de transports ou d'approvisionnement pour quelque raison que ce soit, pandémie, tremblement de terre, incendie, tempête, inondation, dégât des eaux, les restrictions gouvernementales ou légales, modifications légales ou réglementaires, le blocage des télécommunications.")}<br/><br/>
          {t("L'Utilisateur souhaitant invoquer un cas de force majeure devra le notifier à Mongazon360 par tout moyen dans les meilleurs délais dès qu'il aura connaissance d'un tel événement. Dès lors que les effets consécutifs à l'événement de force majeure invoqué auront disparu, Mongazon360 en informera, sans délai, l'Utilisateur par tout moyen et reprendra immédiatement l'exécution de ses obligations.")}<br/><br/>
          {t("En cas de persistance des effets consécutifs à l'événement constituant un cas de force majeure pendant plus d'un (1) mois, les parties conviennent que le présent Contrat pourra être résilié de plein droit sur l'initiative de la partie la plus diligente. L'Utilisateur sera alors remboursé au prorata de la période d'abonnement restant à courir.")}
        </Section>

        <Section title={t("15. Résiliation")}>
          {t("En cas de manquement par une partie à l'une de ses obligations au titre des présentes, l'autre partie aura la faculté, 15 jours après une mise en demeure écrite (email ou courrier) restée sans effet, de mettre fin au Contrat de plein droit sans préjudice de tout dommage et intérêt auquel elle pourrait prétendre du fait des manquements invoqués.")}
        </Section>

        <Section title={t("16. Données personnelles")}>
          <T texte={"Dans le cadre de l'utilisation de l'Application, Mongazon360 est amenée à réaliser des traitements de données personnelles en qualité de responsable de traitement. Les règles relatives à la protection des données personnelles sont prévues dans la <0>Politique de confidentialité</0> accessible depuis l'Application."} balises={[<span onClick={() => navigate("/confidentialite")} style={{ color:"#a5d6a7", textDecoration:"underline", cursor:"pointer" }} />]} />
        </Section>

        <Section title={t("17. Dispositions diverses")}>
          {t("Chacune des clauses des présentes CGU/CGV doit être interprétée, dans toute la mesure du possible, de manière à ce qu'elle soit validée au regard du droit qui lui est applicable. Si l'une quelconque des stipulations des présentes se révèle être illégale, nulle ou inopposable par toute juridiction ou autorité administrative compétente aux termes d'une décision exécutoire, cette stipulation sera réputée non écrite, sans altérer la validité des autres stipulations et sera remplacée par une stipulation valable d'effet équivalent.")}<br/><br/>
          {t("Le fait pour une partie de ne pas se prévaloir d'une disposition quelconque des présentes CGU/CGV ne vaudra en aucun cas renonciation à son droit d'exiger le respect de chacune de ses clauses et conditions.")}<br/><br/>
          {t("Mongazon360 se réserve le droit de modifier les présentes CGU/CGV à tout moment. Les modifications prennent effet à la date de leur mise en ligne sur l'Application. L'Utilisateur est informé de toute modification substantielle par tout moyen approprié. La poursuite de l'utilisation de l'Application après notification de la modification vaut acceptation des nouvelles CGU/CGV. En cas de désaccord, l'Utilisateur peut résilier son compte dans les conditions prévues à l'article 15 des présentes.")}<br/><br/>
          {t("Mongazon360 est également autorisé à céder le Contrat à tout cessionnaire de son choix. En cas de cession du présent Contrat par Mongazon360, l'Utilisateur accepte que Mongazon360 ne soit pas tenu solidairement de la bonne exécution du Contrat par le cessionnaire. L'Utilisateur sera informé de toute cession par email. En cas de désaccord, l'Utilisateur pourra résilier son compte dans les conditions prévues à l'article 15.")}<br/><br/>
          {t("Toute cession, subrogation, substitution ou autre forme de transmission du présent Contrat par l'Utilisateur est interdite sauf accord préalable écrit de Mongazon360.")}
        </Section>

        <Section title={t("18. Droit applicable — Médiation — Juridiction compétente")}>
          {t("La version française des présentes CGU/CGV fait foi et prime sur toute autre version rédigée en langue étrangère. Le Contrat est régi par le droit français. L'Utilisateur consommateur qui réside dans un autre pays garde toutefois la protection que lui donnent les règles impératives de la loi de ce pays, auxquelles le Contrat ne peut pas déroger.")}<br/><br/>
          {t("Conformément aux articles L. 611-1 et suivants du Code de la consommation, l'Utilisateur a le droit de recourir gratuitement à un médiateur de la consommation en vue de la résolution amiable d'un litige l'opposant à Mongazon360.")}<br/><br/>
          <strong style={{ color:"#a5d6a7" }}>{t("Mongazon360 adhère au service du médiateur suivant :")}</strong><br/>
          {t("CM2C — Centre de la Médiation et de la Consommation de Conciliateurs de Justice")}<br/>
          {t("49 Rue de Ponthieu, 75008 Paris")}<br/>
          <a href="https://www.cm2c.net" target="_blank" rel="noopener noreferrer" style={{ color:"#a5d6a7", textDecoration:"underline" }}>www.cm2c.net</a><br/><br/>
          {t("Après démarche préalable écrite de l'Utilisateur auprès de Mongazon360 restée infructueuse, le service du médiateur peut être saisi pour tout litige de consommation dont le règlement n'aurait pas abouti.")}<br/><br/>
          {t("En cas de litige non réglé amiablement, la compétence est attribuée au tribunal du lieu de résidence du défendeur, conformément à l'article 42 du Code de procédure civile, ou, au choix de l'Utilisateur, au lieu d'exécution du service, conformément à l'article 46 du Code de procédure civile. L'Utilisateur consommateur peut toujours saisir les tribunaux du lieu où il réside, y compris dans un autre pays.")}
        </Section>

        <BackToSettings />
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// CGV — Conditions Générales de Vente
// ════════════════════════════════════════════════════════════════════════════
export function CGV() {
  const navigate = useNavigate();
  return (
    <div>
      <PageHeader emoji="💳" title={t("Conditions Générales de Vente")} subtitle={miseAJour("cgv")} />
      <div style={scroll}>

        <div style={{ ...card(), background:"rgba(33,150,243,0.06)", border:"1px solid rgba(33,150,243,0.2)" }}>
          <div style={{ fontSize:12, color:"#90caf9", lineHeight:1.6 }}>
            <T texte={"ℹ️ Les présentes CGV s'appliquent à la souscription d'un abonnement Premium à l'application Mongazon360<0>®</0>, au plan annuel personnalisé inclus dans Premium (article 7 bis) et au programme de parrainage (article 7 ter). Elles complètent les <1>Conditions Générales d'Utilisation</1> qui restent applicables."} balises={[MARQUE, <span onClick={() => navigate("/cgu")} style={{ color:"#a5d6a7", textDecoration:"underline", cursor:"pointer" }} />]} />
          </div>
        </div>

        <div style={{ ...card(), background:"rgba(245,158,11,0.05)", border:"1px solid rgba(245,158,11,0.25)" }}>
          <div style={{ fontSize:12, color:"#fbbf24", lineHeight:1.6 }}>
            ⚠️ <strong>{t("Canal de souscription actuellement disponible")}</strong><br/><br/>
            <span style={{ color:"#e8f5e9" }}>
              {t("À ce jour, la souscription à l'abonnement Premium s'effectue exclusivement depuis le site web ou l'application web, le paiement étant traité par Stripe.")}<br/><br/>
              {t("Les stipulations des présentes visant la souscription par l'intermédiaire de l'Apple App Store ou du Google Play Store s'appliqueront lorsque ces canaux de souscription seront rendus disponibles dans l'Application. Elles sont sans objet tant que tel n'est pas le cas.")}
            </span>
          </div>
        </div>

        <Section title={t("5. Souscription à l'abonnement Premium")}>
          <SubSection title={t("a. Formation du contrat")}>
            {t("L'abonnement Premium souscrit par l'Utilisateur depuis l'Application constitue un contrat conclu à distance, au sens de l'article L. 221-1 du Code de la consommation.")}<br/><br/>
            {t("L'Utilisateur reconnaît avoir pris connaissance, avant de s'engager, du contenu du présent Contrat, lequel prévoit les informations précontractuelles obligatoires visées à l'article L. 221-5 du Code de la consommation.")}<br/><br/>
            {t("L'Utilisateur accepte de recevoir un exemplaire du présent Contrat de manière électronique.")}<br/><br/>
            <T texte={"<0>Lorsque l'abonnement est souscrit depuis le site web ou l'application web</0>, les étapes de la commande sont les suivantes :"} balises={[FORT]} /><br/><br/>
            {t("1° Depuis la page « Choisir son niveau », sélection de l'abonnement Premium et de sa durée (mensuelle ou annuelle) ;")}<br/>
            {t("2° Prise de connaissance et acceptation des présentes CGV, et demande expresse que Premium démarre dès le paiement (cases à cocher), sans perte du droit de rétractation (article 8), les CGU et la politique de confidentialité ayant été acceptées à la création du compte ;")}<br/>
            <T texte={"3° Clic sur le bouton <0>« 💳 S'abonner — [montant][période] »</0>, qui ouvre la page de paiement sécurisée de Stripe ;"} balises={[GRAS]} /><br/>
            {t("4° Saisie des informations de paiement et confirmation du paiement sur cette page.")}<br/><br/>
            {t("Jusqu'à l'étape du paiement, l'Utilisateur peut modifier sa commande, notamment les éventuelles erreurs commises lors de la saisie de ses données, en retournant sur les écrans précédents. L'acceptation définitive de la commande s'effectue en confirmant le paiement.")}<br/><br/>
            <strong style={{ color:"#a5d6a7" }}>{t("Lorsque l'abonnement est souscrit par l'intermédiaire de l'Apple App Store ou du Google Play Store :")}</strong><br/><br/>
            {t("L'Utilisateur sélectionne l'abonnement souhaité et sa durée depuis l'Application. La souscription est finalisée par l'Utilisateur via l'interface de paiement native de la plateforme concernée (Apple In-App Purchase ou Google Play Billing). En confirmant l'achat sur cette interface, l'Utilisateur accepte les présentes CGU/CGV et la politique de confidentialité de MONGAZON360. La transaction est traitée et encaissée par la plateforme, conformément aux conditions générales propres à celle-ci. MONGAZON360 n'a pas accès aux données de paiement de l'Utilisateur dans le cadre de cette transaction.")}<br/><br/>
            {t("Que l'abonnement soit souscrit sur les stores ou depuis l'application, une confirmation de la commande est adressée à l'Utilisateur par email. Lorsque l'abonnement est souscrit via l'Apple App Store ou le Google Play Store, un reçu est également émis par la plateforme concernée. L'Utilisateur peut accéder au détail de sa commande depuis son espace utilisateur, et le cas échéant, depuis les réglages de la plateforme.")}<br/><br/>
            {t("Mongazon360 se réserve la faculté de bloquer une commande, notamment en cas de suspicion de fraude ou de fraude avérée.")}
          </SubSection>

          <SubSection title={t("b. Conditions financières")}>
            {t("Le tarif de l'abonnement Premium en vigueur est celui indiqué sur l'Application lors de la commande.")}<br/><br/>
            {t("Le tarif est indiqué toutes taxes comprises.")}<br/><br/>
            {t("Le prix est payable en intégralité au moment de la commande.")}<br/><br/>
            {t("Le moyen de paiement applicable dépend du canal de souscription :")}<br/><br/>
            <T texte={"• lorsque l'abonnement est souscrit depuis le site web ou l'application web, le paiement est effectué par carte bancaire par l'intermédiaire du prestataire de paiement <0>Stripe</0> ;"} balises={[GRAS]} /><br/>
            {t("• lorsque l'abonnement est souscrit par l'intermédiaire de l'Apple App Store, le paiement est effectué via le système Apple In-App Purchase, selon les modalités et moyens de paiement acceptés par Apple ;")}<br/>
            {t("• lorsque l'abonnement est souscrit par l'intermédiaire du Google Play Store, le paiement est effectué via le système Google Play Billing, selon les modalités et moyens de paiement acceptés par Google.")}<br/><br/>
            {t("Lorsque le paiement est traité par l'Apple App Store ou le Google Play Store, la transaction est encaissée par la plateforme concernée pour le compte de MONGAZON360. MONGAZON360 n'est pas responsable des incidents de paiement imputables à la plateforme ou au moyen de paiement enregistré par l'Utilisateur auprès de celle-ci.")}<br/><br/>
            {t("MONGAZON360 peut proposer des tarifs préférentiels. Les conditions et la durée de ces avantages sont présentées sur l'Application ou communiquées à l'Utilisateur par tout autre moyen.")}<br/><br/>
            {t("L'Utilisateur est informé et consent à recevoir la facture correspondant à sa commande au format électronique.")}<br/><br/>
            <T texte={"<0>Révision tarifaire :</0> le tarif de l'abonnement pourra être révisé à l'initiative de MONGAZON360 à la date anniversaire de l'abonnement. Toute modification du tarif fera l'objet d'une information écrite adressée à l'Utilisateur au moins un (1) mois avant la date d'application de la modification. En cas de désaccord, l'Utilisateur pourra résilier son abonnement dans les conditions prévues au présent article. Lorsque l'abonnement a été souscrit par l'intermédiaire de l'Apple App Store, l'augmentation de prix est soumise aux règles propres à cette plateforme ; en particulier, dans les cas prévus par Apple, l'Utilisateur sera invité à consentir expressément au nouveau tarif, faute de quoi le renouvellement automatique sera désactivé à l'issue de la période en cours. Lorsque l'abonnement a été souscrit par l'intermédiaire du Google Play Store, l'Utilisateur sera informé de la modification de prix conformément aux conditions applicables de la plateforme."} balises={[GRAS]} />
          </SubSection>

          <SubSection title={t("c. Durée et renouvellement")}>
            {t("L'abonnement Premium prend effet à la date du paiement.")}<br/><br/>
            <T texte={"<0>Abonnement mensuel :</0> sans durée minimale d'engagement, il se renouvelle automatiquement chaque mois, à la même date, jusqu'à sa résiliation."} balises={[FORT]} /><br/><br/>
            <T texte={"<0>Abonnement annuel :</0> conclu pour une durée d'un an, il se renouvelle automatiquement par périodes d'un an, sauf résiliation. Le renouvellement est facturé au tarif annuel en vigueur, sans l'éventuel tarif préférentiel de la première année (article 5 b)."} balises={[FORT]} /><br/><br/>
            <T texte={"<0>Abonnement annuel hors de France :</0> lorsque le jardin de l'Utilisateur ou son adresse de paiement se trouve dans un autre pays, l'abonnement annuel ne se renouvelle pas. Il prend fin de lui-même au bout d'un an, sans démarche ni autre paiement, et un email propose à l'Utilisateur de le reprendre."} balises={[FORT]} /><br/><br/>
            <strong style={{ color:"#a5d6a7" }}>{t("Lorsque l'abonnement est souscrit depuis le site web ou l'application web (PWA) :")}</strong><br/>
            {t("L'Utilisateur peut résilier son abonnement à tout moment, sans préavis, jusqu'à la date de son renouvellement. La résiliation prend effet à la fin de la période en cours, déjà payée, et l'abonnement n'est pas renouvelé (article 5 d).")}<br/><br/>
            <strong style={{ color:"#a5d6a7" }}>{t("Lorsque l'abonnement est souscrit par l'intermédiaire de l'Apple App Store ou du Google Play Store :")}</strong><br/>
            {t("Le renouvellement automatique peut être désactivé par l'Utilisateur à tout moment depuis les réglages de la plateforme concernée (Réglages > [identifiant Apple] > Abonnements sur iOS, ou Google Play > Paiements et abonnements sur Android). La désactivation du renouvellement automatique prend effet à l'issue de la période d'abonnement en cours. Pour les abonnements souscrits via l'Apple App Store, les conditions d'utilisation de la plateforme imposent que le renouvellement automatique soit désactivé avant un délai défini par Apple précédant la fin de la période en cours, faute de quoi la période suivante sera facturée. L'Utilisateur est invité à consulter les conditions d'utilisation de l'App Store pour connaître le délai exact applicable. Les modalités de résiliation prévues ci-dessus pour le canal web ne s'appliquent pas aux abonnements souscrits via les stores.")}<br/><br/>
            <T texte={"<0>Rappel avant le renouvellement de l'abonnement annuel :</0> conformément à l'article L. 215-1 du Code de la consommation, Mongazon360 informe l'Utilisateur dont l'abonnement se renouvelle, par email, au plus tôt trois mois et au plus tard un mois avant la fin de chaque période annuelle, de la possibilité de ne pas reconduire l'abonnement et de la date jusqu'à laquelle il peut le résilier."} balises={[GRAS]} />
          </SubSection>

          <SubSection title={t("d. Résiliation de l'abonnement par l'Utilisateur")}>
            {t("L'Utilisateur peut résilier son abonnement Premium à tout moment. La résiliation prend effet à la fin de la période d'abonnement en cours. L'Utilisateur conserve l'accès aux fonctionnalités Premium jusqu'à cette date.")}<br/><br/>
            <strong style={{ color:"#a5d6a7" }}>{t("Modalités de résiliation :")}</strong><br/><br/>
            <T texte={"• en ligne, à tout moment et sans connexion : <0>« Résilier mon contrat »</0>, en bas des pages du site et de l'accueil de l'Application (mongazon360.fr/resilier). L'Utilisateur indique son nom, l'adresse email de son compte, le contrat et la fin souhaitée, vérifie sa demande, puis appuie sur <0>« Confirmer la résiliation »</0>. Un accusé de réception, qui reprend le contenu, la date et l'heure de sa déclaration ainsi que la date de fin de l'abonnement, lui est envoyé aussitôt par email ;"} balises={[EM]} /><br/>
            <T texte={"• depuis l'Application : <0>Paramètres → Gérer ou résilier mon abonnement</0> (portail sécurisé de Stripe) ;"} balises={[EM]} /><br/>
            {t("• par courrier électronique adressé à : {email} ;", { email: EDITEUR.email })}<br/>
            {t("• lorsque l'abonnement a été souscrit par l'intermédiaire de l'Apple App Store, depuis les réglages de l'appareil (Réglages > [identifiant Apple] > Abonnements), conformément aux conditions de la plateforme ;")}<br/>
            {t("• lorsque l'abonnement a été souscrit par l'intermédiaire du Google Play Store, depuis l'application Google Play (Paiements et abonnements > Abonnements), conformément aux conditions de la plateforme.")}<br/><br/>
            {t("L'Utilisateur peut demander une date de fin plus lointaine : l'abonnement se renouvelle alors normalement (article 5 c) et s'arrête à la fin de la période où tombe cette date. Il peut aussi demander que l'abonnement s'arrête tout de suite, pour un motif légitime : le Prestataire lui répond sous deux jours ouvrés et, si ce motif est retenu, l'abonnement s'arrête à la date de sa déclaration et la période non utilisée lui est remboursée.")}<br/><br/>
            {t("L'Utilisateur est informé que, pour les abonnements souscrits via l'Apple App Store ou le Google Play Store, la résiliation effectuée depuis l'espace utilisateur de l'Application ou par courrier électronique ne dispense pas de la désactivation du renouvellement automatique depuis les réglages de la plateforme concernée, cette dernière étant seule compétente pour interrompre le prélèvement.")}<br/><br/>
            {t("À l'issue de l'abonnement, le compte de l'Utilisateur est automatiquement basculé en Compte Free. Les données générées par l'Utilisateur dans le cadre de l'utilisation des fonctionnalités Premium (notamment l'historique des diagnostics photo, les recommandations personnalisées et les échanges avec l'assistant conversationnel « Bob ») sont conservées et restent consultables depuis le Compte Free, dans les conditions prévues par la politique de confidentialité, jusqu'à la suppression du compte par l'Utilisateur.")}
          </SubSection>
        </Section>

        <Section title={t("7 bis. Plan annuel personnalisé")}>
          {t("Le plan annuel personnalisé est un contenu numérique : les douze mois d'entretien du gazon de l'Utilisateur pour l'année indiquée, établis à partir des informations de son profil (zone, sol, type de gazon, équipement) et des règles d'entretien de l'Application. Les dates qu'il contient sont indicatives.")}<br/><br/>
          <T texte={"<0>Accès :</0> le plan est inclus dans l'abonnement Premium, sans supplément. Il est accessible dans l'Application (Mon gazon → Mon plan gazon) et téléchargeable en PDF pendant toute la durée de l'accès Premium. Un plan acheté à l'unité lorsque cette vente existait reste accessible tant que le compte de l'Utilisateur est actif."} balises={[FORT]} />
        </Section>

        <Section title={t("7 ter. Parrainage et codes créateurs")}>
          {t("Chaque Utilisateur dispose d'un code de parrainage personnel (Mon Gazon → Parraine tes amis). Des créateurs de contenu partenaires peuvent également disposer d'un code.")}<br/><br/>
          <T texte={"<0>Filleul :</0> l'Utilisateur qui s'inscrit avec un code (lien de parrainage ou saisie dans les 7 jours qui suivent l'inscription) bénéficie d'un mois d'accès Premium offert, sans engagement ni moyen de paiement. Un seul code peut être utilisé par compte, et pas son propre code."} balises={[FORT]} /><br/><br/>
          <T texte={"<0>Parrain :</0> le parrain reçoit un mois d'accès Premium offert pour chaque filleul ayant utilisé l'Application au moins deux jours différents, dans la limite de douze mois par période de douze mois. S'il est abonné Premium, ce mois prend la forme d'un crédit équivalent au prix d'un mois d'abonnement, déduit de ses prochaines factures."} balises={[FORT]} /><br/><br/>
          {ouvert("trouverUnPro", "partenaires") && <><T texte={"<0>Client d'un paysagiste partenaire :</0> l'Utilisateur qui s'inscrit avec le lien envoyé par une entreprise partenaire de « Trouver un pro » bénéficie d'un an d'accès Premium offert, sans engagement, sans moyen de paiement et sans renouvellement, aux mêmes conditions que le filleul (un seul code par compte, dans les 7 jours qui suivent l'inscription). Une entreprise peut l'offrir à {parAn} clients par période de douze mois."} vars={{ parAn: TROUVER_UN_PRO.cadeau.parAn }} balises={[FORT]} /><br/><br/></>}
          {t("Ces avantages ne sont ni cessibles ni convertibles en argent. MONGAZON360 peut annuler un avantage obtenu de manière abusive (comptes multiples, comptes fictifs) et modifier ou arrêter le programme à tout moment, sans effet sur les avantages déjà acquis.")}
        </Section>

        <Section title={t("8. Droit de rétractation")}>
          <T texte={"L'Utilisateur a le droit de se rétracter du Contrat sans donner de motif dans un délai de <0>quatorze (14) jours</0> à compter de la conclusion du contrat d'abonnement Premium. Le jour de la conclusion ne compte pas, et un délai qui se termine un samedi, un dimanche ou un jour férié est prolongé jusqu'au jour ouvrable suivant. Le dernier jour est indiqué dans l'email de confirmation de la commande et dans l'Application."} balises={[GRAS]} /><br/><br/>
          <T texte={"<0>Fonction de rétractation en ligne :</0> pendant tout ce délai, l'Utilisateur peut se rétracter sans connexion, avec <1>« Renoncer au contrat ici »</1>, en bas des pages du site et de l'accueil de l'Application (mongazon360.fr/renoncer) et dans ses Paramètres. Il indique ou confirme son nom, le contrat et l'adresse email où recevoir l'accusé de réception, puis appuie sur <1>« Confirmer la rétractation »</1>. Un accusé de réception, qui reprend le contenu, la date et l'heure de sa déclaration, lui est envoyé aussitôt par email."} balises={[FORT, GRAS]} /><br/><br/>
          {t("L'Utilisateur peut aussi notifier au Prestataire sa décision de rétractation du Contrat au moyen d'une déclaration dénuée d'ambiguïté (par exemple, lettre envoyée par la poste ou courrier électronique). L'Utilisateur peut utiliser le modèle de formulaire de rétractation ci-dessous mais ce n'est pas obligatoire.")}<br/><br/>
          <strong style={{ color:"#a5d6a7" }}>{t("Destinataire :")}</strong><br/>
          {EDITEUR.nom} — {EDITEUR.adresse}<br/>
          {t("Email de contact : {email}", { email: EDITEUR.email })}<br/><br/>
          {t("Pour que le délai de rétractation soit respecté, il suffit que l'Utilisateur transmette sa communication relative à l'exercice du droit de rétractation avant l'expiration du délai de quatorze (14) jours.")}<br/><br/>
          {t("En cas de rétractation, l'abonnement Premium s'arrête et le compte de l'Utilisateur redevient un Compte Free, avec toutes ses données. Le Prestataire remboursera l'Utilisateur de tous les paiements reçus de lui, sans retard excessif et, en tout état de cause, au plus tard quatorze (14) jours à compter du jour où le Prestataire est informé de sa décision de rétractation du Contrat. Le Prestataire procèdera au remboursement en utilisant le même moyen de paiement que celui que le Client aura utilisé pour la transaction initiale, sauf si l'Utilisateur convient expressément d'un moyen différent ; en tout état de cause, ce remboursement n'occasionnera pas de frais pour l'Utilisateur.")}<br/><br/>
          {t("Lorsque l'abonnement Premium a été souscrit par l'intermédiaire de l'Apple App Store ou du Google Play Store, le remboursement en cas de rétractation est traité par la plateforme concernée, selon ses propres procédures. L'Utilisateur est invité à adresser sa demande de remboursement directement auprès d'Apple (via l'historique des achats accessible depuis https://reportaproblem.apple.com) ou de Google (via le Centre d'aide Google Play), selon la plateforme utilisée. MONGAZON360 s'engage à coopérer avec la plateforme concernée pour garantir l'effectivité du droit de rétractation de l'Utilisateur.")}<br/><br/>
          {t("Indépendamment du droit de rétractation, l'Utilisateur est informé que l'Apple App Store et le Google Play Store disposent de leurs propres politiques de remboursement, qui peuvent permettre un remboursement dans des conditions distinctes de celles prévues au présent article.")}<br/><br/>
          <T texte={"<0>Démarrage immédiat :</0> l'abonnement Premium est un service numérique, fourni pendant toute sa durée. Lors de la commande, l'Utilisateur demande expressément qu'il démarre dès le paiement, avant la fin du délai de rétractation (article L. 221-25 du Code de la consommation). Cette demande ne lui fait pas perdre son droit de rétractation et, s'il l'exerce, aucune somme ne lui est réclamée pour les jours pendant lesquels il a utilisé Premium."} balises={[FORT]} />

          <SubSection title={t("Modèle de formulaire de rétractation")}>
            <em>{t("(Veuillez compléter et renvoyer le présent formulaire uniquement si vous souhaitez vous rétracter du contrat.)")}</em><br/><br/>
            {t("À l'attention de {nom} – {adresse} – {email}", { nom: EDITEUR.nom, adresse: EDITEUR.adresse, email: EDITEUR.email })}<br/><br/>
            {t("Je/nous (*) vous notifie/notifions (*) par la présente ma/notre (*) rétractation du contrat portant sur la prestation de services ci-dessous : abonnement Mongazon360 Premium")}<br/><br/>
            {t("Commandé le (*) :")}<br/>
            {t("Nom du (des) consommateur(s) :")}<br/>
            {t("Adresse du (des) consommateur(s) :")}<br/>
            {t("Signature du (des) consommateur(s) (uniquement en cas de notification du présent formulaire sur papier) :")}<br/>
            {t("Date :")}<br/><br/>
            <em>{t("(*) Rayez la mention inutile.")}</em>
          </SubSection>
        </Section>

        <Section title={t("9. Garantie légale de conformité")}>
          {t("Mongazon360 est tenu à l'égard des Utilisateurs :")}<br/><br/>
          <T texte={"• de la <0>garantie légale de conformité</0> prévue aux articles L.224-25-12 à L.224-25-26 du Code de la consommation, permettant au Client d'obtenir gratuitement la mise en conformité du contenu numérique (ou du service numérique) fourni, ou à défaut, la réduction du prix ou la résolution du contrat ;"} balises={[GRAS]} /><br/>
          <T texte={"• de la <0>garantie contre les vices cachés</0> prévue aux articles 1641 à 1649 du Code civil, permettant au Client de conserver le produit et obtenir une partie du prix ou de le rendre et se faire restituer le prix."} balises={[GRAS]} />

          <SubSection title={t("Garantie de conformité (fourniture continue)")}>
            {t("Le consommateur a droit à la mise en œuvre de la garantie légale de conformité en cas d'apparition d'un défaut de conformité pendant toute la période contractuelle de fourniture du contenu numérique ou du service numérique, à compter de la fourniture du contenu numérique ou du service numérique. Durant ce délai, le consommateur n'est tenu d'établir que l'existence du défaut de conformité et non la date d'apparition de celui-ci.")}<br/><br/>
            {t("La garantie légale de conformité emporte obligation de fournir toutes les mises à jour nécessaires au maintien de la conformité du contenu numérique ou du service numérique durant toute la période contractuelle de fourniture du contenu numérique ou du service numérique.")}<br/><br/>
            {t("La garantie légale de conformité donne au consommateur droit à la mise en conformité du contenu numérique ou du service numérique sans retard injustifié suivant sa demande, sans frais et sans inconvénient majeur pour lui.")}<br/><br/>
            {t("Le consommateur peut obtenir une réduction du prix en conservant le contenu numérique ou le service numérique, ou il peut mettre fin au contrat en se faisant rembourser intégralement contre renoncement au contenu numérique ou au service numérique, si :")}<br/><br/>
            {t("1° Le professionnel refuse de mettre le contenu numérique ou le service numérique en conformité ;")}<br/>
            {t("2° La mise en conformité du contenu numérique ou du service numérique est retardée de manière injustifiée ;")}<br/>
            {t("3° La mise en conformité du contenu numérique ou du service numérique ne peut intervenir sans frais imposés au consommateur ;")}<br/>
            {t("4° La mise en conformité du contenu numérique ou du service numérique occasionne un inconvénient majeur pour le consommateur ;")}<br/>
            {t("5° La non-conformité du contenu numérique ou du service numérique persiste en dépit de la tentative de mise en conformité du professionnel restée infructueuse.")}<br/><br/>
            {t("Le consommateur a également droit à une réduction du prix ou à la résolution du contrat lorsque le défaut de conformité est si grave qu'il justifie que la réduction du prix ou la résolution du contrat soit immédiate. Le consommateur n'est alors pas tenu de demander la mise en conformité du contenu numérique ou du service numérique au préalable.")}<br/><br/>
            {t("Toute période d'indisponibilité du contenu numérique ou du service numérique en vue de sa remise en conformité suspend la garantie qui restait à courir jusqu'à la fourniture du contenu numérique ou du service numérique de nouveau conforme.")}<br/><br/>
            {t("Ces droits résultent de l'application des articles L. 224-25-1 à L. 224-25-31 du Code de la consommation.")}<br/><br/>
            {t("Le professionnel qui fait obstacle de mauvaise foi à la mise en œuvre de la garantie légale de conformité encourt une amende civile d'un montant maximal de 300 000 euros, qui peut être porté jusqu'à 10 % du chiffre d'affaires moyen annuel (article L. 242-18-1 du Code de la consommation).")}
          </SubSection>

          <SubSection title={t("Garantie contre les vices cachés")}>
            {t("Le vendeur est tenu de la garantie à raison des défauts cachés de la chose vendue qui la rendent impropre à l'usage auquel on la destine, ou qui diminuent tellement cet usage que l'acheteur ne l'aurait pas acquise, ou n'en aurait donné qu'un moindre prix, s'il les avait connus.")}<br/><br/>
            <T texte={"L'action résultant des vices rédhibitoires doit être intentée par l'acquéreur dans un délai de <0>deux ans</0> à compter de la découverte du vice."} balises={[GRAS]} />
          </SubSection>

          <SubSection title={t("Exclusions")}>
            {t("Les garanties légales ne couvrent pas :")}<br/><br/>
            {t("• une incompatibilité du contenu numérique avec les équipements ou logiciels du Client, si ceux-ci ne répondent pas aux spécifications indiquées par le Prestataire ;")}<br/>
            {t("• une mauvaise utilisation, installation ou configuration du contenu numérique par le Client ;")}<br/>
            {t("• une modification non autorisée du contenu numérique ;")}<br/>
            {t("• le non-respect des instructions fournies par le Prestataire ;")}<br/>
            {t("• un défaut de fonctionnement causé par un élément extérieur (connexion internet insuffisante, défaillance matérielle de l'équipement du Client, etc.).")}<br/><br/>
            <T texte={"<0>Pour toute demande au titre des garanties légales</0>, le Client doit contacter le Prestataire à l'adresse suivante : contact@mongazon360.fr"} balises={[GRAS]} />
          </SubSection>
        </Section>

        <BackToSettings />
      </div>
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
// POLITIQUE DE COOKIES (version simple — basée sur fonctionnement réel app)
// ════════════════════════════════════════════════════════════════════════════
// sansChoix : page écrite sur mongazon360.com, où la boutique n'est pas proposée
export function Cookies({ sansChoix = false }) {
  return (
    <div>
      <PageHeader emoji="🍪" title={t("Politique de cookies")} subtitle={miseAJour("cookies")} />
      <div style={scroll}>

        <Section title={t("Qu'est-ce qu'un cookie ?")}>
          {t("Un cookie est un petit fichier texte déposé sur votre terminal (ordinateur, téléphone, tablette) lors de votre visite sur un site web ou d'une utilisation d'une application. Il permet au site ou à l'application de mémoriser des informations relatives à votre navigation.")}<br/><br/>
          <T texte={"L'application Mongazon360<0>®</0> utilise des cookies ainsi que des <1>technologies similaires</1> stockées localement sur votre appareil (<2>localStorage</2>, <2>sessionStorage</2>)."} balises={[MARQUE, GRAS, EM]} />{" "}{ouvert("boutique")
            ? t("Elle ne dépose elle-même aucun cookie publicitaire ni de réseau social. Un seul cookie demande votre consentement : celui du réseau Awin, si vous ouvrez la boutique LawnMaster (voir plus bas).")
            : t("Elle n'utilise aucun cookie publicitaire ni de réseau social : aucun de ses traceurs ne demande votre consentement.")}
        </Section>

        <Section title={t("Technologies utilisées par Mongazon360®")}>

          <SubSection title={t("🔒 Technologies strictement nécessaires (sans consentement)")}>
            {t("Ces technologies sont indispensables au fonctionnement de l'application ou au service que vous demandez, et ne nécessitent pas votre consentement :")}<br/><br/>
            <T texte={"• <0>Authentification (Clerk)</0> : cookies de session permettant de vous maintenir connecté à votre compte ;"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Préférences utilisateur</0> : mémorisation de votre profil gazon, de la langue choisie, de la commune choisie sur l'accueil ou dans le calendrier de votre pelouse, des consentements acceptés et de la complétion de l'onboarding."} balises={[GRAS]} />
          </SubSection>

          <SubSection title={t("📈 Mesure d'audience anonyme (sans consentement)")}>
            <T texte={"Pour connaître la fréquentation de l'application et améliorer son fonctionnement, Mongazon360<0>®</0> utilise des outils de mesure d'audience qui <1>ne déposent aucun cookie</1> et ne permettent pas de vous identifier :"} balises={[MARQUE, GRAS]} /><br/><br/>
            <T texte={"• <0>Vercel Web Analytics</0> (Vercel Inc.) : statistiques agrégées de fréquentation (pages vues, page de provenance, pays, type d'appareil et de navigateur). Aucun identifiant persistant n'est stocké sur votre terminal ; les visites sont regroupées à l'aide d'une empreinte technique renouvelée chaque jour ;"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Compteurs internes</0> : comptage anonyme des visites, du type d'appareil (iPhone, Android ou ordinateur), du pays (déduit par notre hébergeur, Vercel, de votre adresse IP, qui n'est pas enregistrée dans ces compteurs), de la langue d'affichage, de la source d'arrivée (lien suivi, site ou application d'origine), des étapes du parcours d'inscription et des clics vers les boutiques partenaires, sans lien avec votre identité."} balises={[GRAS]} /><br/><br/>
            <T texte={"<0>En France</0>, ces compteurs gardent sur votre appareil ce qui évite de compter deux fois la même visite. Dans le stockage local de votre navigateur : un marqueur « déjà compté aujourd'hui » et un autre qui retient que l'application a été ouverte depuis le Google Play, tous deux sans identifiant. Dans le stockage de session, effacé à la fermeture de l'onglet : la source d'arrivée, les étapes déjà comptées et un identifiant de visite tiré au hasard, qui relie les étapes d'une même visite et n'est rattaché à aucun compte."} balises={[GRAS]} /><br/><br/>
            <T texte={"<0>Dans les autres pays</0>, ces compteurs ne gardent rien sur votre appareil : chaque arrivée sur le site y compte comme une visite."} balises={[GRAS]} /><br/><br/>
            {t("Ces mesures sont strictement limitées à la production de statistiques anonymes pour notre propre compte et ne sont ni recoupées avec d'autres traitements, ni transmises à des tiers à d'autres fins.")}
          </SubSection>

          <SubSection title={t("🔔 Autres autorisations soumises à consentement")}>
            <T texte={"Ces fonctionnalités ne sont activées qu'avec votre accord explicite (modifiable depuis <0>Paramètres → Mes consentements</0>) :"} balises={[EM]} /><br/><br/>
            <T texte={"• <0>Notifications push</0> : envoi d'alertes météo, rappels d'entretien, notifications de gamification ;"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Géolocalisation</0> : utilisation de votre position GPS pour fournir une météo précise ;"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Partage de données anonymisées</0> : partage avec des partenaires jardinage de données agrégées (jamais nominatives) à des fins d'études de marché ;"} balises={[GRAS]} /><br/>
            <T texte={"• <0>Prospection commerciale</0> : envoi d'emails de conseils saisonniers et nouveautés Mongazon360<1>®</1>."} balises={[GRAS, MARQUE]} />
          </SubSection>

          <SubSection title={t("📊 Cookies tiers (Amazon)")}>
            <T texte={"Lorsque vous cliquez sur un lien d'affiliation Amazon depuis l'application, vous êtes redirigé sur le site Amazon.fr. <0>Amazon</0> est alors susceptible de déposer ses propres cookies sur votre terminal, en qualité de responsable de traitement indépendant, afin d'attribuer les achats réalisés dans le cadre du Programme Partenaires Amazon."} balises={[GRAS]} /><br/><br/>
            <T texte={"Pour gérer ces cookies, consultez directement la <0>Politique de cookies d'Amazon</0>."} balises={[<a href="https://www.amazon.fr/gp/help/customer/display.html?nodeId=201909150" target="_blank" rel="noopener noreferrer" style={{ color:"#a5d6a7", textDecoration:"underline" }} />]} />
          </SubSection>

          {ouvert("boutique") && <SubSection id="boutiques" title={t("🛒 Cookie de la boutique LawnMaster (avec votre accord)")}>
            <T texte={"Les tondeuses LawnMaster proposées dans l'application et dans les articles Conseils mènent à la boutique en ligne de leur fabricant (eu.cleva.com). Si un achat suit, une commission est versée à Mongazon360<0>®</0>, sans changer le prix. Pour la compter, le réseau d'affiliation <1>Awin</1> (AWIN AG, Berlin, Allemagne, responsable de traitement indépendant) utilise des cookies, déposés seulement si vous les acceptez :"} balises={[MARQUE, GRAS]} /><br/><br/>
            <T texte={"• <0>Si vous acceptez</0> : le lien passe par Awin, qui dépose sur ses domaines (awin1.com, zenaps.com) un cookie qui retient le clic (« aw115777 », 30 jours en général) et un identifiant de votre navigateur (« bId », 1 an) ; la boutique garde de son côté la référence du clic, 1 an au plus. Voir la <1>politique de confidentialité d'Awin</1> ;"} balises={[GRAS, <a href="https://www.awin.com/fr/politique-de-confidentialite" target="_blank" rel="noopener noreferrer" style={{ color:"#a5d6a7", textDecoration:"underline" }} />]} /><br/>
            <T texte={"• <0>Si vous refusez</0> : la boutique s'ouvre directement, sans passer par Awin, avec les mêmes produits et les mêmes prix."} balises={[GRAS]} /><br/><br/>
            {!sansChoix && <>{t("La question est posée au premier clic, et votre réponse est gardée 6 mois sur cet appareil. Vous pouvez la changer ici à tout moment :")}
            <ChoixCookieBoutique /></>}
            <div style={{ marginTop:8 }}>{t("Un cookie d'Awin déjà déposé s'efface dans les réglages de votre navigateur (données des sites awin1.com et zenaps.com).")}</div>
          </SubSection>}
        </Section>

        <Section title={t("Gérer vos préférences")}>
          <T texte={"Vous pouvez activer ou désactiver les autorisations ci-dessus (notifications, géolocalisation, partage de données anonymisées, emails{boutique}) depuis <0>Paramètres → Mes consentements</0>, avec effet immédiat."}
            vars={{ boutique: ouvert("boutique") && t(", cookie de la boutique LawnMaster") }} balises={[FORT]} /><br/><br/>
          <T texte={"Vous pouvez également supprimer toutes les données stockées localement sur votre appareil depuis <0>Paramètres → Supprimer mes données locales</0>, ou via les réglages de votre navigateur."} balises={[FORT]} />
        </Section>

        <Section title={t("Durée de conservation")}>
          <T texte={"• <0>Statistiques anonymes des compteurs internes</0> : 25 mois ;"} balises={[GRAS]} /><br/>
          {ouvert("boutique") && <><T texte={"• <0>Votre choix pour le cookie de la boutique LawnMaster</0> : 6 mois ;"} balises={[GRAS]} /><br/></>}
          <T texte={"• <0>Autres données stockées localement</0> sur votre appareil : jusqu'à leur suppression par vos soins depuis les Paramètres, la suppression du cache de votre navigateur, la désinstallation de l'application ou la suppression de votre compte (cf. Politique de confidentialité, article 5.3)."} balises={[GRAS]} />
        </Section>

        <Section title={t("Contact")}>
          {t("Pour toute question relative à cette politique de cookies, vous pouvez nous contacter à :")}<br/><br/>
          <strong style={{ color:"#a5d6a7" }}>contact@mongazon360.fr</strong>
        </Section>

        <BackToSettings />
      </div>
    </div>
  );
}
