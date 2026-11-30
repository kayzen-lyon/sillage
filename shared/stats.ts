// Formes des réponses de l'API de statistiques (worker/index.ts), partagées avec le tableau de bord.

export interface Periode {
  /** Premier jour inclus, AAAA-MM-JJ (UTC). */
  de: string;
  /** Dernier jour inclus. */
  a: string;
}

export interface Totaux {
  /** Visiteurs comptés par jour (empreinte du jour), additionnés sur la période. */
  visiteurs: number;
  pv: number;
  /** Part des visiteurs qui n'ont vu qu'une page, de 0 à 1. */
  rebond: number | null;
  /** Lecture active moyenne par page, en secondes. */
  duree: number | null;
}

export interface PointSerie {
  jour: string;
  pv: number;
  visiteurs: number;
}

export interface LigneTop {
  valeur: string;
  pv: number;
  visiteurs: number;
}

export interface ReponseStats {
  periode: Periode;
  totaux: Totaux;
  precedent: Totaux | null;
  serie: PointSerie[];
  seriePrecedente: PointSerie[] | null;
  /** La période contient le jour en cours, dont les chiffres bougent encore. */
  provisoire: boolean;
}

export interface Session {
  /** « * » (tous les sites), un domaine, ou « public » pour une démonstration en lecture seule. */
  acces: string;
  sites: string[];
  entreprisesActives: boolean;
  /** Sites lisibles sans connexion (démonstration). */
  publics: string[];
  /** Démonstration alimentée en visites fictives (DEMO_SITE). */
  fictif?: boolean;
  /** Nom technique du site de démonstration (DEMO_SITE), affiché « Site d'exemple ». */
  demo?: string;
  /** Messages du formulaire de contact lisibles (instance officielle, accès à tous les sites). */
  messages?: boolean;
  /** Sites dont le compteur public est activé (COMPTEUR_SITES). */
  compteurs?: string[];
  /** Lien de partage en lecture seule ouvert dans ce navigateur. */
  partage?: { nom: string; site: string; expiration: string | null };
}

/** Marque blanche de l'installation (MARQUE_NOM, MARQUE_LOGO) ; null : en-tête neutre. */
export interface Marque {
  nom: string | null;
  logo: string | null;
}

export const DIMENSIONS_TOP = ["page", "entree", "provenance", "pays", "ville", "appareil", "navigateur", "systeme", "campagne"] as const;
export type DimensionTop = (typeof DIMENSIONS_TOP)[number];

export const DIMENSIONS_FILTRE = ["page", "provenance", "pays", "ville", "appareil", "navigateur", "systeme", "campagne"] as const;
export type DimensionFiltre = (typeof DIMENSIONS_FILTRE)[number];
