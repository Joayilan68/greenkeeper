// src/components/Lien.jsx
// Lien d'une page visiteur : une vraie adresse, suivie par Google et utilisable avant le chargement de l'app, qui change
// d'écran sans rechargement une fois l'app chargée. « web » : adresse publique de l'écran quand elle est différente
// (les articles se lisent à /lire dans l'app, à /conseils sur le site). « state » : ce que l'écran suivant reprend.
import { useLinkClickHandler } from "react-router-dom";

export default function Lien({ vers, web = vers, state, onClick, ...reste }) {
  const ouvrir = useLinkClickHandler(vers, { state });
  return <a href={web} onClick={(e) => { onClick?.(e); ouvrir(e); }} {...reste} />;
}
