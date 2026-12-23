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
  if (!r.ok) throw new Error(`Resend ${r.status} : ${message || "sans explication"}`);
}

module.exports = { envoyerEmail };
