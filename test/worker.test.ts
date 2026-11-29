// Le Worker de bout en bout, sur une base SQLite en mémoire qui imite D1.
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import worker, { oublierSel, purger, type Env } from "../worker/index";

const BASE = "https://mesure.example.net";
const NAVIGATEUR = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

/** Les méthodes de D1 utilisées par le Worker, sur node:sqlite. */
function d1(db: DatabaseSync) {
  const instruction = (sql: string, args: unknown[] = []) => ({
    bind: (...valeurs: unknown[]) => instruction(sql, valeurs),
    run: async () => {
      db.prepare(sql).run(...(args as never[]));
      return { success: true };
    },
    all: async () => ({ results: db.prepare(sql).all(...(args as never[])) }),
    first: async () => db.prepare(sql).get(...(args as never[])) ?? null,
  });
  return { prepare: (sql: string) => instruction(sql) } as unknown as D1Database;
}

let db: DatabaseSync;
let env: Env;

beforeEach(() => {
  db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("../worker/schema.sql", import.meta.url), "utf8"));
  oublierSel();
  env = {
    DB: d1(db),
    ASSETS: { fetch: async () => new Response("tableau de bord") } as unknown as Fetcher,
    ALLOWED_SITES: "a.test,b.test",
    DASHBOARD_PASSWORD: "mot-admin-123456",
    SITE_PASSWORDS: JSON.stringify({ "a.test": "mot-du-site-a", "b.test": "mot-du-site-b" }),
    HIT_KEY: "cle-des-robots",
  };
});

const appel = (chemin: string, init: RequestInit = {}) => worker.fetch(new Request(BASE + chemin, init), env);

const collecter = (site: string, corps: object, ua = NAVIGATEUR, ip = "90.1.2.3") =>
  appel("/api/collect", {
    method: "POST",
    headers: { origin: `https://${site}`, "user-agent": ua, "cf-connecting-ip": ip, "content-type": "text/plain" },
    body: JSON.stringify(corps),
  });

