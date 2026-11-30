-- v2.5 : achats avec montant (sillage.achat).
--   npx wrangler d1 execute sillage --remote --file worker/migrations/0010-v2.5.sql
ALTER TABLE evenements ADD COLUMN montant INTEGER;
