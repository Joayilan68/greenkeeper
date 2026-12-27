// scripts/prospectus.mjs — prospectus A5 recto verso pour les paysagistes (demande de Jordan du 24/12/2026 : « identique à celui
// du site partenaire »). Mêmes textes que la page « Devenir partenaire » (PARTENAIRES, scripts/conseils-template.mjs), mêmes
// travaux (src/lib/servicesPartenaires.json), identité de l'éditeur (src/lib/editeur.json) ; jamais de tarif.
// Créé ici, à la main, pas à chaque construction du site, avec les textes de la production (enAttente.json) :
//   VERCEL_ENV=production NODE_PATH=$(npm root -g) node scripts/prospectus.mjs
//   → medias/prospectus/prospectus-paysagistes.pdf (A5, à lire ou à joindre) et prospectus-paysagistes-imprimeur.pdf (3 mm de
//   fonds perdus de chaque côté : 154 × 216 mm). À refaire quand un de ces textes change. Il faut Playwright (Chromium) et les
//   polices Inter et Noto Color Emoji ; l'impression s'arrête si un texte dépasse sa page.
// scripts/prospectus : photo.jpg (rouleaux de gazon, docs/suivi/photos-libres.md) et qr.json (tracé du code à scanner : « lien »,
//   paquet npm « qrcode », relu avec « jsqr »).
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { esc, typo, PARTENAIRES, ICONES_SERVICES } from "./conseils-template.mjs";

const lire = (chemin) => readFileSync(new URL(chemin, import.meta.url));
const image = (chemin, type) => `data:image/${type};base64,${lire(chemin).toString("base64")}`;
const QR = JSON.parse(lire("./prospectus/qr.json")), EDITEUR = JSON.parse(lire("../src/lib/editeur.json"));
const SERVICES = Object.entries(JSON.parse(lire("../src/lib/servicesPartenaires.json"))).sort((a, b) => a[1].length - b[1].length); // les plus longs ensemble
const DOSSIER = new URL("../medias/prospectus/", import.meta.url);
const ADRESSE = "mongazon360.fr/partenaires";

const majuscule = (t) => t[0].toUpperCase() + t.slice(1);
const code = (cote) => `<svg class="qr" viewBox="-2 -2 ${QR.taille + 4} ${QR.taille + 4}" width="${cote}mm" height="${cote}mm" shape-rendering="crispEdges"><path fill="#fff" d="M-2-2h${QR.taille + 4}v${QR.taille + 4}H-2z"/><path fill="#0f2d1f" d="${QR.trace}"/></svg>`;
const marque = `<div class="marque"><img src="${image("../public/icon-192.png", "png")}" alt="" /><span>Mongazon360<sup>®</sup></span></div>`;

