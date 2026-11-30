// Surveillance quotidienne : seuils, messages, envoi au webhook, rapport du lundi.
import { describe, expect, it } from "vitest";
import { constater, surveiller } from "../worker/surveillance";
import { nouvelleBase } from "./d1";

describe("constater", () => {
  it("repère un site muet, une chute et un pic, sans alerter un petit site", () => {
    expect(constater("a.test", 0, 140)?.genre).toBe("muet");
    expect(constater("a.test", 3, 280)?.genre).toBe("chute");
    expect(constater("a.test", 90, 280)?.genre).toBe("pic");
    expect(constater("a.test", 22, 280)).toBeNull();
    expect(constater("a.test", 0, 20)).toBeNull();
  });
});

describe("surveiller", () => {
  const lundi = Date.parse("2026-11-30T04:17:00Z");
  const base = () => {
    const { db, d1 } = nouvelleBase();
    const v = db.prepare("INSERT INTO visites (date, site, page, visiteur, robot) VALUES (?, 'a.test', '/', ?, 0)");
    // 20 visiteurs par jour pendant 14 jours, puis aucun hier : la balise a disparu.
    for (let j = 15; j >= 2; j--) {
      const jour = new Date(lundi - j * 86400_000).toISOString().slice(0, 10);
      for (let i = 0; i < 20; i++) v.run(`${jour} 10:00:00`, `${jour}-${i}`);
    }
    return d1;
  };

  it("envoie le constat et le rapport du lundi au webhook, et rien sans webhook", async () => {
    const d1 = base();
    const envois: { url: string; corps: string }[] = [];
    const faux = (async (url: string, init: RequestInit) => {
      envois.push({ url, corps: String(init.body) });
      return new Response("ok");
    }) as typeof fetch;
    const lignes = await surveiller({ DB: d1, SURVEILLANCE_WEBHOOK: "https://hooks.example.com/x" }, ["a.test"], lundi, faux);
    expect(lignes[0]).toContain("aucune visite mesurée hier");
    expect(lignes[1]).toContain("visiteurs la semaine dernière");
    expect(envois).toHaveLength(1);
    expect(JSON.parse(envois[0].corps).text).toContain("a.test");
    expect(await surveiller({ DB: d1 }, ["a.test"], lundi, faux)).toEqual([]);
    expect(await surveiller({ DB: d1, SURVEILLANCE_WEBHOOK: "http://10.0.0.1/x" }, ["a.test"], lundi, faux)).toEqual([]);
  });
});
