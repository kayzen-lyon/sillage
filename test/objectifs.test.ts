// Objectifs : validation, conversions, taux, mois en cours, origines des convertis.
import { describe, expect, it } from "vitest";
import { lireObjectif, origines, resultat, type Objectif } from "../worker/objectifs";
import { nouvelleBase } from "./d1";

function base() {
  const { db, d1 } = nouvelleBase();
  const v = db.prepare("INSERT INTO visites (date, site, page, provenance, visiteur, robot) VALUES (?, 'a.test', ?, ?, ?, ?)");
  const e = db.prepare("INSERT INTO evenements (date, site, page, visiteur, type, cible) VALUES (?, 'a.test', ?, ?, ?, ?)");
  // v1 arrive de Google sur l'accueil puis va aux tarifs et envoie le formulaire « devis ».
  v.run("2026-11-02 09:00:00", "/", "www.google.com", "v1", 0);
  v.run("2026-11-02 09:01:00", "/tarifs/", null, "v1", 0);
  e.run("2026-11-02 09:02:00", "/contact/", "v1", "formulaire", "devis");
  // v2 arrive directement sur les tarifs ; v3 ne fait que lire le blog ; un robot visite les tarifs.
  v.run("2026-11-03 10:00:00", "/tarifs/", null, "v2", 0);
  v.run("2026-11-03 11:00:00", "/blog/a/", null, "v3", 0);
  v.run("2026-11-03 11:00:00", "/tarifs/", null, "robot", 1);
  e.run("2026-11-03 11:05:00", "/blog/a/", "v3", "formulaire", "newsletter");
  return { d1, r: { sites: ["a.test"], de: "2026-11-01", a: "2026-11-30", filtres: {} } };
}

const objectif = (o: Partial<Objectif>): Objectif => ({ id: 1, site: "a.test", nom: "Test", type: "page", cible: "/tarifs/", valeur: null, cible_mois: null, ...o });

describe("objectifs", () => {
  it("valide la saisie et refuse les objectifs incohérents", () => {
    expect(lireObjectif({ site: "a.test", nom: "Devis", type: "evenement", cible: "formulaire:devis", valeur: 15000, cible_mois: 40 }, ["a.test"])).toEqual({
      site: "a.test",
      nom: "Devis",
      type: "evenement",
      cible: "formulaire:devis",
      valeur: 15000,
      cible_mois: 40,
    });
    expect(lireObjectif({ site: "b.test", nom: "Devis", type: "page", cible: "/" }, ["a.test"])).toBe("Site inconnu.");
    expect(typeof lireObjectif({ site: "a.test", nom: "Devis", type: "page", cible: "tarifs" }, ["a.test"])).toBe("string");
    expect(typeof lireObjectif({ site: "a.test", nom: "Devis", type: "evenement", cible: "piratage" }, ["a.test"])).toBe("string");
    expect(typeof lireObjectif({ site: "a.test", nom: "Devis", type: "page", cible: "/", valeur: -5 }, ["a.test"])).toBe("string");
  });

  it("compte les visiteurs convertis par page atteinte, sans les robots", async () => {
    const { d1, r } = base();
    expect(await resultat(d1, objectif({}), r, "2026-11-01", "2026-11-30")).toEqual({ conversions: 2, visiteurs: 3, mois: 2 });
    expect((await resultat(d1, objectif({ cible: "/blog/*" }), r, "2026-11-01", "2026-11-30")).conversions).toBe(1);
  });

  it("compte les conversions par événement, avec ou sans cible précise", async () => {
    const { d1, r } = base();
    expect((await resultat(d1, objectif({ type: "evenement", cible: "formulaire:devis" }), r, "2026-11-01", "2026-11-30")).conversions).toBe(1);
    expect((await resultat(d1, objectif({ type: "evenement", cible: "formulaire" }), r, "2026-11-01", "2026-11-30")).conversions).toBe(2);
  });

  it("donne la provenance et la page d'entrée des visiteurs convertis", async () => {
    const { d1, r } = base();
    const o = await origines(d1, objectif({ type: "evenement", cible: "formulaire:devis" }), r);
    expect(o.provenances).toEqual([{ valeur: "www.google.com", conversions: 1 }]);
    expect(o.entrees).toEqual([{ valeur: "/", conversions: 1 }]);
  });
});

describe("achats et revenus", () => {
  it("borne le montant d'un achat et le convertit en centimes", async () => {
    const { montantCentimes } = await import("../worker/index");
    expect(montantCentimes(49.9)).toBe(4990);
    expect(montantCentimes(0)).toBe(0);
    expect(montantCentimes(-1)).toBeNull();
    expect(montantCentimes("49")).toBeNull();
    expect(montantCentimes(Infinity)).toBeNull();
    expect(montantCentimes(2_000_000)).toBeNull();
  });

  it("calcule chiffre d'affaires, acheteurs et ventes par produit", async () => {
    const { revenus } = await import("../worker/objectifs");
    const { db, d1 } = nouvelleBase();
    const v = db.prepare("INSERT INTO visites (date, site, page, visiteur, robot) VALUES ('2026-11-02 09:00:00', 'a.test', '/', ?, 0)");
    for (const id of ["v1", "v2", "v3", "v4"]) v.run(id);
    const e = db.prepare("INSERT INTO evenements (date, site, page, visiteur, type, cible, montant) VALUES ('2026-11-02 09:05:00', 'a.test', '/merci/', ?, 'achat', ?, ?)");
    e.run("v1", "Pro", 14900);
    e.run("v1", "Essentiel", 4900);
    e.run("v2", "Pro", 14900);
    const r = await revenus(d1, { sites: ["a.test"], de: "2026-11-01", a: "2026-11-30", filtres: {} });
    expect(r).toMatchObject({ achats: 3, montant: 34700, acheteurs: 2, visiteurs: 4 });
    expect(r.produits[0]).toEqual({ valeur: "Pro", achats: 2, montant: 29800 });
  });
});