// Page en points entiers (A5 = 420 × 595) : Chromium arrondit, une page en millimètres garderait un liseré blanc
const taille = (fp) => [420, 595].map((pt) => `${pt + fp * 17 / 3}pt`);
const CSS = (fp) => `@page{size:${taille(fp).join(" ")};margin:0}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:Inter,"Noto Color Emoji",sans-serif;font-size:9.4pt;line-height:1.45;color:#1f2d24;text-wrap:pretty;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.face{position:relative;width:${taille(fp)[0]};height:${taille(fp)[1]};padding:${fp}mm;overflow:hidden;break-after:page;background:#f6f8f4}
.face:last-child{break-after:auto}
.marque{display:flex;align-items:center;gap:2.4mm;font-weight:700;font-size:13pt;color:#fff}.marque img{width:9mm;height:9mm;border-radius:2mm}.marque sup{font-size:6.5pt;font-weight:600;line-height:0;margin-left:.3mm}
.haut{position:absolute;left:0;top:0;width:100%;height:${111 + fp}mm;color:#fff;background:#123a27}
.haut .photo{position:absolute;inset:0;height:${74 + fp}mm;background:url(${image("./prospectus/photo.jpg", "jpeg")}) 50% 62%/cover}
.haut .photo:after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(15,45,31,.86) 0,rgba(15,45,31,.18) 34%,rgba(15,45,31,.12) 62%,#123a27 100%)}
.haut .marque{position:absolute;left:${10 + fp}mm;top:${8 + fp}mm}
.haut .texte{position:absolute;left:${10 + fp}mm;right:${10 + fp}mm;bottom:8mm}
.qui{display:inline-block;background:#43a047;color:#fff;font-weight:700;font-size:9.5pt;padding:1.2mm 3.4mm;border-radius:5mm;margin-bottom:3.4mm}
h1{font-family:"Inter Display",Inter,sans-serif;font-size:25pt;line-height:1.12;font-weight:800;letter-spacing:-.01em;text-wrap:balance}
.corps{position:absolute;left:${10 + fp}mm;right:${10 + fp}mm;top:${118 + fp}mm}
.chapo{font-size:11.2pt;line-height:1.42;font-weight:600;color:#1a4731}
.points{list-style:none;margin-top:4mm;display:grid;gap:2.4mm}.points li{position:relative;padding-left:7mm}
.points li:before{content:"✓";position:absolute;left:0;top:.2mm;width:4.6mm;height:4.6mm;border-radius:50%;background:#dff0e0;color:#2e7d32;font-weight:800;font-size:7.5pt;line-height:4.6mm;text-align:center}
.appel{position:absolute;left:0;right:0;bottom:0;padding:6mm ${10 + fp}mm ${6 + fp}mm;background:#1a4731;color:#fff;display:flex;align-items:center;gap:6mm}
.qr{flex:none;border-radius:1.6mm}.appel b.gros{display:block;font-size:14pt;line-height:1.2;margin-bottom:1.6mm}.appel p{font-size:9.6pt;line-height:1.45}.appel .adresse{font-weight:700;font-size:11pt;color:#a5d6a7}
.verso{padding:${7 + fp}mm ${10 + fp}mm 0}
h2{font-size:12.6pt;line-height:1.2;color:#1a4731;margin:3.9mm 0 2.1mm;padding-top:1.8mm;position:relative}h2:before{content:"";position:absolute;left:0;top:0;width:9mm;height:.7mm;border-radius:1mm;background:#43a047}
.verso h2:first-child{margin-top:0}
.carte{background:#fff;border:.25mm solid #dde7dc;border-radius:2.4mm}
.etapes{list-style:none;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:3mm}.etapes li{padding:3mm 3.2mm;font-size:8.6pt;line-height:1.42}
.etapes i{display:block;width:6mm;height:6mm;border-radius:50%;background:#43a047;color:#fff;font-style:normal;font-weight:700;font-size:9pt;line-height:6mm;text-align:center;margin-bottom:1.4mm}.etapes b{display:block;color:#1a4731;font-size:9.4pt;line-height:1.25;margin-bottom:.9mm}
.travaux{list-style:none;display:grid;grid-template-columns:1fr 1fr;gap:1.6mm 3mm}.travaux li{display:flex;align-items:center;gap:2.4mm;padding:1.5mm 2.8mm;font-size:8.7pt;font-weight:600;line-height:1.25}.travaux span{font-size:11pt;line-height:1}
.conditions{list-style:none;display:grid;gap:1.3mm;font-size:9pt}.conditions li{display:flex;gap:2.6mm}.conditions span{flex:none}
.questions{display:grid;gap:1.8mm;font-size:8.8pt;line-height:1.42}.questions b{display:block;color:#1a4731}
.bas{position:absolute;left:0;right:0;bottom:0;padding:3.6mm ${10 + fp}mm ${4.2 + fp}mm;background:#1a4731;color:#fff;font-size:9pt;line-height:1.5}
.bas p{white-space:nowrap}.bas b{color:#a5d6a7}.bas small{display:block;margin-top:1mm;font-size:6.4pt;line-height:1.4;color:#c4d8c9}`;

