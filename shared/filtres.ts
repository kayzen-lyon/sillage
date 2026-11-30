// Opérateurs des filtres, portés par la valeur pour rester dans l'adresse (f.page=…) :
//   « /tarifs/ »   est égal à
//   « !/tarifs/ »  est différent de
//   « ~blog »      contient
//   « !~blog »     ne contient pas
// Une vraie valeur ne commence jamais par « ! » ou « ~ » (chemins, domaines, codes).
export const OPERATEURS = ["est", "nest", "contient", "necontient"] as const;
export type Operateur = (typeof OPERATEURS)[number];

const PREFIXES: Record<Operateur, string> = { est: "", nest: "!", contient: "~", necontient: "!~" };

export function lireFiltre(brut: string): { op: Operateur; valeur: string } {
  if (brut.startsWith("!~")) return { op: "necontient", valeur: brut.slice(2) };
  if (brut.startsWith("~")) return { op: "contient", valeur: brut.slice(1) };
  if (brut.startsWith("!")) return { op: "nest", valeur: brut.slice(1) };
  return { op: "est", valeur: brut };
}

export const ecrireFiltre = (op: Operateur, valeur: string) => `${PREFIXES[op]}${valeur}`;

/** Condition SQL sur une expression ; LIKE échappé pour « contient ». */
export function conditionFiltre(expr: string, brut: string): { sql: string; valeur: string } {
  const { op, valeur } = lireFiltre(brut);
  const motif = `%${valeur.replace(/[\\%_]/g, "\\$&")}%`;
  switch (op) {
    case "contient":
      return { sql: `${expr} LIKE ? ESCAPE '\\'`, valeur: motif };
    case "necontient":
      return { sql: `COALESCE(${expr}, '') NOT LIKE ? ESCAPE '\\'`, valeur: motif };
    case "nest":
      return { sql: `COALESCE(${expr}, '') <> ?`, valeur };
    default:
      return { sql: `${expr} = ?`, valeur };
  }
}
