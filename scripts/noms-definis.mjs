// scripts/noms-definis.mjs
// Contrôle à chaque build : un nom utilisé mais défini nulle part (constante ou fonction oubliée en déplaçant du code) ne gêne pas la
// construction de Vite et ne plante qu'à l'écran (fenêtre de Bob sur la STA, 25/12/2026). Ici, il fait échouer le build.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseSync, traverse } from "@babel/core";

// Fournis par le navigateur, par Node ou par la construction (vite.config.js)
const FOURNIS = new Set([...Object.getOwnPropertyNames(globalThis),
  ..."window document location localStorage sessionStorage alert confirm Notification Image Element Node MutationObserver FileReader".split(" "),
  "require", "module", "exports", "__dirname", "arguments", "__API_FUNCTIONS__"]);

const fichiers = ["src", "api", "scripts"].flatMap((dossier) => readdirSync(dossier, { recursive: true })
  .filter((f) => /\.(jsx?|mjs|cjs)$/.test(f)).map((f) => join(dossier, f)));
const oublis = fichiers.flatMap((fichier) => {
  const trouves = [];
  const arbre = parseSync(readFileSync(fichier, "utf8"), { babelrc: false, configFile: false, sourceType: "unambiguous", parserOpts: { plugins: ["jsx"] } });
  traverse(arbre, { Program(p) { for (const [nom, { loc }] of Object.entries(p.scope.globals)) if (!FOURNIS.has(nom)) trouves.push(`${fichier}:${loc.start.line}  ${nom}`); } });
  return trouves;
});
if (oublis.length) { console.error(`[noms] utilisés mais définis nulle part :\n${oublis.join("\n")}`); process.exit(1); }
console.log(`[noms] ${fichiers.length} fichiers : tous les noms utilisés sont définis`);
