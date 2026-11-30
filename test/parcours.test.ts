// Parcours des visiteurs : entonnoir, pages voisines, sorties, lecture, heures.
import { describe, expect, it } from "vitest";
import { autourDe, entonnoir, heures, lecture, lireEtapes, sorties } from "../worker/parcours";
import { nouvelleBase } from "./d1";

function base() {
  const { db, d1 } = nouvelleBase();
  const ajout = db.prepare("INSERT INTO visites (date, site, page, visiteur, robot, duree, defilement) VALUES (?, 'a.test', ?, ?, ?, ?, ?)");
  // v1 : accueil → tarifs → contact ; v2 : accueil → tarifs ; v3 : tarifs → contact (n'est pas passé par l'accueil) ;
  // v4 : accueil seul ; un robot qui suit tout le parcours.
  const lignes: [string, string, string, number, number | null, number | null][] = [
    ["2026-11-02 09:00:00", "/", "v1", 0, 20, 100],
    ["2026-11-02 09:01:00", "/tarifs/", "v1", 0, 60, 80],
    ["2026-11-02 09:03:00", "/contact/", "v1", 0, 30, 50],
    ["2026-11-02 10:00:00", "/", "v2", 0, 10, 30],
    ["2026-11-02 10:01:00", "/tarifs/", "v2", 0, 40, 95],
    ["2026-11-03 14:00:00", "/tarifs/", "v3", 0, 90, 60],
    ["2026-11-03 14:02:00", "/contact/", "v3", 0, null, null],
    ["2026-11-03 15:00:00", "/", "v4", 0, 5, 20],
    ["2026-11-03 15:00:00", "/", "robot", 1, null, null],
    ["2026-11-03 15:00:01", "/tarifs/", "robot", 1, null, null],
    ["2026-11-03 15:00:02", "/contact/", "robot", 1, null, null],
  ];
  for (const l of lignes) ajout.run(...l);
  return { d1, r: { sites: ["a.test"], de: "2026-11-01", a: "2026-11-30", filtres: {} } };
}

describe("parcours", () => {
  it("lit les étapes d'un entonnoir et refuse les étapes invalides", () => {
    expect(lireEtapes("/, /tarifs/ ,/contact/")).toEqual(["/", "/tarifs/", "/contact/"]);
    expect(lireEtapes("/blog/*,/contact/")).toEqual(["/blog/*", "/contact/"]);
    expect(lireEtapes("/")).toBeNull();
    expect(lireEtapes("tarifs,/contact/")).toBeNull();
    expect(lireEtapes("/a*b,/c")).toBeNull();
  });

  it("entonnoir : chaque étape compte les visiteurs passés par les précédentes, dans l'ordre", async () => {
    const { d1, r } = base();
    expect(await entonnoir(d1, r, ["/", "/tarifs/", "/contact/"])).toEqual([
      { etape: "/", visiteurs: 3 },
      { etape: "/tarifs/", visiteurs: 2 },
      { etape: "/contact/", visiteurs: 1 },
    ]);
    expect((await entonnoir(d1, r, ["/tar*", "/contact/"]))[1].visiteurs).toBe(2);
  });

  it("pages avant et après une page, entrée et sortie comprises", async () => {
    const { d1, r } = base();
    const p = await autourDe(d1, r, "/tarifs/");
    expect(p.avant).toEqual([
      { valeur: "/", n: 2 },
      { valeur: null, n: 1 },
    ]);
    expect(p.apres).toEqual([
      { valeur: "/contact/", n: 2 },
      { valeur: null, n: 1 },
    ]);
  });

  it("pages de sortie, sans les robots", async () => {
    const { d1, r } = base();
    const s = await sorties(d1, r);
    expect(s.find((l) => l.valeur === "/contact/")).toEqual({ valeur: "/contact/", sorties: 2, pv: 2 });
    expect(s.find((l) => l.valeur === "/")).toEqual({ valeur: "/", sorties: 1, pv: 3 });
  });

  it("lecture médiane et défilement par page", async () => {
    const { d1, r } = base();
    const t = (await lecture(d1, r)).find((l) => l.valeur === "/tarifs/");
    expect(t).toMatchObject({ pv: 3, mediane: 60, mesures: 3, d50: 3, d75: 2, d90: 1 });
  });

  it("visiteurs par jour de la semaine et par heure", async () => {
    const { d1, r } = base();
    const c = await heures(d1, r);
    // Lundi 2 novembre 2026 à 9 h : un visiteur.
    expect(c).toContainEqual({ jour: 1, heure: 9, visiteurs: 1 });
    expect(c.reduce((s, x) => s + x.visiteurs, 0)).toBe(4);
  });
});
