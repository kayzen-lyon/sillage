import type { Cible } from "./score";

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
  /** Secondes de lecture active (page visible). */
  duree: number | null;
  /** Part de la page parcourue, en %. */
  defilement: number | null;
  /** Clé du bloc d'adresses (voir organisations), si la reconnaissance est activée. */
  org: string | null;
}

export type TypeReseau = "operateur" | "entreprise" | "hebergeur" | "relais" | "inconnu";

export type TypeEvenement = "sortant" | "telechargement" | "formulaire" | "telephone" | "email" | "objectif" | "erreur";

export const TYPES_EVENEMENT: readonly TypeEvenement[] = ["sortant", "telechargement", "formulaire", "telephone", "email", "objectif", "erreur"];

/** Mesure du module v.js (Web Vitals). */
export interface Performance {
  page: string;
  lcp: number | null;
  inp: number | null;
  cls: number | null;
}

export interface Evenement {
  id: number;
  date: string;
  site: string;
  visiteur: string | null;
  page: string;
  type: TypeEvenement;
  cible: string | null;
}

export interface PassageRobot {
  id: number;
  date: string;
  site: string;
  robot: string;
  editeur: string;
  page: string;
}

/** Entreprise reconnue derrière un bloc d'adresses (worker/entreprises.ts). */
export interface OrganisationVue {
  cle: string;
  statut: "entreprise" | "masquee" | "aucune";
  nom: string | null;
  siren: string | null;
  naf: string | null;
  effectif: string | null;
  categorie: string | null;
  commune: string | null;
  region: string | null;
  source: string | null;
  confiance: string | null;
}

export interface Donnees {
  jours: number;
  /** Sites que la session peut voir, pour le sélecteur. */
  sites: string[];
  /** Site affiché, ou null pour tous. */
  site: string | null;
  /** « * » pour l'accès à tous les sites, sinon le seul site autorisé. */
  acces: string;
  pages: PageVue[];
  evenements: Evenement[];
  robots: PassageRobot[];
  /** Mesures du module v.js sur la période (les plus récentes d'abord). */
  performances: Performance[];
  /** Entreprises des visites de la période (vide si ENTREPRISES n'est pas activé). */
  organisations: OrganisationVue[];
  entreprisesActives: boolean;
  /** Cible réglée dans CIBLE, pour le score. */
  cible: Cible;
  /** true si la limite de lignes a coupé la période. */
  tronque: boolean;
}
