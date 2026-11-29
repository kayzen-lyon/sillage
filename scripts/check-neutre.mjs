// Garde-fou : le dépôt ne doit contenir ni clé, ni fichier .env.
// Depuis la 2.0, KAYZEN est l'éditeur et le concédant de la licence : son nom est admis.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const IGNORES = new Set(["node_modules", "dist", ".git", ".wrangler", "test-results", "playwright-report", "check-neutre.mjs"]);
const INTERDITS = [/sk-[A-Za-z0-9]{20,}/, /AKIA[0-9A-Z]{16}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/];
const fautes = [];

const parcourir = (dossier) => {
  for (const nom of readdirSync(dossier)) {
    if (IGNORES.has(nom)) continue;
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) parcourir(chemin);
    else if (/^\.env/.test(nom) && nom !== ".env.example") fautes.push(`${chemin} : fichier d'environnement`);
    else {
      const contenu = readFileSync(chemin, "utf8");
      for (const motif of INTERDITS) if (motif.test(contenu)) fautes.push(`${chemin} : ${motif}`);
    }
  }
};
parcourir(".");
if (fautes.length) {
  console.error(fautes.join("\n"));
  process.exit(1);
}
console.log("Aucune clé, aucun fichier .env.");
