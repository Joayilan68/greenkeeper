// src/components/MentionAmazon.jsx
// Mention des liens Amazon, partout où l'app en montre : la phrase demandée au mot près par le programme Partenaires d'Amazon, dans
// chaque langue (accords de partenaires.amazon.fr, affiliate-program.amazon.co.uk et partnernet.amazon.de, lus le 30/12/2026)
import { t } from "../lib/langue";

export default function MentionAmazon({ style }) {
  return (
    <div style={{ fontSize:10, lineHeight:1.5, color:"#fde68a", ...style }}>
      {t("Liens partenaires, sans surcoût. En tant que Partenaire Amazon, je réalise un bénéfice sur les achats remplissant les conditions requises.")}
    </div>
  );
}
