// Alimente le site de démonstration (DEMO_SITE) en visites fictives, à chaque passage
// de la tâche planifiée : seules les visites « déjà passées » depuis le dernier
// passage sont écrites, une requête par table et par jour (json_each), pour rester
// sous la limite de requêtes D1 par appel.
import { jourDemo } from "../shared/demo";

const CLE = (site: string) => `demo:${site}`;
const JOUR_MS = 86400_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 19).replace("T", " ");

/** Écrit les visites fictives comprises entre le dernier passage et maintenant.
 *  Rattrape au plus `maxJours` jours par appel ; renvoie le nombre de requêtes faites. */
export async function alimenterDemo(db: D1Database, site: string, maintenant = Date.now(), maxJours = 2): Promise<number> {
  const ligne = await db.prepare("SELECT valeur FROM etat WHERE cle = ?").bind(CLE(site)).first<{ valeur: string }>();
  let requetes = 1;
  const depuis = ligne ? Date.parse(`${ligne.valeur.replace(" ", "T")}Z`) : maintenant - 30 * JOUR_MS;
  const borneBasse = Math.max(depuis, maintenant - 30 * JOUR_MS);
  let jour = Date.parse(`${new Date(borneBasse).toISOString().slice(0, 10)}T00:00:00Z`);
  let jusqua = borneBasse;
  for (let n = 0; n < maxJours && jour <= maintenant; n++, jour += JOUR_MS) {
    const fin = Math.min(jour + JOUR_MS, maintenant);
    const [de, a] = [iso(borneBasse), iso(fin)];
    // La veille est relue aussi : une visite commencée avant minuit peut déborder sur ce jour.
    const contenu = [jourDemo(new Date(jour - JOUR_MS).toISOString().slice(0, 10)), jourDemo(new Date(jour).toISOString().slice(0, 10))];
    const garder = <T extends { date: string }>(l: T[]) => l.filter((x) => x.date > de && x.date <= a && x.date >= iso(jour) && x.date < iso(jour + JOUR_MS));
    const visites = garder(contenu.flatMap((c) => c.visites));
    const evenements = garder(contenu.flatMap((c) => c.evenements));
    const robots = garder(contenu.flatMap((c) => c.robots));
    const performances = garder(contenu.flatMap((c) => c.performances));
    const lots: D1PreparedStatement[] = [];
    const j = (champ: string) => `json_extract(value, '$.${champ}')`;
    if (visites.length)
      lots.push(
        db
          .prepare(
            `INSERT INTO visites (date, site, ville, region, pays, page, provenance, campagne, visiteur, appareil, navigateur, systeme, robot, duree, defilement)
             SELECT ${j("date")}, ?1, ${j("ville")}, ${j("region")}, ${j("pays")}, ${j("page")}, ${j("provenance")}, ${j("campagne")}, ${j("visiteur")},
                    ${j("appareil")}, ${j("navigateur")}, ${j("systeme")}, 0, ${j("duree")}, ${j("defilement")} FROM json_each(?2)`,
          )
          .bind(site, JSON.stringify(visites)),
      );
    if (evenements.length)
      lots.push(
        db
          .prepare(`INSERT INTO evenements (date, site, visiteur, page, type, cible, montant) SELECT ${j("date")}, ?1, ${j("visiteur")}, ${j("page")}, ${j("type")}, ${j("cible")}, ${j("montant")} FROM json_each(?2)`)
          .bind(site, JSON.stringify(evenements)),
      );
    if (robots.length)
      lots.push(
        db.prepare(`INSERT INTO robots_ia (date, site, robot, editeur, page) SELECT ${j("date")}, ?1, ${j("robot")}, ${j("editeur")}, ${j("page")} FROM json_each(?2)`).bind(site, JSON.stringify(robots)),
      );
    if (performances.length)
      lots.push(
        db
          .prepare(`INSERT INTO performances (date, site, page, lcp, inp, cls, appareil, pays) SELECT ${j("date")}, ?1, ${j("page")}, ${j("lcp")}, ${j("inp")}, ${j("cls")}, ${j("appareil")}, ${j("pays")} FROM json_each(?2)`)
          .bind(site, JSON.stringify(performances)),
      );
    jusqua = fin;
    lots.push(db.prepare("INSERT INTO etat (cle, valeur) VALUES (?1, ?2) ON CONFLICT (cle) DO UPDATE SET valeur = excluded.valeur").bind(CLE(site), iso(jusqua)));
    await db.batch(lots);
    requetes += 1;
  }
  return requetes;
}
