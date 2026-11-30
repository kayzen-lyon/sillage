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
    handler: (html) => html.replace(/<!--#include ([\w-]+)-->/g, (_, nom) => readFileSync(join(RACINE, "partials", `${nom}.html`), "utf8")),
  },
});

/** Titre révélé mot par mot (data-mots), comme sur kayzen-lyon.com (SplitWords) :
 *  chaque mot reste un vrai nœud texte séparé par de vrais espaces, le titre lu par
 *  Google ou un lecteur d'écran est identique au texte source. Les délais sont des
 *  classes (swd-N) : la politique de sécurité interdit les attributs style. */
const mots = (): Plugin => ({
  name: "sillage-mots",
  transformIndexHtml: {
    order: "pre",
    handler: (html) =>
      html.replace(/(<(h1|h2|p)\b[^>]*\bdata-mots\b[^>]*>)([\s\S]*?)(<\/\2>)/g, (_, ouverture, _b, contenu: string, fermeture) => {
        let n = 0;
        const decoupe = contenu.replace(/(<svg[\s\S]*?<\/svg>|<[^>]+>)|([^<]+)/g, (_bloc, balise, texte) => {
          if (balise) return balise;
          return (texte as string).replace(/[^\s]+/g, (mot) => `<span class="sw-mask"><span class="sw-word swd-${Math.min(n++, 15)}">${mot}</span></span>`);
        });
        return ouverture + decoupe + fermeture;
      }),
  },
});

const texteBrut = (h: string) => h.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

/** Données structurées FAQPage tirées des <details data-faq> de la page : une seule source. */
const faq = (): Plugin => ({
  name: "sillage-faq",
  transformIndexHtml: {
    order: "pre",
    handler: (html) => {
      const questions = [...html.matchAll(/<details\b[^>]*\bdata-faq\b[^>]*>\s*<summary[^>]*>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g)].map(([, q, r]) => ({
        "@type": "Question",
        name: texteBrut(q.replace(/<span[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/span>/g, "")),
        acceptedAnswer: { "@type": "Answer", text: texteBrut(r) },
      }));
      if (!questions.length) return html;
      const ld = JSON.stringify({ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: questions }).replace(/</g, "\\u003c");
      return html.replace("</head>", `    <script type="application/ld+json">${ld}</script>\n  </head>`);
    },
  },
});

const SITE = "https://sillage.kayzen-lyon.com";


/** Paires de pages français ↔ anglais : source unique des liens hreflang et du sélecteur de langue. */
export const PAIRES: [string, string][] = [
  ["/", "/en/"],
  ["/fonctionnalites/", "/en/features/"],
  ["/tarifs/", "/en/pricing/"],
  ["/installation/", "/en/installation/"],
  ["/confidentialite/", "/en/privacy/"],
  ["/accessibilite/", "/en/accessibility/"],
  ["/mentions-legales/", "/en/legal-notice/"],
  ["/licence/", "/en/license/"],
  ["/contact/", "/en/contact/"],
  ["/cgu/", "/en/terms-of-use/"],
  ["/cgv/", "/en/terms-of-sale/"],
];

/** Liens hreflang de chaque page et adresses du sélecteur de langue (%LIEN_FR%, %LIEN_EN%).
 *  Une page sans équivalent (404) renvoie vers l'accueil de l'autre langue. */
const langues = (): Plugin => ({
  name: "sillage-langues",
  transformIndexHtml: {
    order: "pre",
    handler: (html) => {
      const canon = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
      const chemin = canon ? new URL(canon).pathname : null;
      const paire = PAIRES.find(([fr, en]) => fr === chemin || en === chemin);
      const [fr, en] = paire ?? ["/", "/en/"];
      let sortie = html.replace(/%LIEN_FR%/g, fr).replace(/%LIEN_EN%/g, en);
      if (paire) {
        const liens = [
          `<link rel="alternate" hreflang="fr" href="${SITE}${fr}" />`,
          `<link rel="alternate" hreflang="en" href="${SITE}${en}" />`,
          `<link rel="alternate" hreflang="x-default" href="${SITE}${fr}" />`,
        ];
        sortie = sortie.replace("</head>", `    ${liens.join("\n    ")}\n  </head>`);
      }
      return sortie;
    },
  },
});

/** Nom de l'image de partage d'une page, d'après son adresse canonique (/tarifs/ → tarifs). */
export const imagePartage = (chemin: string) =>
  chemin.replace(/^\/|\/$/g, "").replace(/\//g, "-").replace(/^en$/, "en-accueil") || "accueil";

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
      const anglais = /<html lang="en"/.test(html);
      const desc = html.match(/<meta name="description" content="([^"]+)"/)?.[1] ?? "";
      const image = `${SITE}/og/${imagePartage(new URL(canon).pathname)}.png`;
      const balises = [
        `<meta property="og:type" content="website" />`,
        `<meta property="og:site_name" content="${anglais ? "Sillage by KAYZEN" : "Sillage par KAYZEN"}" />`,
        `<meta property="og:locale" content="${anglais ? "en_GB" : "fr_FR"}" />`,
        `<meta property="og:locale:alternate" content="${anglais ? "fr_FR" : "en_GB"}" />`,
        `<meta property="og:title" content="${titre}" />`,
        `<meta property="og:description" content="${desc}" />`,
        `<meta property="og:url" content="${canon}" />`,
        `<meta property="og:image" content="${image}" />`,
        `<meta property="og:image:width" content="1200" />`,
        `<meta property="og:image:height" content="630" />`,
        `<meta property="og:image:alt" content="${anglais ? "Sillage by KAYZEN" : "Sillage par KAYZEN"} : ${titre}" />`,
        `<meta name="twitter:card" content="summary_large_image" />`,
        `<meta name="twitter:site" content="@KayzenLyon" />`,
      ];
      return html.replace("</head>", `    ${balises.join("\n    ")}\n  </head>`);
    },
  },
});

