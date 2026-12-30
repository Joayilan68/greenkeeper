// api/groq.cjs
// Appel à Groq, le même pour le diagnostic photo et pour Bob. L'offre gratuite limite les demandes et les jetons de toute l'app, par
// minute et par jour (CLAUDE.md, « Bob ») : quand une limite est atteinte, nouvel essai au moment indiqué par Groq, tant que
// l'attente tient dans la patience de l'appelant (en secondes, plus courte que la durée de sa fonction : vercel.json).

const ESSAIS_MAX = 5;
const UNITES = { ms: 1, s: 1000, m: 60000, h: 3600000 };

// « Please try again in 7.78s », « 480ms », « 14m24.5s » → millisecondes, avec une petite marge ; 3 s si Groq ne dit rien
function attenteDemandee(texte) {
  const duree = /try again in ([\dhms.]+)/i.exec(texte)?.[1] || "3s";
  return 400 + [...duree.matchAll(/([\d.]+)(ms|[hms])/g)].reduce((total, [, n, unite]) => total + parseFloat(n) * UNITES[unite], 0);
}

// Attente écrite dans un message : « 3 min », ou « 5 h » quand la limite du jour est atteinte
const delaiEcrit = (ms) => (ms < 90 * 60000 ? `${Math.ceil(ms / 60000)}\u00a0min` : `${Math.ceil(ms / 3600000)}\u00a0h`);

// Alerte envoyée à Jordan quand une limite est atteinte : détail « À faire » (api/alerting.cjs)
const A_FAIRE = `Rien si cela n'arrive qu'une fois : l'offre gratuite de Groq suffit pour environ 2 diagnostics photo par minute et 50 par jour.
Si un article parle de nous ou si l'alerte revient : https://console.groq.com/settings/billing/plans, offre Developer (carte bancaire, pas d'abonnement, environ un demi-centime par diagnostic, effet immédiat), puis https://console.groq.com/settings/billing/limits, « Add Limit », 10 $ par mois.`;

// Réponse : statut HTTP, texte brut, données (null si Groq a répondu en texte), limite atteinte, et délai avant de réessayer
async function demander(corps, patience) {
  const fin = Date.now() + patience * 1000;
  for (let essai = 1; ; essai++) {
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", { method: "POST", body: JSON.stringify(corps),
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.GROQ_API_KEY}` } });
    const brut = await r.text();
    let data = null;
    try { data = JSON.parse(brut); } catch { /* erreur HTTP en texte */ }
    const limite = r.status === 429 || data?.error?.code === "rate_limit_exceeded";
    const attente = limite ? attenteDemandee(brut) : 0;
    if (r.status !== 429 || essai === ESSAIS_MAX || Date.now() + attente > fin) return { statut: r.status, brut, data, limite, delai: delaiEcrit(attente) };
    console.warn(`[groq] limite atteinte, essai ${essai} : nouvel essai dans ${Math.round(attente / 1000)} s`);
    await new Promise((suite) => setTimeout(suite, attente));
  }
}

module.exports = { A_FAIRE, demander };
