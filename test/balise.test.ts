// La balise tag/s.js exécutée avec un navigateur simulé : que part-il, et quand ?
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

const source = readFileSync(new URL("../tag/s.js", import.meta.url), "utf8");

type Ecouteur = (e: unknown) => void;

/** Élément minimal : attributs, closest() sur lui-même. */
function element(tag: string, attributs: Record<string, string> = {}) {
  const el = {
    tagName: tag.toUpperCase(),
    id: attributs.id ?? "",
    getAttribute: (n: string) => attributs[n] ?? null,
    hasAttribute: (n: string) => n in attributs,
    closest: (selecteur: string) => (selecteur.split(",").some((s) => (s.startsWith("[") ? s.slice(1, -1) in attributs : s === tag)) ? el : null),
    // Valeurs saisies : ne doivent jamais partir.
    elements: [{ name: "email", value: "personne@example.com" }],
  };
  return el;
}

function executer(options: { gpc?: boolean; refus?: boolean; recherche?: string; consentement?: boolean; stockage?: [string, string][] } = {}) {
  const envois: Record<string, unknown>[] = [];
  const urls: string[] = [];
  const stockage = new Map<string, string>([...(options.refus ? ([["sillage-refus", "1"]] as [string, string][]) : []), ...(options.stockage ?? [])]);
  const ecouteursDoc: Record<string, Ecouteur> = {};
  const ecouteursFen: Record<string, Ecouteur> = {};
  const document = {
    currentScript: {
      src: "https://mesure.example.net/s.js",
      getAttribute: (n: string) => (n === "data-consentement" && options.consentement ? "requis" : null),
    },
    referrer: "https://www.google.com/",
    visibilityState: "visible",
    documentElement: { scrollHeight: 2000 },
    title: "Accueil",
    querySelector: () => null,
    addEventListener: (type: string, f: Ecouteur) => (ecouteursDoc[type] = f),
  };
  const window: Record<string, unknown> = {
    scrollY: 0,
    innerHeight: 500,
    localStorage: {
      getItem: (k: string) => stockage.get(k) ?? null,
      setItem: (k: string, v: string) => stockage.set(k, v),
      removeItem: (k: string) => stockage.delete(k),
    },
    addEventListener: (type: string, f: Ecouteur) => (ecouteursFen[type] = f),
  };
  const navigator = {
    webdriver: false,
    globalPrivacyControl: !!options.gpc,
    sendBeacon: (url: string, corps: string) => {
      urls.push(url);
      envois.push(JSON.parse(corps));
      return true;
    },
  };
  const location = { pathname: "/tarifs", search: options.recherche ?? "", href: "https://www.site.test/tarifs", host: "www.site.test" };
  const history = { pushState: () => undefined };
  new Function("window", "document", "navigator", "location", "history", source)(window, document, navigator, location, history);

  const visibilite = (etat: "visible" | "hidden") => {
    document.visibilityState = etat;
    ecouteursDoc.visibilitychange?.({});
  };
  const cliquer = (cible: unknown) => ecouteursDoc.click?.({ target: cible });
  const envoyerFormulaire = (form: unknown) => ecouteursDoc.submit?.({ target: form });
  const defiler = (y: number) => {
    window.scrollY = y;
    ecouteursFen.scroll?.({});
  };
  return { envois, urls, stockage, window, visibilite, cliquer, envoyerFormulaire, defiler };
}

afterEach(() => vi.useRealTimers());

describe("pages vues", () => {
  it("envoie la page, la provenance et la campagne au Worker qui la sert", () => {
    const { envois, urls } = executer({ recherche: "?utm_source=lettre&utm_medium=email" });
    expect(urls).toEqual(["https://mesure.example.net/api/collect"]);
    expect(envois).toEqual([{ p: "/tarifs", r: "https://www.google.com/", c: "lettre / email" }]);
  });

  it("compte seulement le temps où la page est visible : 10 s actives et 10 s masquées donnent 10 s", () => {
    vi.useFakeTimers();
    const { envois, visibilite } = executer();
    vi.advanceTimersByTime(10_000);
    visibilite("hidden");
    vi.advanceTimersByTime(10_000);
    visibilite("visible");
    visibilite("hidden");
    const sorties = envois.filter((e) => "d" in e);
    const derniere = sorties[sorties.length - 1];
    expect(derniere.d).toBeGreaterThanOrEqual(9);
    expect(derniere.d).toBeLessThanOrEqual(11);
  });

  it("mesure la part de la page parcourue", () => {
    const { envois, visibilite, defiler } = executer();
    defiler(1000);
    defiler(200);
    visibilite("hidden");
    expect(envois.find((e) => "d" in e)?.s).toBe(75);
  });
});

