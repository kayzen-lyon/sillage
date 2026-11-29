// Captures du site et du tableau de bord (clair, sombre, mobile) dans docs/captures/,
// et l'image claire du haut de la page d'accueil dans web/public/captures/.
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
      // Animations réduites : une capture pleine page ne fait pas défiler, les apparitions ne joueraient pas.
      await page.emulateMedia({ reducedMotion: "reduce" });
      if (mode === "mobile") await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(cas.chemin);
      await theme(page, mode === "sombre");
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(400);
      await page.screenshot({ path: `docs/captures/${cas.nom}-${mode}.png`, fullPage: mode !== "mobile" || cas.nom.startsWith("site") });
    });
  }
}

// L'image du haut de l'accueil est toujours sur fond clair, quel que soit le thème du visiteur.
test("image d'accueil claire", async ({ page }) => {
  await page.goto("/app/");
  await theme(page, false);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(400);
  await page.screenshot({ path: "web/public/captures/tableau-clair.png", clip: { x: 0, y: 0, width: 1440, height: 900 } });
});
