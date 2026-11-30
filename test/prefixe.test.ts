// Installation sous un chemin du site du client (www.kayzen-lyon.com/visites).
import { describe, expect, it } from "vitest";
import { sousPrefixe, type Env } from "../worker/index";

const env = { PREFIXE: "/visites" } as Env;
const chemin = (url: string) => new URL(sousPrefixe(new Request(url), env)!.url).pathname;

describe("sousPrefixe", () => {
  it("sert l'application à la racine du chemin, l'API et les fichiers dessous", () => {
    expect(chemin("https://www.kayzen-lyon.com/visites")).toBe("/app/");
    expect(chemin("https://www.kayzen-lyon.com/visites/")).toBe("/app/");
    expect(chemin("https://www.kayzen-lyon.com/visites/assistant")).toBe("/app/assistant");
    expect(chemin("https://www.kayzen-lyon.com/visites/api/stats?de=1")).toBe("/api/stats");
    expect(chemin("https://www.kayzen-lyon.com/visites/assets/app-1.js")).toBe("/assets/app-1.js");
    expect(chemin("https://www.kayzen-lyon.com/visites/kayzen/logo.webp")).toBe("/kayzen/logo.webp");
    expect(chemin("https://www.kayzen-lyon.com/visites/theme.js")).toBe("/theme.js");
  });

  it("ne sert rien hors du chemin, et n'agit pas sans préfixe", () => {
    expect(chemin("https://www.kayzen-lyon.com/visitesX")).toBe("/api/introuvable");
    expect(chemin("https://www.kayzen-lyon.com/")).toBe("/api/introuvable");
    expect(sousPrefixe(new Request("https://sillage.kayzen-lyon.com/app/"), {} as Env)).toBeNull();
  });
});
