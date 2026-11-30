// Tendances : aujourd'hui contre le même jour la semaine dernière (à la même heure),
// jours anormaux de la période, et prévision des 30 prochains jours. Calculs simples et
// explicables : médiane du même jour de la semaine sur huit semaines, écart absolu médian.
import type { PointSerie } from "../shared/stats";
import { decaler, totauxEtSerie, type Requete } from "./stats";

export const SEMAINES = 8;

const mediane = (v: number[]) => {
  if (!v.length) return 0;
  const s = [...v].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Valeur habituelle d'un jour : médiane des mêmes jours de la semaine des 8 semaines précédentes. */
export function habituel(serie: Map<string, number>, jour: string): { attendu: number; dispersion: number; mesures: number } {
  const passes = Array.from({ length: SEMAINES }, (_, i) => serie.get(decaler(jour, -7 * (i + 1)))).filter((v): v is number => v !== undefined);
  const attendu = mediane(passes);
  return { attendu, dispersion: mediane(passes.map((v) => Math.abs(v - attendu))), mesures: passes.length };
}

export interface Anomalie {
  jour: string;
  visiteurs: number;
  attendu: number;
  sens: "pic" | "creux";
}

/** Jours nettement hors de l'habitude : au moins 4 semaines d'historique, écart supérieur
 *  à 3 écarts absolus médians ET à 40 % de l'habitude, et d'au moins 10 visiteurs. */
export function anomalies(serie: PointSerie[], de: string, a: string): Anomalie[] {
  const parJour = new Map(serie.map((p) => [p.jour, p.visiteurs]));
  const trouvees: Anomalie[] = [];
  for (const p of serie) {
    if (p.jour < de || p.jour > a) continue;
    const h = habituel(parJour, p.jour);
    if (h.mesures < 4) continue;
    const ecartBrut = p.visiteurs - h.attendu;
    const seuil = Math.max(3 * h.dispersion, 0.4 * h.attendu, 10);
    if (Math.abs(ecartBrut) > seuil) trouvees.push({ jour: p.jour, visiteurs: p.visiteurs, attendu: Math.round(h.attendu), sens: ecartBrut > 0 ? "pic" : "creux" });
  }
  return trouvees.sort((x, y) => Math.abs(y.visiteurs - y.attendu) - Math.abs(x.visiteurs - x.attendu)).slice(0, 5);
}

export interface JourPrevu {
  jour: string;
  visiteurs: number;
  bas: number;
  haut: number;
}

/** Prévision : habitude du jour de la semaine, corrigée de la tendance des 4 dernières
 *  semaines (bornée à ±25 %, amortie). Fourchette : plus bas et plus haut des 8 semaines. */
export function prevoir(serie: PointSerie[], dernierJour: string, jours = 30): JourPrevu[] {
  const parJour = new Map(serie.map((p) => [p.jour, p.visiteurs]));
  const somme = (de: number, a: number) => Array.from({ length: a - de + 1 }, (_, i) => parJour.get(decaler(dernierJour, -(de + i))) ?? 0).reduce((s, v) => s + v, 0);
  const recent = somme(0, 27);
  const avant = somme(28, 55);
  const tendance = avant > 0 ? Math.min(1.25, Math.max(0.75, Math.sqrt(recent / avant))) : 1;
  return Array.from({ length: jours }, (_, i) => {
    const jour = decaler(dernierJour, i + 1);
    // Mêmes jours de la semaine dans l'historique : dernierJour + i + 1 - 7k.
    const passes = Array.from({ length: SEMAINES }, (_, k) => parJour.get(decaler(jour, -7 * (k + 1 + Math.floor(i / 7))))).filter((v): v is number => v !== undefined);
    const base = mediane(passes);
    return {
      jour,
      visiteurs: Math.round(base * tendance),
      bas: Math.round((passes.length ? Math.min(...passes) : 0) * tendance),
      haut: Math.round((passes.length ? Math.max(...passes) : 0) * tendance),
    };
  });
}

/** Aujourd'hui jusqu'à maintenant, contre le même jour de la semaine dernière à la même heure. */
export async function aujourdhuiContreSemaineDerniere(db: D1Database, r: Requete, maintenant = new Date()) {
  const jour = maintenant.toISOString().slice(0, 10);
  const heure = maintenant.toISOString().slice(11, 19);
  const marques = r.sites.map(() => "?").join(", ");
  const compter = (j: string) =>
    db
      .prepare(`SELECT COUNT(DISTINCT visiteur) AS visiteurs, COUNT(*) AS pv FROM visites WHERE site IN (${marques}) AND date >= ? AND date <= ? AND robot = 0`)
      .bind(...r.sites, `${j} 00:00:00`, `${j} ${heure}`)
      .first<{ visiteurs: number; pv: number }>();
  const semaineDerniere = decaler(jour, -7);
  const [ici, avant] = await Promise.all([compter(jour), compter(semaineDerniere)]);
  return { jour, heure: heure.slice(0, 5), semaineDerniere, actuel: ici ?? { visiteurs: 0, pv: 0 }, avant: avant ?? { visiteurs: 0, pv: 0 } };
}

/** Tout ce que l'écran des tendances affiche, en une requête. */
export async function tendances(db: D1Database, r: Requete, maintenant = new Date()) {
  const hier = decaler(maintenant.toISOString().slice(0, 10), -1);
  // Historique : 8 semaines avant le début de la période, et au moins jusqu'à hier pour la prévision.
  const debut = decaler(r.de < decaler(hier, -55) ? r.de : decaler(hier, -55), -7 * SEMAINES);
  const fin = r.a > hier ? r.a : hier;
  const [historique, jourJ] = await Promise.all([totauxEtSerie(db, { ...r, de: debut, a: fin }), aujourdhuiContreSemaineDerniere(db, r, maintenant)]);
  const serie = historique.serie.filter((p) => p.jour <= hier);
  return {
    aujourdhui: jourJ,
    anomalies: anomalies(serie, r.de, r.a > hier ? hier : r.a),
    prevision: prevoir(serie, hier),
  };
}
