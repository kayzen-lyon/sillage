// Chemin public de l'installation. Instance ordinaire : application sous /app, API sous /api.
// Installation sous un chemin du site du client (build avec VITE_PREFIXE=/visites) :
// application sous /visites, API sous /visites/api, fichiers sous /visites/….
const brut = (import.meta.env.VITE_PREFIXE ?? "") as string;
export const PREFIXE = brut.trim().replace(/\/+$/, "");
/** Adresse d'un fichier ou d'une route de l'API servis par ce Worker. */
export const chemin = (p: string) => `${PREFIXE}${p}`;
/** Racine de l'application pour le routeur. */
export const BASE_APP = PREFIXE || "/app";