describe("événements", () => {
  it("lien sortant, téléchargement, téléphone, e-mail et objectif", () => {
    const { envois, cliquer } = executer();
    cliquer(element("a", { href: "https://partenaire.example.org/page" }));
    cliquer(element("a", { href: "/docs/plaquette.pdf" }));
    cliquer(element("a", { href: "tel:+33400000000" }));
    cliquer(element("a", { href: "mailto:contact@site.test" }));
    cliquer(element("button", { "data-sillage": "demande-devis" }));
    cliquer(element("a", { href: "/contact" }));
    expect(envois.slice(1)).toEqual([
      { p: "/tarifs", e: "sortant", t: "partenaire.example.org" },
      { p: "/tarifs", e: "telechargement", t: "plaquette.pdf" },
      { p: "/tarifs", e: "telephone" },
      { p: "/tarifs", e: "email" },
      { p: "/tarifs", e: "objectif", t: "demande-devis" },
    ]);
  });

  it("un formulaire envoyé ne transmet que son nom, jamais les valeurs saisies", () => {
    const { envois, envoyerFormulaire } = executer();
    envoyerFormulaire(element("form", { id: "devis", action: "/merci" }));
    const corps = JSON.stringify(envois.slice(1));
    expect(envois.slice(1)).toEqual([{ p: "/tarifs", e: "formulaire", t: "devis" }]);
    expect(corps).not.toContain("personne@example.com");
  });
});

describe("refus", () => {
  it("n'envoie rien avec Global Privacy Control", () => {
    const { envois, visibilite, cliquer } = executer({ gpc: true });
    cliquer(element("a", { href: "tel:+33400000000" }));
    visibilite("hidden");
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

describe("mode avec consentement", () => {
  it("sans accord, rien n'est envoyé ni écrit sur l'appareil", () => {
    const { envois, stockage, cliquer, visibilite } = executer({ consentement: true });
    cliquer(element("a", { href: "tel:+33400000000" }));
    visibilite("hidden");
    expect(envois).toHaveLength(0);
    expect([...stockage.keys()]).toEqual([]);
  });

  it("après l'accord, un identifiant de 13 mois relie les visites et part avec chaque envoi", () => {
    const { envois, stockage, window } = executer({ consentement: true });
    (window.sillage as { consentir: () => void }).consentir();
    const [id, date] = String(stockage.get("sillage-id")).split(".");
    expect(id).toMatch(/^[0-9a-f]{32}$/);
    expect(Math.abs(Number(date) - Date.now())).toBeLessThan(5000);
    expect(envois).toEqual([{ p: "/tarifs", r: "https://www.google.com/", i: id }]);
  });

  it("un identifiant de plus de 13 mois est effacé et la mesure s'arrête", () => {
    const vieux = Date.now() - 400 * 864e5;
    const { envois, stockage } = executer({ consentement: true, stockage: [["sillage-id", "0123456789abcdef0123456789abcdef." + vieux]] });
    expect(envois).toHaveLength(0);
    expect(stockage.has("sillage-id")).toBe(false);
  });

  it("le retrait efface l'identifiant", () => {
    const { stockage, window } = executer({ consentement: true });
    const api = window.sillage as { consentir: () => void; retirer: () => void };
    api.consentir();
    api.retirer();
    expect(stockage.has("sillage-id")).toBe(false);
  });

  it("sans le mode, aucun identifiant n'est jamais envoyé", () => {
    const { envois } = executer();
    expect(envois[0]).not.toHaveProperty("i");
  });
});
