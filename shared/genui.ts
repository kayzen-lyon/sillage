// Interface générative : catalogue des composants que l'IA peut assembler.
//
// Le modèle ne produit jamais de code ni de requête : il choisit des blocs de ce catalogue
// et leurs réglages, sous forme d'un objet JSON. `validerVue` le vérifie champ par champ ;
// toute valeur hors catalogue est rejetée et la vue de repli (`vueDeRepli`, déterministe,
// sans IA) prend le relais. Les chiffres viennent toujours des requêtes du Worker.
import { DIMENSIONS_FILTRE, DIMENSIONS_TOP, type DimensionFiltre, type DimensionTop } from "./stats";

export const PERIODES_IA = ["jour", "hier", "7j", "30j", "90j", "12m"] as const;
export type PeriodeIA = (typeof PERIODES_IA)[number];
export const MESURES = ["visiteurs", "pv"] as const;
export type MesureIA = (typeof MESURES)[number];

export type Bloc =
  | { type: "chiffres" }
  | { type: "courbe"; mesure: MesureIA }
  | { type: "classement"; dimension: DimensionTop; limite: number }
  | { type: "carte" }
  | { type: "pages_en_baisse" }
  | { type: "simulateur" };

export const TYPES_BLOC = ["chiffres", "courbe", "classement", "carte", "pages_en_baisse", "simulateur"] as const;

export interface Vue {
  titre: string;
  periode: PeriodeIA;
  comparer: boolean;
  filtres: Partial<Record<DimensionFiltre, string>>;
  blocs: Bloc[];
}

export const BLOCS_MAX = 6;
const TITRE_MAX = 120;
const FILTRE_MAX = 200;

const dans = <T extends string>(liste: readonly T[], v: unknown): v is T => typeof v === "string" && (liste as readonly string[]).includes(v);

function validerBloc(brut: unknown): Bloc | null {
  if (!brut || typeof brut !== "object") return null;
  const b = brut as Record<string, unknown>;
  switch (b.type) {
    case "chiffres":
    case "carte":
    case "pages_en_baisse":
    case "simulateur":
      return { type: b.type };
    case "courbe":
      return { type: "courbe", mesure: dans(MESURES, b.mesure) ? b.mesure : "visiteurs" };
    case "classement": {
      if (!dans(DIMENSIONS_TOP, b.dimension)) return null;
      const limite = Number.isInteger(b.limite) ? Math.min(Math.max(b.limite as number, 3), 20) : 8;
      return { type: "classement", dimension: b.dimension, limite };
    }
    default:
      return null;
  }
}

/** Vue validée, ou null si l'objet sort du catalogue (le moindre écart suffit). */
export function validerVue(brut: unknown): Vue | null {
  if (!brut || typeof brut !== "object") return null;
  const v = brut as Record<string, unknown>;
  if (typeof v.titre !== "string" || !v.titre.trim() || v.titre.length > TITRE_MAX) return null;
  if (!dans(PERIODES_IA, v.periode)) return null;
  if (!Array.isArray(v.blocs) || !v.blocs.length || v.blocs.length > BLOCS_MAX) return null;
  const blocs = v.blocs.map(validerBloc);
  if (blocs.some((b) => b === null)) return null;
  const filtres: Vue["filtres"] = {};
  if (v.filtres !== undefined && v.filtres !== null) {
    if (typeof v.filtres !== "object") return null;
    for (const [d, valeur] of Object.entries(v.filtres as Record<string, unknown>)) {
      if (!dans(DIMENSIONS_FILTRE, d) || typeof valeur !== "string" || !valeur || valeur.length > FILTRE_MAX) return null;
      filtres[d] = valeur;
    }
  }
  return { titre: v.titre.trim(), periode: v.periode, comparer: v.comparer === true, filtres, blocs: blocs as Bloc[] };
}

/** Schéma JSON imposé au modèle (Workers AI, response_format json_schema). */
export const SCHEMA_VUE = {
  type: "object",
  properties: {
    titre: { type: "string", maxLength: TITRE_MAX },
    periode: { type: "string", enum: [...PERIODES_IA] },
    comparer: { type: "boolean" },
    filtres: { type: "object", properties: Object.fromEntries(DIMENSIONS_FILTRE.map((d) => [d, { type: "string" }])), additionalProperties: false },
    blocs: {
      type: "array",
      minItems: 1,
      maxItems: BLOCS_MAX,
      items: {
        type: "object",
        properties: {
          type: { type: "string", enum: [...TYPES_BLOC] },
          mesure: { type: "string", enum: [...MESURES] },
          dimension: { type: "string", enum: [...DIMENSIONS_TOP] },
          limite: { type: "integer", minimum: 3, maximum: 20 },
        },
        required: ["type"],
      },
    },
  },
  required: ["titre", "periode", "comparer", "blocs"],
} as const;

/** Mode d'emploi du catalogue donné au modèle. */
export const CATALOGUE = `Blocs disponibles :
- chiffres : visiteurs, pages vues, visites d'une page, lecture moyenne.
- courbe (mesure : visiteurs ou pv) : évolution jour par jour.
- classement (dimension, limite 3 à 20) : dimensions ${DIMENSIONS_TOP.join(", ")}. « page » = pages lues, « entree » = pages d'arrivée, « provenance » = sites et moteurs d'origine, « campagne » = utm.
- carte : visiteurs par pays sur une carte.
- pages_en_baisse : pages qui perdent le plus de visiteurs par rapport à la période précédente.
- simulateur : estime les conversions et le revenu selon un taux et une valeur saisis.
Périodes : jour, hier, 7j, 30j, 90j, 12m. comparer = true pour comparer à la période précédente.
filtres : restreint toutes les données, ex. {"page": "/tarifs/"} ou {"pays": "FR"} (code pays ISO à deux lettres) ou {"provenance": "www.google.com"}.`;

