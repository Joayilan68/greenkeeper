// api/avis.cjs — avis des utilisateurs sur l'app (go de Jordan du 20/12/2026, CLAUDE.md « Personnalisation ») : carte
// « Mongazon360 t'aide-t-il ? » de l'accueil (src/components/AvisApp.jsx), posée après 14 jours d'utilisation → table
// avis_utilisateurs (serveur uniquement, une réponse par compte ; politique de confidentialité 5.8 : 2 ans, supprimée avec le
// compte) ; synthèse dans Pilotage → Activité (api/stats.js, type=avis), jamais d'email ni de nom.
// POST /api/send?type=avis   corps : { note: 1 à 5, manque: texte facultatif, langue }   — Bearer Clerk obligatoire
const { reportServerError } = require("./alerting.cjs");
const { verifiedUserId, compteExclu } = require("./auth.cjs");
const { accesPremiumCompte } = require("./premium.cjs");
const LANGUES = ["fr"]; // app en français seul en production tant que les langues n'y sont pas ouvertes

const MAX_TEXTE = 500;
const CONSERVATION_JOURS = 730; // politique de confidentialité 5.3 et 5.8 : 2 ans

async function compteClerk(userId) {
  const r = await fetch(`https://api.clerk.com/v1/users/${userId}`, { headers: { Authorization: `Bearer ${process.env.CLERK_SECRET_KEY}` } });
  if (!r.ok) throw new Error(`Compte Clerk illisible (HTTP ${r.status})`);
  return r.json();
}

async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Méthode non autorisée" });
  const userId = await verifiedUserId(req);
  if (!userId) return res.status(401).json({ error: "Connexion requise" });
  const b = req.body || {};
  const note = Number(b.note);
  if (!Number.isInteger(note) || note < 1 || note > 5) return res.status(400).json({ error: "Note de 1 à 5 attendue" });
  const manque = String(b.manque ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_TEXTE) || null;
  const langue = LANGUES.includes(b.langue) ? b.langue : "fr";

  try {
    const supabase = require("@supabase/supabase-js").createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
    // Une réponse par compte : un second envoi (autre appareil) ne remplace pas la première
    const { data: deja, error: errDeja } = await supabase.from("avis_utilisateurs").select("id").eq("user_id", userId).limit(1);
    if (errDeja) throw errDeja;
    if (deja.length) return res.json({ ok: true, deja: true });
    const u = await compteClerk(userId);
    const { error } = await supabase.from("avis_utilisateurs").insert({
      user_id: userId, note, manque, langue,
      premium: accesPremiumCompte(u),
      anciennete_jours: Math.max(0, Math.floor((Date.now() - u.created_at) / 86400000)),
      test: compteExclu(u),
    });
    if (error?.code === "23505") return res.json({ ok: true, deja: true }); // même réponse envoyée deux fois en même temps
    if (error) throw error;
    return res.json({ ok: true });
  } catch (e) {
    await reportServerError("Avis des utilisateurs — enregistrement en échec", e, { "Note": note });
    return res.status(500).json({ error: "Enregistrement impossible" });
  }
}

// Pilotage → Activité : moyenne et répartition des notes (sans les comptes admins et de test), Premium et gratuit, réponses
// « Plus tard » en attente (profils), derniers commentaires ; jamais l'identifiant, l'email ni le nom du compte
async function synthese(supabase) {
  const [avis, reportes] = await Promise.all([
    supabase.from("avis_utilisateurs").select("note, manque, langue, premium, anciennete_jours, test, created_at")
      .order("created_at", { ascending: false }).limit(5000),
    supabase.from("profiles").select("user_id", { count: "exact", head: true })
      .not("data->avis->>reporte_au", "is", null).is("data->avis->>le", null),
  ]);
  if (avis.error) throw avis.error;
  const comptes = avis.data.filter(a => !a.test);
  const moyenne = (l) => l.length ? Math.round(l.reduce((s, a) => s + a.note, 0) / l.length * 10) / 10 : null;
  const groupe = (l) => ({ nombre: l.length, moyenne: moyenne(l) });
  return {
    total: comptes.length,
    tests: avis.data.length - comptes.length,
    moyenne: moyenne(comptes),
    repartition: [1, 2, 3, 4, 5].map(n => comptes.filter(a => a.note === n).length),
    premium: groupe(comptes.filter(a => a.premium)),
    gratuit: groupe(comptes.filter(a => !a.premium)),
    reportes: reportes.error ? null : reportes.count,
    commentaires: avis.data.filter(a => a.manque).slice(0, 40),
  };
}

// Tâche du matin : avis de plus de 2 ans supprimés (politique de confidentialité 5.8)
async function purger(supabase) {
  const { error } = await supabase.from("avis_utilisateurs").delete()
    .lt("created_at", new Date(Date.now() - CONSERVATION_JOURS * 86400000).toISOString());
  if (error) throw new Error(error.message);
}

module.exports = { handler, synthese, purger };
