// Appels à l'API du Worker, via TanStack Query.
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { DimensionTop, LigneTop, Marque, ReponseStats, Session } from "../../shared/stats";
import type { Vue } from "../../shared/genui";
import { chemin as adresse } from "./base";
import { parametres, type Recherche } from "./recherche";

export class ErreurApi extends Error {
  constructor(
    public statut: number,
    message: string,
  ) {
    super(message);
  }
}

export async function lireApi<T>(chemin: string, params?: URLSearchParams): Promise<T> {
  const r = await fetch(adresse(`/api/${chemin}${params ? `?${params}` : ""}`), { credentials: "same-origin" });
  if (!r.ok) {
    let message = `Erreur ${r.status}`;
    try {
      message = ((await r.json()) as { erreur?: string }).erreur ?? message;
    } catch {
      /* corps illisible */
    }
    throw new ErreurApi(r.status, message);
  }
  return (await r.json()) as T;
}

const sansNouvelEssai401 = (n: number, e: Error) => !(e instanceof ErreurApi && e.statut < 500) && n < 2;

export const useSession = () =>
  useQuery({ queryKey: ["session"], queryFn: () => lireApi<Session>("session"), retry: sansNouvelEssai401, staleTime: 60_000 });

export const useMarque = () => useQuery({ queryKey: ["marque"], queryFn: () => lireApi<Marque>("marque"), staleTime: Infinity, retry: 1 });

const commun = { placeholderData: keepPreviousData, retry: sansNouvelEssai401, staleTime: 30_000 } as const;

export const useStats = (r: Recherche) =>
  useQuery({ queryKey: ["stats", r], queryFn: () => lireApi<ReponseStats>("stats", parametres(r, r.comparer ? { comparer: r.reference === "annee" ? "an" : "1" } : {})), ...commun });

export const useTop = (r: Recherche, dim: DimensionTop, limite = 9) =>
  useQuery({ queryKey: ["top", dim, limite, r], queryFn: () => lireApi<{ lignes: LigneTop[] }>("top", parametres(r, { dim, limite: String(limite) })), ...commun });

export interface LigneEvenement {
  type: string;
  cible: string;
  n: number;
  visiteurs: number;
}
export const useEvenements = (r: Recherche) =>
  useQuery({ queryKey: ["evenements", r], queryFn: () => lireApi<{ lignes: LigneEvenement[] }>("evenements", parametres(r)), ...commun });

export const useRobots = (r: Recherche) =>
  useQuery({
    queryKey: ["robots", r],
    queryFn: () => lireApi<{ robots: { robot: string; editeur: string; n: number }[]; pages: { page: string; n: number }[] }>("robots", parametres(r)),
    ...commun,
  });

export interface Mesures {
  n: number;
  lcp: number | null;
  inp: number | null;
  cls: number | null;
}
export const usePerformances = (r: Recherche) =>
  useQuery({ queryKey: ["performances", r], queryFn: () => lireApi<{ global: Mesures; pages: (Mesures & { page: string })[] }>("performances", parametres(r)), ...commun });

export const useTempsReel = (site?: string) =>
  useQuery({
    queryKey: ["temps-reel", site],
    queryFn: () => lireApi<{ visiteurs: number; pages: LigneTop[] }>("temps-reel", site ? new URLSearchParams({ site }) : undefined),
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    retry: sansNouvelEssai401,
  });

export interface Entreprise {
  cle: string;
  masquee: boolean;
  nom: string | null;
  siren: string | null;
  naf: string | null;
  effectif: string | null;
  categorie: string | null;
  commune: string | null;
  confiance: string | null;
  pv: number;
  jours: number;
  derniere: string;
  pages: string[];
}
export const useEntreprises = (r: Recherche, actif: boolean) =>
  useQuery({ queryKey: ["entreprises", r], queryFn: () => lireApi<{ actives: boolean; lignes: Entreprise[] }>("entreprises", parametres(r)), enabled: actif, ...commun });

export interface LigneJournal {
  id: number;
  date: string;
  site: string;
  page: string;
  provenance: string | null;
  pays: string | null;
  ville: string | null;
  appareil: string | null;
  navigateur: string | null;
  systeme: string | null;
  duree: number | null;
  defilement: number | null;
  visiteur: string | null;
}
export const useJournal = (r: Recherche, actif: boolean) =>
  useQuery({ queryKey: ["journal", r], queryFn: () => lireApi<{ lignes: LigneJournal[] }>("journal", parametres(r)), enabled: actif, ...commun });

export interface MessageContact {
  id: number;
  date: string;
  nom: string;
  email: string;
  entreprise: string | null;
  objet: "licence" | "question" | "partenariat" | "autre";
  message: string;
  langue: "fr" | "en";
}

