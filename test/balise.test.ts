// La balise tag/s.js exécutée avec un navigateur simulé : que part-il, et quand ?
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("../tag/s.js", import.meta.url), "utf8");

function executer(options: { gpc?: boolean; refus?: boolean; recherche?: string } = {}) {
  const envois: { url: string; corps: Record<string, unknown> }[] = [];
  const stockage = new Map<string, string>(options.refus ? [["sillage-refus", "1"]] : []);
  const ecouteurs: Record<string, () => void> = {};
  const document = {
    currentScript: { src: "https://mesure.example.net/s.js" },
    referrer: "https://www.google.com/",
    visibilityState: "visible",
    addEventListener: (type: string, f: () => void) => (ecouteurs[type] = f),
  };
  const window: Record<string, unknown> = {
    localStorage: {
      getItem: (k: string) => stockage.get(k) ?? null,
      setItem: (k: string, v: string) => stockage.set(k, v),
      removeItem: (k: string) => stockage.delete(k),
    },
    addEventListener: () => undefined,
  };
  const navigator = {
    webdriver: false,
    globalPrivacyControl: !!options.gpc,
    sendBeacon: (url: string, corps: string) => envois.push({ url, corps: JSON.parse(corps) }),
  };
  const location = { pathname: "/tarifs", search: options.recherche ?? "" };
  const history = { pushState: () => undefined };
  new Function("window", "document", "navigator", "location", "history", source)(window, document, navigator, location, history);
  const sortir = () => {
    document.visibilityState = "hidden";
    ecouteurs.visibilitychange?.();
  };
  return { envois, stockage, sortir, window };
}

describe("balise", () => {
  it("envoie la page, la provenance et la campagne au Worker qui la sert", () => {
    const { envois } = executer({ recherche: "?utm_source=lettre&utm_medium=email" });
    expect(envois).toEqual([
      {
        url: "https://mesure.example.net/api/collect",
        corps: { p: "/tarifs", r: "https://www.google.com/", c: "lettre / email" },
      },
    ]);
  });

  it("envoie le temps passé quand la page est quittée", () => {
    const { envois, sortir } = executer();
    sortir();
    expect(envois[1].corps).toMatchObject({ p: "/tarifs", d: 0 });
  });

  it("n'envoie rien avec Global Privacy Control", () => {
    const { envois, sortir } = executer({ gpc: true });
    sortir();
    expect(envois).toHaveLength(0);
  });

  it("n'envoie rien après un refus, et le refus se retire", () => {
    const { envois, stockage, window } = executer({ refus: true });
    expect(envois).toHaveLength(0);
    (window.sillage as { accepter: () => void }).accepter();
    expect(stockage.has("sillage-refus")).toBe(false);
  });

  it("?sillage=exclure écarte l'appareil dès la première page", () => {
    const { envois, stockage } = executer({ recherche: "?sillage=exclure" });
    expect(envois).toHaveLength(0);
    expect(stockage.get("sillage-refus")).toBe("1");
  });
});
