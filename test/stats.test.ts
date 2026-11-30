// v2.0 : agrégats quotidiens et lecture des statistiques côté serveur.
import { beforeEach, describe, expect, it } from "vitest";
import { agregerJour, dernierAgrege, rattraper } from "../worker/agreger";
import { classement, lirePeriode, periodePrecedente, totauxEtSerie, type Requete } from "../worker/stats";
import worker, { centile75, type Env } from "../worker/index";
import { nouvelleBase } from "./d1";

let base: ReturnType<typeof nouvelleBase>;

const inserer = (date: string, visiteur: string, page: string, extra: Partial<Record<string, string | number | null>> = {}) =>
  base.db
    .prepare("INSERT INTO visites (date, site, page, visiteur, pays, appareil, provenance, duree, robot) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .run(date, (extra.site as string) ?? "a.test", page, visiteur, (extra.pays as string) ?? "FR", (extra.appareil as string) ?? "ordinateur", (extra.provenance as string) ?? null, (extra.duree as number) ?? null, (extra.robot as number) ?? 0);

beforeEach(() => {
  base = nouvelleBase();
  // 1er novembre : v1 voit 2 pages (lecture 30 s puis 10 s), v2 une seule ; un robot ignoré.
  inserer("2026-11-01 08:00:00", "v1", "/", { provenance: "google.com", duree: 30 });
  inserer("2026-11-01 08:05:00", "v1", "/tarifs", { duree: 10 });
  inserer("2026-11-01 09:00:00", "v2", "/tarifs", { pays: "BE", appareil: "mobile" });
  inserer("2026-11-01 09:30:00", "bot", "/", { robot: 1 });
  // 2 novembre : la même empreinte « v1 » est un autre visiteur (sel du jour différent).
  inserer("2026-11-02 10:00:00", "v1", "/", { provenance: "google.com" });
});

const requete = (r: Partial<Requete> = {}): Requete => ({ de: "2026-11-01", a: "2026-11-02", sites: ["a.test"], filtres: {}, ...r });

describe("agrégats", () => {
  it("donnent les mêmes totaux que les pages vues brutes", async () => {
    const brut = await totauxEtSerie(base.d1, requete());
    await agregerJour(base.d1, "a.test", "2026-11-01");
    await agregerJour(base.d1, "a.test", "2026-11-02");
    expect(await dernierAgrege(base.d1, "a.test")).toBe("2026-11-02");
    const agrege = await totauxEtSerie(base.d1, requete());
    expect(agrege).toEqual(brut);
    expect(agrege.totaux).toEqual({ visiteurs: 3, pv: 4, rebond: 2 / 3, duree: 20 });
    expect(agrege.serie).toEqual([
      { jour: "2026-11-01", pv: 3, visiteurs: 2 },
      { jour: "2026-11-02", pv: 1, visiteurs: 1 },
    ]);
  });

  it("mélangent jours agrégés et jour non agrégé sans compter deux fois", async () => {
    await agregerJour(base.d1, "a.test", "2026-11-01");
    const t = await totauxEtSerie(base.d1, requete());
    expect(t.totaux.pv).toBe(4);
    expect(t.totaux.visiteurs).toBe(3);
  });

  it("classent pages, entrées et provenances comme le calcul brut", async () => {
    const avant = await Promise.all((["page", "entree", "provenance", "pays"] as const).map((d) => classement(base.d1, requete(), d)));
    await agregerJour(base.d1, "a.test", "2026-11-01");
    const apres = await Promise.all((["page", "entree", "provenance", "pays"] as const).map((d) => classement(base.d1, requete(), d)));
    expect(apres).toEqual(avant);
    expect(apres[0]).toEqual([
      { valeur: "/", pv: 2, visiteurs: 2 },
      { valeur: "/tarifs", pv: 2, visiteurs: 2 },
    ]);
    expect(apres[1]).toEqual([
      { valeur: "/", pv: 2, visiteurs: 2 },
      { valeur: "/tarifs", pv: 1, visiteurs: 1 },
    ]);
    expect(apres[2]).toContainEqual({ valeur: "google.com", pv: 2, visiteurs: 2 });
  });

  it("une vue filtrée relit les pages vues brutes", async () => {
    await agregerJour(base.d1, "a.test", "2026-11-01");
    const mobile = await totauxEtSerie(base.d1, requete({ filtres: { appareil: "mobile" } }));
    expect(mobile.totaux).toEqual({ visiteurs: 1, pv: 1, rebond: 1, duree: null });
    expect(await classement(base.d1, requete({ filtres: { pays: "BE" } }), "page")).toEqual([{ valeur: "/tarifs", pv: 1, visiteurs: 1 }]);
  });

  it("la tâche planifiée rattrape les jours clos, jamais le jour en cours", async () => {
    const fait = await rattraper(base.d1, ["a.test", "b.test"], Date.parse("2026-11-03T12:00:00Z"));
    expect(fait).toEqual(["a.test 2026-11-01", "a.test 2026-11-02"]);
    expect(await rattraper(base.d1, ["a.test"], Date.parse("2026-11-03T12:00:00Z"))).toEqual([]);
  });

  it("une passe reste sous la limite de requêtes D1 et reprend à la suivante", async () => {
    inserer("2026-10-01 08:00:00", "v9", "/");
    const premiere = await rattraper(base.d1, ["a.test"], Date.parse("2026-11-03T12:00:00Z"));
    expect(premiere).toHaveLength(3);
    const seconde = await rattraper(base.d1, ["a.test"], Date.parse("2026-11-03T12:00:00Z"));
    expect(seconde[0]).toBe("a.test 2026-10-04");
  });
});

describe("périodes", () => {
  const maintenant = Date.parse("2026-11-29T10:00:00Z");
  it("30 derniers jours par défaut, bornes vérifiées", () => {
    expect(lirePeriode(new URLSearchParams(), maintenant)).toEqual({ de: "2026-10-31", a: "2026-11-29" });
    expect(lirePeriode(new URLSearchParams("de=2026-11-05&a=2026-11-01"), maintenant)).toBeNull();
    expect(lirePeriode(new URLSearchParams("de=2026-13-01&a=2026-11-01"), maintenant)).toBeNull();
    expect(lirePeriode(new URLSearchParams("de=2026-11-01&a=2027-01-01"), maintenant)).toEqual({ de: "2026-11-01", a: "2026-11-29" });
  });
  it("la période précédente a la même durée", () => {
    expect(periodePrecedente({ de: "2026-11-08", a: "2026-11-14" })).toEqual({ de: "2026-11-01", a: "2026-11-07" });
  });
  it("75e centile des Web Vitals", () => {
    expect(centile75([100, 200, 300, 400])).toBe(300);
    expect(centile75([])).toBeNull();
  });
});

describe("démonstration publique (PUBLIC_SITES)", () => {
  let env: Env;
  beforeEach(() => {
    env = {
      DB: base.d1,
      ASSETS: { fetch: async () => new Response("") } as unknown as Fetcher,
      ALLOWED_SITES: "a.test,b.test",
      PUBLIC_SITES: "a.test,inconnu.test",
      DASHBOARD_PASSWORD: "mot-admin-123456",
      ENTREPRISES: "1",
    };
  });
  const appel = (chemin: string) => worker.fetch(new Request("https://mesure.example.net" + chemin), env);

  it("lit les statistiques du site public sans connexion", async () => {
    const session = await (await appel("/api/session")).json();
    expect(session).toEqual({ acces: "public", sites: ["a.test"], entreprisesActives: false, publics: ["a.test"], fictif: false, messages: false, compteurs: [] });
    const stats = await (await appel("/api/stats?de=2026-11-01&a=2026-11-02&comparer=1")).json();
    expect(stats.totaux.pv).toBe(4);
    expect(stats.precedent).toEqual({ visiteurs: 0, pv: 0, rebond: null, duree: null });
  });

  it("ne donne jamais les entreprises, le journal ni l'export, ni un autre site", async () => {
    for (const c of ["/api/entreprises", "/api/journal", "/api/export"]) expect((await appel(c)).status).toBe(401);
    expect((await appel("/api/stats?site=b.test")).status).toBe(400);
  });

  it("sans PUBLIC_SITES, tout demande une connexion", async () => {
    env.PUBLIC_SITES = undefined;
    expect((await appel("/api/stats")).status).toBe(401);
  });
});

describe("filtre sur une provenance", () => {
  it("garde toutes les pages des visites venues de cette source", async () => {
    const google = await totauxEtSerie(base.d1, requete({ filtres: { provenance: "google.com" } }));
    // v1 le 1er (2 pages) et v1 le 2 (1 page) sont arrivés par google.com.
    expect(google.totaux).toEqual({ visiteurs: 2, pv: 3, rebond: 0.5, duree: 20 });
    const direct = await totauxEtSerie(base.d1, requete({ filtres: { provenance: "" } }));
    expect(direct.totaux.visiteurs).toBe(1);
    expect(await classement(base.d1, requete({ filtres: { provenance: "google.com" } }), "page")).toEqual([
      { valeur: "/", pv: 2, visiteurs: 2 },
      { valeur: "/tarifs", pv: 1, visiteurs: 1 },
    ]);
  });
});
