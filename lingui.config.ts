import { defineConfig } from "@lingui/cli";

export default defineConfig({
  sourceLocale: "fr",
  locales: ["fr", "en"],
  catalogs: [{ path: "<rootDir>/dashboard/src/locales/{locale}", include: ["<rootDir>/dashboard/src"] }],
});
