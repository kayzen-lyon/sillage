// Score d'une entreprise : adéquation à la cible × intérêt montré, chaque point expliqué.
// Utilisé par le Worker (alertes) et par le tableau de bord (onglet Entreprises).

/** Cible, réglée dans la variable CIBLE (JSON). Tout est facultatif. */
export interface Cible {
  /** Codes NAF ou débuts de code : « 62 » couvre 62.01Z, 62.02A… */
  naf?: string[];
  /** Tranches d'effectif INSEE acceptées, par exemple ["11", "12", "21", "22"]. */
  effectifs?: string[];
  /** Codes région INSEE du siège, par exemple ["84"] pour Auvergne-Rhône-Alpes. */
  regions?: string[];
  /** Pages qui montrent un intérêt fort, par exemple ["/tarifs", "/contact"]. */
  pages?: string[];
  /** Score à partir duquel l'entreprise est signalée « à suivre ». */
  seuil?: number;
}

export interface Ligne {
  libelle: string;
  points: number;
  obtenu: boolean;
}

export interface Score {
  total: number;
  max: number;
  aSuivre: boolean;
  detail: Ligne[];
}

export interface Fiche {
  naf: string | null;
  effectif: string | null;
  region: string | null;
}

/** Pages vues par l'entreprise et dates (UTC « AAAA-MM-JJ HH:MM:SS »). */
export interface Historique {
  pages: string[];
  dates: string[];
}

export function lireCible(valeur: string | undefined): Cible {
  if (!valeur) return {};
  try {
    const c = JSON.parse(valeur) as Cible;
    return typeof c === "object" && c ? c : {};
  } catch {
    return {};
  }
}

export function noter(fiche: Fiche, historique: Historique, cible: Cible, maintenant = Date.now()): Score {
  const detail: Ligne[] = [];
  const ajouter = (libelle: string, points: number, obtenu: boolean) => detail.push({ libelle, points, obtenu });

  if (cible.naf?.length) {
    ajouter(`Activité visée (${cible.naf.join(", ")})`, 2, !!fiche.naf && cible.naf.some((c) => fiche.naf!.startsWith(c)));
  }
  if (cible.effectifs?.length) {
    ajouter("Taille visée", 2, !!fiche.effectif && cible.effectifs.includes(fiche.effectif));
  }
  if (cible.regions?.length) {
    ajouter("Région visée", 1, !!fiche.region && cible.regions.includes(fiche.region));
  }
  for (const page of cible.pages ?? []) {
    ajouter(`A vu ${page}`, 2, historique.pages.some((p) => p === page || p.startsWith(page.endsWith("/") ? page : `${page}/`)));
  }
  const jours = new Set(historique.dates.map((d) => d.slice(0, 10)));
  ajouter("Revenue plusieurs jours", 2, jours.size >= 2);
  const derniere = Math.max(0, ...historique.dates.map((d) => Date.parse(d.replace(" ", "T") + "Z")));
  ajouter("Visite ces 7 derniers jours", 1, maintenant - derniere <= 7 * 86400_000);

  const total = detail.filter((l) => l.obtenu).reduce((s, l) => s + l.points, 0);
  const max = detail.reduce((s, l) => s + l.points, 0);
  return { total, max, aSuivre: total >= (cible.seuil ?? Math.ceil(max / 2)), detail };
}
