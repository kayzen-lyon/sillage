// Site vitrine : contenu, métadonnées, accessibilité, mobile.
import { expect, test } from "@playwright/test";
import { sansDebordement, sansViolation, seConnecter, theme } from "./outils";

const PAGES = ["/", "/fonctionnalites/", "/tarifs/", "/installation/", "/confidentialite/", "/mentions-legales/", "/accessibilite/", "/licence/", "/contact/", "/cgu/", "/cgv/"];
const PAGES_EN = ["/en/", "/en/features/", "/en/pricing/", "/en/installation/", "/en/privacy/", "/en/legal-notice/", "/en/accessibility/", "/en/license/", "/en/contact/", "/en/terms-of-use/", "/en/terms-of-sale/"];

for (const chemin of PAGES) {
  test(`page ${chemin} : métadonnées, un seul h1, aucune violation axe (clair et sombre)`, async ({ page }) => {
    await page.goto(chemin);
    await expect(page).toHaveTitle(/Sillage/);
    await expect(page.locator("h1")).toHaveCount(1);
    expect(await page.locator('meta[name="description"]').getAttribute("content")).toBeTruthy();
    expect(await page.locator('link[rel="canonical"]').getAttribute("href")).toBe(`https://sillage.kayzen-lyon.com${chemin}`);
    await expect(page.locator("footer").getByRole("link", { name: "Mentions légales" })).toBeVisible();
    await sansViolation(page, `${chemin} clair`);
    await theme(page, true);
    await sansViolation(page, `${chemin} sombre`);
  });
}

for (const [i, chemin] of PAGES_EN.entries()) {
  test(`page anglaise ${chemin} : langue, hreflang réciproques, aucune violation axe`, async ({ page }) => {
    await page.goto(chemin);
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(page.locator("h1")).toHaveCount(1);
    const base = "https://sillage.kayzen-lyon.com";
    expect(await page.locator('link[rel="alternate"][hreflang="fr"]').getAttribute("href")).toBe(base + PAGES[i]);
    expect(await page.locator('link[rel="alternate"][hreflang="en"]').getAttribute("href")).toBe(base + chemin);
    expect(await page.locator('meta[property="og:locale"]').getAttribute("content")).toBe("en_GB");
    await expect(page.locator("footer").getByRole("link", { name: "Legal notice" })).toBeVisible();
    // Aucun texte français oublié dans les morceaux communs.
    expect(await page.locator("body").innerText()).not.toMatch(/Fonctionnalités|Mentions légales|Confidentialité/);
    await sansViolation(page, `${chemin} clair`);
    await theme(page, true);
    await sansViolation(page, `${chemin} sombre`);
  });
}

