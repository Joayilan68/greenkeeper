// api/premium.cjs
// Premium offert (famille, bêta-testeurs…) et essai de 7 jours — règles uniques côté serveur.
// Deux sources, toutes deux écrites uniquement par le serveur :
//   - Clerk publicMetadata : guestAccess (true) + guestUntil ("AAAA-MM-JJ", absent = à vie)
//   - Supabase user_access : status "guest" + guest_until (null = à vie)
// La date de fin est incluse (accès jusqu'au soir du jour indiqué, heure de Paris).

// Essai Premium : 7 jours à partir de la création du compte (date Clerk, que l'utilisateur ne peut pas modifier)
const ESSAI_MS = 7 * 86400000;
const essaiActif = (createdAt, now = Date.now()) => {
  const t = typeof createdAt === "number" ? createdAt : Date.parse(createdAt);
  return t > 0 && now < t + ESSAI_MS;
};

const todayParis = () => new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });

const stillValid = (until) => !until || String(until).slice(0, 10) >= todayParis();

// Accès offert encore valide d'après les métadonnées Clerk (publicMetadata ou public_metadata)
function clerkGuestActive(publicMetadata) {
  const pm = publicMetadata || {};
  return pm.guestAccess === true && stillValid(pm.guestUntil);
}

// Accès offert encore valide d'après une ligne user_access
function rowGuestActive(row) {
  return row?.status === "guest" && stillValid(row.guest_until);
}

// Vérité complète : Clerk d'abord (sans requête), sinon user_access
async function isGuestUser(userId, publicMetadata) {
  if (clerkGuestActive(publicMetadata)) return true;
  try {
    const { createClient } = require("@supabase/supabase-js");
    const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY);
    const { data } = await sb.from("user_access").select("status, guest_until").eq("user_id", userId).maybeSingle();
    return rowGuestActive(data);
  } catch (e) {
    console.warn("[premium] lecture user_access :", e.message);
    return false;
  }
}

// Accès Premium constaté d'un compte Clerk au format de l'API (public_metadata, created_at) : abonnement, essai de 7 jours ou
// Premium offert (ligue d'hiver : départage du règlement ; avis des utilisateurs)
function accesPremiumCompte(u) {
  const pm = u.public_metadata || {};
  return pm.isSubscribed === true || ["active", "trialing"].includes(pm.subscriptionStatus) || clerkGuestActive(pm) || essaiActif(u.created_at);
}

module.exports = { ESSAI_MS, essaiActif, todayParis, clerkGuestActive, rowGuestActive, isGuestUser, accesPremiumCompte };
