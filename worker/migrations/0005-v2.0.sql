-- Passage de la v1.0 à la v2.0 : agrégats quotidiens calculés par la tâche planifiée.
--   npx wrangler d1 execute sillage --remote --file worker/migrations/0005-v2.0.sql
-- Une ligne par site, jour (UTC), dimension et valeur. Les visiteurs sont comptés
-- par jour (empreinte du jour) : les additionner sur plusieurs jours est exact.
CREATE TABLE IF NOT EXISTS agregats (
  site TEXT NOT NULL,
  jour TEXT NOT NULL,
  dim TEXT NOT NULL,         -- page, entree, provenance, pays, ville, appareil, navigateur, systeme, campagne
  valeur TEXT NOT NULL,
  pv INTEGER NOT NULL,       -- pages vues
  visiteurs INTEGER NOT NULL,
  PRIMARY KEY (site, dim, jour, valeur)
) WITHOUT ROWID;

-- Totaux d'un jour clos : pages vues, visiteurs, visiteurs d'une seule page, lecture.
CREATE TABLE IF NOT EXISTS jours (
  site TEXT NOT NULL,
  jour TEXT NOT NULL,
  pv INTEGER NOT NULL,
  visiteurs INTEGER NOT NULL,
  rebonds INTEGER NOT NULL,
  duree INTEGER NOT NULL,    -- somme des secondes de lecture signalées
  lectures INTEGER NOT NULL, -- pages vues dont la lecture a été signalée
  PRIMARY KEY (site, jour)
) WITHOUT ROWID;

-- Dernier jour agrégé par site (clé « agrege:<site> », valeur AAAA-MM-JJ).
CREATE TABLE IF NOT EXISTS etat (cle TEXT PRIMARY KEY, valeur TEXT NOT NULL);
