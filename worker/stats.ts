// Lecture des statistiques : agrégats pour les jours clos, pages vues brutes pour
// les jours pas encore agrégés (le jour en cours) et pour toute vue filtrée.
import { DIMENSIONS, EXPRESSION, PAR_VISITE, aujourdhui, dernierAgrege, jourSuivant, type Dimension } from "./agreger";
import type { LigneTop, Periode, PointSerie, Totaux } from "../shared/stats";
import { conditionFiltre } from "../shared/filtres";

export type Filtres = Partial<Record<(typeof DIMENSIONS)[number], string>>;

export interface Requete extends Periode {
  sites: string[];
  filtres: Filtres;
}

const JOUR = /^\d{4}-\d{2}-\d{2}$/;
export const DUREE_MAX_JOURS = 800;

const valide = (j: string | null): j is string => !!j && JOUR.test(j) && !Number.isNaN(Date.parse(`${j}T00:00:00Z`));
export const ecart = (de: string, a: string) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86400_000);
export const decaler = (jour: string, n: number) => new Date(Date.parse(`${jour}T00:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);

/** Période demandée (de, a inclus), bornée ; 30 derniers jours par défaut. */
export function lirePeriode(params: URLSearchParams, maintenant = Date.now()): Periode | null {
  const auj = aujourdhui(maintenant);
  const de = params.get("de");
  const a = params.get("a");
  if (!de && !a) return { de: decaler(auj, -29), a: auj };
  if (!valide(de) || !valide(a) || de > a || ecart(de, a) > DUREE_MAX_JOURS) return null;
  return { de, a: a > auj ? auj : a };
}

/** Filtres f.page=…, f.pays=… ; une dimension inconnue est ignorée. */
export function lireFiltres(params: URLSearchParams): Filtres {
  const f: Filtres = {};
  for (const d of DIMENSIONS) {
    const v = params.get(`f.${d}`);
    if (v !== null && v.length <= 300) f[d] = v;
  }
  return f;
}

/** Période précédente de même durée, juste avant. */
export function periodePrecedente(p: Periode): Periode {
  const n = ecart(p.de, p.a) + 1;
  return { de: decaler(p.de, -n), a: decaler(p.de, -1) };
}

const marques = (n: number) => Array.from({ length: n }, () => "?").join(", ");

/** Clause WHERE sur visites : sites, période, robots exclus, filtres. */
function clauseBrute(r: Requete, de: string, a: string): { sql: string; valeurs: unknown[] } {
  const base = [`site IN (${marques(r.sites.length)})`, "date >= ?", "date < ?", "robot = 0"];
  const valeursBase: unknown[] = [...r.sites, `${de} 00:00:00`, `${jourSuivant(a)} 00:00:00`];
  const parts = [...base];
  const valeurs = [...valeursBase];
  for (const [d, v] of Object.entries(r.filtres)) {
    const expr = EXPRESSION[d as keyof typeof EXPRESSION];
    if (PAR_VISITE.has(d)) {
      // Provenance, campagne : toutes les pages des visites dont la première page remplit la condition.
      const c = conditionFiltre("valeur", v);
      parts.push(
        `(substr(date, 1, 10) || site || COALESCE(visiteur, id)) IN (SELECT cle FROM (SELECT substr(date, 1, 10) || site || COALESCE(visiteur, id) AS cle, ${expr} AS valeur, ROW_NUMBER() OVER (PARTITION BY substr(date, 1, 10), site, COALESCE(visiteur, id) ORDER BY id) AS rang FROM visites WHERE ${base.join(" AND ")}) WHERE rang = 1 AND ${c.sql})`,
      );
      valeurs.push(...valeursBase, c.valeur);
    } else {
      // Égal, différent, contient, ne contient pas (voir shared/filtres.ts).
      const c = conditionFiltre(expr, v);
      parts.push(c.sql);
      valeurs.push(c.valeur);
    }
  }
  return { sql: parts.join(" AND "), valeurs };
}

/** Jours [de, coupure] lus dans les agrégats, (coupure, a] dans les pages vues brutes. */
async function coupure(db: D1Database, r: Requete): Promise<string | null> {
  if (Object.keys(r.filtres).length) return null;
  let min: string | null = null;
  for (const s of r.sites) {
    const d = await dernierAgrege(db, s);
    if (!d) return null;
    if (!min || d < min) min = d;
  }
  return min;
}

interface Morceaux {
  agrege: Periode | null;
  brut: Periode | null;
}

async function decouper(db: D1Database, r: Requete): Promise<Morceaux> {
  const c = await coupure(db, r);
  if (!c || c < r.de) return { agrege: null, brut: r };
  if (c >= r.a) return { agrege: r, brut: null };
  return { agrege: { de: r.de, a: c }, brut: { de: jourSuivant(c), a: r.a } };
}

const brut0 = { pv: 0, visiteurs: 0, rebonds: 0, duree: 0, lectures: 0 };

/** Totaux et série par jour de la période. */
export async function totauxEtSerie(db: D1Database, r: Requete): Promise<{ totaux: Totaux; serie: PointSerie[] }> {
  const m = await decouper(db, r);
  const parJour = new Map<string, { pv: number; visiteurs: number }>();
  const somme = { ...brut0 };
  if (m.agrege) {
    const { results } = await db
      .prepare(`SELECT jour, SUM(pv) AS pv, SUM(visiteurs) AS visiteurs, SUM(rebonds) AS rebonds, SUM(duree) AS duree, SUM(lectures) AS lectures FROM jours WHERE site IN (${marques(r.sites.length)}) AND jour >= ? AND jour <= ? GROUP BY jour`)
      .bind(...r.sites, m.agrege.de, m.agrege.a)
      .all<{ jour: string } & typeof brut0>();
    for (const l of results) {
      parJour.set(l.jour, { pv: l.pv, visiteurs: l.visiteurs });
      for (const k of Object.keys(brut0) as (keyof typeof brut0)[]) somme[k] += Number(l[k]) || 0;
    }
  }
  if (m.brut) {
    const w = clauseBrute(r, m.brut.de, m.brut.a);
    const [jours, rebonds] = await Promise.all([
      db
        .prepare(`SELECT substr(date, 1, 10) AS jour, COUNT(*) AS pv, COUNT(DISTINCT site || COALESCE(visiteur, id)) AS visiteurs, SUM(COALESCE(duree, 0)) AS duree, COUNT(duree) AS lectures FROM visites WHERE ${w.sql} GROUP BY 1`)
        .bind(...w.valeurs)
        .all<{ jour: string; pv: number; visiteurs: number; duree: number; lectures: number }>(),
      db
        .prepare(`SELECT COUNT(*) AS n FROM (SELECT 1 FROM visites WHERE ${w.sql} GROUP BY substr(date, 1, 10), site, COALESCE(visiteur, id) HAVING COUNT(*) = 1)`)
        .bind(...w.valeurs)
        .first<{ n: number }>(),
    ]);
    for (const l of jours.results) {
      parJour.set(l.jour, { pv: l.pv, visiteurs: l.visiteurs });
      somme.pv += l.pv;
      somme.visiteurs += l.visiteurs;
      somme.duree += l.duree ?? 0;
      somme.lectures += l.lectures;
    }
    somme.rebonds += rebonds?.n ?? 0;
  }
  const serie: PointSerie[] = [];
  for (let j = r.de; j <= r.a; j = jourSuivant(j)) serie.push({ jour: j, ...(parJour.get(j) ?? { pv: 0, visiteurs: 0 }) });
  return {
    serie,
    totaux: {
      visiteurs: somme.visiteurs,
      pv: somme.pv,
      rebond: somme.visiteurs ? somme.rebonds / somme.visiteurs : null,
      duree: somme.lectures ? Math.round(somme.duree / somme.lectures) : null,
    },
  };
}

/** Classement d'une dimension sur la période, du plus visité au moins visité. */
export async function classement(db: D1Database, r: Requete, dim: Dimension, limite = 100): Promise<LigneTop[]> {
  const m = await decouper(db, r);
  const total = new Map<string, LigneTop>();
  const ajouter = (l: LigneTop) => {
    const t = total.get(l.valeur);
    if (t) {
      t.pv += l.pv;
      t.visiteurs += l.visiteurs;
    } else total.set(l.valeur, { ...l });
  };
  if (m.agrege) {
    const { results } = await db
      .prepare(`SELECT valeur, SUM(pv) AS pv, SUM(visiteurs) AS visiteurs FROM agregats WHERE site IN (${marques(r.sites.length)}) AND dim = ? AND jour >= ? AND jour <= ? GROUP BY valeur ORDER BY visiteurs DESC, pv DESC LIMIT ?`)
      .bind(...r.sites, dim, m.agrege.de, m.agrege.a, limite * 2)
      .all<LigneTop>();
    results.forEach(ajouter);
  }
  if (m.brut) {
    const w = clauseBrute(r, m.brut.de, m.brut.a);
    const expr = dim === "entree" ? "page" : EXPRESSION[dim];
    const sql =
      dim === "entree" || PAR_VISITE.has(dim)
        ? `SELECT valeur, COUNT(*) AS pv, COUNT(*) AS visiteurs FROM (SELECT ${expr} AS valeur, ROW_NUMBER() OVER (PARTITION BY substr(date, 1, 10), site, COALESCE(visiteur, id) ORDER BY id) AS rang FROM visites WHERE ${w.sql}) WHERE rang = 1 GROUP BY valeur ORDER BY visiteurs DESC LIMIT ?`
        : `SELECT ${EXPRESSION[dim]} AS valeur, COUNT(*) AS pv, COUNT(DISTINCT substr(date, 1, 10) || site || COALESCE(visiteur, id)) AS visiteurs FROM visites WHERE ${w.sql} GROUP BY 1 ORDER BY visiteurs DESC, pv DESC LIMIT ?`;
    const { results } = await db.prepare(sql).bind(...w.valeurs, limite * 2).all<LigneTop>();
    results.forEach(ajouter);
  }
  return [...total.values()].sort((x, y) => y.visiteurs - x.visiteurs || y.pv - x.pv || x.valeur.localeCompare(y.valeur)).slice(0, limite);
}

/** Visiteurs des 30 dernières minutes et pages qu'ils regardent. */
export async function tempsReel(db: D1Database, sites: string[]): Promise<{ visiteurs: number; pages: LigneTop[] }> {
  const w = `site IN (${marques(sites.length)}) AND date >= datetime('now', '-30 minutes') AND robot = 0`;
  const [n, pages] = await Promise.all([
    db.prepare(`SELECT COUNT(DISTINCT site || COALESCE(visiteur, id)) AS n FROM visites WHERE ${w}`).bind(...sites).first<{ n: number }>(),
    db
      .prepare(`SELECT page AS valeur, COUNT(*) AS pv, COUNT(DISTINCT site || COALESCE(visiteur, id)) AS visiteurs FROM visites WHERE ${w} GROUP BY page ORDER BY visiteurs DESC LIMIT 10`)
      .bind(...sites)
      .all<LigneTop>(),
  ]);
  return { visiteurs: n?.n ?? 0, pages: pages.results };
}

/** Clause WHERE simple (sites et période) pour les tables d'événements, de robots et de performances. */
export function clausePeriode(sites: string[], p: Periode) {
  return { sql: `site IN (${marques(sites.length)}) AND date >= ? AND date < ?`, valeurs: [...sites, `${p.de} 00:00:00`, `${jourSuivant(p.a)} 00:00:00`] };
}
