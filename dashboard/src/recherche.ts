// État du tableau de bord porté par l'adresse : période, site, comparaison, filtres.
// Un lien copié rouvre exactement la même vue.
import { DIMENSIONS_FILTRE, type DimensionFiltre } from "../../shared/stats";

export const PERIODES = ["jour", "hier", "7j", "30j", "90j", "12m", "perso"] as const;
export type CodePeriode = (typeof PERIODES)[number];

export type Filtres = Partial<Record<DimensionFiltre, string>>;

export interface Recherche {
  site?: string;
  periode?: CodePeriode;
  de?: string;
  a?: string;
  comparer?: boolean;
  /** Comparer à la même période un an plus tôt plutôt qu'à la période précédente. */
  reference?: "annee";
  filtres?: Filtres;
}

const JOUR = /^\d{4}-\d{2}-\d{2}$/;

/** Valide les paramètres lus dans l'adresse ; toute valeur inattendue est ignorée. */
export function validerRecherche(brut: Record<string, unknown>): Recherche {
  const r: Recherche = {};
  if (typeof brut.site === "string" && brut.site.length <= 200) r.site = brut.site;
  if (typeof brut.periode === "string" && (PERIODES as readonly string[]).includes(brut.periode)) r.periode = brut.periode as CodePeriode;
  if (typeof brut.de === "string" && JOUR.test(brut.de)) r.de = brut.de;
  if (typeof brut.a === "string" && JOUR.test(brut.a)) r.a = brut.a;
  if (brut.comparer === true || brut.comparer === "true") r.comparer = true;
  if (brut.reference === "annee") r.reference = "annee";
  if (brut.filtres && typeof brut.filtres === "object") {
    const f: Filtres = {};
    for (const d of DIMENSIONS_FILTRE) {
      const v = (brut.filtres as Record<string, unknown>)[d];
      if (typeof v === "string" && v.length <= 300) f[d] = v;
    }
    if (Object.keys(f).length) r.filtres = f;
  }
  return r;
}

export const aujourdhui = () => new Date().toISOString().slice(0, 10);
export const decaler = (jour: string, n: number) => new Date(Date.parse(`${jour}T00:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);

/** Bornes (incluses) de la période demandée ; 30 jours par défaut. */
export function bornes(r: Recherche, auj = aujourdhui()): { de: string; a: string } {
  switch (r.periode ?? "30j") {
    case "jour":
      return { de: auj, a: auj };
    case "hier":
      return { de: decaler(auj, -1), a: decaler(auj, -1) };
    case "7j":
      return { de: decaler(auj, -6), a: auj };
    case "90j":
      return { de: decaler(auj, -89), a: auj };
    case "12m":
      return { de: decaler(auj, -364), a: auj };
    case "perso":
      if (r.de && r.a && r.de <= r.a) return { de: r.de, a: r.a > auj ? auj : r.a };
      return { de: decaler(auj, -29), a: auj };
    default:
      return { de: decaler(auj, -29), a: auj };
  }
}

/** Paramètres de l'API pour une recherche. */
export function parametres(r: Recherche, extra: Record<string, string> = {}): URLSearchParams {
  const p = new URLSearchParams(bornes(r));
  if (r.site) p.set("site", r.site);
  for (const [d, v] of Object.entries(r.filtres ?? {})) p.set(`f.${d}`, v);
  for (const [k, v] of Object.entries(extra)) p.set(k, v);
  return p;
}
