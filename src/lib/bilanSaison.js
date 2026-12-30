// src/lib/bilanSaison.js
// Bilan de saison (page /bilan) : ce que l'utilisateur a fait pour son gazon pendant l'année, à partir de
// ses actions notées (table histories, toute l'année), de ses diagnostics photo, badges et dépenses,
// et image à partager.
import { supabase } from "./supabase";
import { BADGES } from "./useBadges";
import { totalAnnee } from "./depenses";
import TYPES from "./typesActions.json";
import { t, tn } from "./langue";

// Saison affichée : l'année en cours, sauf en janvier-février (bilan de l'année écoulée)
export const anneeDuBilan = (now = new Date()) => now.getMonth() < 2 ? now.getFullYear() - 1 : now.getFullYear();

// Période où le tableau de bord met le bilan en avant : du 15 novembre à fin février
export function bilanDisponible(now = new Date()) {
  const m = now.getMonth() + 1, j = now.getDate();
  return (m === 11 && j >= 15) || m === 12 || m <= 2;
}

// Types d'action notés dans l'app (src/lib/typesActions.json) : mêmes compteurs dans la tuile « Évolution du score », le
// bilan de saison et le bilan du mois (api/bilanMois.cjs)
export const TYPES_ACTIONS = TYPES.types.map(type => ({ ...type, motif: new RegExp(type.motif) }));

// Toutes les actions notées entre deux jours, « AAAA-MM-JJ », le second exclu (l'historique de l'app n'en garde que 60)
export async function actionsEntre(userId, debut, fin) {
  const lignes = [];
  for (let de = 0; de < 5000; de += 1000) {
    const { data, error } = await supabase.from("histories").select("action, date")
      .eq("user_id", userId).gte("created_at", debut).lt("created_at", fin)
      .order("created_at").range(de, de + 999);
    if (error) throw error;
    lignes.push(...data);
    if (data.length < 1000) break;
  }
  return lignes;
}
export const actionsDeLAnnee = (userId, annee) => actionsEntre(userId, `${annee}-01-01`, `${annee + 1}-01-01`);

export function compterActions(actions) {
  const compte = Object.fromEntries(TYPES_ACTIONS.map(({ cle }) => [cle, 0]));
  for (const a of actions) {
    const texte = String(a.action || "").toLowerCase();
    const type = TYPES_ACTIONS.find(({ motif }) => motif.test(texte));
    if (type) compte[type.cle]++;
  }
  return compte;
}

export function calculerBilan({ annee, actions = [], diagnostics = [], profile = {}, greenPoints = 0, streakRecord = 0 }) {
  const compte = compterActions(actions);
  const diagsAnnee = diagnostics
    .filter(d => String(d.date || "").startsWith(String(annee)) && typeof d.analysis?.score_visuel === "number")
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const badges = Object.entries(profile?.badges || {})
    .filter(([, v]) => String(v?.at || "").startsWith(String(annee)))
    .map(([id]) => BADGES.find(b => b.id === id)).filter(Boolean);

  return {
    annee,
    actions: actions.length,
    lignes: TYPES_ACTIONS.map(type => ({ ...type, n: compte[type.cle] })).filter(({ n }) => n > 0),
    diagnostics: diagsAnnee.length,
    scorePhoto: diagsAnnee.length >= 2
      ? { debut: diagsAnnee[0].analysis.score_visuel, fin: diagsAnnee[diagsAnnee.length - 1].analysis.score_visuel } : null,
    badges,
    depenses: annee === new Date().getFullYear() ? totalAnnee(profile) : null, // dépenses gardées pour l'année en cours seulement
    greenPoints,
    streakRecord,
  };
}

// « 3 tontes », « 1 tonte » : le type d'action accordé avec son nombre
export const nomActions = ({ un, label, n }) => tn(un, label, n);

// Image du bilan à partager (1080 × 1350, format des réseaux sociaux)
export async function imageBilan(b, prenom) {
  const c = document.createElement("canvas");
  c.width = 1080; c.height = 1350;
  const x = c.getContext("2d");
  const fond = x.createLinearGradient(0, 0, 0, 1350);
  fond.addColorStop(0, "#0d2b1a"); fond.addColorStop(1, "#1b5e20");
  x.fillStyle = fond; x.fillRect(0, 0, 1080, 1350);
  x.textAlign = "center";
  x.fillStyle = "#a5d6a7"; x.font = "bold 40px Arial";
  x.fillText(t("MA SAISON GAZON"), 540, 120);
  x.fillStyle = "#ffffff"; x.font = "bold 120px Arial";
  x.fillText(String(b.annee), 540, 250);
  if (prenom) { x.fillStyle = "#c8e6c9"; x.font = "36px Arial"; x.fillText(t("le bilan de {prenom}", { prenom }), 540, 310); }

  const tuiles = [
    ...b.lignes.slice(0, 4).map(l => [l.icone, l.n, nomActions(l)]),
    ...(b.scorePhoto ? [["📸", `${b.scorePhoto.debut} → ${b.scorePhoto.fin}`, t("score photo")]] : []),
    ...(b.badges.length ? [["🏅", b.badges.length, tn("badge gagné", "badges gagnés", b.badges.length)]] : []),
    ["⭐", b.greenPoints, "GreenPoints"],
  ].slice(0, 6);
  tuiles.forEach(([icone, n, label], i) => {
    const cx = i % 2 === 0 ? 290 : 790, cy = 420 + Math.floor(i / 2) * 250;
    x.fillStyle = "rgba(255,255,255,0.08)";
    x.beginPath(); x.roundRect(cx - 230, cy - 20, 460, 210, 28); x.fill();
    x.fillStyle = "#ffffff"; x.font = "64px Arial"; x.fillText(icone, cx, cy + 60);
    x.fillStyle = "#ffffff"; x.font = "bold 64px Arial"; x.fillText(String(n), cx, cy + 135);
    x.fillStyle = "#a5d6a7"; x.font = "30px Arial"; x.fillText(label, cx, cy + 175);
  });

  x.fillStyle = "#ffffff"; x.font = "bold 44px Arial";
  x.fillText("Mongazon360", 540, 1235);
  x.fillStyle = "#a5d6a7"; x.font = "32px Arial";
  x.fillText(t("Ton gazon, suivi toute l'année · mongazon360.fr"), 540, 1285);
  return new Promise(res => c.toBlob(res, "image/png"));
}