export const useMessages = (actif: boolean) =>
  useQuery({ queryKey: ["messages"], queryFn: () => lireApi<{ messages: MessageContact[] }>("messages"), enabled: actif, ...commun });

/** Le mot de passe est bon, il manque le code de l'application d'authentification. */
export class DeuxiemeEtape extends ErreurApi {}

export async function connecter(motDePasse: string, code?: string): Promise<void> {
  const r = await fetch(adresse("/api/login"), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ motDePasse, code }) });
  if (r.ok) return;
  const corps = (await r.json().catch(() => ({}))) as { erreur?: string; deuxiemeEtape?: boolean };
  const message = corps.erreur ?? `Erreur ${r.status}`;
  throw corps.deuxiemeEtape ? new DeuxiemeEtape(r.status, message) : new ErreurApi(r.status, message);
}

export const deconnecter = () => fetch(adresse("/api/logout"), { method: "POST" });

declare module "@tanstack/react-query" {
  interface Register {
    defaultError: Error;
  }
}

/* ── Interface générative ─────────────────────────────────────────────── */

export interface QuotaIA {
  restant: number;
  total: number;
  /** Faux : pas d'IA sur cette installation, les vues sont composées par mots-clés. */
  actif: boolean;
}

export const useQuotaIA = () => useQuery({ queryKey: ["ia-quota"], queryFn: () => lireApi<QuotaIA>("ia/quota"), retry: sansNouvelEssai401, staleTime: 30_000 });

async function envoyerIA<T>(chemin: string, params: URLSearchParams, corps: unknown): Promise<T> {
  const r = await fetch(adresse(`/api/${chemin}?${params}`), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corps), credentials: "same-origin" });
  const json = (await r.json().catch(() => ({}))) as T & { erreur?: string };
  if (!r.ok) throw new ErreurApi(r.status, json.erreur ?? `Erreur ${r.status}`);
  return json;
}

export const composerVue = (question: string, r: Recherche, langue: string) =>
  envoyerIA<{ vue: Vue; source: "ia" | "repli"; quota: QuotaIA }>("ia/vue", parametres({ site: r.site }), { question, langue });

export const resumerPeriode = (r: Recherche, langue: string) =>
  envoyerIA<{ texte: string; source: "ia" | "repli"; quota: QuotaIA }>("ia/resume", parametres(r, { langue }), {});

export interface LigneJournalIA {
  id: number;
  date: string;
  acces: string;
  genre: "vue" | "resume";
  question: string;
  source: "ia" | "repli";
}

export const useJournalIA = (actif: boolean) =>
  useQuery({ queryKey: ["ia-journal"], queryFn: () => lireApi<{ lignes: LigneJournalIA[] }>("ia/journal"), enabled: actif, ...commun });

export interface ExplicationJour {
  jour: string;
  visiteurs: number;
  habituel: number;
  contributions: { dimension: "provenance" | "page" | "pays"; valeur: string; jour: number; habituel: number }[];
  texte: string;
  source: "ia" | "repli";
  quota: QuotaIA;
}

export const expliquerJour = (r: Recherche, jour: string, langue: string) =>
  envoyerIA<ExplicationJour>("ia/expliquer", parametres({ site: r.site, filtres: r.filtres, periode: "perso", de: jour, a: jour }, { langue }), {});

/* ── Parcours ─────────────────────────────────────────────────────────── */

export interface LigneLecture {
  valeur: string;
  pv: number;
  mediane: number | null;
  mesures: number;
  d25: number;
  d50: number;
  d75: number;
  d90: number;
}

export const useEntonnoir = (r: Recherche, etapes: string[]) =>
  useQuery({
    queryKey: ["entonnoir", r, etapes],
    queryFn: () => lireApi<{ etapes: { etape: string; visiteurs: number }[] }>("parcours/entonnoir", parametres(r, { etapes: etapes.join(",") })),
    enabled: etapes.length >= 2,
    ...commun,
  });

export const useAutourDe = (r: Recherche, page: string | undefined) =>
  useQuery({
    queryKey: ["autour", r, page],
    queryFn: () => lireApi<{ page: string; avant: { valeur: string | null; n: number }[]; apres: { valeur: string | null; n: number }[] }>("parcours/page", parametres(r, { page: page ?? "" })),
    enabled: !!page,
    ...commun,
  });

export const useSorties = (r: Recherche) =>
  useQuery({ queryKey: ["sorties", r], queryFn: () => lireApi<{ lignes: { valeur: string; sorties: number; pv: number }[] }>("parcours/sorties", parametres(r)), ...commun });

export const useLecture = (r: Recherche) => useQuery({ queryKey: ["lecture", r], queryFn: () => lireApi<{ lignes: LigneLecture[] }>("parcours/lecture", parametres(r)), ...commun });

export const useHeures = (r: Recherche) =>
  useQuery({ queryKey: ["heures", r], queryFn: () => lireApi<{ cases: { jour: number; heure: number; visiteurs: number }[] }>("parcours/heures", parametres(r)), ...commun });

