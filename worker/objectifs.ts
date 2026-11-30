// Objectifs définis dans le tableau de bord, sans toucher au site : une page atteinte
// (« /merci/ », « /blog/* ») ou un événement déjà mesuré par la balise (formulaire envoyé,
// clic sur un téléphone, objectif data-sillage…). Une conversion = un visiteur du jour qui
// atteint l'objectif ; la valeur en euros est celle saisie pour l'objectif.
import { TYPES_EVENEMENT, type TypeEvenement } from "../shared/types";
import { clausePeriode, type Requete } from "./stats";

export interface Objectif {
  id: number;
  site: string;
  nom: string;
  type: "page" | "evenement";
  /** Page (« * » final pour un préfixe) ou événement « type » / « type:cible ». */
  cible: string;
  /** Valeur d'une conversion, en centimes ; null si non renseignée. */
  valeur: number | null;
  /** Conversions visées par mois civil ; null si aucune. */
  cible_mois: number | null;
}

export type NouvelObjectif = Omit<Objectif, "id">;

/** Valide un objectif saisi dans le tableau de bord ; message d'erreur sinon. */
export function lireObjectif(brut: Record<string, unknown>, sites: string[]): NouvelObjectif | string {
  const site = typeof brut.site === "string" ? brut.site.toLowerCase() : "";
  if (!sites.includes(site)) return "Site inconnu.";
  const nom = typeof brut.nom === "string" ? brut.nom.trim() : "";
  if (nom.length < 2 || nom.length > 80) return "Nom de 2 à 80 caractères.";
  const type = brut.type === "page" || brut.type === "evenement" ? brut.type : null;
  if (!type) return "Type inconnu.";
  const cible = typeof brut.cible === "string" ? brut.cible.trim() : "";
  if (type === "page" && (!cible.startsWith("/") || cible.length > 300 || cible.slice(0, -1).includes("*"))) return "Page : une adresse commençant par « / », « * » final permis.";
  if (type === "evenement") {
    const [t, ...reste] = cible.split(":");
    if (!TYPES_EVENEMENT.includes(t as TypeEvenement) || reste.join(":").length > 200) return "Événement inconnu.";
  }
  const nombre = (v: unknown, max: number) => (v === null || v === undefined || v === "" ? null : Number.isInteger(v) && (v as number) >= 0 && (v as number) <= max ? (v as number) : NaN);
  const valeur = nombre(brut.valeur, 100_000_000);
  const cible_mois = nombre(brut.cible_mois, 10_000_000);
  if (Number.isNaN(valeur) || Number.isNaN(cible_mois)) return "Valeur ou cible mensuelle invalide.";
  return { site, nom, type, cible, valeur, cible_mois };
}

/** Sous-requête des visiteurs du jour qui atteignent l'objectif sur la période. */
function convertis(o: Objectif, r: Requete): { sql: string; valeurs: unknown[] } {
  const w = clausePeriode([o.site], r);
  if (o.type === "page") {
    const prefixe = o.cible.endsWith("*");
    const motif = prefixe ? `${o.cible.slice(0, -1).replace(/[\\%_]/g, "\\$&")}%` : o.cible;
    return {
      sql: `SELECT DISTINCT visiteur FROM visites WHERE ${w.sql} AND robot = 0 AND visiteur IS NOT NULL AND ${prefixe ? "page LIKE ? ESCAPE '\\'" : "page = ?"}`,
      valeurs: [...w.valeurs, motif],
    };
  }
  const [type, ...reste] = o.cible.split(":");
  const cible = reste.join(":");
  return {
    sql: `SELECT DISTINCT visiteur FROM evenements WHERE ${w.sql} AND visiteur IS NOT NULL AND type = ?${cible ? " AND cible = ?" : ""}`,
    valeurs: [...w.valeurs, type, ...(cible ? [cible] : [])],
  };
}

export interface Resultat {
  conversions: number;
  visiteurs: number;
  /** Conversions du mois civil en cours, pour la cible mensuelle. */
  mois: number;
}

export async function resultat(db: D1Database, o: Objectif, r: Requete, debutMois: string, aujourdhui: string): Promise<Resultat> {
  const c = convertis(o, r);
  const m = convertis(o, { ...r, de: debutMois, a: aujourdhui });
  const w = clausePeriode([o.site], r);
  const ligne = await db
    .prepare(`SELECT (SELECT COUNT(*) FROM (${c.sql})) AS conversions, (SELECT COUNT(DISTINCT visiteur) FROM visites WHERE ${w.sql} AND robot = 0) AS visiteurs, (SELECT COUNT(*) FROM (${m.sql})) AS mois`)
    .bind(...c.valeurs, ...w.valeurs, ...m.valeurs)
    .first<Resultat>();
  return { conversions: ligne?.conversions ?? 0, visiteurs: ligne?.visiteurs ?? 0, mois: ligne?.mois ?? 0 };
}

/** Provenance et page d'entrée des visiteurs convertis (leur première page du jour). */
export async function origines(db: D1Database, o: Objectif, r: Requete) {
  const c = convertis(o, r);
  const w = clausePeriode([o.site], r);
  const base = `WITH conv AS (${c.sql}),
    premiere AS (SELECT v.page, COALESCE(v.provenance, '') AS provenance FROM visites v
      JOIN (SELECT visiteur, MIN(id) AS id FROM visites WHERE ${w.sql} AND robot = 0 AND visiteur IN (SELECT visiteur FROM conv) GROUP BY visiteur) f ON v.id = f.id)`;
  const lire = async (col: "provenance" | "page") =>
    (
      await db
        .prepare(`${base} SELECT ${col} AS valeur, COUNT(*) AS conversions FROM premiere GROUP BY ${col} ORDER BY conversions DESC LIMIT 8`)
        .bind(...c.valeurs, ...w.valeurs)
        .all<{ valeur: string; conversions: number }>()
    ).results;
  const [provenances, entrees] = await Promise.all([lire("provenance"), lire("page")]);
  return { provenances, entrees };
}

/** Revenus des achats (sillage.achat) : total, nombre, acheteurs, taux, panier moyen, produits. */
export async function revenus(db: D1Database, r: Requete) {
  const w = clausePeriode(r.sites, r);
  const total = await db
    .prepare(
      `SELECT COUNT(*) AS achats, COALESCE(SUM(montant), 0) AS montant, COUNT(DISTINCT visiteur) AS acheteurs,
        (SELECT COUNT(DISTINCT visiteur) FROM visites WHERE ${w.sql} AND robot = 0) AS visiteurs
       FROM evenements WHERE ${w.sql} AND type = 'achat' AND montant IS NOT NULL`,
    )
    .bind(...w.valeurs, ...w.valeurs)
    .first<{ achats: number; montant: number; acheteurs: number; visiteurs: number }>();
  const { results: produits } = await db
    .prepare(`SELECT COALESCE(cible, '') AS valeur, COUNT(*) AS achats, SUM(montant) AS montant FROM evenements WHERE ${w.sql} AND type = 'achat' AND montant IS NOT NULL GROUP BY cible ORDER BY montant DESC LIMIT 10`)
    .bind(...w.valeurs)
    .all<{ valeur: string; achats: number; montant: number }>();
  return { achats: total?.achats ?? 0, montant: total?.montant ?? 0, acheteurs: total?.acheteurs ?? 0, visiteurs: total?.visiteurs ?? 0, produits };
}
