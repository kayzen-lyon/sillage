// Comportement sur une page, d'après le module facultatif c.js : liens internes suivis,
// carte des clics, clics répétés, clics sans effet, lecture des vidéos, copies,
// impressions et partages. Tout est compté par événement ; rien n'identifie un visiteur.
import { clausePeriode, type Requete } from "./stats";

/** Position d'un clic : « x,y,écran », x en % (0-100), y en pixels (multiple de 10). */
export function lireClic(cible: unknown): string | null {
  if (typeof cible !== "string") return null;
  const m = /^(\d{1,3}),(\d{1,6}),([om])$/.exec(cible);
  if (!m || Number(m[1]) > 100 || Number(m[2]) % 10) return null;
  return cible;
}

/** Taille d'une case de la carte : 5 % de large, 50 pixels de haut. */
export const CASE_X = 5;
export const CASE_Y = 50;
/** Au-delà, la page est coupée : 6 000 pixels couvrent l'immense majorité des pages. */
export const HAUTEUR_MAX = 6000;

export interface Case {
  x: number;
  y: number;
  n: number;
}

/** Regroupe les clics en cases (x, y = coin haut gauche de la case). */
export function cases(lignes: { cible: string; n: number }[], ecran: "o" | "m"): Case[] {
  const somme = new Map<string, Case>();
  for (const l of lignes) {
    const [xs, ys, e] = l.cible.split(",");
    if (e !== ecran) continue;
    const x = Math.min(100 - CASE_X, Math.floor(Number(xs) / CASE_X) * CASE_X);
    const y = Math.floor(Number(ys) / CASE_Y) * CASE_Y;
    if (!Number.isFinite(x) || !Number.isFinite(y) || y >= HAUTEUR_MAX) continue;
    const cle = `${x},${y}`;
    const c = somme.get(cle) ?? { x, y, n: 0 };
    c.n += l.n;
    somme.set(cle, c);
  }
  return [...somme.values()].sort((a, b) => b.n - a.n);
}

export interface Video {
  nom: string;
  paliers: Record<string, number>;
}

/** Vidéos : « nom · palier » → { nom, paliers: { "0": lancements, "25": …, "100": … } }. */
export function videos(lignes: { cible: string; n: number }[]): Video[] {
  const parNom = new Map<string, Video>();
  for (const l of lignes) {
    const i = l.cible.lastIndexOf(" · ");
    if (i < 0) continue;
    const nom = l.cible.slice(0, i);
    const palier = l.cible.slice(i + 3);
    if (!["0", "25", "50", "75", "100"].includes(palier)) continue;
    const v = parNom.get(nom) ?? { nom, paliers: {} };
    v.paliers[palier] = (v.paliers[palier] ?? 0) + l.n;
    parNom.set(nom, v);
  }
  return [...parNom.values()].sort((a, b) => (b.paliers["0"] ?? 0) - (a.paliers["0"] ?? 0));
}

const TYPES_PAGE = ["lien", "rage", "mort", "video", "copie", "impression", "partage"] as const;

/** Tout le comportement d'une page sur la période. */
export async function comportementPage(db: D1Database, r: Requete, page: string, ecran: "o" | "m") {
  const w = clausePeriode(r.sites, r);
  type Ligne = { type?: string; cible: string; n: number };
  const [clics, autres, vues] = await Promise.all([
    db.prepare(`SELECT cible, COUNT(*) AS n FROM evenements WHERE ${w.sql} AND page = ? AND type = 'clic' GROUP BY cible`).bind(...w.valeurs, page).all<Ligne>(),
    db
      .prepare(
        `SELECT type, COALESCE(cible, '') AS cible, COUNT(*) AS n FROM evenements WHERE ${w.sql} AND page = ? AND type IN (${TYPES_PAGE.map(() => "?").join(", ")}) GROUP BY type, cible ORDER BY n DESC LIMIT 400`,
      )
      .bind(...w.valeurs, page, ...TYPES_PAGE)
      .all<Ligne>(),
    db.prepare(`SELECT '' AS cible, COUNT(*) AS n FROM visites WHERE ${w.sql} AND page = ? AND robot = 0`).bind(...w.valeurs, page).all<Ligne>(),
  ]);
  const de = (type: string) => autres.results.filter((l) => l.type === type).map((l) => ({ valeur: l.cible, n: l.n }));
  const total = (type: string) => de(type).reduce((s, l) => s + l.n, 0);
  const lignesClic = clics.results;
  return {
    vues: vues.results[0]?.n ?? 0,
    clics: {
      ecran,
      total: lignesClic.filter((l) => l.cible.endsWith(`,${ecran}`)).reduce((s, l) => s + l.n, 0),
      autreEcran: lignesClic.filter((l) => !l.cible.endsWith(`,${ecran}`)).reduce((s, l) => s + l.n, 0),
      cases: cases(lignesClic, ecran),
    },
    liens: de("lien").slice(0, 15),
    rage: de("rage").slice(0, 10),
    mort: de("mort").slice(0, 10),
    videos: videos(autres.results.filter((l) => l.type === "video")),
    copies: total("copie"),
    impressions: total("impression"),
    partages: total("partage"),
  };
}

/** Pages à surveiller : celles où les visiteurs cliquent le plus sans succès. */
export async function pagesAFriction(db: D1Database, r: Requete) {
  const w = clausePeriode(r.sites, r);
  const { results } = await db
    .prepare(
      `SELECT page AS valeur, SUM(type = 'clic') AS clics, SUM(type = 'rage') AS rage, SUM(type = 'mort') AS mort
       FROM evenements WHERE ${w.sql} AND type IN ('clic', 'rage', 'mort') GROUP BY page ORDER BY rage + mort DESC, clics DESC LIMIT 15`,
    )
    .bind(...w.valeurs)
    .all<{ valeur: string; clics: number; rage: number; mort: number }>();
  return results;
}