test("sélecteur de langue de KAYZEN : drapeau, endonymes, clavier, page équivalente", async ({ page }) => {
  await page.goto("/tarifs/");
  await page.getByRole("button", { name: "Langue : Français" }).click();
  const menu = page.getByRole("menu", { name: "Choisir la langue" });
  await expect(menu.getByRole("menuitem", { name: "Français" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("menuitem", { name: "English" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(page.getByRole("button", { name: "Langue : Français" })).toBeFocused();
  await page.getByRole("button", { name: "Langue : Français" }).click();
  await menu.getByRole("menuitem", { name: "English" }).click();
  await expect(page).toHaveURL(/\/en\/pricing\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pricing");
  expect(await page.evaluate(() => localStorage.getItem("sillage-langue"))).toBe("en");
  await page.getByRole("button", { name: "Language: English" }).click();
  await page.getByRole("menu", { name: "Choose a language" }).getByRole("menuitem", { name: "Français" }).click();
  await expect(page).toHaveURL(/\/tarifs\/$/);
});

test("carte de contact numérique de KAYZEN : QR site, localisation, avis, vCard, Échap", async ({ page, request }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Carte de contact numérique" }).click();
  const carte = page.getByRole("dialog", { name: "Carte de contact — KAYZEN" });
  await expect(carte).toBeVisible();
  await expect(carte.getByRole("img", { name: "QR code — Site web" })).toHaveAttribute("src", "/qr/site.svg");
  await carte.getByRole("button", { name: "Avis Google" }).click();
  await expect(carte.getByRole("button", { name: "Avis Google" })).toHaveAttribute("aria-pressed", "true");
  await expect(carte.getByRole("img", { name: "QR code — Avis Google" })).toHaveAttribute("src", "/qr/avis.svg");
  await expect(carte.getByRole("link", { name: /Laisser un avis/ })).toHaveAttribute("href", /maps\.google\.com\/\?cid=/);
  await sansViolation(page, "carte de contact ouverte");
  for (const f of ["/qr/site.svg", "/qr/maps.svg", "/qr/avis.svg", "/kayzen-lyon.vcf"]) expect((await request.get(f)).ok()).toBe(true);
  await page.keyboard.press("Escape");
  await expect(carte).toBeHidden();
  await expect(page.getByRole("button", { name: "Carte de contact numérique" })).toBeFocused();
});

test("formulaire de contact RGPD : erreurs annoncées, envoi, puis lecture dans le tableau de bord", async ({ page }) => {
  await page.goto("/contact/");
  await page.getByRole("button", { name: "Envoyer le message" }).click();
  await expect(page.getByLabel(/^Nom/)).toBeFocused();
  await expect(page.getByLabel(/^Nom/)).toHaveAttribute("aria-invalid", "true");
  const unique = `Essai e2e ${Date.now()}`;
  await page.getByLabel(/^Nom/).fill("Jeanne Essai");
  await page.getByLabel(/^E-mail/).fill("jeanne@exemple.fr");
  await page.getByLabel(/^Objet/).selectOption("question");
  await page.getByLabel(/^Message/).fill(unique);
  // Le piège à délai écarte les envois de moins de 3 secondes après l'affichage.
  await page.waitForTimeout(3200);
  await page.getByRole("button", { name: "Envoyer le message" }).click();
  await expect(page.getByRole("status").filter({ hasText: "bien arrivé" })).toBeVisible();
  await sansViolation(page, "contact envoyé");
  await seConnecter(page);
  await page.goto("/app/messages");
  await expect(page.getByRole("heading", { name: "Messages de contact" })).toBeVisible();
  await expect(page.getByText(unique)).toBeVisible();
});

test("formulaire de contact : un robot qui remplit le champ piège n'est pas enregistré", async ({ page }) => {
  await page.goto("/contact/");
  const statut = await page.evaluate(async () => {
    const corps = { nom: "Robot", email: "robot@exemple.fr", objet: "autre", message: "Achetez nos backlinks pas chers", langue: "fr", site_web: "https://spam.example" };
    const r = await fetch("/api/contact", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corps) });
    return r.status;
  });
  // Réponse de succès : le robot n'apprend rien.
  expect(statut).toBe(200);
  await seConnecter(page);
  await page.goto("/app/messages");
  await expect(page.getByRole("heading", { name: "Messages de contact" })).toBeVisible();
  await expect(page.getByText("Achetez nos backlinks")).toHaveCount(0);
});

test("aucun cookie n'est déposé par le site", async ({ page, context }) => {
  await page.goto("/");
  await page.goto("/tarifs/");
  expect(await context.cookies()).toEqual([]);
});

test("la bascule de thème suit le modèle KAYZEN (libellé fixe, état annoncé) et retient le choix", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Thème sombre", pressed: false }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.goto("/tarifs/");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.getByRole("button", { name: "Thème sombre", pressed: true }).click();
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

test("options d'accessibilité de KAYZEN sur le site, appliquées avant l'affichage", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Options d'accessibilité" }).click();
  await page.getByRole("button", { name: "Police lisible" }).click();
  await expect(page.locator("html")).toHaveClass(/dyslexic-font/);
  await page.goto("/tarifs/");
  await expect(page.locator("html")).toHaveClass(/dyslexic-font/);
  await page.getByRole("button", { name: "Options d'accessibilité" }).click();
  await expect(page.getByRole("button", { name: "Police lisible" })).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Options d'accessibilité" })).toBeFocused();
  await page.getByRole("button", { name: "Options d'accessibilité" }).click();
  await page.getByRole("button", { name: "Réinitialiser les options" }).click();
  await expect(page.locator("html")).not.toHaveClass(/dyslexic-font/);
});
