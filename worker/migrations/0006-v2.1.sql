-- v2.1 : formulaire de contact du site de présentation.
--   npx wrangler d1 execute sillage --remote --file worker/migrations/0006-v2.1.sql

-- Messages du formulaire de contact (instance officielle, CONTACT=1). Gardés 3 ans.
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL DEFAULT (datetime('now')),
  nom TEXT NOT NULL,
  email TEXT NOT NULL,
  entreprise TEXT,
  objet TEXT NOT NULL,
  message TEXT NOT NULL,
  langue TEXT NOT NULL,
  lu INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS messages_date ON messages (date);
