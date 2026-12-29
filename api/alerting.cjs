// api/alerting.cjs
// Monitoring Mongazon360 — enregistrement des erreurs (table error_events) + alerte email admin.
// Utilisé par send.js (?type=alert : erreurs remontées par l'app) et par les fonctions serveur
// (reportServerError). Dédoublonnage côté serveur : 1 email par problème (empreinte) toutes les
// 6 h, 20 emails/heure maximum, et plus aucun stockage au-delà de 300 événements/heure (anti-flood).

const crypto = require("crypto");
const { envoyerEmail } = require("./resend.cjs");

const ALERT_TO         = "mongazon360@gmail.com";
const EMAIL_DEDUP_H    = 6;
const EMAILS_PER_HOUR  = 20;
const EVENTS_PER_HOUR  = 300;

function supabase() {
  const { createClient } = require("@supabase/supabase-js");
  return createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY
  );
}

const clip = (v, n) => (v == null ? null : String(v).slice(0, n));

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, c => (
  { "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]
));

// Empreinte d'un problème : même type + même message « normalisé » (sans nombres, ids, URLs)
function fingerprint(kind, message) {
  const norm = String(message || "")
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, "<url>")
    .replace(/[0-9a-f]{8,}/g, "<id>")
    .replace(/\d+/g, "<n>")
    .slice(0, 300);
  return crypto.createHash("sha1").update(`${kind}|${norm}`).digest("hex").slice(0, 16);
}

// ── Diagnostic automatique (go de Jordan du 13/12/2026) ─────────────────────────────────────────────────────────────────
// Une alerte de l'app venue d'un navigateur piloté par un programme, à l'identité impossible ou à la version de Chrome très
// ancienne porte la ligne « 🤖 Robot très probable » avec la raison (email et Pilotage → Bugs). Rien n'est filtré : l'alerte
// part toujours (décision de Jordan du 3/12/2026). Chrome attendu : version 131 le 12/11/2024, puis environ une par mois ;
// navigateurs dérivés et mobiles (versions de Chrome plus anciennes par nature) exclus de ce dernier contrôle.
const CHROME_131      = Date.UTC(2024, 10, 12);
const CHROME_DERIVES  = /Edg\/|OPR\/|SamsungBrowser|YaBrowser|UCBrowser|Vivaldi|Android|Mobile/;
const SYSTEMES        = { Windows: "Windows", Mac: "Mac", iOS: "iPhone ou iPad", Android: "Android", Linux: "Linux" };
const PLATEFORMES_OK  = { Windows: ["Windows"], Mac: ["Mac"], iOS: ["iOS", "Mac"], Android: ["Linux"], Linux: ["Linux"] };

function diagnosticRobot(userAgent, details = {}, maintenant = Date.now()) {
  const ua = String(userAgent || ""), plateforme = String(details["Plateforme"] || "");
  if (!ua) return null;
  const raisons = [];
  if (details["Navigateur piloté"] === "oui") raisons.push("navigateur piloté par un programme");
  if (/HeadlessChrome/.test(ua)) raisons.push("navigateur sans écran (HeadlessChrome)");
  const annonce = /iPhone|iPad|iPod/.test(ua) ? "iOS" : /Macintosh/.test(ua) ? "Mac" : /Windows NT/.test(ua) ? "Windows"
    : /Android/.test(ua) ? "Android" : /CrOS|Linux|X11/.test(ua) ? "Linux" : null;
  const reel = /^Win/.test(plateforme) ? "Windows" : /^Mac/.test(plateforme) ? "Mac"
    : /^(iPhone|iPad|iPod)/.test(plateforme) ? "iOS" : /^Linux/.test(plateforme) ? "Linux" : null;
  if (annonce && reel && !PLATEFORMES_OK[annonce].includes(reel)) {
    raisons.push(`il se dit sur ${SYSTEMES[annonce]} mais l'appareil répond « ${plateforme} »`);
  }
  const chrome = /Chrome\/(\d+)/.exec(ua);
  if (chrome && annonce === "Mac" && !/Mac OS X 10_15_7[;)]/.test(ua)) {
    raisons.push("un vrai Chrome sur Mac annonce toujours « Mac OS X 10_15_7 »");
  }
  if (chrome && !CHROME_DERIVES.test(ua)) {
    const attendue = 131 + Math.floor((maintenant - CHROME_131) / (31 * 864e5));
    const version = Number(chrome[1]);
    if (version <= attendue - 6) raisons.push(`Chrome ${version}, une version de plus de 6 mois (actuelle : environ ${attendue})`);
  }
  return raisons.length ? `🤖 Robot très probable : ${raisons.join(" ; ")}` : null;
}