/** Marque blanche de l'installation /visites : onglet et icônes de KAYZEN, servies à la racine
 *  de kayzen-lyon.com, jamais celles de Sillage. Passe après Vite (chemins déjà préfixés). */
const marqueVisites = (): Plugin => ({
  name: "sillage-marque-visites",
  transformIndexHtml: {
    order: "post",
    handler: (html) =>
      html
        .replace(/\s*<link rel="(?:icon|apple-touch-icon|manifest)"[^>]*>/g, "")
        .replace(/\s*<meta name="(?:application-name|apple-mobile-web-app-title)"[^>]*>/g, "")
        .replace(/<title>[^<]*<\/title>/, "<title>Statistiques · KAYZEN</title>")
        .replace(
          "</head>",
          `    <link rel="icon" href="/favicon.ico" sizes="32x32" />\n    <link rel="icon" type="image/png" sizes="192x192" href="/favicon-192x192.png" />\n    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />\n    <meta name="application-name" content="KAYZEN" />\n  </head>`,
        ),
  },
});

// Mode « visites » : installation sous www.kayzen-lyon.com/visites (wrangler.kayzen-visites.jsonc).
// Seul le tableau de bord est construit, avec ses fichiers sous /visites/.
export default defineConfig(({ mode }) => {
  const prefixe = mode === "visites" ? "/visites" : "";
  return {
    root: RACINE,
    base: prefixe ? `${prefixe}/` : "/",
    define: { "import.meta.env.VITE_PREFIXE": JSON.stringify(prefixe) },
    plugins: [morceaux(), langues(), partage(), mots(), faq(), ...(prefixe ? [marqueVisites()] : []), react({ babel: { plugins: ["@lingui/babel-plugin-lingui-macro"] } }), lingui()],
    server: { fs: { allow: [".."] } },
    build: prefixe
      ? { outDir: "../dist-visites", emptyOutDir: true, rollupOptions: { input: { app: join(RACINE, "app", "index.html") } } }
      : { outDir: "../dist", emptyOutDir: true, rollupOptions: { input: pages() } },
  };
});
