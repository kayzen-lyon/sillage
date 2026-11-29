-- Passage de la v0.2 à la v0.3 (reconnaissance des entreprises).
--   npx wrangler d1 execute sillage --remote --file worker/migrations/0003-v0.3.sql
ALTER TABLE visites ADD COLUMN org TEXT;
CREATE INDEX IF NOT EXISTS visites_org ON visites (org);
CREATE TABLE IF NOT EXISTS organisations (
  cle TEXT PRIMARY KEY,
  date TEXT NOT NULL DEFAULT (datetime('now')),
  statut TEXT NOT NULL,
  nom TEXT,
  siren TEXT,
  naf TEXT,
  effectif TEXT,
  categorie TEXT,
  commune TEXT,
  region TEXT,
  source TEXT,
  confiance TEXT
);
CREATE TABLE IF NOT EXISTS quota_api (seconde TEXT PRIMARY KEY, n INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS alertes_envoyees (
  org TEXT NOT NULL,
  regle TEXT NOT NULL,
  jour TEXT NOT NULL,
  PRIMARY KEY (org, regle, jour)
);