export const useLienFlux = (site: string | undefined) =>
  useQuery({ queryKey: ["flux", site], queryFn: () => lireApi<{ url: string }>("flux/lien", new URLSearchParams({ site: site ?? "" })), enabled: !!site, staleTime: Infinity });

/* ── Tendances ─────────────────────────────────────────────────────── */

export interface Tendances {
  aujourdhui: { jour: string; heure: string; semaineDerniere: string; actuel: { visiteurs: number; pv: number }; avant: { visiteurs: number; pv: number } };
  anomalies: { jour: string; visiteurs: number; attendu: number; sens: "pic" | "creux" }[];
  prevision: { jour: string; visiteurs: number; bas: number; haut: number }[];
}

export const useTendances = (r: Recherche) => useQuery({ queryKey: ["tendances", r], queryFn: () => lireApi<Tendances>("tendances", parametres(r)), ...commun });

/* ── Comportement (module c.js) ─────────────────────────────────────── */

export interface Comportement {
  vues: number;
  clics: { ecran: "o" | "m"; total: number; autreEcran: number; cases: { x: number; y: number; n: number }[] };
  liens: { valeur: string; n: number }[];
  rage: { valeur: string; n: number }[];
  mort: { valeur: string; n: number }[];
  videos: { nom: string; paliers: Record<string, number> }[];
  copies: number;
  impressions: number;
  partages: number;
}

export const usePagesFriction = (r: Recherche) =>
  useQuery({ queryKey: ["friction", r], queryFn: () => lireApi<{ pages: { valeur: string; clics: number; rage: number; mort: number }[] }>("comportement", parametres(r)), ...commun });

export const useComportement = (r: Recherche, page: string | undefined, ecran: "o" | "m") =>
  useQuery({
    queryKey: ["comportement", r, page, ecran],
    queryFn: () => lireApi<Comportement>("comportement", parametres(r, { page: page ?? "", ecran })),
    enabled: !!page,
    ...commun,
  });

/* ── Objectifs ───────────────────────────────────────────────────────── */

export interface ObjectifVu {
  id: number;
  site: string;
  nom: string;
  type: "page" | "evenement";
  cible: string;
  valeur: number | null;
  cible_mois: number | null;
  conversions: number;
  visiteurs: number;
  mois: number;
}

export const useObjectifs = (r: Recherche) =>
  useQuery({ queryKey: ["objectifs", r], queryFn: () => lireApi<{ objectifs: ObjectifVu[]; modifiable: boolean }>("objectifs", parametres(r)), ...commun });

export const useOrigines = (r: Recherche, id: number, actif: boolean) =>
  useQuery({
    queryKey: ["origines", r, id],
    queryFn: () => lireApi<{ provenances: { valeur: string; conversions: number }[]; entrees: { valeur: string; conversions: number }[] }>(`objectifs/${id}/origines`, parametres(r)),
    enabled: actif,
    ...commun,
  });

async function ecrire(methode: "POST" | "DELETE", chemin: string, corps?: unknown): Promise<void> {
  const r = await fetch(adresse(`/api/${chemin}`), {
    method: methode,
    headers: corps ? { "content-type": "application/json" } : undefined,
    body: corps ? JSON.stringify(corps) : undefined,
    credentials: "same-origin",
  });
  if (!r.ok) throw new ErreurApi(r.status, ((await r.json().catch(() => ({}))) as { erreur?: string }).erreur ?? `Erreur ${r.status}`);
}

export const creerObjectif = (o: { site: string; nom: string; type: "page" | "evenement"; cible: string; valeur: number | null; cible_mois: number | null }) => ecrire("POST", "objectifs", o);
export const supprimerObjectif = (id: number) => ecrire("DELETE", `objectifs/${id}`);

/* ── Annotations de la courbe ─────────────────────────────────────────── */

export interface Annotation {
  id: number;
  site: string;
  jour: string;
  texte: string;
}

export const useAnnotations = (r: Recherche) =>
  useQuery({ queryKey: ["annotations", r], queryFn: () => lireApi<{ annotations: Annotation[]; modifiable: boolean }>("annotations", parametres(r)), ...commun });

export const creerAnnotation = (a: { site: string; jour: string; texte: string }) => ecrire("POST", "annotations", a);
export const supprimerAnnotation = (id: number) => ecrire("DELETE", `annotations/${id}`);

export interface Revenus {
  achats: number;
  montant: number;
  acheteurs: number;
  visiteurs: number;
  precedent: number;
  produits: { valeur: string; achats: number; montant: number }[];
}

export const useRevenus = (r: Recherche) => useQuery({ queryKey: ["revenus", r], queryFn: () => lireApi<Revenus>("revenus", parametres(r)), ...commun });
