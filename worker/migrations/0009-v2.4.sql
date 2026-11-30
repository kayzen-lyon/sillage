-- v2.4 : annotations de la courbe.
--   npx wrangler d1 execute sillage --remote --file worker/migrations/0009-v2.4.sql

-- Notes datées affichées sur la courbe (« mise en ligne du nouveau site »).
CREATE TABLE IF NOT EXISTS annotations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  site TEXT NOT NULL,
  jour TEXT NOT NULL,
  texte TEXT NOT NULL,
  date TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS annotations_site_jour ON annotations (site, jour);
