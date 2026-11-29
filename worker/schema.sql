-- Schéma de la base D1. Aucune colonne ne contient d'adresse IP ni de User-Agent brut.
CREATE TABLE IF NOT EXISTS visites (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL DEFAULT (datetime('now')),
  site TEXT NOT NULL,        -- domaine du site qui a envoyé la visite
  ville TEXT,
  region TEXT,
  pays TEXT,
  reseau TEXT,               -- organisation propriétaire du réseau (fournie par Cloudflare)
  asn INTEGER,
  page TEXT NOT NULL,
  provenance TEXT,           -- domaine du site de provenance, s'il est externe
  campagne TEXT,             -- utm_source / utm_medium / utm_campaign
  visiteur TEXT,             -- empreinte du jour : SHA-256(sel du jour + site + IP + navigateur), tronquée
  appareil TEXT,             -- mobile, tablette ou ordinateur
  navigateur TEXT,
  systeme TEXT,
  robot INTEGER NOT NULL DEFAULT 0,
  duree INTEGER              -- secondes passées sur la page, signalées à la sortie
);
CREATE INDEX IF NOT EXISTS visites_site_date ON visites (site, date);
CREATE INDEX IF NOT EXISTS visites_visiteur ON visites (visiteur, id);

-- Sel de l'empreinte, un par jour, effacé le lendemain : une empreinte ne peut
-- plus être recalculée à partir d'une IP, ni rapprochée d'un autre jour.
CREATE TABLE IF NOT EXISTS sels (jour TEXT PRIMARY KEY, valeur TEXT NOT NULL);

-- Mots de passe refusés (limite les essais de connexion).
CREATE TABLE IF NOT EXISTS echecs (date TEXT NOT NULL DEFAULT (datetime('now')));
