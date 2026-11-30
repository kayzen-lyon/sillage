-- v2.6 : qualité du site (disponibilité, pages analysées) et vitesse par appareil et pays.
--   npx wrangler d1 execute sillage --remote -c wrangler.kayzen.jsonc --file worker/migrations/0011-v2.6.sql
ALTER TABLE performances ADD COLUMN appareil TEXT;
ALTER TABLE performances ADD COLUMN pays TEXT;

-- Vérification de la page d'accueil toutes les 15 minutes ; gardée 90 jours.
CREATE TABLE IF NOT EXISTS disponibilite (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL DEFAULT (datetime('now')),
  site TEXT NOT NULL,
  statut INTEGER NOT NULL,   -- code HTTP, 0 si injoignable
  duree INTEGER              -- millisecondes
);
CREATE INDEX IF NOT EXISTS disponibilite_site_date ON disponibilite (site, date);

-- Dernière analyse de chaque page (une ligne par page, remplacée chaque jour).
CREATE TABLE IF NOT EXISTS qualite_pages (
  site TEXT NOT NULL,
  page TEXT NOT NULL,
  date TEXT NOT NULL DEFAULT (datetime('now')),
  statut INTEGER NOT NULL,
  octets INTEGER,            -- poids du HTML seul
  duree INTEGER,             -- temps de réponse du HTML, millisecondes
  scripts INTEGER,
  styles INTEGER,
  images INTEGER,
  sans_alt INTEGER,          -- images sans attribut alt
  titre TEXT,
  description TEXT,
  canonical TEXT,
  h1 INTEGER,
  langue TEXT,
  PRIMARY KEY (site, page)
);
