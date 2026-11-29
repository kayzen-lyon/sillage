// Mise en forme des nombres, durées, pays et dates selon la langue choisie.
import { i18n } from "@lingui/core";

const tag = () => (i18n.locale === "en" ? "en-GB" : "fr-FR");

export const nombre = (n: number) => new Intl.NumberFormat(tag()).format(n);

/** 12 345 → « 12,3 k » ; utilisé dans les listes et la courbe. */
export const compact = (n: number) => new Intl.NumberFormat(tag(), { notation: n >= 10000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(n);

export const pourcent = (x: number | null) => (x === null ? "-" : new Intl.NumberFormat(tag(), { style: "percent", maximumFractionDigits: 0 }).format(x));

/** Secondes → « 1 min 05 s ». */
export function duree(s: number | null): string {
  if (s === null) return "-";
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ${String(s % 60).padStart(2, "0")} s`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
}

export const nomPays = (code: string) => {
  if (!code) return "";
  try {
    return new Intl.DisplayNames([tag()], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
};

export const jourCourt = (jour: string) => new Intl.DateTimeFormat(tag(), { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${jour}T00:00:00Z`));

export const jourLong = (jour: string) =>
  new Intl.DateTimeFormat(tag(), { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${jour}T00:00:00Z`));

export const dateHeure = (date: string) =>
  new Intl.DateTimeFormat(tag(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(`${date.replace(" ", "T")}Z`));

/** Écart relatif entre deux valeurs, ou null si la période précédente est vide. */
export const ecart = (actuel: number | null, avant: number | null | undefined) =>
  actuel === null || avant === null || avant === undefined || avant === 0 ? null : (actuel - avant) / avant;
