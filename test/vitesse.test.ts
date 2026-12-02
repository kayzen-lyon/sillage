// Le module tag/v.js exécuté avec un navigateur simulé : quel LCP part, et quand ?
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("../tag/v.js", import.meta.url), "utf8");

type Entree = { startTime: number; [k: string]: unknown };

function executer(etatInitial: "visible" | "hidden") {
  const envois: Record<string, unknown>[] = [];
  const observateurs: Record<string, (liste: { getEntries: () => Entree[] }) => void> = {};
  const ecouteurs: Record<string, (e: { timeStamp: number }) => void> = {};
  const document = {
    currentScript: { src: "https://mesure.example.net/v.js" },
    visibilityState: etatInitial,
    addEventListener: (type: string, f: (e: { timeStamp: number }) => void) => (ecouteurs[type] = f),
  };
  class PerformanceObserver {
    constructor(private f: (liste: { getEntries: () => Entree[] }) => void) {}
    observe(o: { type: string }) {
      observateurs[o.type] = this.f;
    }
  }
  const navigator = { webdriver: false, globalPrivacyControl: false, sendBeacon: (_u: string, corps: string) => envois.push(JSON.parse(corps)) };
  const window = { addEventListener: () => undefined };
  const performance = { getEntriesByType: () => [] };
  const localStorage = { getItem: () => null };
  new Function("window", "document", "navigator", "location", "localStorage", "PerformanceObserver", "performance", source)(
    window, document, navigator, { pathname: "/" }, localStorage, PerformanceObserver, performance,
  );
  return {
    envois,
    lcp: (t: number) => observateurs["largest-contentful-paint"]?.({ getEntries: () => [{ startTime: t }] }),
    visibilite: (etat: "visible" | "hidden", t: number) => {
      document.visibilityState = etat;
      ecouteurs.visibilitychange?.({ timeStamp: t });
    },
  };
}

describe("LCP", () => {
  it("envoie le LCP d'une page affichée au premier plan", () => {
    const p = executer("visible");
    p.lcp(850);
    p.visibilite("hidden", 60_000);
    expect(p.envois).toEqual([{ p: "/", v: { lcp: 850, inp: 0, cls: 0 } }]);
  });

  it("n'envoie rien pour une page ouverte dans un onglet en arrière-plan (régression : 35 744 ms le 1er décembre)", () => {
    const p = executer("hidden");
    p.visibilite("visible", 35_000);
    p.lcp(35_744);
    p.visibilite("hidden", 600_000);
    expect(p.envois).toEqual([]);
  });

  it("ignore un élément affiché après que la page a été masquée", () => {
    const p = executer("visible");
    p.lcp(900);
    p.visibilite("hidden", 2_000);
    p.visibilite("visible", 40_000);
    p.lcp(41_000);
    p.visibilite("hidden", 90_000);
    expect(p.envois).toEqual([{ p: "/", v: { lcp: 900, inp: 0, cls: 0 } }]);
  });
});
