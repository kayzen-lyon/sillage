// Images de partage (Open Graph, X) : une par page du site, 1200 × 630, dans
// web/public/og/. Reprend le titre principal (h1) de chaque page, le logo et
// les polices du site. Usage : node scripts/og.mjs (Playwright requis).
import { readFileSync, readdirSync, statSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const RACINE = "web";
// Ressources intégrées en data: : une page chargée par setContent ne lit pas file://.
const TYPES = { woff2: "font/woff2", png: "image/png" };
const fichier = (p) => `data:${TYPES[p.split(".").pop()]};base64,${readFileSync(p).toString("base64")}`;

function pages(dossier = RACINE) {
  const liste = [];
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    if (["public", "partials", "app"].includes(nom)) continue;
    if (statSync(chemin).isDirectory()) liste.push(...pages(chemin));
    else if (nom === "index.html") liste.push(chemin);
  }
  return liste;
}

const gabarit = (titre, en = false) => `<!doctype html><html lang="${en ? "en" : "fr"}"><head><meta charset="utf-8"><style>
@font-face { font-family: Outfit; src: url("${fichier("web/public/fonts/outfit-latin-wght-normal.woff2")}") format("woff2"); font-weight: 100 900; }
@font-face { font-family: Jakarta; src: url("${fichier("web/public/fonts/plus-jakarta-sans-latin-wght-normal.woff2")}") format("woff2"); font-weight: 200 800; }
* { margin: 0; box-sizing: border-box; }
body { width: 1200px; height: 630px; background: #fff; font-family: Jakarta; color: #1f3b61; position: relative; overflow: hidden; }
.panneau { position: absolute; inset: 0 0 0 auto; width: 380px; background: #132c48; clip-path: polygon(22% 0, 100% 0, 100% 100%, 0 100%); }
.panneau img { position: absolute; right: 56px; top: 50%; transform: translateY(-50%); width: 230px; }
.texte { position: absolute; left: 72px; top: 64px; bottom: 64px; width: 700px; display: flex; flex-direction: column; }
.marque { display: flex; align-items: center; gap: 14px; }
.marque img { height: 58px; }
.marque b { font-family: Outfit; font-weight: 700; font-size: 30px; text-transform: uppercase; letter-spacing: -0.01em; }
.marque span { display: block; font-size: 16px; color: #55606e; font-weight: 500; margin-top: 2px; }
h1 { margin-top: auto; font-family: Outfit; font-weight: 700; font-size: 60px; line-height: 1.04; letter-spacing: -0.025em; text-wrap: balance; }
h1 em { font-style: normal; color: #b7481f; }
.pied { margin-top: auto; display: flex; align-items: center; gap: 18px; font-size: 20px; color: #55606e; font-weight: 500; }
.pied b { color: #b7481f; font-weight: 700; }
.pied i { width: 6px; height: 6px; border-radius: 50%; background: #c9d2dd; }
</style></head><body>
<div class="panneau"><img src="${fichier("design/logo/sillage-symbole-sombre.png")}" alt=""></div>
<div class="texte">
  <div class="marque"><img src="${fichier("design/logo/sillage-symbole.png")}" alt=""><div><b>Sillage</b><span>${en ? "by KAYZEN" : "par KAYZEN"}</span></div></div>
  <h1>${titre}</h1>
  <div class="pied"><b>sillage.kayzen-lyon.com</b><i></i>${en ? "No cookies" : "Sans cookie"}<i></i>${en ? "Free on Cloudflare" : "Gratuit sur Cloudflare"}</div>
</div></body></html>`;

mkdirSync("web/public/og", { recursive: true });
const navigateur = await chromium.launch();
const page = await navigateur.newPage({ viewport: { width: 1200, height: 630 } });
for (const chemin of pages()) {
  const html = readFileSync(chemin, "utf8");
  const canon = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
  const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1];
  if (!canon || !h1) continue;
  // Le titre peut porter un trait décoratif (svg) et des spans imbriqués : le passage
  // en couleur (text-primary) devient <em>, les autres balises sont retirées.
  const pile = [];
  const titre = h1
    .replace(/<svg[\s\S]*?<\/svg>/g, "")
    .replace(/<span[^>]*>|<\/span>/g, (b) => {
      if (b.startsWith("</")) return pile.pop() ? "</em>" : "";
      const couleur = b.includes("text-primary");
      pile.push(couleur);
      return couleur ? "<em>" : "";
    })
    .trim();
  // Même nom que vite.config.ts (imagePartage) : /en/features/ → en-features.
  const nom = new URL(canon).pathname.replace(/^\/|\/$/g, "").replace(/\//g, "-").replace(/^en$/, "en-accueil") || "accueil";
  await page.setContent(gabarit(titre, /<html lang="en"/.test(html)), { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `web/public/og/${nom}.png` });
  console.log(`og/${nom}.png`);
}
await navigateur.close();
