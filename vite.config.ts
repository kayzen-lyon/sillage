import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { lingui } from "@lingui/vite-plugin";

const RACINE = "web";

// Toutes les pages HTML du dossier web, dont l application (web/app).
function pages(dossier = RACINE): Record<string, string> {
  const entrees: Record<string, string> = {};
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    if (nom === "public" || nom === "partials") continue;
    if (statSync(chemin).isDirectory()) Object.assign(entrees, pages(chemin));
    else if (nom.endsWith(".html")) entrees[relative(RACINE, chemin).replace(/\\/g, "/").replace(/\.html$/, "")] = chemin;
  }
  return entrees;
}

/** Insère les morceaux communs (<!--#include header--> …) dans chaque page. */
const morceaux = (): Plugin => ({
  name: "sillage-morceaux",
  transformIndexHtml: {
    order: "pre",
    handler: (html) => html.replace(/<!--#include (\w+)-->/g, (_, nom) => readFileSync(join(RACINE, "partials", `${nom}.html`), "utf8")),
  },
});

export default defineConfig({
  root: RACINE,
  plugins: [morceaux(), react({ babel: { plugins: ["@lingui/babel-plugin-lingui-macro"] } }), lingui()],
  server: { fs: { allow: [".."] } },
  build: { outDir: "../dist", emptyOutDir: true, rollupOptions: { input: pages() } },
});
