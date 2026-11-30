// Comportement (module c.js) : format des clics, cases de la carte, paliers des vidéos.
import { describe, expect, it } from "vitest";
import { cases, comportementPage, lireClic, videos } from "../worker/comportement";
import { nouvelleBase } from "./d1";

describe("clics", () => {
  it("n'accepte que des positions bien formées", () => {
    expect(lireClic("42,1260,o")).toBe("42,1260,o");
    expect(lireClic("100,0,m")).toBe("100,0,m");
    expect(lireClic("101,10,o")).toBeNull();
    expect(lireClic("42,1265,o")).toBeNull();
    expect(lireClic("42,10,x")).toBeNull();
    expect(lireClic("<script>")).toBeNull();
    expect(lireClic(42)).toBeNull();
  });

  it("regroupe les clics en cases de 5 % sur 50 px, par type d'écran", () => {
    const c = cases(
      [
        { cible: "41,1260,o", n: 2 },
        { cible: "44,1290,o", n: 3 },
        { cible: "100,0,o", n: 1 },
        { cible: "41,1260,m", n: 9 },
      ],
      "o",
    );
    expect(c).toEqual([
      { x: 40, y: 1250, n: 5 },
      { x: 95, y: 0, n: 1 },
    ]);
  });

  it("lit les paliers des vidéos", () => {
    expect(videos([{ cible: "film.mp4 · 0", n: 10 }, { cible: "film.mp4 · 50", n: 4 }, { cible: "film.mp4 · 33", n: 1 }, { cible: "sans palier", n: 1 }])).toEqual([
      { nom: "film.mp4", paliers: { "0": 10, "50": 4 } },
    ]);
  });

  it("assemble le comportement d'une page sur la période", async () => {
    const { db, d1 } = nouvelleBase();
    db.prepare("INSERT INTO visites (date, site, page, visiteur, robot) VALUES ('2026-11-02 09:00:00', 'a.test', '/tarifs/', 'v1', 0)").run();
    const e = db.prepare("INSERT INTO evenements (date, site, page, visiteur, type, cible) VALUES ('2026-11-02 09:01:00', 'a.test', ?, 'v1', ?, ?)");
    e.run("/tarifs/", "clic", "40,470,o");
    e.run("/tarifs/", "clic", "41,480,o");
    e.run("/tarifs/", "lien", "/contact/");
    e.run("/tarifs/", "rage", "button Calculer");
    e.run("/tarifs/", "copie", null);
    e.run("/autre/", "clic", "40,470,o");
    const d = await comportementPage(d1, { sites: ["a.test"], de: "2026-11-01", a: "2026-11-30", filtres: {} }, "/tarifs/", "o");
    expect(d.vues).toBe(1);
    expect(d.clics.total).toBe(2);
    expect(d.clics.cases).toEqual([{ x: 40, y: 450, n: 2 }]);
    expect(d.liens).toEqual([{ valeur: "/contact/", n: 1 }]);
    expect(d.rage).toEqual([{ valeur: "button Calculer", n: 1 }]);
    expect(d.copies).toBe(1);
  });
});
