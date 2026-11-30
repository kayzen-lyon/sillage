// Tableau de bord : démonstration publique, filtres, périodes, connexion, langue, accessibilité.
import { expect, test } from "@playwright/test";
import { MOT_DE_PASSE, sansDebordement, sansViolation, seConnecter, theme } from "./outils";

test.beforeAll(async ({ request }) => {
  const stats = await (await request.get("/api/stats")).json();
  expect(stats.totaux.pv, "base locale vide : lancez npm run e2e:preparer").toBeGreaterThan(0);
});

test("démonstration publique : chiffres, courbe et panneaux sans connexion", async ({ page }) => {
  await page.goto("/app/");
  await expect(page.getByText("visites sont fictives")).toBeVisible();
  // Le site de démonstration n'a pas d'adresse réelle : son nom technique n'apparaît jamais.
  await expect(page.getByText("Site d'exemple").first()).toBeVisible();
  await expect(page.locator("body")).not.toContainText("demo.sillage");
  await expect(page.getByRole("button", { name: /Visiteurs/ }).first()).toBeVisible();
  await expect(page.getByRole("img", { name: /Courbe des visiteurs/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sources" })).toBeVisible();
  // Jamais d'entreprises ni de journal en démonstration.
  await expect(page.getByRole("link", { name: "Entreprises" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Journal" })).toHaveCount(0);
  expect((await page.request.get("/api/journal")).status()).toBe(401);
});

test("un clic sur une ligne filtre tout le tableau, et le filtre se retire", async ({ page }) => {
  await page.goto("/app/");
  const total = await page.getByRole("button", { name: /Visiteurs/ }).first().innerText();
  await page.getByRole("button", { name: /www\.google\.com/ }).first().click();
  await expect(page).toHaveURL(/filtres=/);
  await expect(page.getByRole("group", { name: "Filtres" })).toContainText("www.google.com");
  await expect.poll(async () => page.getByRole("button", { name: /Visiteurs/ }).first().innerText()).not.toBe(total);
  await page.getByRole("button", { name: /Retirer le filtre/ }).click();
  await expect(page).not.toHaveURL(/filtres=/);
});

test("filtre avancé « ne contient pas » et segment enregistré, puis réappliqué", async ({ page }) => {
  await page.goto("/app/");
  const total = await page.getByRole("button", { name: /Pages vues/ }).first().innerText();
  await page.getByRole("button", { name: "Ajouter un filtre" }).click();
  await page.getByLabel("Condition").selectOption("necontient");
  await page.getByLabel("Valeur").fill("/blog/");
  await page.getByRole("button", { name: "Filtrer" }).click();
  await expect(page.getByRole("group", { name: "Filtres" })).toContainText("ne contient pas");
  await expect.poll(async () => page.getByRole("button", { name: /Pages vues/ }).first().innerText()).not.toBe(total);
  await page.getByRole("button", { name: "Segments" }).click();
  await page.getByLabel("Nom du segment").fill("Hors blog");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await page.getByRole("button", { name: /Retirer le filtre/ }).click();
  await expect(page).not.toHaveURL(/filtres=/);
  await page.getByRole("button", { name: "Hors blog", exact: true }).click();
  await expect(page).toHaveURL(/filtres=/);
  await sansViolation(page, "filtres avancés");
});

test("période, comparaison et dates libres restent dans l'adresse", async ({ page }) => {
  await page.goto("/app/");
  await page.getByRole("button", { name: /30 derniers jours/ }).click();
  await page.getByRole("option", { name: "7 derniers jours" }).click();
  await expect(page).toHaveURL(/periode=7j/);
  await page.getByText("Comparer", { exact: true }).click();
  await expect(page).toHaveURL(/comparer=true/);
  await expect(page.getByText("Période précédente", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: /7 derniers jours/ }).click();
  await page.getByRole("option", { name: /Dates libres/ }).click();
  const dialogue = page.getByRole("dialog", { name: "Choisir deux dates" });
  await expect(dialogue).toBeVisible();
  await dialogue.getByRole("button", { name: "Annuler" }).click();
  await expect(dialogue).toHaveCount(0);
});

test("tout afficher ouvre une liste complète avec recherche, fermée par Échap", async ({ page }) => {
  await page.goto("/app/");
  await page.getByRole("button", { name: "Tout afficher" }).first().click();
  const dialogue = page.getByRole("dialog");
  await expect(dialogue).toBeVisible();
  await dialogue.getByPlaceholder("Rechercher").fill("google");
  await expect(dialogue.getByRole("row")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect(dialogue).toHaveCount(0);
});

test("la courbe se lit au clavier et en tableau", async ({ page }) => {
  await page.goto("/app/");
  const courbe = page.getByRole("img", { name: /Courbe des visiteurs/ });
  await courbe.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("status")).toBeVisible();
  await page.getByRole("button", { name: "Afficher les données en tableau" }).click();
  await expect(page.getByRole("table").first()).toBeVisible();
});

test("anglais : l'interface change de langue et retient le choix", async ({ page }) => {
  await page.goto("/app/");
  await page.getByRole("button", { name: /Langue/ }).click();
  await page.getByRole("menuitem", { name: "English" }).click();
  await expect(page.getByRole("link", { name: "Overview" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("link", { name: "Overview" })).toBeVisible();
  await page.getByRole("button", { name: /Language/ }).click();
  await page.getByRole("menuitem", { name: "Français" }).click();
  await expect(page.getByRole("link", { name: "Vue d'ensemble" })).toBeVisible();
});

test("connexion : mauvais mot de passe refusé, puis entreprises, journal et export", async ({ page }) => {
  await page.goto("/app/connexion");
  await page.getByLabel("Mot de passe").fill("faux-mot-de-passe");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByRole("alert")).toContainText("incorrect");
  await page.getByLabel("Mot de passe").fill(MOT_DE_PASSE);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByRole("link", { name: "Journal" })).toBeVisible();
  await page.getByRole("link", { name: "Journal" }).click();
  await expect(page.getByRole("heading", { name: "Journal des visites" })).toBeVisible();
  await expect(page.getByRole("table")).toBeVisible();
  const csv = await page.request.get("/api/export");
  expect(csv.headers()["content-type"]).toContain("text/csv");
  await page.getByRole("link", { name: "Entreprises" }).click();
  await expect(page.getByText("La reconnaissance des entreprises n'est pas activée")).toBeVisible();
  await page.getByRole("button", { name: "Déconnexion" }).click();
  await expect(page).toHaveURL(/connexion/);
});

const ECRANS = ["/app/", "/app/temps-reel", "/app/installer", "/app/connexion"];

for (const chemin of ECRANS) {
  test(`${chemin} : aucune violation axe, clair et sombre`, async ({ page }) => {
    await page.goto(chemin);
    await page.waitForLoadState("networkidle");
    await sansViolation(page, `${chemin} clair`);
    await theme(page, true);
    await sansViolation(page, `${chemin} sombre`);
  });
}

test("écrans connectés : aucune violation axe", async ({ page }) => {
  await seConnecter(page);
  for (const chemin of ["/app/journal", "/app/entreprises"]) {
    await page.goto(chemin);
    await page.waitForLoadState("networkidle");
    await sansViolation(page, chemin);
  }
});

test("mobile : tableau de bord sans débordement ni violation", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/app/");
  await page.waitForLoadState("networkidle");
  await sansDebordement(page);
  await sansViolation(page, "tableau de bord mobile");
});

test("lien vers un site privé sans connexion : connexion à la marque de l'installation, puis retour au site", async ({ page }) => {
  const refus: string[] = [];
  const csp: string[] = [];
  page.on("response", (r) => r.url().includes("/api/") && r.status() === 400 && refus.push(r.url()));
  page.on("console", (m) => m.type() === "error" && m.text().includes("Content Security Policy") && csp.push(m.text()));
  await page.goto("/app/?site=www.kayzen-lyon.com");
  await expect(page).toHaveURL(/\/app\/connexion\?site=www\.kayzen-lyon\.com/);
  await expect(page.getByText("sont privées")).toBeVisible();
  // Marque blanche : le nom et l'icône du site du client, jamais le logo Sillage.
  await expect(page.locator("header")).toContainText("kayzen-lyon.com");
  await expect(page.locator('header img[src*="sillage-symbole"]')).toHaveCount(0);
  await expect(page.locator('header img[src^="/api/icone?site=www.kayzen-lyon.com"], header [aria-hidden="true"]').first()).toBeAttached();
  await page.getByLabel("Mot de passe").fill(MOT_DE_PASSE);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/app\/\?site=www\.kayzen-lyon\.com/);
  // Connecté, le temps réel interroge le serveur en continu : on attend le contenu, pas le silence réseau.
  await expect(page.getByRole("button", { name: "Déconnexion" })).toBeVisible();
  await expect(page.getByText("Visiteurs").first()).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(page.getByText("Impossible de charger")).toHaveCount(0);
  expect(refus).toEqual([]);
  expect(csp).toEqual([]);
});

test("démonstration publique : logo Sillage, sans erreur de politique de sécurité", async ({ page }) => {
  const csp: string[] = [];
  page.on("console", (m) => m.type() === "error" && m.text().includes("Content Security Policy") && csp.push(m.text()));
  await page.goto("/app/");
  await expect(page.locator('header img[src*="sillage-symbole"]').first()).toBeAttached();
  await page.waitForLoadState("networkidle");
  expect(csp).toEqual([]);
});

test("options d'accessibilité de KAYZEN : taille, contraste, police lisible, noir OLED en sombre", async ({ page }) => {
  await page.goto("/app/");
  await page.getByRole("button", { name: "Options d'accessibilité" }).click();
  await page.getByRole("button", { name: "Augmenter la taille du texte" }).click();
  await expect(page.locator("html")).toHaveCSS("font-size", "17.92px");
  await page.getByRole("button", { name: "Contraste renforcé" }).click();
  await expect(page.locator("html")).toHaveClass(/high-contrast/);
  // Le noir pur n'agit qu'en thème sombre.
  await expect(page.getByRole("button", { name: /Noir pur/ })).toBeDisabled();
  await page.getByRole("button", { name: "Thème sombre", exact: true }).click();
  // Un clic hors du panneau le ferme, comme sur kayzen-lyon.com : on le rouvre.
  await page.getByRole("button", { name: "Options d'accessibilité" }).click();
  await page.getByRole("button", { name: /Noir pur/ }).click();
  await expect(page.locator("html")).toHaveClass(/oled/);
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/high-contrast/);
  await page.getByRole("button", { name: "Options d'accessibilité" }).click();
  await page.getByRole("button", { name: "Réinitialiser les options" }).click();
  await expect(page.locator("html")).not.toHaveClass(/high-contrast|oled/);
  await page.getByRole("button", { name: "Thème sombre", exact: true }).click();
});

test("assistant (interface générative) : question, vue composée, résumé vérifié, enregistrement, lien partagé", async ({ page }) => {
  await page.goto("/app/assistant");
  await expect(page.getByRole("heading", { name: "Assistant", level: 1 })).toBeVisible();
  // En local, l'IA est coupée (IA=0) : la vue est composée par mots-clés.
  await expect(page.getByText("composées par mots-clés, sans IA")).toBeVisible();
  await page.getByRole("button", { name: "Quelles pages perdent des visiteurs ?" }).click();
  await expect(page.getByRole("heading", { name: "Quelles pages perdent des visiteurs ?", level: 2 })).toBeVisible();
  await expect(page.getByText("Pages en baisse")).toBeVisible();
  await page.getByLabel("Votre question").fill("D'où viennent les visiteurs cette semaine ?");
  await page.getByRole("button", { name: "Composer la vue" }).click();
  await expect(page.getByText("Provenances").first()).toBeVisible();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("heading", { name: "Vues enregistrées" })).toBeVisible();
  await page.getByRole("button", { name: "Résumer la période affichée" }).click();
  await expect(page.getByText("Rédigé automatiquement à partir de vos données")).toBeVisible();
  await page.getByRole("button", { name: "Expliquer", exact: true }).click();
  await expect(page.getByText(/un jour habituel/)).toBeVisible();
  await sansViolation(page, "assistant");
  // Une vue partagée par lien est revalidée puis affichée.
  const code = Buffer.from(JSON.stringify({ titre: "Vue partagée", periode: "30j", comparer: false, filtres: {}, blocs: [{ type: "carte" }] })).toString("base64url");
  await page.goto(`/app/assistant?vue=${code}`);
  await expect(page.getByRole("heading", { name: "Vue partagée", level: 2 })).toBeVisible();
  await expect(page.getByText("Visiteurs par pays")).toBeVisible();
});

test("parcours : entonnoir, pages voisines, sorties, lecture et carte horaire, sans violation", async ({ page }) => {
  await page.goto("/app/parcours");
  await expect(page.getByRole("heading", { name: "Parcours des visiteurs", level: 1 })).toBeVisible();
  await page.getByLabel("Étape 1").fill("/");
  await page.getByLabel("Étape 2").fill("/tarifs/");
  await page.getByRole("button", { name: "Calculer l'entonnoir" }).click();
  await expect(page.getByText("1. /")).toBeVisible();
  await expect(page.getByText("2. /tarifs/")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Page vue juste après" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Pages de sortie" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Lecture et défilement par page" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Fréquentation par jour et par heure" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await sansViolation(page, "parcours");
});

test("objectifs : exemples en démonstration, puis création, conversions et suppression une fois connecté", async ({ page }) => {
  await page.goto("/app/objectifs");
  await expect(page.getByText("Objectifs d'exemple de la démonstration")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Demande de devis" })).toBeVisible();
  await page.getByRole("button", { name: "D'où viennent les conversions" }).first().click();
  await expect(page.getByText("Provenance des visiteurs convertis").first()).toBeVisible();
  await page.waitForLoadState("networkidle");
  await expect(page.getByText("Chiffre d'affaires").first()).toBeVisible();
  await expect(page.getByRole("region", { name: "Ventes par produit" })).toBeVisible();
  await sansViolation(page, "objectifs (démonstration)");
  await seConnecter(page);
  await page.goto("/app/objectifs?site=demo.sillage.kayzen-lyon.com");
  await page.getByLabel("Nom de l'objectif").fill("Brochure téléchargée");
  await page.getByLabel("déclenche un événement").check();
  await page.getByRole("combobox", { name: /^Événement/ }).selectOption("telechargement");
  await page.getByLabel("Valeur d'une conversion en € (facultatif)").fill("12,50");
  await page.getByRole("button", { name: "Créer l'objectif" }).click();
  await expect(page.getByRole("heading", { name: "Brochure téléchargée" })).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Supprimer l'objectif Brochure téléchargée" }).click();
  await expect(page.getByRole("heading", { name: "Brochure téléchargée" })).toHaveCount(0);
});

test("lecture : notes d'exemple, regroupement par semaine, comparaison sur un an, raccourcis clavier", async ({ page }) => {
  await page.goto("/app/");
  await expect(page.getByText("Notes sur la courbe")).toBeVisible();
  await expect(page.getByText("Article de blog publié")).toBeVisible();
  await page.getByLabel("Regrouper").selectOption("semaine");
  await expect(page.getByRole("img", { name: /par semaine/ })).toBeVisible();
  // Raccourci « C » : comparaison, puis choix de l'an dernier.
  await page.locator("body").press("c");
  await expect(page).toHaveURL(/comparer=true/);
  await page.getByLabel("Comparer à").selectOption("annee");
  await expect(page).toHaveURL(/reference=annee/);
  await expect(page.getByText("Même période l'an dernier").first()).toBeVisible();
  await page.locator("body").press("s");
  await expect(page).toHaveURL(/periode=7j/);
  await page.locator("body").press("?");
  await expect(page.getByRole("dialog", { name: "Raccourcis clavier" })).toBeVisible();
  await sansViolation(page, "aide des raccourcis");
  await page.keyboard.press("Escape");
});

test("clics : pages à surveiller, carte des clics par écran, liens suivis et vidéos, sans violation", async ({ page }) => {
  await page.goto("/app/clics");
  await expect(page.getByRole("heading", { name: "Clics et comportement", level: 1 })).toBeVisible();
  await expect(page.getByRole("region", { name: "Pages à surveiller" })).toBeVisible();
  await page.getByLabel("Page étudiée").selectOption("/");
  await expect(page.getByRole("img", { name: /Carte des clics/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Zones les plus cliquées" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Liens suivis" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Vidéos de la page" })).toBeVisible();
  await page.getByRole("button", { name: "Mobile" }).click();
  await expect(page.getByRole("button", { name: "Mobile" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("img", { name: /Carte des clics/ })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await sansViolation(page, "clics");
});

test("rapport mensuel : chiffres, classements, flux RSS et compteur public, sans violation", async ({ page, request }) => {
  await page.goto("/app/rapport");
  await expect(page.getByRole("heading", { name: /Rapport de/, level: 1 })).toBeVisible();
  await expect(page.getByText("Pages les plus vues")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Flux RSS des faits marquants" })).toBeVisible();
  const flux = await page.locator("code").filter({ hasText: "/api/flux?site=" }).innerText();
  const rss = await request.get(flux.replace(/^https?:\/\/[^/]+/, ""));
  expect(rss.headers()["content-type"]).toContain("application/rss+xml");
  expect(await rss.text()).toContain("<rss");
  expect((await request.get("/api/flux?site=demo.sillage.kayzen-lyon.com&cle=fausse")).status()).toBe(404);
  await expect(page.getByRole("img", { name: "Visiteurs des 30 derniers jours" })).toBeVisible();
  const svg = await request.get("/api/compteur?site=demo.sillage.kayzen-lyon.com");
  expect(svg.headers()["content-type"]).toContain("image/svg+xml");
  expect((await request.get("/api/compteur?site=sillage.kayzen-lyon.com")).status()).toBe(404);
  await page.waitForLoadState("networkidle");
  await sansViolation(page, "rapport");
});

test("palette de commandes (Ctrl+K) et mode simplifié pour un client", async ({ page }) => {
  await page.goto("/app/");
  await expect(page.getByRole("button", { name: /Visiteurs/ }).first()).toBeVisible();
  await page.keyboard.press("Control+k");
  const palette = page.getByRole("dialog", { name: "Palette de commandes" });
  await expect(palette).toBeVisible();
  await page.keyboard.type("7 derniers");
  await page.keyboard.press("Enter");
  await expect(palette).toBeHidden();
  await expect(page).toHaveURL(/periode=7j/);
  await page.keyboard.press("Control+k");
  await page.keyboard.type("parcours");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Parcours des visiteurs", level: 1 })).toBeVisible();
  await page.goto("/app/?simple=1");
  await expect(page.getByRole("heading", { name: "En bref" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Parcours" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Robots des assistants d'IA" })).toHaveCount(0);
  await sansViolation(page, "mode simplifié");
  await page.getByRole("button", { name: "Afficher tous les détails" }).click();
  await expect(page.getByRole("link", { name: "Parcours" })).toBeVisible();
});

test("qualité du site : disponibilité, pages, vitesse par appareil et erreurs, sans violation", async ({ page }) => {
  await page.goto("/app/qualite");
  await expect(page.getByRole("heading", { name: "Qualité du site", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Disponibilité" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Pages analysées" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Par appareil" })).toBeVisible();
  await expect(page.getByText("Mobile").first()).toBeVisible();
  await page.waitForLoadState("networkidle");
  await sansViolation(page, "qualité");
});

test("conformité : registre et paragraphe en démonstration, réglages, suppression et journal une fois connecté", async ({ page }) => {
  await page.goto("/app/conformite");
  await expect(page.getByRole("heading", { name: "Conformité", level: 1 })).toBeVisible();
  await expect(page.getByText("Fiche du registre des traitements (article 30 du RGPD)")).toBeVisible();
  await expect(page.getByText("Statistiques de fréquentation sans cookie.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Journal d'audit" })).toHaveCount(0);
  await sansViolation(page, "conformité (démonstration)");
  await seConnecter(page);
  await page.goto("/app/conformite");
  await page.getByLabel("Pages vues et événements, en mois").fill("12");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("status").first()).toContainText("Durée enregistrée");
  await page.getByLabel("Du", { exact: true }).fill("2020-01-01");
  await page.getByLabel("Au", { exact: true }).fill("2020-01-02");
  await page.getByRole("button", { name: "Supprimer ces données" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Supprimer", exact: true }).click();
  await expect(page.getByText("0 lignes effacées.")).toBeVisible();
  await page.reload();
  const journal = page.getByRole("region", { name: "Journal d'audit" });
  await expect(journal).toContainText("suppression");
  await expect(journal).toContainText("réglage");
  await expect(journal).toContainText("connexion");
  await page.getByLabel("Pages vues et événements, en mois").fill("13");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await sansViolation(page, "conformité (administrateur)");
});

test("lien de partage : créé par l'administrateur, ouvert avec mot de passe, lecture seule, puis révoqué", async ({ page, browser }) => {
  await seConnecter(page);
  await page.goto("/app/rapport");
  await page.getByLabel("Pour qui").fill("Client test");
  await page.getByLabel("Mot de passe (facultatif)").fill("mot-de-passe-client");
  await page.getByRole("button", { name: "Créer le lien" }).click();
  const lien = await page.locator("code").filter({ hasText: "/partage?jeton=" }).innerText();
  const invite = await (await browser.newContext()).newPage();
  await invite.goto(new URL(lien).pathname + new URL(lien).search);
  await invite.getByLabel("Mot de passe").fill("mot-de-passe-client");
  await invite.getByRole("button", { name: "Voir les statistiques" }).click();
  await expect(invite.getByText(/Accès partagé en lecture seule/)).toBeVisible();
  await expect(invite.getByRole("link", { name: "Journal" })).toHaveCount(0);
  await sansViolation(invite, "partage");
  await page.reload();
  await page.getByRole("button", { name: "Révoquer le lien de Client test" }).click();
  await invite.reload();
  await expect(invite.getByText(/Accès partagé en lecture seule/)).toHaveCount(0);
});
