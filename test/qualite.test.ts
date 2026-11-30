// Qualité du site : lecture du HTML, contrôles, plan du site, RDAP, vérifications planifiées.
import { describe, expect, it } from "vitest";
import { analyser, analyserSites, controles, domaineEnregistrable, echeanceRdap, lireQualite, pagesDuPlan, verifierDisponibilite } from "../worker/qualite";
import { nouvelleBase } from "./d1";

const PAGE = `<!doctype html><html lang="fr"><head><title>Tarifs de Sillage, sans cookie</title>
<meta name="description" content="Les tarifs de Sillage : mesure d'audience sans cookie, hébergée en Europe, avec un essai gratuit.">
<link rel="canonical" href="https://a.test/tarifs/"><link rel="stylesheet" href="/s.css"><script src="/a.js"></script></head>
<body><h1>Tarifs</h1><img src="a.png" alt="Logo"><img src="b.png"><!-- <img src="c.png"> --></body></html>`;

describe("qualité", () => {
  it("lit les repères d'une page", () => {
    const a = analyser(PAGE, 200, 120);
    expect(a).toMatchObject({ statut: 200, scripts: 1, styles: 1, images: 2, sans_alt: 1, h1: 1, langue: "fr", canonical: "https://a.test/tarifs/", titre: "Tarifs de Sillage, sans cookie" });
    const c = controles(a);
    expect(c.liste.find((x) => x.id === "alt")?.ok).toBe(false);
    expect(c.score).toBe(88);
  });

  it("prend les pages du plan sur le même hôte, accueil en premier", () => {
    const xml = "<urlset><url><loc>https://a.test/tarifs/</loc></url><url><loc>https://autre.test/x/</loc></url><url><loc>https://a.test/plan.pdf</loc></url></urlset>";
    expect(pagesDuPlan(xml, "a.test")).toEqual(["/", "/tarifs/"]);
  });

  it("trouve le domaine enregistré d'un hôte", () => {
    expect(domaineEnregistrable("sillage.kayzen-lyon.com")).toBe("kayzen-lyon.com");
    expect(domaineEnregistrable("www.exemple.co.uk")).toBe("exemple.co.uk");
    expect(domaineEnregistrable("kayzen-lyon.com")).toBe("kayzen-lyon.com");
  });

  it("lit l'échéance d'un domaine dans une réponse RDAP", () => {
    expect(echeanceRdap({ events: [{ eventAction: "registration", eventDate: "2010-01-01T00:00:00Z" }, { eventAction: "expiration", eventDate: "2027-03-14T10:00:00Z" }] })).toBe("2027-03-14");
    expect(echeanceRdap({})).toBeNull();
  });

  it("enregistre disponibilité, analyses et échéance, puis les relit", async () => {
    const { d1 } = nouvelleBase();
    const faux = (async (url: string) => {
      if (url.includes("data.iana.org")) return Response.json({ services: [[["test"], ["https://rdap.test/"]]] });
      if (url === "https://rdap.test/domain/a.test") return Response.json({ events: [{ eventAction: "expiration", eventDate: "2027-03-14T00:00:00Z" }] });
      if (url.endsWith("sitemap.xml")) return new Response("<urlset><url><loc>https://a.test/tarifs/</loc></url></urlset>", { headers: { "content-type": "application/xml" } });
      if (url === "https://b.test/") throw new Error("injoignable");
      return new Response(PAGE, { headers: { "content-type": "text/html" } });
    }) as typeof fetch;
    await verifierDisponibilite(d1, [{ site: "a.test", hote: "a.test" }, { site: "b.test", hote: "b.test" }], faux);
    await analyserSites(d1, [{ site: "a.test", hote: "a.test" }], faux);
    const q = await lireQualite(d1, "a.test");
    expect(q.disponibilite.jour).toBe(1);
    expect(q.domaine).toBe("2027-03-14");
    expect(q.pages.map((p) => p.page)).toEqual(["/", "/tarifs/"]);
    expect((await lireQualite(d1, "b.test")).disponibilite.derniere?.statut).toBe(0);
  });
});
