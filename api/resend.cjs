// api/resend.cjs — envoi des emails par Resend, pour toutes les fonctions serveur (un email, ou un paquet : tableau).
// Un envoi refusé (adresse impossible, limite de l'offre, domaine…) lève une erreur avec la raison donnée par Resend,
// reprise telle quelle dans les alertes (Pilotage → Bugs). « cle » : clé d'idempotence, jamais deux emails pour le même événement.
async function envoyerEmail(corps, { cle } = {}) {
  const r = await fetch(`https://api.resend.com/emails${Array.isArray(corps) ? "/batch" : ""}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      ...(cle ? { "Idempotency-Key": cle } : {}),
    },
    body: JSON.stringify(corps),
  });
  const { message } = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(`Resend ${r.status} : ${message || "sans explication"}`), { statut: r.status });
  // Emails déjà partis dans la journée (UTC), d'après Resend, avec l'offre gratuite seulement : lu par api/confirmations.cjs
  await require("./alerting.cjs").setStatus("emails_du_jour", { jour: new Date().toISOString().slice(0, 10), envoyes: parseInt(r.headers.get("x-resend-daily-quota"), 10) || 0 });
}

module.exports = { envoyerEmail };
