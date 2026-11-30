// Protections de la collecte : identifiants masqués, pages et appareils exclus.
import { describe, expect, it } from "vitest";
import { adresseExclue, masquerPage, masquerTerme, pageExclue } from "../worker/protection";

describe("masquerPage", () => {
  it("masque e-mails, jetons, UUID et numéros longs, garde les mots", () => {
    expect(masquerPage("/compte/jeanne.martin@exemple.fr/factures")).toBe("/compte/:id/factures");
    expect(masquerPage("/reinitialiser/a8F3kQ9zP2xLm7Tw4")).toBe("/reinitialiser/:id");
    expect(masquerPage("/commande/550e8400-e29b-41d4-a716-446655440000")).toBe("/commande/:id");
    expect(masquerPage("/facture/20261130042")).toBe("/facture/:id");
    expect(masquerPage("/blog/mesurer-son-audience-sans-cookie/")).toBe("/blog/mesurer-son-audience-sans-cookie/");
    expect(masquerPage("/produits/2026")).toBe("/produits/2026");
    expect(masquerPage("/")).toBe("/");
  });
});

describe("exclusions", () => {
  it("exclut les pages listées, avec préfixe", () => {
    expect(pageExclue("/admin/stats", "/admin/*, /apercu")).toBe(true);
    expect(pageExclue("/apercu", "/admin/*, /apercu")).toBe(true);
    expect(pageExclue("/apercu/2", "/admin/*, /apercu")).toBe(false);
    expect(pageExclue("/", undefined)).toBe(false);
  });

  it("exclut les adresses exactes et les débuts d'adresse", () => {
    expect(adresseExclue("203.0.113.7", "203.0.113.")).toBe(true);
    expect(adresseExclue("198.51.100.4", "198.51.100.4,2001:db8:")).toBe(true);
    expect(adresseExclue("2001:db8::1", "2001:db8:")).toBe(true);
    expect(adresseExclue("198.51.100.40", "198.51.100.4")).toBe(false);
    expect(adresseExclue(null, "198.51.100.4")).toBe(false);
  });
});

describe("masquerTerme", () => {
  it("normalise le terme cherché et masque les identifiants", () => {
    expect(masquerTerme("  Tarifs   RGPD ")).toBe("tarifs rgpd");
    expect(masquerTerme("facture jeanne.martin@exemple.fr")).toBe("facture :id");
    expect(masquerTerme("commande 20261130042")).toBe("commande :id");
    expect(masquerTerme("")).toBeNull();
    expect(masquerTerme(42)).toBeNull();
    expect(masquerTerme("x".repeat(80))?.length).toBe(60);
  });
});
