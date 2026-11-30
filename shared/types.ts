/** Une page vue (table visites). */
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

export type TypeEvenement = "sortant" | "telechargement" | "formulaire" | "telephone" | "email" | "objectif" | "erreur" | "achat" | "recherche" | "introuvable" | "abandon" | "lien" | "clic" | "rage" | "mort" | "video" | "copie" | "impression" | "partage";

export const TYPES_EVENEMENT: readonly TypeEvenement[] = ["sortant", "telechargement", "formulaire", "telephone", "email", "objectif", "erreur", "achat", "recherche", "introuvable", "abandon", "lien", "clic", "rage", "mort", "video", "copie", "impression", "partage"];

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
