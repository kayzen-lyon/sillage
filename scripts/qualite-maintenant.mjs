// Première analyse de qualité sans attendre la tâche de nuit : mêmes fonctions que le
// Worker (worker/qualite.ts), exécutées ici, résultat écrit en SQL pour wrangler d1.
// node scripts/qualite-maintenant.mjs site=hôte [site=hôte…] > .wrangler/qualite.sql
import { analyser, domaineEnregistrable, lireEcheance, pagesDuPlan } from "../worker/qualite.ts";

const q = (v) => (v === null || v === undefined ? "NULL" : typeof v === "number" ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
const demander = async (url) => {
  const debut = Date.now();
  try {
    const r = await fetch(url, { headers: { "user-agent": "Sillage-qualite (+https://sillage.kayzen-lyon.com)" }, redirect: "follow", signal: AbortSignal.timeout(8000) });
    return { statut: r.status, duree: Date.now() - debut, texte: await r.text() };
  } catch {
    return { statut: 0, duree: Date.now() - debut, texte: "" };
  }
};
for (const arg of process.argv.slice(2)) {
  const [site, hote] = arg.split("=");
  const accueil = await demander(`https://${hote}/`);
  console.log(`INSERT INTO disponibilite (site, statut, duree) VALUES (${q(site)}, ${accueil.statut}, ${accueil.duree});`);
  const plan = await demander(`https://${hote}/sitemap.xml`);
  for (const page of pagesDuPlan(plan.statut === 200 ? plan.texte : "", hote)) {
    const r = page === "/" ? accueil : await demander(`https://${hote}${page}`);
    const a = analyser(r.texte, r.statut, r.duree);
    const champs = ["statut", "octets", "duree", "scripts", "styles", "images", "sans_alt", "titre", "description", "canonical", "h1", "langue"];
    console.log(
      `INSERT INTO qualite_pages (site, page, ${champs.join(", ")}) VALUES (${q(site)}, ${q(page)}, ${champs.map((c) => q(a[c])).join(", ")}) ON CONFLICT (site, page) DO UPDATE SET ${champs.map((c) => `${c} = excluded.${c}`).join(", ")}, date = datetime('now');`,
    );
  }
  const echeance = await lireEcheance(domaineEnregistrable(hote));
  if (echeance) console.log(`INSERT INTO etat (cle, valeur) VALUES (${q(`domaine:${site}`)}, ${q(echeance)}) ON CONFLICT (cle) DO UPDATE SET valeur = excluded.valeur;`);
}