async function seConnecter(motDePasse: string): Promise<string> {
  const r = await appel("/api/login", { method: "POST", headers: { origin: BASE }, body: JSON.stringify({ motDePasse }) });
  expect(r.status).toBe(200);
  return (r.headers.get("set-cookie") ?? "").split(";")[0];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function lire(cookie: string, chemin: string): Promise<any> {
  const r = await appel(chemin, { headers: { cookie } });
  expect(r.status).toBe(200);
  return r.json();
}

describe("collecte", () => {
  it("refuse un site qui n'est pas autorisé", async () => {
    expect((await collecter("pirate.test", { p: "/" })).status).toBe(403);
  });

  it("enregistre la page, puis la lecture active et le défilement à la sortie", async () => {
    expect((await collecter("a.test", { p: "/tarifs", r: "https://www.google.com/" })).status).toBe(204);
    expect((await collecter("a.test", { p: "/tarifs", d: 10, s: 80 })).status).toBe(204);
    const ligne = db.prepare("SELECT page, provenance, duree, defilement, visiteur FROM visites").get() as Record<string, unknown>;
    expect(ligne).toMatchObject({ page: "/tarifs", provenance: "www.google.com", duree: 10, defilement: 80 });
    expect(String(ligne.visiteur)).toHaveLength(16);
  });

  it("n'enregistre aucune adresse IP ni User-Agent brut", async () => {
    await collecter("a.test", { p: "/" }, NAVIGATEUR, "203.0.113.77");
    const tout = JSON.stringify(db.prepare("SELECT * FROM visites").all());
    expect(tout).not.toContain("203.0.113.77");
    expect(tout).not.toContain("Mozilla");
  });

  it("enregistre un événement connu, sans autre donnée que sa cible", async () => {
    expect((await collecter("a.test", { p: "/contact", e: "formulaire", t: "devis" })).status).toBe(204);
    expect((await collecter("a.test", { p: "/contact", e: "piratage" })).status).toBe(400);
    expect(db.prepare("SELECT page, type, cible FROM evenements").all()).toEqual([{ page: "/contact", type: "formulaire", cible: "devis" }]);
  });
});

describe("robots d'IA", () => {
  it.each([
    ["GPTBot", "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)"],
    ["ClaudeBot", "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)"],
    ["PerplexityBot", "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)"],
  ])("%s apparaît dans les robots d'IA et ne compte pas comme visite", async (robot, ua) => {
    expect((await collecter("a.test", { p: "/" }, ua)).status).toBe(204);
    expect(db.prepare("SELECT COUNT(*) AS n FROM visites").get()).toEqual({ n: 0 });
    const cookie = await seConnecter("mot-admin-123456");
    expect((await lire(cookie, "/api/robots")).robots.map((r: { robot: string }) => r.robot)).toEqual([robot]);
    expect((await lire(cookie, "/api/stats")).totaux.pv).toBe(0);
  });

  it("/api/hit accepte un passage signalé par le serveur, avec la bonne clé seulement", async () => {
    const signaler = (cle: string, ua: string) =>
      appel("/api/hit", {
        method: "POST",
        headers: { authorization: `Bearer ${cle}`, "content-type": "application/json" },
        body: JSON.stringify({ site: "b.test", page: "/guide", ua }),
      });
    expect((await signaler("mauvaise", "GPTBot/1.2")).status).toBe(401);
    expect((await signaler("cle-des-robots", "GPTBot/1.2")).status).toBe(204);
    expect((await signaler("cle-des-robots", NAVIGATEUR)).status).toBe(204);
    expect(db.prepare("SELECT site, robot, editeur, page FROM robots_ia").all()).toEqual([
      { site: "b.test", robot: "GPTBot", editeur: "OpenAI", page: "/guide" },
    ]);
  });
});

describe("accès au tableau de bord", () => {
  beforeEach(async () => {
    await collecter("a.test", { p: "/a" });
    await collecter("b.test", { p: "/b" });
    await collecter("b.test", { p: "/b", e: "telephone" });
  });

  it("refuse les données sans session et un mauvais mot de passe", async () => {
    expect((await appel("/api/stats")).status).toBe(401);
    const r = await appel("/api/login", { method: "POST", headers: { origin: BASE }, body: JSON.stringify({ motDePasse: "faux" }) });
    expect(r.status).toBe(401);
  });

  it("l'accès du site A ne voit aucune ligne du site B, même en la demandant", async () => {
    const cookie = await seConnecter("mot-du-site-a");
    const session = await lire(cookie, "/api/session");
    expect(session.acces).toBe("a.test");
    expect(session.sites).toEqual(["a.test"]);
    expect((await lire(cookie, "/api/journal")).lignes.map((p: { site: string }) => p.site)).toEqual(["a.test"]);
    expect((await lire(cookie, "/api/evenements")).lignes).toHaveLength(0);
    for (const chemin of ["/api/journal?site=b.test", "/api/stats?site=b.test", "/api/top?dim=page&site=b.test"]) {
      expect((await appel(chemin, { headers: { cookie } })).status).toBe(400);
    }
  });

  it("l'accès général voit tous les sites et peut filtrer", async () => {
    const cookie = await seConnecter("mot-admin-123456");
    expect((await lire(cookie, "/api/session")).acces).toBe("*");
    const tout = await lire(cookie, "/api/journal");
    expect(new Set(tout.lignes.map((p: { site: string }) => p.site))).toEqual(new Set(["a.test", "b.test"]));
    expect((await lire(cookie, "/api/journal?site=b.test")).lignes.map((p: { site: string }) => p.site)).toEqual(["b.test"]);
    expect((await lire(cookie, "/api/stats")).totaux.pv).toBe(2);
  });

  it("un jeton modifié à la main est refusé", async () => {
    const cookie = await seConnecter("mot-du-site-a");
    const [nom, valeur] = cookie.split("=");
    const [exp, , sig] = valeur.split(".");
    const falsifie = `${nom}=${exp}.${btoa("*").replace(/=+$/, "")}.${sig}`;
    expect((await appel("/api/stats", { headers: { cookie: falsifie } })).status).toBe(401);
  });

  it("bloque les essais après dix mots de passe faux", async () => {
    for (let i = 0; i < 10; i++) {
      await appel("/api/login", { method: "POST", headers: { origin: BASE }, body: JSON.stringify({ motDePasse: `faux${i}` }) });
    }
    const r = await appel("/api/login", { method: "POST", headers: { origin: BASE }, body: JSON.stringify({ motDePasse: "mot-admin-123456" }) });
    expect(r.status).toBe(429);
  });
});

describe("purge", () => {
  it("efface les lignes plus anciennes que la conservation et les sels passés", async () => {
    await collecter("a.test", { p: "/" });
    db.exec("INSERT INTO visites (date, site, page) VALUES (datetime('now', '-14 months'), 'a.test', '/vieux')");
    db.exec("INSERT INTO sels (jour, valeur) VALUES ('2000-01-01', 'x')");
    await purger(env);
    expect(db.prepare("SELECT page FROM visites").all()).toEqual([{ page: "/" }]);
    expect(db.prepare("SELECT COUNT(*) AS n FROM sels WHERE jour = '2000-01-01'").get()).toEqual({ n: 0 });
  });
});

describe("entreprises (ENTREPRISES=1) et export", () => {
  it("reconnaît l'entreprise après la réponse, l'affiche et l'exporte", async () => {
    env.ENTREPRISES = "1";
    env.CIBLE = JSON.stringify({ naf: ["85"], pages: ["/tarifs"] });
    const reseau = async (url: string) => {
      const json = (corps: unknown) => new Response(JSON.stringify(corps));
      if (url.includes("rdap.db.ripe.net")) return json({ remarks: [{ description: ["Universite de Versailles Saint-Quentin-en-Yvelines"] }] });
      if (url.includes("recherche-entreprises"))
        return json({
          results: [
            {
              siren: "197819444",
              nom_complet: "=UNIVERSITE DE VERSAILLES-SAINT-QUENTIN-EN-YVELINES (UVSQ)",
              nature_juridique: "7383",
              activite_principale: "85.42Z",
              tranche_effectif_salarie: "42",
              statut_diffusion: "O",
              siege: { libelle_commune: "VERSAILLES", region: "11" },
            },
          ],
        });
      return json({});
    };
    const fetchReel = globalThis.fetch;
    globalThis.fetch = reseau as typeof fetch;
    const enAttente: Promise<unknown>[] = [];
    const ctx = { waitUntil: (p: Promise<unknown>) => enAttente.push(p), passThroughOnException: () => undefined } as unknown as ExecutionContext;
    try {
      const r = await worker.fetch(
        new Request(BASE + "/api/collect", {
          method: "POST",
          headers: { origin: "https://a.test", "user-agent": NAVIGATEUR, "cf-connecting-ip": "193.51.24.77" },
          body: JSON.stringify({ p: "/tarifs" }),
        }),
        env,
        ctx,
      );
      // La réponse part avant la recherche, confiée à waitUntil.
      expect(r.status).toBe(204);
      expect(enAttente).toHaveLength(1);
      expect(db.prepare("SELECT COUNT(*) AS n FROM organisations").get()).toEqual({ n: 0 });
      await Promise.all(enAttente);
    } finally {
      globalThis.fetch = fetchReel;
    }

    const cookie = await seConnecter("mot-admin-123456");
    expect((await lire(cookie, "/api/session")).entreprisesActives).toBe(true);
    const d = await lire(cookie, "/api/entreprises");
    expect(d.lignes).toEqual([expect.objectContaining({ masquee: false, siren: "197819444", pv: 1 })]);
    expect(JSON.stringify(db.prepare("SELECT * FROM organisations").all())).not.toContain("193.51.24");

    const csv = await (await appel("/api/export", { headers: { cookie } })).text();
    expect(csv).toContain("197819444");
    // Une valeur qui commence par « = » est neutralisée pour les tableurs.
    expect(csv).toContain("'=UNIVERSITE");
  });

  it("sans ENTREPRISES, aucune recherche n'est lancée", async () => {
    const enAttente: unknown[] = [];
    const ctx = { waitUntil: (p: unknown) => enAttente.push(p) } as unknown as ExecutionContext;
    await worker.fetch(
      new Request(BASE + "/api/collect", {
        method: "POST",
        headers: { origin: "https://a.test", "user-agent": NAVIGATEUR, "cf-connecting-ip": "193.51.24.77" },
        body: JSON.stringify({ p: "/" }),
      }),
      env,
      ctx,
    );
    expect(enAttente).toHaveLength(0);
    expect(db.prepare("SELECT org FROM visites").get()).toEqual({ org: null });
  });
});

describe("v1.0 : performances, erreurs, consentement", () => {
  it("enregistre les Web Vitals bornés, sans lien avec le visiteur", async () => {
    expect((await collecter("a.test", { p: "/", v: { lcp: 1834.4, inp: 96, cls: 0.04 } })).status).toBe(204);
    expect((await collecter("a.test", { p: "/", v: { lcp: -5, inp: "x", cls: 1e9 } })).status).toBe(204);
    expect(db.prepare("SELECT page, lcp, inp, cls FROM performances ORDER BY id").all()).toEqual([
      { page: "/", lcp: 1834.4, inp: 96, cls: 0.04 },
      { page: "/", lcp: null, inp: null, cls: 100 },
    ]);
    expect(db.prepare("SELECT COUNT(*) AS n FROM visites").get()).toEqual({ n: 0 });
    const d = await lire(await seConnecter("mot-admin-123456"), "/api/performances");
    expect(d.global.n).toBe(2);
  });

  it("accepte les erreurs JavaScript comme événements", async () => {
    expect((await collecter("a.test", { p: "/", e: "erreur", t: "x is not defined" })).status).toBe(204);
    expect(db.prepare("SELECT type, cible FROM evenements").get()).toEqual({ type: "erreur", cible: "x is not defined" });
  });

  it("avec consentement, le même visiteur est reconnu quelle que soit son adresse, sans garder l'identifiant brut", async () => {
    const id = "0123456789abcdef0123456789abcdef";
    await collecter("a.test", { p: "/", i: id }, NAVIGATEUR, "90.1.1.1");
    await collecter("a.test", { p: "/b", i: id }, NAVIGATEUR, "80.2.2.2");
    await collecter("a.test", { p: "/c" }, NAVIGATEUR, "80.2.2.2");
    const lignes = db.prepare("SELECT visiteur FROM visites ORDER BY id").all() as { visiteur: string }[];
    expect(lignes[0].visiteur).toBe(lignes[1].visiteur);
    expect(lignes[2].visiteur).not.toBe(lignes[0].visiteur);
    expect(JSON.stringify(db.prepare("SELECT * FROM visites").all())).not.toContain(id);
  });
});
