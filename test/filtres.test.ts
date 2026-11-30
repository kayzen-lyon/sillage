// Opérateurs de filtre : lecture, écriture et effet sur les statistiques.
import { describe, expect, it } from "vitest";
import { conditionFiltre, ecrireFiltre, lireFiltre } from "../shared/filtres";
import { totauxEtSerie } from "../worker/stats";
import { nouvelleBase } from "./d1";

describe("filtres", () => {
  it("lit et écrit les quatre opérateurs", () => {
    expect(lireFiltre("/tarifs/")).toEqual({ op: "est", valeur: "/tarifs/" });
    expect(lireFiltre("!/tarifs/")).toEqual({ op: "nest", valeur: "/tarifs/" });
    expect(lireFiltre("~blog")).toEqual({ op: "contient", valeur: "blog" });
    expect(lireFiltre("!~blog")).toEqual({ op: "necontient", valeur: "blog" });
    expect(ecrireFiltre("necontient", "blog")).toBe("!~blog");
  });

  it("échappe les jokers SQL de « contient »", () => {
    expect(conditionFiltre("page", "~50%_off")).toEqual({ sql: "page LIKE ? ESCAPE '\\'", valeur: "%50\\%\\_off%" });
  });

  it("filtre les pages vues selon l'opérateur", async () => {
    const { db, d1 } = nouvelleBase();
    const v = db.prepare("INSERT INTO visites (date, site, page, visiteur, robot) VALUES ('2026-11-02 09:00:00', 'a.test', ?, ?, 0)");
    v.run("/", "v1");
    v.run("/blog/a/", "v2");
    v.run("/blog/b/", "v3");
    v.run("/tarifs/", "v4");
    const pv = async (page: string) => (await totauxEtSerie(d1, { sites: ["a.test"], de: "2026-11-01", a: "2026-11-30", filtres: { page } })).totaux.pv;
    expect(await pv("/tarifs/")).toBe(1);
    expect(await pv("!/tarifs/")).toBe(3);
    expect(await pv("~blog")).toBe(2);
    expect(await pv("!~blog")).toBe(2);
  });
});
