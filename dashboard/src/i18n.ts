// Langue du tableau de bord : français par défaut, anglais si choisi ou si le navigateur est en anglais.
import { i18n } from "@lingui/core";
import { messages as fr } from "./locales/fr.po";
import { messages as en } from "./locales/en.po";

export const LANGUES = { fr: "Français", en: "English" } as const;
export type Langue = keyof typeof LANGUES;
const CLE = "sillage-langue";

i18n.load({ fr, en });

export function langueInitiale(): Langue {
  // Lien venu des pages anglaises du site (/app/?lang=en) : la langue de la page lue l'emporte.
  const demande = new URLSearchParams(location.search).get("lang");
  if (demande === "fr" || demande === "en") return demande;
  try {
    const choix = localStorage.getItem(CLE);
    if (choix === "fr" || choix === "en") return choix;
  } catch {
    /* stockage indisponible */
  }
  return navigator.language?.toLowerCase().startsWith("fr") ? "fr" : navigator.language ? "en" : "fr";
}

export function changerLangue(l: Langue) {
  i18n.activate(l);
  document.documentElement.lang = l;
  try {
    localStorage.setItem(CLE, l);
  } catch {
    /* le choix vaut pour cette visite */
  }
}

changerLangue(langueInitiale());
export { i18n };
