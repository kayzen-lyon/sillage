import { describe, expect, it } from "vitest";
import { lireAppareil, sitesAutorises, typeDeReseau } from "../worker/classer";

describe("lireAppareil", () => {
  it("reconnaît un iPhone sous Safari", () => {
    const a = lireAppareil(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
    );
    expect(a).toEqual({ appareil: "mobile", navigateur: "Safari", systeme: "iOS", robot: false });
  });

  it("reconnaît Edge sous Windows", () => {
    const a = lireAppareil("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0");
    expect(a).toMatchObject({ appareil: "ordinateur", navigateur: "Edge", systeme: "Windows" });
  });

  it("classe une tablette Android", () => {
    expect(lireAppareil("Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 Chrome/131.0 Safari/537.36").appareil).toBe("tablette");
  });

  it("repère les robots, y compris ceux des assistants d'IA", () => {
    expect(lireAppareil("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)").robot).toBe(true);
    expect(lireAppareil("Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2)").robot).toBe(true);
    expect(lireAppareil("Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0)").robot).toBe(true);
    expect(lireAppareil("").robot).toBe(true);
  });
});

describe("typeDeReseau", () => {
  it.each([
    ["Orange S.A.", "operateur"],
    ["Free SAS", "operateur"],
    ["Societe Francaise Du Radiotelephone - SFR SA", "operateur"],
    ["MarocTelecom4G", "operateur"],
    ["China Mobile Communications Corporation", "operateur"],
    ["OVH SAS", "hebergeur"],
    ["Amazon.com, Inc.", "hebergeur"],
    ["EGIHosting", "hebergeur"],
    ["Cloudflare, Inc.", "relais"],
    ["Apple Inc.", "relais"],
    ["Airbus SAS", "entreprise"],
    [null, "inconnu"],
  ])("%s → %s", (nom, attendu) => {
    expect(typeDeReseau(nom)).toBe(attendu);
  });
});

describe("sitesAutorises", () => {
  it("découpe, nettoie et met en minuscules", () => {
    expect(sitesAutorises(" WWW.Example.com, example.com ,,")).toEqual(["www.example.com", "example.com"]);
    expect(sitesAutorises(undefined)).toEqual([]);
  });
});
