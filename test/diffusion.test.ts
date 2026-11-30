// Diffusion : badge du compteur public, faits marquants et flux RSS.
import { describe, expect, it } from "vitest";
import { decaler } from "../worker/stats";
import { badge, faits, rss } from "../worker/diffusion";

describe("diffusion", () => {
  it("dessine un badge SVG accessible, sans injection", () => {
    const svg = badge(1234, "fr");
    expect(svg).toContain('role="img"');
    expect(svg).toContain("visiteurs (30 jours) : 1");
    expect(badge(5, "en")).toContain("visitors (30 days)");
  });

  it("liste les jours inhabituels et les bilans de semaine, puis les publie en RSS", () => {
    const serie = Array.from({ length: 70 }, (_, i) => {
      const jour = decaler("2026-09-21", i);
      return { jour, visiteurs: jour === "2026-11-24" ? 400 : 100, pv: 200 };
    });
    const liste = faits("a.test", serie, "2026-11-29", "https://x.test/app/");
    expect(liste.some((f) => f.titre.includes("pic le 2026-11-24"))).toBe(true);
    expect(liste.some((f) => f.titre.includes("la semaine du 2026-11-23"))).toBe(true);
    const xml = rss("a.test<script>", liste, "https://x.test/app/");
    expect(xml.startsWith('<?xml version="1.0"')).toBe(true);
    expect(xml).toContain("a.test&lt;script&gt;");
    expect(xml).not.toContain("<script>");
  });
});
