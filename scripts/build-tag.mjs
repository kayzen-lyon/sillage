// Minifie la balise tag/s.js vers dist/s.js (servie par le Worker).
import { build } from "esbuild";

for (const nom of ["s", "v", "c"]) await build({
  entryPoints: [`tag/${nom}.js`],
  outfile: `dist/${nom}.js`,
  minify: true,
  target: "es2017",
  legalComments: "none",
  logLevel: "info",
});
