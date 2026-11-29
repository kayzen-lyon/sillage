// Lecture et mise à jour de l'état porté par l'adresse (TanStack Router).
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback } from "react";
import type { DimensionFiltre } from "../../shared/stats";
import { validerRecherche, type Recherche } from "./recherche";

export function useRecherche(): Recherche {
  return validerRecherche(useSearch({ strict: false }) as Record<string, unknown>);
}

export function useMaj() {
  const naviguer = useNavigate();
  return useCallback(
    (changement: (r: Recherche) => Recherche) =>
      naviguer({ to: ".", search: ((avant: Record<string, unknown>) => changement(validerRecherche(avant))) as never }),
    [naviguer],
  );
}

/** Ajoute (ou remplace) un filtre ; tout le tableau se recalcule. */
export function useFiltrer() {
  const maj = useMaj();
  return useCallback((dim: string, valeur: string) => maj((r) => ({ ...r, filtres: { ...r.filtres, [dim as DimensionFiltre]: valeur } })), [maj]);
}