const RECTO = `<section class="face recto"><div class="haut"><div class="photo"></div>${marque}
<div class="texte"><p class="qui">${esc(PARTENAIRES.titre[0])}</p><h1>${esc(majuscule(PARTENAIRES.titre[1]))}</h1></div></div>
<div class="corps"><p class="chapo">${esc(PARTENAIRES.chapo)}</p>
<ul class="points">${PARTENAIRES.bref.slice(0, 2).map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>
<div class="appel">${code(29)}<div><b class="gros">Présentez votre entreprise</b><p>Scannez ce code, ou ouvrez<br /><span class="adresse">${ADRESSE}</span></p><p>Réponse sous 2 jours ouvrés, avec nos conditions et nos tarifs.</p></div></div></section>`;

const QUESTIONS = [2, 4].map((i) => PARTENAIRES.questions[i]); // les autres réponses sont déjà sur la feuille
const VERSO = `<section class="face verso"><h2>Comment ça marche</h2>
<ol class="etapes">${PARTENAIRES.etapes("en ligne").map(([titre, texte], i) => `<li class="carte"><i>${i + 1}</i><b>${esc(titre)}</b>${esc(texte)}</li>`).join("")}</ol>
<h2>Les travaux concernés</h2>
<ul class="travaux">${SERVICES.map(([cle, libelle]) => `<li class="carte"><span>${ICONES_SERVICES[cle]}</span>${esc(libelle)}</li>`).join("")}</ul>
<h2>Nos conditions</h2>
<ul class="conditions">${PARTENAIRES.conditions.map(([icone, fort, texte]) => `<li><span>${icone}</span><div><b>${esc(fort)}</b> ${esc(texte)}</div></li>`).join("")}</ul>
<h2>Vos questions</h2>
<div class="questions">${QUESTIONS.map(([q, r]) => `<div><b>${esc(q)}</b>${esc(r)}</div>`).join("")}</div>
<div class="bas"><p><b>${ADRESSE}</b> · ${EDITEUR.email} · ${EDITEUR.telephone}</p>
<small>Mongazon360® est édité par ${EDITEUR.nom} EI, SIREN ${EDITEUR.siret}. Ne pas jeter sur la voie publique.</small></div></section>`;

const page = (fp) => `<!doctype html><html lang="fr"><head><meta charset="utf-8" /><title>Mongazon360 : devenir partenaire</title><style>${CSS(fp)}</style></head><body>${typo(RECTO + VERSO)}</body></html>`;

const { chromium } = createRequire(import.meta.url)("playwright");
const navigateur = await chromium.launch(), onglet = await navigateur.newPage();
mkdirSync(DOSSIER, { recursive: true });
for (const [nom, fp] of [["prospectus-paysagistes", 0], ["prospectus-paysagistes-imprimeur", 3]]) {
  await onglet.setContent(page(fp), { waitUntil: "load" });
  await onglet.evaluate(() => document.fonts.ready);
  // Texte au moins 2 mm au-dessus du bloc vert de sa face
  const reste = await onglet.evaluate(() => [[".corps", ".appel"], [".questions", ".bas"]].map(([texte, bloc]) =>
    Math.round((document.querySelector(bloc).getBoundingClientRect().top - document.querySelector(texte).getBoundingClientRect().bottom) * 25.4 / 96)));
  if (Math.min(...reste) < 2) throw new Error(`Prospectus : le texte dépasse sa place (recto, verso : ${reste.join(" et ")} mm libres)`);
  writeFileSync(new URL(`${nom}.pdf`, DOSSIER), await onglet.pdf({ preferCSSPageSize: true, printBackground: true }));
  console.log(fileURLToPath(new URL(`${nom}.pdf`, DOSSIER)), `(${reste.join(" et ")} mm libres)`);
}
await navigateur.close();
