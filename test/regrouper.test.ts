import { describe, expect, it } from "vitest";
import type { Evenement, PageVue } from "../shared/types";
import { regrouper } from "../dashboard/src/regrouper";

let id = 0;
const vue = (date: string, page: string, visiteur: string | null, extra: Partial<PageVue> = {}): PageVue => ({
  id: ++id,
  date,
  site: "example.com",
  ville: "Lyon",
  region: null,
  pays: "FR",
  reseau: "Orange S.A.",
  typeReseau: "operateur",
  page,
  provenance: null,
  campagne: null,
  visiteur,
  appareil: "mobile",
  navigateur: "Safari",
  systeme: "iOS",
  robot: false,
  duree: null,
  defilement: null,
  ...extra,
});

describe("regrouper", () => {
  it("relie les pages d'un visiteur et calcule le temps passé sur chacune", () => {
    const pages = [
      vue("2026-11-29 10:00:00", "/", "a"),
      vue("2026-11-29 10:01:30", "/tarifs", "a"),
      vue("2026-11-29 10:03:00", "/contact", "a", { duree: 42 }),
    ];
    const [visite] = regrouper(pages);
    expect(visite.etapes.map((e) => [e.page.page, e.duree])).toEqual([
      ["/", 90],
      ["/tarifs", 90],
      ["/contact", 42],
    ]);
    expect(visite.duree).toBe(222);
  });

  it("ouvre une nouvelle visite après 30 minutes sans page vue", () => {
    const visites = regrouper([vue("2026-11-29 10:00:00", "/", "b"), vue("2026-11-29 10:45:00", "/", "b")]);
    expect(visites).toHaveLength(2);
    expect(visites.map((v) => v.rang).sort()).toEqual([1, 2]);
  });

  it("ne relie pas les pages sans empreinte", () => {
    expect(regrouper([vue("2026-11-29 10:00:00", "/", null), vue("2026-11-29 10:00:10", "/a", null)])).toHaveLength(2);
  });

  it("masque les robots et les hébergeurs", () => {
    const [v] = regrouper([vue("2026-11-29 10:00:00", "/", "c", { typeReseau: "hebergeur" })]);
    expect(v.masquee).toBe(true);
  });

  it("rattache les événements à l'étape où ils ont eu lieu et préfère la lecture active signalée", () => {
    const pages = [vue("2026-11-29 11:00:00", "/tarifs", "d", { duree: 12 }), vue("2026-11-29 11:02:00", "/contact", "d")];
    const evenements: Evenement[] = [
      { id: 1, date: "2026-11-29 11:00:30", site: "example.com", visiteur: "d", page: "/tarifs", type: "telechargement", cible: "grille.pdf" },
      { id: 2, date: "2026-11-29 11:02:20", site: "example.com", visiteur: "d", page: "/contact", type: "formulaire", cible: "devis" },
      { id: 3, date: "2026-11-29 11:02:20", site: "example.com", visiteur: "autre", page: "/contact", type: "telephone", cible: null },
    ];
    const [v] = regrouper(pages, evenements);
    expect(v.etapes.map((e) => [e.duree, e.evenements.map((x) => x.type)])).toEqual([
      [12, ["telechargement"]],
      [null, ["formulaire"]],
    ]);
    expect(v.nbEvenements).toBe(2);
  });

  it("rattache un clic fait dans la même seconde que l'arrivée", () => {
    const pages = [vue("2026-11-29 12:00:00", "/offre", "e"), vue("2026-11-29 12:00:00", "/contact", "e")];
    const ev: Evenement = { id: 9, date: "2026-11-29 12:00:00", site: "example.com", visiteur: "e", page: "/offre", type: "telechargement", cible: "brochure.pdf" };
    const [v] = regrouper(pages, [ev]);
    expect(v.etapes[0].evenements).toEqual([ev]);
  });
});
