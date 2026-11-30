// Parcours des visiteurs, calculés sur les pages vues brutes (conservées 13 mois) :
// entonnoir, pages précédentes et suivantes, pages de sortie, lecture et défilement,
// fréquentation par jour et par heure. Un « parcours » est la suite des pages d'une même
// empreinte du jour : il ne relie jamais deux journées, et ne contient aucune donnée
// d'identification. Les robots sont exclus.
import { clausePeriode, type Requete } from "./stats";

export const ETAPES_MAX = 5;
const PAGE_MAX = 300;

/** Étapes d'un entonnoir : chemins commençant par « / », « * » final pour un préfixe. */
export function lireEtapes(brut: string | undefined): string[] | null {
  const etapes = (brut ?? "")
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean);
  if (etapes.length < 2 || etapes.length > ETAPES_MAX) return null;
  return etapes.every((e) => e.startsWith("/") && e.length <= PAGE_MAX && !e.slice(0, -1).includes("*")) ? etapes : null;
}

const condition = (etape: string) => (etape.endsWith("*") ? { sql: "page LIKE ? ESCAPE '\\'", valeur: `${etape.slice(0, -1).replace(/[\\%_]/g, "\\$&")}%` } : { sql: "page = ?", valeur: etape });

/** Visiteurs qui atteignent chaque étape, dans l'ordre, au cours de la même journée. */
export async function entonnoir(db: D1Database, r: Requete, etapes: string[]): Promise<{ etape: string; visiteurs: number }[]> {
  const w = clausePeriode(r.sites, r);
  const ctes: string[] = [`v AS (SELECT id, visiteur, page FROM visites WHERE ${w.sql} AND robot = 0 AND visiteur IS NOT NULL)`];
  const valeurs: unknown[] = [...w.valeurs];
  etapes.forEach((etape, i) => {
    const c = condition(etape);
    ctes.push(
      i === 0
        ? `e0 AS (SELECT visiteur, MIN(id) AS id FROM v WHERE ${c.sql} GROUP BY visiteur)`
        : `e${i} AS (SELECT v.visiteur, MIN(v.id) AS id FROM v JOIN e${i - 1} p ON v.visiteur = p.visiteur AND v.id > p.id WHERE v.${c.sql} GROUP BY v.visiteur)`,
    );
    valeurs.push(c.valeur);
  });
  const sql = `WITH ${ctes.join(", ")} SELECT ${etapes.map((_, i) => `(SELECT COUNT(*) FROM e${i}) AS n${i}`).join(", ")}`;
  const ligne = await db.prepare(sql).bind(...valeurs).first<Record<string, number>>();
  return etapes.map((etape, i) => ({ etape, visiteurs: ligne?.[`n${i}`] ?? 0 }));
}

const suite = (w: { sql: string }) =>
  `WITH s AS (SELECT page, LAG(page) OVER (PARTITION BY visiteur ORDER BY id) AS avant, LEAD(page) OVER (PARTITION BY visiteur ORDER BY id) AS apres FROM visites WHERE ${w.sql} AND robot = 0 AND visiteur IS NOT NULL)`;

/** Pages vues juste avant et juste après une page (« null » : entrée sur le site, ou sortie). */
export async function autourDe(db: D1Database, r: Requete, page: string) {
  const w = clausePeriode(r.sites, r);
  const lire = async (col: "avant" | "apres") => {
    const { results } = await db
      .prepare(`${suite(w)} SELECT ${col} AS valeur, COUNT(*) AS n FROM s WHERE page = ? GROUP BY ${col} ORDER BY n DESC LIMIT 10`)
      .bind(...w.valeurs, page)
      .all<{ valeur: string | null; n: number }>();
    return results;
  };
  const [avant, apres] = await Promise.all([lire("avant"), lire("apres")]);
  return { page, avant, apres };
}

/** Pages de sortie : dernière page de la journée d'un visiteur, et part des vues qui finissent là. */
export async function sorties(db: D1Database, r: Requete) {
  const w = clausePeriode(r.sites, r);
  const { results } = await db
    .prepare(`${suite(w)} SELECT page AS valeur, SUM(apres IS NULL) AS sorties, COUNT(*) AS pv FROM s GROUP BY page HAVING sorties > 0 ORDER BY sorties DESC LIMIT 20`)
    .bind(...w.valeurs)
    .all<{ valeur: string; sorties: number; pv: number }>();
  return results;
}

/** Par page : vues, lecture médiane (s) et part des lectures arrivées à 25, 50, 75 et 90 % de la page. */
export async function lecture(db: D1Database, r: Requete) {
  const w = clausePeriode(r.sites, r);
  const { results } = await db
    .prepare(
      `WITH b AS (SELECT page, duree, defilement FROM visites WHERE ${w.sql} AND robot = 0),
       haut AS (SELECT page, COUNT(*) AS pv FROM b GROUP BY page ORDER BY pv DESC LIMIT 20),
       d AS (SELECT b.page, b.duree, ROW_NUMBER() OVER (PARTITION BY b.page ORDER BY b.duree) AS rang, COUNT(*) OVER (PARTITION BY b.page) AS n
             FROM b JOIN haut USING (page) WHERE b.duree IS NOT NULL AND b.duree > 0),
       med AS (SELECT page, AVG(duree) AS mediane FROM d WHERE rang IN ((n + 1) / 2, (n + 2) / 2) GROUP BY page),
       def AS (SELECT b.page, COUNT(b.defilement) AS mesures, SUM(b.defilement >= 25) AS d25, SUM(b.defilement >= 50) AS d50, SUM(b.defilement >= 75) AS d75, SUM(b.defilement >= 90) AS d90
               FROM b JOIN haut USING (page) GROUP BY b.page)
       SELECT haut.page AS valeur, haut.pv, ROUND(med.mediane) AS mediane, def.mesures, def.d25, def.d50, def.d75, def.d90
       FROM haut LEFT JOIN med USING (page) LEFT JOIN def USING (page) ORDER BY haut.pv DESC`,
    )
    .bind(...w.valeurs)
    .all<{ valeur: string; pv: number; mediane: number | null; mesures: number; d25: number; d50: number; d75: number; d90: number }>();
  return results;
}

/** Visiteurs par jour de la semaine (0 = dimanche) et par heure, en temps universel. */
export async function heures(db: D1Database, r: Requete) {
  const w = clausePeriode(r.sites, r);
  const { results } = await db
    .prepare(`SELECT CAST(strftime('%w', date) AS INTEGER) AS jour, CAST(strftime('%H', date) AS INTEGER) AS heure, COUNT(DISTINCT visiteur) AS visiteurs FROM visites WHERE ${w.sql} AND robot = 0 GROUP BY jour, heure`)
    .bind(...w.valeurs)
    .all<{ jour: number; heure: number; visiteurs: number }>();
  return results;
}
