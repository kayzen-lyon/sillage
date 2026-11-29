// Captures du site et du tableau de bord (clair, sombre, mobile) dans docs/captures/,
// et les deux images du haut de la page d'accueil dans web/public/captures/.
import { test } from "@playwright/test";
import { theme } from "./outils";

const CAS = [
  { nom: "site-accueil", chemin: "/" },
  { nom: "site-tarifs", chemin: "/tarifs/" },
  { nom: "tableau", chemin: "/app/?comparer=true" },
  { nom: "temps-reel", chemin: "/app/temps-reel" },
];

for (const cas of CAS) {
  for (const mode of ["clair", "sombre", "mobile"] as const) {
    test(`capture ${cas.nom} ${mode}`, async ({ page }) => {
      if (mode === "mobile") await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(cas.chemin);
      await theme(page, mode === "sombre");
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(400);
      await page.screenshot({ path: `docs/captures/${cas.nom}-${mode}.png`, fullPage: mode !== "mobile" || cas.nom.startsWith("site") });
    });
  }
}

for (const sombre of [false, true]) {
  test(`image d'accueil ${sombre ? "sombre" : "claire"}`, async ({ page }) => {
    await page.goto("/app/");
    await theme(page, sombre);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(400);
    await page.screenshot({ path: `web/public/captures/tableau-${sombre ? "sombre" : "clair"}.png`, clip: { x: 0, y: 0, width: 1440, height: 900 } });
  });
}
