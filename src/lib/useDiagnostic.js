// src/lib/useDiagnostic.js
// Diagnostics faits sur cet appareil (20 au plus), affichés par la page Diagnostic avec ceux de la base ; chacun porte le compte
// qui l'a fait (absent des plus anciens) et n'est montré qu'à lui
import { useState } from "react";

const CLE = "gk_diagnostics";
const lire = () => { try { return JSON.parse(localStorage.getItem(CLE)) || []; } catch { return []; } };

export function useDiagnostic(compte) {
  const [tous, setTous] = useState(lire);
  const save = (diag) => {
    const suite = [{ ...diag, compte }, ...tous].slice(0, 20);
    setTous(suite);
    try { localStorage.setItem(CLE, JSON.stringify(suite)); } catch { /* mémoire de l'appareil pleine : le diagnostic est dans la base */ }
  };
  return { diagnostics: tous.filter((d) => !d.compte || d.compte === compte), save };
}