// Alertes de la STA (préversions) : signalées dans l'objet et l'en-tête de l'email
const STA = process.env.VERCEL_ENV !== "production";

const emojiDe = ({ severity, details }) => details?.["À faire"] ? "📩" : { error:"🔴", warning:"🟠", info:"🔵" }[severity] || "🔴";

function buildAlertHtml({ kind, message, severity, source, details, count }) {
  const aFaire = details?.["À faire"]; // demande d'un client (signalerDemande)
  const label = aFaire ? "DEMANDE À TRAITER" : { error:"ERREUR", warning:"AVERTISSEMENT", info:"INFO" }[severity] || "ERREUR";
  const color = { error:"#c62828", warning:"#e65100", info:"#1565c0" }[severity] || "#c62828";
  const diagnostic = details?.Diagnostic;
  const rows  = Object.entries(details || {}).filter(([k]) => k !== "Diagnostic" && k !== "À faire").map(([k, v]) => `
        <div style="padding:4px 0;border-bottom:1px solid rgba(255,255,255,0.05);">
          <span style="color:#81c784;font-size:12px;">${esc(k)}</span>
          <div style="color:#e8f5e9;font-size:12px;font-weight:600;word-break:break-all;">${esc(typeof v === "object" ? JSON.stringify(v) : v)}</div>
        </div>`).join("");
  return `<!DOCTYPE html><html><head><meta charset="utf-8"/></head>
<body style="font-family:Arial,sans-serif;background:#0d2b1a;margin:0;padding:24px;">
<div style="max-width:600px;margin:0 auto;background:#1a4731;border-radius:16px;overflow:hidden;">
  <div style="background:#0d2b1a;padding:20px 24px;border-bottom:2px solid #2d7d52;">
    <div style="color:#a5d6a7;font-size:18px;font-weight:800;">🌿 Mongazon360<sup style="font-size:10px;">®</sup></div>
    <div style="color:#81c784;font-size:12px;">Alerte automatique — ${source === "server" ? "serveur" : "application"}${STA ? " · STA (préversion)" : ""}</div>
  </div>
  <div style="padding:24px;">
    <div style="border:1px solid ${color};border-radius:12px;padding:16px;margin-bottom:20px;">
      <div style="color:#fff;font-size:16px;font-weight:800;">${emojiDe({ severity, details })} ${label}</div>
      <div style="color:${aFaire ? "#ffcc80" : "#ef9a9a"};font-size:13px;margin-top:4px;">${esc(kind)}</div>
    </div>
    ${aFaire ? `<div style="border:1px solid #ffcc80;border-radius:10px;padding:12px 16px;margin-bottom:20px;">
      <div style="color:#ffcc80;font-size:14px;font-weight:700;">👉 À faire</div>
      <div style="color:#e8f5e9;font-size:14px;line-height:1.6;margin-top:4px;">${esc(aFaire).replace(/\n/g, "<br/>")}</div>
    </div>` : ""}
    ${diagnostic ? `<div style="border:1px solid #ffcc80;border-radius:10px;padding:12px 16px;margin-bottom:20px;">
      <div style="color:#ffcc80;font-size:14px;font-weight:700;line-height:1.5;">${esc(diagnostic)}</div>
      <div style="color:#e8f5e9;font-size:12px;margin-top:4px;">Diagnostic automatique ; l'alerte est envoyée quand même.</div>
    </div>` : ""}
    <div style="background:rgba(0,0,0,0.3);border-radius:10px;padding:16px;margin-bottom:20px;">
      <div style="color:#a5d6a7;font-size:13px;font-weight:700;margin-bottom:8px;">Message</div>
      <div style="color:#e8f5e9;font-size:14px;line-height:1.6;word-break:break-word;">${esc(message)}</div>
      ${count > 1 ? `<div style="color:#ffcc80;font-size:12px;margin-top:8px;">↻ ${count} occurrence(s) de ce problème sur les ${EMAIL_DEDUP_H} dernières heures</div>` : ""}
    </div>
    ${rows ? `<div style="background:rgba(0,0,0,0.2);border-radius:10px;padding:16px;margin-bottom:20px;">
      <div style="color:#a5d6a7;font-size:13px;font-weight:700;margin-bottom:8px;">Détails techniques</div>${rows}
    </div>` : ""}
    <div style="color:#81c784;font-size:11px;">⏰ ${new Date().toLocaleString("fr-FR", { timeZone:"Europe/Paris" })} — détail et historique : Pilotage → Bugs</div>
  </div>
</div></body></html>`;
}

