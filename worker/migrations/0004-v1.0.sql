-- Passage de la v0.3 à la v1.0 (module de performances).
--   npx wrangler d1 execute sillage --remote --file worker/migrations/0004-v1.0.sql
-- Performances mesurées par le module facultatif v.js (Web Vitals), une ligne par page vue.
CREATE TABLE IF NOT EXISTS performances (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL DEFAULT (datetime('now')),
  site TEXT NOT NULL,
  page TEXT NOT NULL,
  lcp INTEGER,               -- millisecondes
  inp INTEGER,               -- millisecondes
  cls REAL
);
CREATE INDEX IF NOT EXISTS performances_site_date ON performances (site, date);
