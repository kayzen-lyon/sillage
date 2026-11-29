// Minifie la balise tag/s.js vers dist/s.js (servie par le Worker).
import { build } from "esbuild";

await build({
  entryPoints: ["tag/s.js"],
  outfile: "dist/s.js",
  minify: true,
  target: "es2017",
  legalComments: "none",
  logLevel: "info",
});
