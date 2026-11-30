// Liens de partage : validation, création, ouverture (mot de passe, expiration), révocation.
import { describe, expect, it } from "vitest";
import { creerPartage, lirePartage, listerPartages, ouvrirPartage, partageValide, revoquerPartage } from "../worker/partages";
import { nouvelleBase } from "./d1";

describe("partages", () => {
  it("valide la demande de création", () => {
    expect(lirePartage({ site: "b.test", nom: "Client" }, ["a.test"])).toBe("Site inconnu.");
    expect(typeof lirePartage({ site: "a.test", nom: "C" }, ["a.test"])).toBe("string");
    expect(typeof lirePartage({ site: "a.test", nom: "Client", jours: 0 }, ["a.test"])).toBe("string");
    expect(typeof lirePartage({ site: "a.test", nom: "Client", motDePasse: "court" }, ["a.test"])).toBe("string");
    expect(lirePartage({ site: "a.test", nom: "Client", jours: 30 }, ["a.test"])).toEqual({ site: "a.test", nom: "Client", jours: 30, motDePasse: null });
  });

  it("ouvre un lien valable, refuse un mauvais mot de passe, un lien expiré ou révoqué", async () => {
    const { db, d1 } = nouvelleBase();
    const maintenant = Date.parse("2026-11-30T12:00:00Z");
    const libre = await creerPartage(d1, { site: "a.test", nom: "Client", jours: 7, motDePasse: null }, maintenant);
    const protege = await creerPartage(d1, { site: "a.test", nom: "Autre", jours: null, motDePasse: "secret-solide" }, maintenant);
    // Le jeton n'est jamais gardé en clair.
    expect(JSON.stringify(db.prepare("SELECT * FROM partages").all())).not.toContain(libre.jeton);
    expect(await ouvrirPartage(d1, libre.jeton, "", maintenant)).toMatchObject({ site: "a.test" });
    expect(await ouvrirPartage(d1, protege.jeton, "", maintenant)).toBe("mot-de-passe");
    expect(await ouvrirPartage(d1, protege.jeton, "faux-mot-de-passe", maintenant)).toBe("mot-de-passe");
    expect(await ouvrirPartage(d1, protege.jeton, "secret-solide", maintenant)).toMatchObject({ site: "a.test", expiration: null });
    expect(await ouvrirPartage(d1, libre.jeton, "", maintenant + 8 * 86400_000)).toBe("inconnu");
    expect(await partageValide(d1, libre.id, maintenant)).toMatchObject({ nom: "Client" });
    expect((await listerPartages(d1, ["a.test"])).map((p) => [p.nom, p.protege])).toEqual([
      ["Autre", true],
      ["Client", false],
    ]);
    expect(await revoquerPartage(d1, libre.id, ["b.test"])).toBe(false);
    expect(await revoquerPartage(d1, libre.id, ["a.test"])).toBe(true);
    expect(await partageValide(d1, libre.id, maintenant)).toBeNull();
    expect(await ouvrirPartage(d1, "pas-un-jeton", "", maintenant)).toBe("inconnu");
  });
});
