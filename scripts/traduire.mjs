// Remplit le catalogue anglais (dashboard/src/locales/en.po) à partir de en.json,
// après « lingui extract ». Échoue si un texte n'a pas de traduction.
import { readFileSync, writeFileSync } from "node:fs";

const po = "dashboard/src/locales/en.po";
const traductions = JSON.parse(readFileSync("dashboard/src/locales/en.json", "utf8"));
const echapper = (s) => s.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
const lire = (s) => JSON.parse(`"${s}"`);
const manquants = [];
const sortie = readFileSync(po, "utf8").replace(/^msgid "(.+)"\nmsgstr ".*"$/gm, (_, id) => {
  const fr = lire(id);
  const en = traductions[fr];
  if (en === undefined) manquants.push(fr);
  return `msgid "${id}"\nmsgstr "${echapper(en ?? "")}"`;
});
writeFileSync(po, sortie);
if (manquants.length) {
  console.error(`Traductions manquantes dans en.json :\n${manquants.map((m) => `  ${m}`).join("\n")}`);
  process.exit(1);
}
console.log("Catalogue anglais complet.");
