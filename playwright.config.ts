import { defineConfig, devices } from "@playwright/test";

// Tests de bout en bout sur le Worker local (wrangler dev) et sa base D1 locale,
// remplie de visites fictives par « npm run e2e:preparer ».
export default defineConfig({
  testDir: "test/e2e",
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  timeout: 45_000,
  use: { baseURL: "http://localhost:8790", trace: "retain-on-failure", locale: "fr-FR" },
  webServer: { command: "npm run local:essai", url: "http://localhost:8790/", reuseExistingServer: true, timeout: 120_000 },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }],
});
