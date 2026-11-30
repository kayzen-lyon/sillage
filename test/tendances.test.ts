// Tendances : habitude d'un jour, jours inhabituels, prévision à 30 jours.
import { describe, expect, it } from "vitest";
import type { PointSerie } from "../shared/stats";
import { decaler } from "../worker/stats";
import { anomalies, habituel, prevoir } from "../worker/tendances";

/** 70 jours réguliers : 100 visiteurs en semaine, 40 le week-end, à partir d'un lundi. */
function serieReguliere(): PointSerie[] {
  return Array.from({ length: 70 }, (_, i) => {
    const jour = decaler("2026-09-21", i);
    const jourSemaine = new Date(`${jour}T00:00:00Z`).getUTCDay();
    const v = jourSemaine === 0 || jourSemaine === 6 ? 40 : 100;
    return { jour, visiteurs: v, pv: v * 2 };
  });
}

describe("tendances", () => {
  it("prend la médiane du même jour de la semaine sur huit semaines", () => {
    const m = new Map(serieReguliere().map((p) => [p.jour, p.visiteurs]));
    expect(habituel(m, "2026-11-23")).toEqual({ attendu: 100, dispersion: 0, mesures: 8 });
    expect(habituel(m, "2026-11-22").attendu).toBe(40);
  });

  it("repère un pic et un creux nets, ignore les petites variations", () => {
    const s = serieReguliere().map((p) =>
      p.jour === "2026-11-24" ? { ...p, visiteurs: 260 } : p.jour === "2026-11-26" ? { ...p, visiteurs: 30 } : p.jour === "2026-11-25" ? { ...p, visiteurs: 112 } : p,
    );
    const a = anomalies(s, "2026-11-01", "2026-11-29");
    expect(a.map((x) => [x.jour, x.sens])).toEqual([
      ["2026-11-24", "pic"],
      ["2026-11-26", "creux"],
    ]);
    expect(a[0].attendu).toBe(100);
  });

  it("ne juge pas un jour sans quatre semaines d'historique", () => {
    expect(anomalies(serieReguliere().slice(0, 20), "2026-09-21", "2026-10-10")).toEqual([]);
  });

  it("prévoit 30 jours selon le jour de la semaine, avec une fourchette", () => {
    const p = prevoir(serieReguliere(), "2026-11-29");
    expect(p).toHaveLength(30);
    expect(p[0]).toEqual({ jour: "2026-11-30", visiteurs: 100, bas: 100, haut: 100 });
    expect(p[5].visiteurs).toBe(40);
    expect(p[29].jour).toBe("2026-12-29");
  });
});
