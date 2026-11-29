// Agrégats quotidiens : la tâche planifiée range chaque jour clos (UTC) dans les
// tables agregats et jours, une seule fois. Le tableau de bord lit ces totaux au
// lieu de relire les pages vues brutes ; seul le jour en cours est calculé à la volée.
//
// Une passe s'arrête avant 45 requêtes, pour rester sous la limite de 50 requêtes
// D1 par appel de l'offre gratuite ; la passe suivante reprend où elle s'est arrêtée.

export const DIMENSIONS = ["page", "provenance", "pays", "ville", "appareil", "navigateur", "systeme", "campagne"] as const;
export type Dimension = (typeof DIMENSIONS)[number] | "entree";

/** Expression SQL de chaque dimension sur la table visites. */
export const EXPRESSION: Record<(typeof DIMENSIONS)[number], string> = {
  page: "page",
  provenance: "COALESCE(provenance, '')",
  pays: "COALESCE(pays, '')",
  ville: "COALESCE(ville, '') || '|' || COALESCE(pays, '')",
  appareil: "COALESCE(appareil, '')",
  navigateur: "COALESCE(navigateur, '')",
  systeme: "COALESCE(systeme, '')",
  campagne: "COALESCE(campagne, '')",
};

/** Dimensions comptées sur la première page vue de chaque visite (comme la page d'entrée). */
export const PAR_VISITE = new Set<string>(["provenance", "campagne"]);

const BUDGET = 45;
const PAR_JOUR = 13;

export const jourSuivant = (jour: string) => new Date(Date.parse(`${jour}T00:00:00Z`) + 86400_000).toISOString().slice(0, 10);
export const aujourdhui = (maintenant = Date.now()) => new Date(maintenant).toISOString().slice(0, 10);

/** Dernier jour agrégé du site, ou null si rien n'a encore été agrégé. */
export async function dernierAgrege(db: D1Database, site: string): Promise<string | null> {
  const l = await db.prepare("SELECT valeur FROM etat WHERE cle = ?").bind(`agrege:${site}`).first<{ valeur: string }>();
  return l?.valeur ?? null;
}

/** Range un jour clos d'un site : totaux, puis une requête par dimension. */
export async function agregerJour(db: D1Database, site: string, jour: string): Promise<void> {
  const debut = `${jour} 00:00:00`;
  const fin = `${jourSuivant(jour)} 00:00:00`;
  const filtre = "site = ? AND date >= ? AND date < ? AND robot = 0";
  const requetes: D1PreparedStatement[] = [
    db.prepare("DELETE FROM agregats WHERE site = ? AND jour = ?").bind(site, jour),
    db.prepare("DELETE FROM jours WHERE site = ? AND jour = ?").bind(site, jour),
    db
      .prepare(
        `INSERT INTO jours (site, jour, pv, visiteurs, rebonds, duree, lectures)
         SELECT ?, ?, COALESCE(SUM(n), 0), COUNT(*), COALESCE(SUM(n = 1), 0), COALESCE(SUM(d), 0), COALESCE(SUM(l), 0)
         FROM (SELECT COUNT(*) AS n, SUM(COALESCE(duree, 0)) AS d, COUNT(duree) AS l FROM visites WHERE ${filtre} GROUP BY COALESCE(visiteur, id))`,
      )
      .bind(site, jour, site, debut, fin),
    ...DIMENSIONS.map((dim) =>
      db
        .prepare(
          PAR_VISITE.has(dim)
            ? `INSERT INTO agregats (site, jour, dim, valeur, pv, visiteurs)
               SELECT ?, ?, ?, valeur, COUNT(*), COUNT(*) FROM (
                 SELECT ${EXPRESSION[dim]} AS valeur, ROW_NUMBER() OVER (PARTITION BY COALESCE(visiteur, id) ORDER BY id) AS rang FROM visites WHERE ${filtre}
               ) WHERE rang = 1 GROUP BY valeur`
            : `INSERT INTO agregats (site, jour, dim, valeur, pv, visiteurs)
               SELECT ?, ?, ?, ${EXPRESSION[dim]}, COUNT(*), COUNT(DISTINCT COALESCE(visiteur, id)) FROM visites WHERE ${filtre} GROUP BY 4`,
        )
        .bind(site, jour, dim, site, debut, fin),
    ),
    // Page d'entrée : première page vue de chaque visiteur du jour.
    db
      .prepare(
        `INSERT INTO agregats (site, jour, dim, valeur, pv, visiteurs)
         SELECT ?, ?, 'entree', page, COUNT(*), COUNT(*) FROM (
           SELECT page, ROW_NUMBER() OVER (PARTITION BY COALESCE(visiteur, id) ORDER BY id) AS rang FROM visites WHERE ${filtre}
         ) WHERE rang = 1 GROUP BY page`,
      )
      .bind(site, jour, site, debut, fin),
    db.prepare("INSERT INTO etat (cle, valeur) VALUES (?, ?) ON CONFLICT (cle) DO UPDATE SET valeur = excluded.valeur").bind(`agrege:${site}`, jour),
  ];
  if (typeof (db as { batch?: unknown }).batch === "function") await db.batch(requetes);
  else for (const r of requetes) await r.run();
}

/** Agrège les jours clos en retard, du plus ancien au plus récent. Renvoie les jours traités. */
export async function rattraper(db: D1Database, sites: string[], maintenant = Date.now(), budget = BUDGET): Promise<string[]> {
  const fait: string[] = [];
  let utilisees = 0;
  const hier = new Date(Date.parse(`${aujourdhui(maintenant)}T00:00:00Z`) - 86400_000).toISOString().slice(0, 10);
  for (const site of sites) {
    if (utilisees + 2 + PAR_JOUR > budget) break;
    let dernier = await dernierAgrege(db, site);
    utilisees += 2;
    if (!dernier) {
      const premier = await db.prepare("SELECT date FROM visites WHERE site = ? ORDER BY date LIMIT 1").bind(site).first<{ date: string }>();
      if (!premier) continue;
      dernier = new Date(Date.parse(`${premier.date.slice(0, 10)}T00:00:00Z`) - 86400_000).toISOString().slice(0, 10);
    }
    while (dernier < hier && utilisees + PAR_JOUR <= budget) {
      utilisees += PAR_JOUR;
      dernier = jourSuivant(dernier);
      await agregerJour(db, site, dernier);
      fait.push(`${site} ${dernier}`);
    }
  }
  return fait;
}
