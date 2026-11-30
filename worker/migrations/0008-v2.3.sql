-- v2.3 : objectifs définis dans le tableau de bord.
--   npx wrangler d1 execute sillage --remote --file worker/migrations/0008-v2.3.sql

-- Objectifs définis dans le tableau de bord : page atteinte ou événement mesuré.
-- valeur : centimes par conversion ; cible_mois : conversions visées par mois civil.
CREATE TABLE IF NOT EXISTS objectifs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  site TEXT NOT NULL,
  nom TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('page', 'evenement')),
  cible TEXT NOT NULL,
  valeur INTEGER,
  cible_mois INTEGER,
  date TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS objectifs_site ON objectifs (site);
CREATE INDEX IF NOT EXISTS evenements_site_date_type ON evenements (site, date, type);
