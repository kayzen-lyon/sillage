// Achats FICTIFS du site de démonstration sur les 70 derniers jours (avant la v2.5, la démo
// n'en produisait pas). Même générateur déterministe que la démo (shared/demo.ts) : rejouer
// ce script ne crée pas de doublon, chaque achat n'est inséré que s'il n'existe pas déjà.
// node scripts/demo-achats.mjs > .wrangler/demo-achats.sql
import { jourDemo } from "../shared/demo.ts";

const SITE = "demo.sillage.kayzen-lyon.com";
// Types à reprendre et nombre de jours : node scripts/demo-achats.mjs recherche,introuvable 30
// (achat et 70 jours par défaut ; garder peu de jours pour les types nombreux comme clic).
const TYPES = (process.argv[2] ?? "achat").split(",");
const JOURS = Number(process.argv[3] ?? 70);
const q = (v) => (v === null || v === undefined ? "NULL" : typeof v === "number" ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const maintenant = new Date().toISOString().slice(0, 19).replace("T", " ");
const auj = Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
for (let j = JOURS - 1; j >= 0; j--) {
  const jour = new Date(auj - j * 86400_000).toISOString().slice(0, 10);
  for (const e of jourDemo(jour).evenements) {
    if (!TYPES.includes(e.type) || e.date > maintenant) continue;
    const v = [e.date, SITE, e.visiteur, e.page, e.type, e.cible].map(q);
    console.log(
      `INSERT INTO evenements (date, site, visiteur, page, type, cible, montant) SELECT ${v.join(", ")}, ${q(e.montant)} WHERE NOT EXISTS (SELECT 1 FROM evenements WHERE site = ${v[1]} AND date = ${v[0]} AND visiteur = ${v[2]} AND type = ${q(e.type)});`,
    );
  }
}
