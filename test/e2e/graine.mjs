// Visites FICTIVES pour la base locale des tests de bout en bout (jamais la base en ligne).
// node test/e2e/graine.mjs > .wrangler/graine.sql
let graine = 7;
const hasard = () => ((graine = (graine * 16807) % 2147483647) - 1) / 2147483646;
const choisir = (liste) => {
  const total = liste.reduce((s, [, p]) => s + p, 0);
  let x = hasard() * total;
  for (const [v, p] of liste) if ((x -= p) <= 0) return v;
  return liste[0][0];
};
const q = (v) => (v === null ? "NULL" : `'${String(v).replace(/'/g, "''")}'`);

const SITE = "sillage.kayzen-lyon.com";
const PAGES = [["/", 40], ["/fonctionnalites/", 14], ["/installation/", 12], ["/tarifs/", 9], ["/confidentialite/", 6], ["/licence/", 3], ["/app/", 10], ["/accessibilite/", 2]];
const PROVENANCES = [[null, 38], ["www.google.com", 26], ["www.bing.com", 5], ["duckduckgo.com", 4], ["github.com", 9], ["www.linkedin.com", 6], ["news.ycombinator.com", 3], ["www.kayzen-lyon.com", 7], ["chatgpt.com", 2]];
const LIEUX = [[["Lyon", "Auvergne-Rhône-Alpes", "FR"], 22], [["Paris", "Île-de-France", "FR"], 25], [["Marseille", "Provence-Alpes-Côte d'Azur", "FR"], 6], [["Bruxelles", "Bruxelles", "BE"], 6], [["Genève", "Genève", "CH"], 4], [["Montréal", "Québec", "CA"], 5], [["Berlin", "Berlin", "DE"], 5], [["London", "England", "GB"], 6], [["New York", "New York", "US"], 7], [["Madrid", "Madrid", "ES"], 3], [["Tokyo", "Tokyo", "JP"], 2]];
const APPAREILS = [[["ordinateur", "Chrome", "Windows"], 34], [["ordinateur", "Firefox", "Windows"], 7], [["ordinateur", "Safari", "macOS"], 14], [["ordinateur", "Edge", "Windows"], 8], [["mobile", "Safari", "iOS"], 18], [["mobile", "Chrome", "Android"], 15], [["tablette", "Safari", "iPadOS"], 4]];
const CAMPAGNES = [[null, 90], ["newsletter / email / lancement-2-0", 6], ["linkedin / social / sillage", 4]];

const lignes = [];
const auj = new Date();
for (let j = 34; j >= 0; j--) {
  const jour = new Date(Date.UTC(auj.getUTCFullYear(), auj.getUTCMonth(), auj.getUTCDate() - j));
  const semaine = [0, 6].includes(jour.getUTCDay()) ? 0.6 : 1;
  const visiteurs = Math.round((45 + (34 - j) * 1.6 + hasard() * 25) * semaine);
  for (let v = 0; v < visiteurs; v++) {
    const id = `${jour.toISOString().slice(0, 10)}-${v}`.split("").reduce((h, c) => ((h * 31 + c.charCodeAt(0)) >>> 0), 7).toString(16).padStart(16, "0").slice(0, 16);
    const [ville, region, pays] = choisir(LIEUX);
    const [appareil, navigateur, systeme] = choisir(APPAREILS);
    const provenance = choisir(PROVENANCES);
    const campagne = choisir(CAMPAGNES);
    const nb = hasard() < 0.42 ? 1 : 1 + Math.floor(hasard() * 4);
    const debut = 7 * 3600 + Math.floor(hasard() * 15 * 3600);
    for (let p = 0; p < nb; p++) {
      const t = new Date(jour.getTime() + (debut + p * 70) * 1000);
      if (t > auj) continue;
      const date = t.toISOString().slice(0, 19).replace("T", " ");
      const page = p === 0 && hasard() < 0.55 ? "/" : choisir(PAGES);
      const duree = hasard() < 0.8 ? Math.round(8 + hasard() * 160) : null;
      lignes.push(
        `INSERT INTO visites (date, site, ville, region, pays, reseau, page, provenance, campagne, visiteur, appareil, navigateur, systeme, robot, duree, defilement) VALUES (${[date, SITE, ville, region, pays, "Orange", page, p === 0 ? provenance : null, p === 0 ? campagne : null, id, appareil, navigateur, systeme].map(q).join(", ")}, 0, ${duree ?? "NULL"}, ${Math.round(20 + hasard() * 80)});`,
      );
    }
    if (hasard() < 0.06) lignes.push(`INSERT INTO evenements (date, site, visiteur, page, type, cible) VALUES (${q(jour.toISOString().slice(0, 10) + " 12:00:00")}, ${q(SITE)}, ${q(id)}, '/installation/', 'sortant', 'github.com');`);
    if (hasard() < 0.03) lignes.push(`INSERT INTO evenements (date, site, visiteur, page, type, cible) VALUES (${q(jour.toISOString().slice(0, 10) + " 12:00:00")}, ${q(SITE)}, ${q(id)}, '/tarifs/', 'email', 'contact');`);
  }
  for (const [robot, editeur, n] of [["GPTBot", "OpenAI", 3], ["ClaudeBot", "Anthropic", 2], ["PerplexityBot", "Perplexity", 1]]) {
    for (let k = 0; k < n; k++) lignes.push(`INSERT INTO robots_ia (date, site, robot, editeur, page) VALUES (${q(jour.toISOString().slice(0, 10) + " 03:00:00")}, ${q(SITE)}, ${q(robot)}, ${q(editeur)}, ${q(choisir(PAGES))});`);
  }
  for (let k = 0; k < 12; k++) {
    lignes.push(`INSERT INTO performances (date, site, page, lcp, inp, cls) VALUES (${q(jour.toISOString().slice(0, 10) + " 10:00:00")}, ${q(SITE)}, ${q(choisir(PAGES))}, ${Math.round(900 + hasard() * 2200)}, ${Math.round(40 + hasard() * 220)}, ${(hasard() * 0.15).toFixed(3)});`);
  }
}
console.log(lignes.join("\n"));
