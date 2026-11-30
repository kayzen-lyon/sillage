-- v2.7 : journal d'audit des actions sensibles (connexions, exports, suppressions, réglages).
--   npx wrangler d1 execute sillage --remote -c wrangler.kayzen.jsonc --file worker/migrations/0012-v2.7.sql
CREATE TABLE IF NOT EXISTS audit (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL DEFAULT (datetime('now')),
  action TEXT NOT NULL,
  detail TEXT NOT NULL
);
