// Double vérification de l'administrateur : code TOTP (RFC 6238) à la connexion.
import { describe, expect, it } from "vitest";
import worker, { type Env } from "../worker/index";
import { base32, codeTotp, PAS_S, verifierTotp } from "../worker/totp";
import { nouvelleBase } from "./d1";

// Clé de référence de la RFC 6238 (« 12345678901234567890 » en ASCII).
const CLE = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

describe("codeTotp (valeurs de la RFC 6238, SHA-1)", () => {
  it("retrouve les codes de référence", async () => {
    const cle = base32(CLE);
    expect(await codeTotp(cle, Math.floor(59 / PAS_S), 8)).toBe("94287082");
    expect(await codeTotp(cle, Math.floor(1111111109 / PAS_S), 8)).toBe("07081804");
    expect(await codeTotp(cle, Math.floor(20000000000 / PAS_S), 8)).toBe("65353130");
  });

  it("accepte un pas de décalage, refuse au-delà et les codes mal formés", async () => {
    const t = 1_800_000_000_000;
    const pas = Math.floor(t / 1000 / PAS_S);
    const code = await codeTotp(base32(CLE), pas - 1);
    expect(await verifierTotp(CLE, code, t)).toBe(pas - 1);
    expect(await verifierTotp(CLE, await codeTotp(base32(CLE), pas - 3), t)).toBeNull();
    expect(await verifierTotp(CLE, "12a456", t)).toBeNull();
  });
});

describe("connexion de l'administrateur en deux étapes", () => {
  const preparer = () => {
    const env = {
      DB: nouvelleBase().d1,
      ASSETS: { fetch: async () => new Response("") } as unknown as Fetcher,
      ALLOWED_SITES: "a.test",
      DASHBOARD_PASSWORD: "mot-admin-123456",
      SITE_PASSWORDS: JSON.stringify({ "a.test": "mot-client-123456" }),
      TOTP_SECRET: CLE,
    } as Env;
    const connexion = (corps: unknown) =>
      worker.fetch(new Request("https://mesure.example.net/api/login", { method: "POST", headers: { "content-type": "application/json", origin: "https://mesure.example.net" }, body: JSON.stringify(corps) }), env);
    return { connexion };
  };
  const codeActuel = async () => codeTotp(base32(CLE), Math.floor(Date.now() / 1000 / PAS_S));

  it("demande le code après un bon mot de passe, sans ouvrir de session", async () => {
    const { connexion } = preparer();
    const r = await connexion({ motDePasse: "mot-admin-123456" });
    expect(r.status).toBe(401);
    expect(await r.json()).toMatchObject({ deuxiemeEtape: true });
    expect(r.headers.get("set-cookie")).toBeNull();
  });

  it("refuse un mauvais code, accepte le bon une seule fois", async () => {
    const { connexion } = preparer();
    expect((await connexion({ motDePasse: "mot-admin-123456", code: "000000" })).status).toBe(401);
    const code = await codeActuel();
    const ok = await connexion({ motDePasse: "mot-admin-123456", code });
    expect(ok.status).toBe(200);
    expect(ok.headers.get("set-cookie")).toContain("sillage_session=");
    // Rejeu du même code : refusé.
    expect((await connexion({ motDePasse: "mot-admin-123456", code })).status).toBe(401);
  });

  it("un mauvais mot de passe ne révèle rien de la deuxième étape", async () => {
    const { connexion } = preparer();
    const r = await connexion({ motDePasse: "faux", code: await codeActuel() });
    expect(r.status).toBe(401);
    expect(await r.json()).toEqual({ erreur: "Mot de passe incorrect." });
  });

  it("l'accès limité à un site client reste à un seul facteur", async () => {
    const { connexion } = preparer();
    expect((await connexion({ motDePasse: "mot-client-123456" })).status).toBe(200);
  });
});
