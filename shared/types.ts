/** Une page vue, telle que GET /api/data la renvoie (worker/index.ts). */
export interface PageVue {
  id: number;
  /** UTC, « AAAA-MM-JJ HH:MM:SS ». */
  date: string;
  site: string;
  ville: string | null;
  region: string | null;
  pays: string | null;
  reseau: string | null;
  typeReseau: TypeReseau;
  page: string;
  provenance: string | null;
  campagne: string | null;
  visiteur: string | null;
  appareil: string | null;
  navigateur: string | null;
  systeme: string | null;
  robot: boolean;
  duree: number | null;
}

export type TypeReseau = "operateur" | "entreprise" | "hebergeur" | "relais" | "inconnu";

export interface Donnees {
  jours: number;
  /** Tous les sites autorisés, pour le sélecteur. */
  sites: string[];
  /** Site affiché, ou null pour tous. */
  site: string | null;
  pages: PageVue[];
  /** true si la limite de lignes a coupé la période. */
  tronque: boolean;
}