async function sendAlertEmail(event, count = 1) {
  await envoyerEmail({
    from:    "Mongazon360 Pilotage <bonjour@mongazon360.fr>",
    to:      [ALERT_TO],
    subject: `${emojiDe(event)} [MG360]${STA ? " [STA]" : ""} ${event.kind}${event.details?.Diagnostic ? " · 🤖 robot très probable" : ""}`.slice(0, 150),
    html:    buildAlertHtml({ ...event, count }),
  });
}

// Enregistre un événement et envoie l'email si nécessaire. Ne lève jamais d'exception.
async function recordError(input, { forceEmail = false } = {}) {
  const event = {
    source:     input.source === "server" ? "server" : "client",
    severity:   ["error", "warning", "info"].includes(input.severity) ? input.severity : "error",
    kind:       clip(input.kind || "Erreur", 120),
    message:    clip(input.message || "(sans message)", 1000),
    path:       clip(input.path, 300),
    user_id:    clip(input.userId, 80),
    user_agent: clip(input.userAgent, 400),
    details:    input.details && typeof input.details === "object"
                  ? Object.fromEntries(Object.entries(input.details).slice(0, 20).map(([k, v]) =>
                      [clip(k, 60), clip(typeof v === "object" ? JSON.stringify(v) : v, 800)]))
                  : null,
  };
  event.fingerprint = fingerprint(event.kind, event.message);
  const diagnostic = event.source === "client" ? diagnosticRobot(event.user_agent, event.details || {}) : null;
  if (diagnostic) event.details = { Diagnostic: diagnostic, ...event.details };

  try {
    const sb   = supabase();
    const hour = new Date(Date.now() - 3600e3).toISOString();

    const { count: lastHour } = await sb.from("error_events")
      .select("id", { count: "exact", head: true }).gte("created_at", hour);
    if ((lastHour || 0) >= EVENTS_PER_HOUR && !forceEmail) return { stored: false, emailed: false };

    const { data: row, error: insErr } = await sb.from("error_events").insert(event).select("id").single();
    if (insErr) throw new Error("Supabase : " + insErr.message);

    let shouldEmail = forceEmail;
    let count = 1;
    if (!shouldEmail && event.severity !== "info") {
      const since = new Date(Date.now() - EMAIL_DEDUP_H * 3600e3).toISOString();
      const [{ count: alreadyEmailed }, { count: emailsLastHour }, { count: occurrences }] = await Promise.all([
        sb.from("error_events").select("id", { count: "exact", head: true })
          .eq("fingerprint", event.fingerprint).eq("emailed", true).gte("created_at", since),
        sb.from("error_events").select("id", { count: "exact", head: true })
          .eq("emailed", true).gte("created_at", hour),
        sb.from("error_events").select("id", { count: "exact", head: true })
          .eq("fingerprint", event.fingerprint).gte("created_at", since),
      ]);
      shouldEmail = !alreadyEmailed && (emailsLastHour || 0) < EMAILS_PER_HOUR;
      count = occurrences || 1;
    }

    if (shouldEmail) {
      await sendAlertEmail(event, count);
      await sb.from("error_events").update({ emailed: true }).eq("id", row.id);
    }
    return { stored: true, emailed: shouldEmail };
  } catch (e) {
    console.error("[alerting]", e.message);
    // Dernier recours : si la base est inaccessible, tenter quand même l'email
    try { await sendAlertEmail(event); return { stored: false, emailed: true }; }
    catch (e2) { console.error("[alerting] email:", e2.message); return { stored: false, emailed: false }; }
  }
}

// Erreur côté serveur (fonctions api/*) — à appeler dans les catch critiques.
async function reportServerError(kind, err, details = {}) {
  console.error(`[${kind}]`, err?.message || err);
  return recordError({
    source: "server",
    severity: "error",
    kind,
    message: err?.message || String(err),
    details: { ...details, ...(err?.stack ? { Stack: String(err.stack).slice(0, 800) } : {}) },
  });
}

// Demande d'un client à traiter (résiliation pour un motif légitime) : même circuit qu'une erreur (email, Pilotage → Bugs), annoncée
// comme une demande, avec ce qu'il faut faire (détail « À faire »)
const signalerDemande = (kind, message, aFaire, details = {}) =>
  recordError({ source: "server", severity: "warning", kind, message, details: { "À faire": aFaire, ...details } });

// Signal de vie (tâches planifiées…) : table system_status
async function setStatus(key, value) {
  try {
    await supabase().from("system_status")
      .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: "key" });
  } catch (e) { console.error("[alerting] status:", e.message); }
}

async function getStatus(key) {
  try {
    const { data } = await supabase().from("system_status").select("value, updated_at").eq("key", key).maybeSingle();
    return data || null;
  } catch { return null; }
}

module.exports = { recordError, reportServerError, signalerDemande, setStatus, getStatus, fingerprint };