/* ── Repli déterministe : mots-clés de la question, en français et en anglais ── */

const MOTS: { motif: RegExp; bloc: Bloc }[] = [
  { motif: /provenan|source|r[ée]f[ée]ren|vien(nen)?t|d'o[uù]|origine|traffic source|where.*from|referr/i, bloc: { type: "classement", dimension: "provenance", limite: 10 } },
  { motif: /campagne|utm|campaign/i, bloc: { type: "classement", dimension: "campagne", limite: 10 } },
  { motif: /\bpays\b|countr|carte|\bmap\b|monde|world/i, bloc: { type: "carte" } },
  { motif: /ville|cit(y|ies)/i, bloc: { type: "classement", dimension: "ville", limite: 10 } },
  { motif: /appareil|mobile|t[ée]l[ée]phone|tablette|device|phone/i, bloc: { type: "classement", dimension: "appareil", limite: 5 } },
  { motif: /navigateur|browser|chrome|firefox|safari/i, bloc: { type: "classement", dimension: "navigateur", limite: 8 } },
  { motif: /syst[èe]me|\bos\b|windows|android|ios|mac/i, bloc: { type: "classement", dimension: "systeme", limite: 8 } },
  { motif: /entr[ée]e|arriv|landing|entry/i, bloc: { type: "classement", dimension: "entree", limite: 10 } },
  { motif: /baisse|perd|recul|chute|declin|losing|drop|decreas/i, bloc: { type: "pages_en_baisse" } },
  { motif: /simul|si (mon|le) taux|conversion|revenu|chiffre d'affaires|revenue|what if/i, bloc: { type: "simulateur" } },
  { motif: /\bpages?\b|contenu|article|lu(es)?\b|content|read/i, bloc: { type: "classement", dimension: "page", limite: 10 } },
];

const PERIODES_MOTS: [RegExp, PeriodeIA][] = [
  [/aujourd|today|ce jour/i, "jour"],
  [/\bhier\b|yesterday/i, "hier"],
  [/semaine|7 ?j|7 ?days|week/i, "7j"],
  [/trimestre|90 ?j|3 mois|quarter|90 ?days|3 months/i, "90j"],
  [/ann[ée]e|12 ?mois|\ban\b|year|12 ?months/i, "12m"],
  [/mois|30 ?j|month|30 ?days/i, "30j"],
];

/** Vue construite sans IA à partir des mots de la question ; toujours valide. */
export function vueDeRepli(question: string, langue: "fr" | "en" = "fr"): Vue {
  const q = question.slice(0, 500);
  const periode = PERIODES_MOTS.find(([m]) => m.test(q))?.[1] ?? "30j";
  const comparer = /compar|pr[ée]c[ée]dent|[ée]volution|progress|\bvs\b|versus|previous|trend|baisse|perd|losing|drop/i.test(q);
  const filtres: Vue["filtres"] = {};
  const chemin = q.match(/(?:^|\s)(\/[\w\-./]*)/)?.[1];
  if (chemin) filtres.page = chemin;
  const blocs: Bloc[] = [{ type: "chiffres" }];
  for (const { motif, bloc } of MOTS) {
    if (blocs.length >= BLOCS_MAX) break;
    // « pages » n'ajoute un classement des pages que si aucune page précise n'est demandée.
    if (bloc.type === "classement" && bloc.dimension === "page" && chemin) continue;
    if (motif.test(q) && !blocs.some((b) => JSON.stringify(b) === JSON.stringify(bloc))) blocs.push(bloc);
  }
  if (blocs.length === 1) blocs.push({ type: "courbe", mesure: "visiteurs" }, { type: "classement", dimension: "page", limite: 8 });
  else if (!blocs.some((b) => b.type === "simulateur")) blocs.splice(1, 0, { type: "courbe", mesure: "visiteurs" });
  const titre = (q.trim() || (langue === "en" ? "Overview" : "Vue d'ensemble")).replace(/\s+/g, " ").slice(0, TITRE_MAX);
  return { titre, periode, comparer, filtres, blocs: blocs.slice(0, BLOCS_MAX) };
}

/* ── Partage d'une vue par l'adresse (base64url du JSON, revalidé à l'ouverture) ── */

export function encoderVue(v: Vue): string {
  const octets = new TextEncoder().encode(JSON.stringify(v));
  return btoa(String.fromCharCode(...octets)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decoderVue(code: string): Vue | null {
  try {
    const brut = atob(code.replace(/-/g, "+").replace(/_/g, "/"));
    return validerVue(JSON.parse(new TextDecoder().decode(Uint8Array.from(brut, (c) => c.charCodeAt(0)))));
  } catch {
    return null;
  }
}

/** Nombres cités dans un texte (« 2 601 », « 44 % », « 1,5 ») : sert à vérifier un résumé rédigé par l'IA. */
export function nombresCites(texte: string): number[] {
  return [...texte.matchAll(/\d[\d\s  .,]*\d|\d/g)]
    .map((m) => m[0].replace(/[\s  ]/g, ""))
    .map((s) => (/^\d{1,3}([.,]\d{3})+$/.test(s) ? s.replace(/[.,]/g, "") : s.replace(",", ".")))
    .map(Number)
    .filter((n) => Number.isFinite(n));
}
