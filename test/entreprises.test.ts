import { describe, expect, it, vi } from "vitest";
import { cleOrganisation, domainePtr, memeNom, nommable, nomRdap, prefixe, resoudre } from "../worker/entreprises";
import { nouvelleBase } from "./d1";

const RDAP_UNIVERSITE = {
  name: "FR-U-VERSAILLES",
  remarks: [{ description: ["Universite de Versailles Saint-Quentin-en-Yvelines", "**** BEGIN INFORMATION FROM OLD OBJECT ****"] }],
  entities: [{ roles: ["registrant"], vcardArray: ["vcard", [["fn", {}, "text", "RENATER-MNT"]]] }],
};
const UVSQ = {
  siren: "197819444",
  nom_complet: "UNIVERSITE DE VERSAILLES-SAINT-QUENTIN-EN-YVELINES (UVSQ)",
  nature_juridique: "7383",
  activite_principale: "85.42Z",
  tranche_effectif_salarie: "42",
  categorie_entreprise: "GE",
  statut_diffusion: "O",
  opposition_diffusion_commerciale: null,
  siege: { libelle_commune: "VERSAILLES", region: "11" },
};

/** Faux réseau : RDAP, DNS inverse et API, avec le journal des adresses appelées. */
function reseauSimule(options: { rdap?: object | null; ptr?: string | null; registre?: object[] } = {}) {
  const appels: string[] = [];
  const rechercher = async (url: string) => {
    appels.push(url);
    const json = (corps: unknown, status = 200) => new Response(JSON.stringify(corps), { status });
    if (url.includes("rdap.db.ripe.net")) return options.rdap ? json(options.rdap) : json({}, 404);
    if (url.includes("cloudflare-dns.com")) return json(options.ptr ? { Answer: [{ type: 12, data: options.ptr }] } : {});
    if (url.includes("recherche-entreprises")) return json({ results: options.registre ?? [] });
    return json({}, 404);
  };
  return { appels, rechercher };
}

describe("blocs d'adresses", () => {
  it("ramène l'adresse à son bloc /24 ou /48", () => {
    expect(prefixe("193.51.24.77")).toBe("193.51.24.0/24");
    expect(prefixe("2001:0db8:85a3::8a2e:370:7334")).toBe("2001:db8:85a3::/48");
    expect(prefixe("pas une adresse")).toBeNull();
  });

  it("la clé du bloc ne contient pas l'adresse et regroupe un même bureau", async () => {
    const a = await cleOrganisation("193.51.24.77");
    expect(a).not.toContain("193");
    expect(a).toBe(await cleOrganisation("193.51.24.12"));
    expect(a).not.toBe(await cleOrganisation("193.51.25.12"));
  });
});

describe("noms", () => {
  it("tire le titulaire d'une réponse RDAP et écarte les noms d'opérateur", () => {
    expect(nomRdap(RDAP_UNIVERSITE)).toBe("Universite de Versailles Saint-Quentin-en-Yvelines");
    expect(nomRdap({ name: "FR-ORANGE-DYNAMIC-POOL", remarks: [{ description: ["Orange France customers"] }] })).toBeNull();
  });

  it("garde le domaine utile d'un DNS inverse, pas celui d'un opérateur", () => {
    expect(domainePtr("mail.exemple-industrie.com.")).toBe("exemple-industrie.com");
    expect(domainePtr("lfbn-lyo-1-234-56.w90-1.abo.wanadoo.fr")).toBeNull();
    expect(domainePtr("ip-12-34-56.dynamic.example.net")).toBeNull();
  });

  it("rapproche un nom du registre sans se contenter d'un mot commun", () => {
    expect(memeNom("Universite de Versailles Saint-Quentin-en-Yvelines", [UVSQ.nom_complet])).toBe(true);
    expect(memeNom("Universite de Lyon", [UVSQ.nom_complet])).toBe(false);
  });
});

describe("filtre anti-nominatif", () => {
  it.each([
    ["entreprise individuelle", { nature_juridique: "1000" }],
    ["effectif inconnu", { tranche_effectif_salarie: "NN" }],
    ["sans salarié", { tranche_effectif_salarie: "00" }],
    ["diffusion restreinte", { statut_diffusion: "P" }],
    ["opposition à l'usage commercial", { opposition_diffusion_commerciale: true }],
  ])("masque : %s", (_cas, ecart) => {
    expect(nommable({ ...UVSQ, ...ecart })).toBe(false);
  });

  it("nomme une organisation employeuse sans opposition", () => {
    expect(nommable(UVSQ)).toBe(true);
  });
});

describe("cascade", () => {
  it("reconnaît l'entreprise, en n'envoyant au registre que l'adresse du bloc", async () => {
    const { d1 } = nouvelleBase();
    const { appels, rechercher } = reseauSimule({ rdap: RDAP_UNIVERSITE, registre: [UVSQ] });
    const o = await resoudre("193.51.24.77", 2200, "Renater", d1, rechercher as typeof fetch);
    expect(o).toMatchObject({ statut: "entreprise", siren: "197819444", source: "rdap", confiance: "moyenne" });
    expect(appels.find((u) => u.includes("rdap"))).toBe("https://rdap.db.ripe.net/ip/193.51.24.0");
    expect(appels.some((u) => u.includes("193.51.24.77") && !u.includes("in-addr"))).toBe(false);
  });

  it("une entreprise individuelle est masquée, jamais nommée", async () => {
    const { d1 } = nouvelleBase();
    const { rechercher } = reseauSimule({
      rdap: { remarks: [{ description: ["Jean Exemple Conseil"] }] },
      registre: [{ ...UVSQ, siren: "123456789", nom_complet: "JEAN EXEMPLE CONSEIL", nature_juridique: "1000" }],
    });
    const o = await resoudre("198.51.100.7", null, "Exemple Telecom", d1, rechercher as typeof fetch);
    expect(o).toMatchObject({ statut: "masquee", nom: null, siren: null });
  });

  it("n'interroge rien pour un hébergeur", async () => {
    const { d1 } = nouvelleBase();
    const { appels, rechercher } = reseauSimule();
    expect(await resoudre("203.0.113.9", 16509, "Amazon.com, Inc.", d1, rechercher as typeof fetch)).toMatchObject({ statut: "aucune" });
    expect(appels).toHaveLength(0);
  });

  it("ne dépasse jamais 7 appels par seconde à l'API Recherche d'entreprises", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-29T12:00:00Z"));
    try {
      const { d1 } = nouvelleBase();
      const { appels, rechercher } = reseauSimule({ rdap: RDAP_UNIVERSITE, registre: [UVSQ] });
      const resultats = await Promise.all(
        Array.from({ length: 20 }, (_, i) => resoudre(`193.51.${i}.1`, null, "Renater", d1, rechercher as typeof fetch)),
      );
      expect(appels.filter((u) => u.includes("recherche-entreprises"))).toHaveLength(7);
      // Les autres ne sont pas mis en cache comme « aucune » : ils seront réessayés.
      expect(resultats.filter((r) => r === undefined)).toHaveLength(13);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("choix de la fiche", () => {
  it("un seul mot commun ne suffit pas, et la fiche la plus ressemblante l'emporte", async () => {
    const { ressemblance } = await import("../worker/entreprises");
    expect(ressemblance("insa", ["ALUMNI INSA LYON"])).toBeLessThan(0.6);
    expect(ressemblance("insa lyon", ["INSTITUT NATIONAL DES SCIENCES APPLIQUEES DE LYON", "INSA LYON"])).toBe(1);
    expect(ressemblance("insa lyon", ["ALUMNI INSA LYON"])).toBeLessThan(1);
  });
});
