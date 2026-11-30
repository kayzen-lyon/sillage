// Conformité : registre et paragraphe selon la configuration, durée réglée, journal,
// suppression de données, vérificateur d'installation.
import { describe, expect, it } from "vitest";
import { conservationEffective, journaliser, lireAudit, lireSuppression, paragraphe, registre, supprimer, type Configuration } from "../worker/conformite";
import { verifierPage } from "../worker/verifier";
import { nouvelleBase } from "./d1";

const base: Configuration = { conservation: 13, entreprises: false, contact: false, ia: false, vitesse: false, comportement: false, exclusions: true };

describe("conformité", () => {
  it("décrit seulement ce que l'installation fait vraiment", () => {
    const simple = registre(base, "fr").map((r) => r.contenu).join(" ");
    expect(simple).toContain("13 mois");
    expect(simple).not.toContain("SIREN");
    const complet = registre({ ...base, entreprises: true, vitesse: true, comportement: true, conservation: 6 }, "fr").map((r) => r.contenu).join(" ");
    expect(complet).toContain("SIREN");
    expect(complet).toContain("module c.js");
    expect(complet).toContain("6 mois");
    expect(paragraphe({ ...base, comportement: true }, "en")).toContain("where clicks land");
    expect(paragraphe(base, "fr")).not.toContain("clics");
  });

  it("garde la durée réglée dans le tableau de bord, bornée", async () => {
    const { db, d1 } = nouvelleBase();
    expect(await conservationEffective(d1, 13)).toBe(13);
    db.prepare("INSERT INTO etat (cle, valeur) VALUES ('conservation', '6')").run();
    expect(await conservationEffective(d1, 13)).toBe(6);
    db.prepare("UPDATE etat SET valeur = '40' WHERE cle = 'conservation'").run();
    expect(await conservationEffective(d1, 13)).toBe(13);
  });

  it("journalise et relit les actions, la plus récente d'abord", async () => {
    const { d1 } = nouvelleBase();
    await journaliser(d1, "connexion", "administrateur");
    await journaliser(d1, "export", "a.test");
    expect((await lireAudit(d1)).map((a) => a.action)).toEqual(["export", "connexion"]);
  });

  it("valide puis exécute une suppression, d'une page ou d'une période", async () => {
    expect(lireSuppression({ site: "b.test", de: "2026-11-01", a: "2026-11-02" }, ["a.test"])).toBe("Site inconnu.");
    expect(lireSuppression({ site: "a.test", de: "2026-11-05", a: "2026-11-02" }, ["a.test"])).toBe("Période invalide.");
    const { db, d1 } = nouvelleBase();
    const v = db.prepare("INSERT INTO visites (date, site, page, visiteur, robot) VALUES (?, 'a.test', ?, 'v', 0)");
    v.run("2026-11-02 09:00:00", "/compte/");
    v.run("2026-11-02 10:00:00", "/");
    v.run("2026-11-10 10:00:00", "/");
    const d = lireSuppression({ site: "a.test", de: "2026-11-01", a: "2026-11-05", page: "/compte/" }, ["a.test"]);
    if (typeof d === "string") throw new Error(d);
    await supprimer(d1, d);
    expect(db.prepare("SELECT page FROM visites ORDER BY date").all().map((x) => (x as { page: string }).page)).toEqual(["/", "/"]);
    await supprimer(d1, { ...d, page: null });
    expect(db.prepare("SELECT COUNT(*) AS n FROM visites").get()).toEqual({ n: 1 });
  });
});

describe("vérificateur d'installation", () => {
  it("trouve la balise, ses modules, les cookies et les autres traceurs", () => {
    const html = `<html><head><script defer src="https://mesure.test/s.js" data-consentement="requis"></script><script defer src="https://mesure.test/c.js"></script>
      <script async src="https://www.googletagmanager.com/gtag/js?id=G-1"></script></head></html>`;
    const v = verifierPage(html, 200, ["session=abc; Path=/", "panier=1"], "https://a.test/", "mesure.test", "");
    expect(v).toMatchObject({ balise: true, bonneAdresse: true, differee: true, consentement: true, modules: ["c.js"], cookies: ["session", "panier"], traceurs: ["Google Analytics ou Tag Manager"] });
    const ailleurs = verifierPage('<script src="https://autre.test/s.js"></script>', 200, [], "https://a.test/", "mesure.test", "");
    expect(ailleurs).toMatchObject({ balise: true, bonneAdresse: false, differee: false });
    expect(verifierPage("<p>rien</p>", 200, [], "https://a.test/", "mesure.test", "").balise).toBe(false);
  });
});
