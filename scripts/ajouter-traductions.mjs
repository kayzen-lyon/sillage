// Ajoute au catalogue anglais les traductions d'un fichier JSON { "texte français": "English" }.
// node scripts/ajouter-traductions.mjs chemin/vers/traductions.json
import fs from "node:fs";

const source = process.argv[2];
if (!source) throw new Error("Usage : node scripts/ajouter-traductions.mjs traductions.json");
const fichier = "dashboard/src/locales/en.json";
const brut = fs.readFileSync(fichier, "utf8");
const catalogue = { ...JSON.parse(brut), ...JSON.parse(fs.readFileSync(source, "utf8")) };
fs.writeFileSync(fichier, JSON.stringify(catalogue, null, 2) + (brut.endsWith("\n") ? "\n" : ""));
console.log(`${Object.keys(catalogue).length} entrées dans ${fichier}.`);
