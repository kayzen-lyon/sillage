// Démonstration : visites fictives déterministes, ajoutées au fil du temps sans doublon.
import { describe, expect, it } from "vitest";
import { jourDemo } from "../shared/demo";
import { alimenterDemo } from "../worker/demo";
import { nouvelleBase } from "./d1";

const SITE = "demo.exemple.test";
const compter = (db: ReturnType<typeof nouvelleBase>["db"]) => (db.prepare("SELECT COUNT(*) AS n FROM visites WHERE site = ?").get(SITE) as { n: number }).n;

describe("démonstration fictive", () => {
  it("génère toujours les mêmes visites pour un même jour, avec des pages, provenances et pays variés", () => {
    const a = jourDemo("2026-11-20");
    expect(jourDemo("2026-11-20")).toEqual(a);
    expect(a.visites.length).toBeGreaterThan(60);
    expect(new Set(a.visites.map((v) => v.page)).size).toBeGreaterThan(4);
    expect(new Set(a.visites.map((v) => v.pays)).size).toBeGreaterThan(3);
    expect(a.robots.length).toBeGreaterThan(0);
  });

  it("rattrape les jours manquants puis n'ajoute que les visites écoulées depuis le dernier passage", async () => {
    const { db, d1 } = nouvelleBase();
    const t0 = Date.parse("2026-11-20T15:00:00Z");
    // Premier passage : 30 jours à rattraper, deux jours par appel.
    for (let i = 0; i < 20; i++) await alimenterDemo(d1, SITE, t0);
    const apres = compter(db);
    expect(apres).toBeGreaterThan(30 * 40);
    // Même instant : rien de nouveau.
    await alimenterDemo(d1, SITE, t0);
    expect(compter(db)).toBe(apres);
    // Deux heures plus tard : quelques visites de plus, aucune dans le futur.
    await alimenterDemo(d1, SITE, t0 + 2 * 3600_000);
    expect(compter(db)).toBeGreaterThan(apres);
    const futur = db.prepare("SELECT COUNT(*) AS n FROM visites WHERE site = ? AND date > ?").get(SITE, "2026-11-20 17:00:00") as { n: number };
    expect(futur.n).toBe(0);
    // Aucun doublon de visite (même visiteur, même instant, même page).
    const doublons = db.prepare("SELECT COUNT(*) AS n FROM (SELECT visiteur, date, page FROM visites GROUP BY 1, 2, 3 HAVING COUNT(*) > 1)").get() as { n: number };
    expect(doublons.n).toBe(0);
  });
});
