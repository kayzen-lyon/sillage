// Mode lecture simplifié, pour un client non technique : moins d'onglets, phrases plutôt
// que tableaux, aucun panneau technique. Retenu dans ce navigateur ; « ?simple=1 » dans
// l'adresse l'active aussi (lien à transmettre au client).
import { useSyncExternalStore } from "react";

const CLE = "sillage-simple";
const abonnes = new Set<() => void>();

function lire(): boolean {
  try {
    if (new URLSearchParams(location.search).get("simple") === "1") return true;
    return localStorage.getItem(CLE) === "1";
  } catch {
    return false;
  }
}

export function changerModeSimple(actif: boolean) {
  try {
    if (actif) localStorage.setItem(CLE, "1");
    else localStorage.removeItem(CLE);
  } catch {
    /* stockage indisponible : le mode ne vaut que jusqu'au rechargement */
  }
  if (!actif && new URLSearchParams(location.search).get("simple") === "1") {
    const u = new URL(location.href);
    u.searchParams.delete("simple");
    history.replaceState(history.state, "", u);
  }
  abonnes.forEach((f) => f());
}

export function useModeSimple(): boolean {
  return useSyncExternalStore(
    (f) => {
      abonnes.add(f);
      return () => abonnes.delete(f);
    },
    lire,
    () => false,
  );
}
