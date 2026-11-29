-- Passage de la v0.1 à la v0.2 (base déjà créée avec le schéma v0.1).
--   npx wrangler d1 execute sillage --remote --file worker/migrations/0002-v0.2.sql
ALTER TABLE visites ADD COLUMN defilement INTEGER;
CREATE TABLE IF NOT EXISTS evenements (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL DEFAULT (datetime('now')),
  site TEXT NOT NULL,
  visiteur TEXT,
  page TEXT NOT NULL,
  type TEXT NOT NULL,
  cible TEXT
);
CREATE INDEX IF NOT EXISTS evenements_site_date ON evenements (site, date);
CREATE TABLE IF NOT EXISTS robots_ia (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL DEFAULT (datetime('now')),
  site TEXT NOT NULL,
  robot TEXT NOT NULL,
  editeur TEXT NOT NULL,
  page TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS robots_ia_site_date ON robots_ia (site, date);
