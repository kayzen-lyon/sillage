// Visites FICTIVES pour la base locale des tests de bout en bout : les mêmes que la
// démonstration en ligne (shared/demo.ts), sur les 70 derniers jours (la comparaison avec la période précédente a de quoi lire).
// node test/e2e/graine.mjs > .wrangler/graine.sql
import { jourDemo } from "../../shared/demo.ts";

const SITE = "demo.sillage.kayzen-lyon.com";
const q = (v) => (v === null || v === undefined ? "NULL" : typeof v === "number" ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const maintenant = new Date().toISOString().slice(0, 19).replace("T", " ");
const lignes = [];
const auj = Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
for (let j = 69; j >= 0; j--) {
  const jour = new Date(auj - j * 86400_000).toISOString().slice(0, 10);
  const { visites, evenements, robots, performances } = jourDemo(jour);
  const passe = (x) => x.date <= maintenant && x.date.startsWith(jour);
  for (const v of visites.filter(passe))
    lignes.push(
      `INSERT INTO visites (date, site, ville, region, pays, page, provenance, campagne, visiteur, appareil, navigateur, systeme, robot, duree, defilement) VALUES (${[v.date, SITE, v.ville, v.region, v.pays, v.page, v.provenance, v.campagne, v.visiteur, v.appareil, v.navigateur, v.systeme, 0, v.duree, v.defilement].map(q).join(", ")});`,
    );
  for (const e of evenements.filter(passe)) lignes.push(`INSERT INTO evenements (date, site, visiteur, page, type, cible, montant) VALUES (${[e.date, SITE, e.visiteur, e.page, e.type, e.cible].map(q).join(", ")}, ${e.montant ?? "NULL"});`);
  for (const r of robots.filter(passe)) lignes.push(`INSERT INTO robots_ia (date, site, robot, editeur, page) VALUES (${[r.date, SITE, r.robot, r.editeur, r.page].map(q).join(", ")});`);
  for (const p of performances.filter(passe)) lignes.push(`INSERT INTO performances (date, site, page, lcp, inp, cls, appareil, pays) VALUES (${[p.date, SITE, p.page, p.lcp, p.inp, p.cls, p.appareil, p.pays].map(q).join(", ")});`);
}
// Un site « réel » : une session connectée ne voit jamais le site de démonstration, il lui
// faut donc des visites à elle (journal, entreprises, export). Trois jours suffisent.
const REEL = "sillage.kayzen-lyon.com";
for (let j = 2; j >= 0; j--) {
  const jour = new Date(auj - j * 86400_000).toISOString().slice(0, 10);
  for (const v of jourDemo(jour).visites.filter((x) => x.date <= maintenant && x.date.startsWith(jour)).slice(0, 40))
    lignes.push(
      `INSERT INTO visites (date, site, ville, region, pays, page, provenance, campagne, visiteur, appareil, navigateur, systeme, robot, duree, defilement) VALUES (${[v.date, REEL, v.ville, v.region, v.pays, v.page, v.provenance, v.campagne, `r${v.visiteur}`, v.appareil, v.navigateur, v.systeme, 0, v.duree, v.defilement].map(q).join(", ")});`,
    );
}
lignes.push(`INSERT INTO etat (cle, valeur) VALUES ('demo:${SITE}', '${maintenant}') ON CONFLICT (cle) DO UPDATE SET valeur = excluded.valeur;`);
console.log(lignes.join("\n"));
