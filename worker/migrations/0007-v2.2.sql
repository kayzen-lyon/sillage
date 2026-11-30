-- v2.2 : interface générative.
--   npx wrangler d1 execute sillage --remote --file worker/migrations/0007-v2.2.sql

-- Interface générative : chaque question ou résumé (sans donnée de visiteur), pour le
-- plafond quotidien d'appels au modèle et le journal de l'éditeur. Gardé 90 jours.
CREATE TABLE IF NOT EXISTS ia_journal (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL DEFAULT (datetime('now')),
  acces TEXT NOT NULL,
  genre TEXT NOT NULL,      -- vue ou resume
  question TEXT NOT NULL,
  source TEXT NOT NULL      -- ia (appel au modèle) ou repli
);
CREATE INDEX IF NOT EXISTS ia_journal_date ON ia_journal (date);
