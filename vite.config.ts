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

const SITE = "https://sillage.kayzen-lyon.com";

/** Nom de l'image de partage d'une page, d'après son adresse canonique (/tarifs/ → tarifs). */
export const imagePartage = (chemin: string) => chemin.replace(/^\/|\/$/g, "") || "accueil";

/** Balises de partage (Open Graph, X) déduites du titre, de la description et
 *  de l'adresse canonique de chaque page : une seule source, rien à recopier. */
const partage = (): Plugin => ({
  name: "sillage-partage",
  transformIndexHtml: {
    order: "pre",
    handler: (html) => {
      const canon = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
      if (!canon || html.includes('property="og:title"')) return html;
      const titre = html.match(/<title>([^<]+)<\/title>/)?.[1] ?? "Sillage";
      const desc = html.match(/<meta name="description" content="([^"]+)"/)?.[1] ?? "";
      const image = `${SITE}/og/${imagePartage(new URL(canon).pathname)}.png`;
      const balises = [
        `<meta property="og:type" content="website" />`,
        `<meta property="og:site_name" content="Sillage par KAYZEN" />`,
        `<meta property="og:locale" content="fr_FR" />`,
        `<meta property="og:title" content="${titre}" />`,
        `<meta property="og:description" content="${desc}" />`,
        `<meta property="og:url" content="${canon}" />`,
        `<meta property="og:image" content="${image}" />`,
        `<meta property="og:image:width" content="1200" />`,
        `<meta property="og:image:height" content="630" />`,
        `<meta property="og:image:alt" content="Sillage par KAYZEN : ${titre}" />`,
        `<meta name="twitter:card" content="summary_large_image" />`,
        `<meta name="twitter:site" content="@KayzenLyon" />`,
      ];
      return html.replace("</head>", `    ${balises.join("\n    ")}\n  </head>`);
    },
  },
});

export default defineConfig({
  root: RACINE,
  plugins: [morceaux(), partage(), react({ babel: { plugins: ["@lingui/babel-plugin-lingui-macro"] } }), lingui()],
  server: { fs: { allow: [".."] } },
  build: { outDir: "../dist", emptyOutDir: true, rollupOptions: { input: pages() } },
});
