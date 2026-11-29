// Garde-fou : le dépôt ne doit contenir ni nom de client, ni clé, ni fichier .env.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const IGNORES = new Set(["node_modules", "dist", ".git", ".wrangler", "check-neutre.mjs"]);
const INTERDITS = [/kayzen/i, /sk-[A-Za-z0-9]{20,}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/];
const fautes = [];

const parcourir = (dossier) => {
  for (const nom of readdirSync(dossier)) {
    if (IGNORES.has(nom)) continue;
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) parcourir(chemin);
    else if (/^\.env/.test(nom) && nom !== ".env.example") fautes.push(`${chemin} : fichier d'environnement`);
    else {
      // Seule mention admise : l'adresse du dépôt lui-même.
      const contenu = readFileSync(chemin, "utf8").replaceAll("github.com/kayzen-lyon/sillage", "");
      for (const motif of INTERDITS) if (motif.test(contenu)) fautes.push(`${chemin} : ${motif}`);
    }
  }
};
parcourir(".");
if (fautes.length) {
  console.error(fautes.join("\n"));
  process.exit(1);
}
console.log("Aucun nom de client, aucune clé, aucun fichier .env.");
