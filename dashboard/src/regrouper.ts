import type { PageVue, TypeReseau } from "../../shared/types";

/** Au-delà de 30 minutes sans page vue, la visite suivante commence (usage courant). */
const PAUSE_MAX = 30 * 60_000;

export const dateDe = (d: string) => new Date(d.replace(" ", "T") + "Z");

export interface Etape {
  page: PageVue;
  /** Secondes passées sur la page : jusqu'à la page suivante, ou signalées à la sortie. */
  duree: number | null;
}

export interface Visite {
  cle: string;
  visiteur: string | null;
  /** Rang de cette visite parmi celles du même visiteur sur la période (1 = première). */
  rang: number;
  debut: Date;
  etapes: Etape[];
  duree: number | null;
  premiere: PageVue;
  provenance: string | null;
  campagne: string | null;
  masquee: boolean;
}

export const estMasquee = (p: PageVue) => p.robot || p.typeReseau === "hebergeur";

/** Pages vues (dans n'importe quel ordre) → visites, de la plus récente à la plus ancienne. */
export function regrouper(pages: PageVue[]): Visite[] {
  const parVisiteur = new Map<string, PageVue[]>();
  for (const p of [...pages].sort((a, b) => a.id - b.id)) {
    // Avant l'empreinte du jour, rien ne relie deux lignes : chacune est sa propre visite.
    const cle = p.visiteur ?? `ligne-${p.id}`;
    const liste = parVisiteur.get(cle);
    if (liste) liste.push(p);
    else parVisiteur.set(cle, [p]);
  }

  const visites: Visite[] = [];
  for (const [cle, liste] of parVisiteur) {
    let groupe: PageVue[] = [];
    let rang = 0;
    const clore = () => {
      if (!groupe.length) return;
      rang += 1;
      visites.push(construire(`${cle}-${groupe[0].id}`, groupe, rang));
      groupe = [];
    };
    for (const p of liste) {
      const precedente = groupe[groupe.length - 1];
      if (precedente && dateDe(p.date).getTime() - dateDe(precedente.date).getTime() > PAUSE_MAX) clore();
      groupe.push(p);
    }
    clore();
  }
  return visites.sort((a, b) => b.debut.getTime() - a.debut.getTime());
}

function construire(cle: string, pages: PageVue[], rang: number): Visite {
  const etapes: Etape[] = pages.map((page, i) => {
    const suivante = pages[i + 1];
    const duree = suivante
      ? Math.round((dateDe(suivante.date).getTime() - dateDe(page.date).getTime()) / 1000)
      : page.duree;
    return { page, duree };
  });
  const connues = etapes.filter((e) => e.duree !== null);
  return {
    cle,
    visiteur: pages[0].visiteur,
    rang,
    debut: dateDe(pages[0].date),
    etapes,
    duree: connues.length ? connues.reduce((s, e) => s + (e.duree ?? 0), 0) : null,
    premiere: pages[0],
    provenance: pages.find((p) => p.provenance)?.provenance ?? null,
    campagne: pages.find((p) => p.campagne)?.campagne ?? null,
    masquee: pages.some(estMasquee),
  };
}

/** Compte les occurrences d'une clé et rend les plus fréquentes. */
export function classer<T>(elements: T[], cle: (e: T) => string | null, max = 8) {
  const n = new Map<string, number>();
  for (const e of elements) {
    const k = cle(e);
    if (k) n.set(k, (n.get(k) ?? 0) + 1);
  }
  return [...n.entries()].sort((a, b) => b[1] - a[1]).slice(0, max);
}

export const LIBELLE_RESEAU: Record<TypeReseau, string> = {
  entreprise: "Entreprise ou organisation",
  operateur: "Opérateur grand public",
  relais: "Relais privé (iCloud, VPN)",
  hebergeur: "Hébergeur ou robot",
  inconnu: "Réseau inconnu",
};

export function formaterDuree(s: number | null): string {
  if (s === null) return "—";
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ${String(s % 60).padStart(2, "0")}`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
}

/** Libellé court et stable d'un visiteur : « Visiteur 3F2A ». */
export const nomVisiteur = (v: string | null) => (v ? `Visiteur ${v.slice(0, 4).toUpperCase()}` : "Visiteur non suivi");
