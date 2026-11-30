-- v2.8 : liens de partage en lecture seule, avec date d'expiration et mot de passe facultatif.
--   npx wrangler d1 execute sillage --remote -c wrangler.kayzen.jsonc --file worker/migrations/0013-v2.8.sql
CREATE TABLE IF NOT EXISTS partages (
  id INTEGER PRIMARY KEY,
  cree TEXT NOT NULL DEFAULT (datetime('now')),
  site TEXT NOT NULL,
  nom TEXT NOT NULL,
  jeton TEXT NOT NULL UNIQUE,   -- SHA-256 du jeton du lien, jamais le jeton lui-même
  expiration TEXT,              -- AAAA-MM-JJ HH:MM:SS, ou NULL : sans limite
  sel TEXT,
  mot_de_passe TEXT             -- SHA-256(sel | mot de passe), ou NULL : sans mot de passe
);
