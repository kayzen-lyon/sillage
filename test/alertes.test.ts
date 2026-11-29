import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { noter } from "../shared/score";
import { adressePublique, declencher } from "../worker/alertes";
import type { Organisation } from "../worker/entreprises";
import { nouvelleBase } from "./d1";

const ORG: Organisation = {
  statut: "entreprise",
  nom: "EXEMPLE LOGICIELS",
  siren: "552100554",
  naf: "62.01Z",
  effectif: "12",
  categorie: "PME",
  commune: "LYON",
  region: "84",
  source: "rdap",
  confiance: "moyenne",
};

describe("score", () => {
  it("explique chaque point obtenu ou manqué", () => {
    const s = noter(
      ORG,
      { pages: ["/", "/tarifs"], dates: ["2026-11-27 10:00:00", "2026-11-29 09:00:00"] },
      { naf: ["62"], effectifs: ["12"], regions: ["11"], pages: ["/tarifs", "/contact"], seuil: 6 },
      Date.parse("2026-11-29T12:00:00Z"),
    );
    expect(s.detail.map((l) => [l.libelle, l.obtenu])).toEqual([
      ["Activité visée (62)", true],
      ["Taille visée", true],
      ["Région visée", false],
      ["A vu /tarifs", true],
      ["A vu /contact", false],
      ["Revenue plusieurs jours", true],
      ["Visite ces 7 derniers jours", true],
    ]);
    expect(s).toMatchObject({ total: 9, max: 12, aSuivre: true });
  });
});

describe("adresses de webhook", () => {
  it.each([
    ["https://hooks.slack.com/services/T0/B0/X", true],
    ["https://n8n.example.com/webhook/abc", true],
    ["http://n8n.example.com/webhook/abc", false],
    ["https://localhost/x", false],
    ["https://127.0.0.1/x", false],
    ["https://169.254.169.254/latest/meta-data", false],
    ["https://10.0.0.5/x", false],
    ["https://192.168.1.1/x", false],
    ["https://[::1]/x", false],
    ["https://serveur.internal/x", false],
    ["https://user:motdepasse@example.com/x", false],
  ])("%s → %s", (url, attendu) => {
    expect(adressePublique(url)).toBe(attendu);
  });
});

describe("alertes", () => {
  it("envoie une alerte signée quand la règle est remplie, une seule fois par jour", async () => {
    const { db, d1 } = nouvelleBase();
    db.exec("INSERT INTO visites (site, page, org) VALUES ('a.test', '/tarifs', 'org1')");
    const recus: { url: string; corps: string; signature: string | null }[] = [];
    const envoyer = (async (url: string, init: RequestInit) => {
      recus.push({ url, corps: String(init.body), signature: new Headers(init.headers).get("x-sillage-signature") });
      return new Response(null, { status: 200 });
    }) as typeof fetch;
    const contexte = {
      db: d1,
      site: "a.test",
      page: "/tarifs",
      cleOrg: "org1",
      org: ORG,
      regles: [{ nom: "tarifs-logiciel", url: "https://hooks.example.com/sillage", page: "/tarifs", scoreMin: 2 }],
      cible: { naf: ["62.01Z"] },
      secret: "secret-de-test",
      envoyer,
    };
    expect(await declencher(contexte)).toEqual(["tarifs-logiciel"]);
    expect(await declencher(contexte)).toEqual([]);
    expect(recus).toHaveLength(1);
    const attendu = "sha256=" + createHmac("sha256", "secret-de-test").update(recus[0].corps).digest("hex");
    expect(recus[0].signature).toBe(attendu);
    expect(JSON.parse(recus[0].corps)).toMatchObject({ regle: "tarifs-logiciel", entreprise: { siren: "552100554" }, page: "/tarifs" });
  });

  it("ne part pas pour une autre page, une petite structure masquée ou une adresse interne", async () => {
    const { d1 } = nouvelleBase();
    let envois = 0;
    const envoyer = (async () => {
      envois += 1;
      return new Response(null);
    }) as unknown as typeof fetch;
    const base = { db: d1, site: "a.test", cleOrg: "org2", cible: {}, envoyer };
    await declencher({ ...base, page: "/blog", org: ORG, regles: [{ nom: "r", url: "https://hooks.example.com/x", page: "/tarifs" }] });
    await declencher({ ...base, page: "/tarifs", org: { ...ORG, statut: "masquee", nom: null }, regles: [{ nom: "r", url: "https://hooks.example.com/x" }] });
    await declencher({ ...base, page: "/tarifs", org: ORG, regles: [{ nom: "r", url: "https://169.254.169.254/x" }] });
    expect(envois).toBe(0);
  });
});
