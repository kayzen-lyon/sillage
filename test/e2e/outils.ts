import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

export const MOT_DE_PASSE = "essai-local-sillage";

/** Audit axe-core WCAG 2.2 A et AA : aucune violation admise. */
export async function sansViolation(page: Page, nom: string) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  const resume = r.violations.map((v) => `${v.id} (${v.impact}) : ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(" | ")}`);
  expect(resume, `violations axe sur ${nom}`).toEqual([]);
}

export async function theme(page: Page, sombre: boolean) {
  await page.evaluate((s) => {
    localStorage.setItem("sillage-theme", s ? "sombre" : "clair");
    document.documentElement.classList.toggle("dark", s);
  }, sombre);
  // Laisse finir les transitions de couleur avant de mesurer les contrastes.
  await page.waitForTimeout(450);
}

/** Pas de défilement horizontal (mise en page mobile). */
export async function sansDebordement(page: Page) {
  const ecart = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(ecart).toBeLessThanOrEqual(0);
}

export async function seConnecter(page: Page) {
  await page.goto("/app/connexion");
  await page.getByLabel("Mot de passe").fill(MOT_DE_PASSE);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByRole("link", { name: "Journal" })).toBeVisible();
}
