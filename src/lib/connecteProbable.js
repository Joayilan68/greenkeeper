// Un compte est-il connecté sur cet appareil ? Réponse avant le chargement de Clerk : marque posée par l'app, ou cookie
// __client_uat que Clerk pose sur notre domaine (0 = déconnecté). Lu par l'app (src/App.jsx) et, avant tout affichage, par
// l'accueil écrit dans la page au build (scripts/accueilStatique.mjs y copie cette fonction : ni import, ni constante du module).
export function connecteProbable() {
  try { if (localStorage.getItem("mg360_connecte") === "1") return true; } catch { /* stockage indisponible */ }
  try { return /(?:^|;\s*)__client_uat(?:_[\w-]+)?=[1-9]/.test(document.cookie); } catch { return false; }
}
