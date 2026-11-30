// Interface générative : catalogue, validation, repli, partage, vérification des résumés.
import { describe, expect, it } from "vitest";
import { decoderVue, encoderVue, nombresCites, validerVue, vueDeRepli } from "../shared/genui";
import { resumeDeRepli, resumeVerifie, type DonneesResume } from "../worker/ia";

const vue = { titre: "Provenances de /tarifs/", periode: "7j", comparer: true, filtres: { page: "/tarifs/" }, blocs: [{ type: "chiffres" }, { type: "classement", dimension: "provenance", limite: 50 }] };

describe("validerVue", () => {
  it("accepte une vue du catalogue et borne les réglages", () => {
    const v = validerVue(vue);
    expect(v?.blocs[1]).toEqual({ type: "classement", dimension: "provenance", limite: 20 });
    expect(v?.filtres).toEqual({ page: "/tarifs/" });
  });

  it("rejette tout ce qui sort du catalogue", () => {
    expect(validerVue({ ...vue, periode: "5ans" })).toBeNull();
    expect(validerVue({ ...vue, blocs: [{ type: "sql", requete: "DROP TABLE visites" }] })).toBeNull();
    expect(validerVue({ ...vue, blocs: [{ type: "classement", dimension: "adresse_ip" }] })).toBeNull();
    expect(validerVue({ ...vue, filtres: { visiteur: "abc" } })).toBeNull();
    expect(validerVue({ ...vue, blocs: Array(7).fill({ type: "chiffres" }) })).toBeNull();
    expect(validerVue("<script>")).toBeNull();
  });
});

describe("vueDeRepli (sans IA)", () => {
  it("lit la période, la page et les dimensions demandées", () => {
    const v = vueDeRepli("D'où viennent les visiteurs de /tarifs/ cette semaine ?");
    expect(v.periode).toBe("7j");
    expect(v.filtres).toEqual({ page: "/tarifs/" });
    expect(v.blocs.some((b) => b.type === "classement" && b.dimension === "provenance")).toBe(true);
    expect(validerVue(v)).toEqual(v);
  });

  it("comprend l'anglais et produit toujours une vue valide", () => {
    const v = vueDeRepli("Which pages are losing visitors this year?", "en");
    expect(v.periode).toBe("12m");
    expect(v.comparer).toBe(true);
    expect(v.blocs.some((b) => b.type === "pages_en_baisse")).toBe(true);
    expect(validerVue(vueDeRepli("???"))).not.toBeNull();
  });
});

describe("partage par l'adresse", () => {
  it("encode et relit une vue, et refuse un code trafiqué", () => {
    const v = validerVue(vue)!;
    expect(decoderVue(encoderVue(v))).toEqual(v);
    expect(decoderVue("e30")).toBeNull();
    expect(decoderVue("%%%")).toBeNull();
  });
});

describe("résumé vérifié", () => {
  const d: DonneesResume = {
    de: "2026-11-01",
    a: "2026-11-30",
    totaux: { visiteurs: 2601, pv: 6230, rebond: 0.44, duree: 95 },
    precedent: { visiteurs: 2365, pv: 5800, rebond: 0.46, duree: 90 },
    provenances: [{ valeur: "www.google.com", visiteurs: 696, pv: 1500 }],
    pages: [{ valeur: "/tarifs/", visiteurs: 800, pv: 1200 }],
  };

  it("repère les nombres d'un texte, en français et en anglais", () => {
    expect(nombresCites("2 601 visiteurs, 44 %, 1,5 min")).toEqual([2601, 44, 1.5]);
    expect(nombresCites("2,601 visitors")).toEqual([2601]);
  });

  it("accepte un résumé fidèle, refuse un nombre inventé", () => {
    expect(resumeVerifie("2 601 visiteurs ont vu 6 230 pages, 10 % de plus qu'avant ; Google en a envoyé 696.", d)).toBe(true);
    expect(resumeVerifie("3 000 visiteurs ont vu 6 230 pages.", d)).toBe(false);
  });

  it("le texte de repli ne cite que des nombres permis", () => {
    const fr = resumeDeRepli(d, "fr");
    expect(fr.replace(/ /g, " ")).toContain("2 601");
    expect(resumeVerifie(fr, d)).toBe(true);
    expect(resumeVerifie(resumeDeRepli(d, "en"), d)).toBe(true);
  });
});

describe("explication d'un jour", () => {
  it("classe les écarts à la moyenne des 14 jours et produit un texte vérifié", async () => {
    const { contributions, explicationDeRepli, explicationVerifiee } = await import("../worker/ia");
    const ligne = (valeur: string, visiteurs: number) => ({ valeur, visiteurs, pv: visiteurs });
    const c = contributions(
      { provenance: [ligne("news.ycombinator.com", 120), ligne("www.google.com", 30)], page: [ligne("/blog/lancement", 110)], pays: [ligne("US", 90)] },
      { provenance: [ligne("www.google.com", 420)], page: [ligne("/blog/lancement", 14)], pays: [ligne("US", 70)] },
    );
    expect(c[0]).toEqual({ dimension: "provenance", valeur: "news.ycombinator.com", jour: 120, habituel: 0 });
    const d = { jour: "2026-11-12", visiteurs: 180, habituel: 60, contributions: c };
    const texte = explicationDeRepli(d, "fr");
    expect(texte).toContain("news.ycombinator.com");
    expect(explicationVerifiee(texte, d)).toBe(true);
    expect(explicationVerifiee("Le site a reçu 999 visiteurs grâce à un article.", d)).toBe(false);
  });
});
