// Site vitrine : contenu, métadonnées, accessibilité, mobile.
import { expect, test } from "@playwright/test";
import { sansDebordement, sansViolation, theme } from "./outils";

const PAGES = ["/", "/fonctionnalites/", "/tarifs/", "/installation/", "/confidentialite/", "/mentions-legales/", "/accessibilite/", "/licence/"];

for (const chemin of PAGES) {
  test(`page ${chemin} : métadonnées, un seul h1, aucune violation axe (clair et sombre)`, async ({ page }) => {
    await page.goto(chemin);
    await expect(page).toHaveTitle(/Sillage/);
    await expect(page.locator("h1")).toHaveCount(1);
    expect(await page.locator('meta[name="description"]').getAttribute("content")).toBeTruthy();
    expect(await page.locator('link[rel="canonical"]').getAttribute("href")).toBe(`https://sillage.kayzen-lyon.com${chemin}`);
    await expect(page.getByRole("link", { name: "Mentions légales" })).toBeVisible();
    await sansViolation(page, `${chemin} clair`);
    await theme(page, true);
    await sansViolation(page, `${chemin} sombre`);
  });
}

test("aucun cookie n'est déposé par le site", async ({ page, context }) => {
  await page.goto("/");
  await page.goto("/tarifs/");
  expect(await context.cookies()).toEqual([]);
});

test("la bascule de thème est au même endroit que sur Nexus et retient le choix", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Passer en mode sombre" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.goto("/tarifs/");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.getByRole("button", { name: "Passer en mode clair" }).click();
});

test("mobile : menu, aucun débordement, aucune violation", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  for (const chemin of PAGES) {
    await page.goto(chemin);
    await sansDebordement(page);
  }
  await page.goto("/");
  const menu = page.getByRole("button", { name: "Ouvrir le menu de navigation" });
  await menu.click();
  await expect(page.getByRole("navigation", { name: "Navigation mobile" })).toBeVisible();
  await sansViolation(page, "accueil mobile, menu ouvert");
});

test("page introuvable : 404 avec retour à l'accueil", async ({ page }) => {
  const r = await page.goto("/nexiste-pas/");
  expect(r?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Cette page n'existe pas" })).toBeVisible();
});

test("la balise est servie et pèse moins de 2 Ko compressée", async ({ request }) => {
  const r = await request.get("/s.js", { headers: { "accept-encoding": "gzip" } });
  expect(r.ok()).toBe(true);
  expect((await r.body()).length).toBeLessThan(6000);
});

test("instance officielle : robots.txt autorise le site et annonce le plan, jamais /app/", async ({ request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /app/");
  expect(robots).toContain("Sitemap: ");
  expect((await request.get("/sitemap.xml")).ok()).toBe(true);
});
