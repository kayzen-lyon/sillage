-- Schéma complet de la base D1 (installation neuve). Pour une base existante,
-- appliquer les fichiers de worker/migrations/ dans l'ordre.
-- Aucune colonne ne contient d'adresse IP ni de User-Agent brut.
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
  duree INTEGER,             -- secondes de lecture active (page visible), signalées à la sortie
  defilement INTEGER         -- part de la page parcourue, en %
);
CREATE INDEX IF NOT EXISTS visites_site_date ON visites (site, date);
CREATE INDEX IF NOT EXISTS visites_visiteur ON visites (visiteur, id);

-- Événements : clic sortant, téléchargement, formulaire envoyé (jamais ses valeurs),
-- clic sur un numéro de téléphone ou une adresse e-mail, objectif personnalisé.
CREATE TABLE IF NOT EXISTS evenements (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL DEFAULT (datetime('now')),
  site TEXT NOT NULL,
  visiteur TEXT,
  page TEXT NOT NULL,
  type TEXT NOT NULL,        -- sortant, telechargement, formulaire, telephone, email, objectif
  cible TEXT                 -- domaine de destination, nom du fichier, du formulaire ou de l'objectif
);
CREATE INDEX IF NOT EXISTS evenements_site_date ON evenements (site, date);

-- Passages des robots des assistants d'IA (ChatGPT, Claude, Perplexity…), comptés à part.
CREATE TABLE IF NOT EXISTS robots_ia (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL DEFAULT (datetime('now')),
  site TEXT NOT NULL,
  robot TEXT NOT NULL,       -- nom du robot, par exemple GPTBot
  editeur TEXT NOT NULL,     -- OpenAI, Anthropic, Perplexity…
  page TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS robots_ia_site_date ON robots_ia (site, date);

-- Sel de l'empreinte, un par jour, effacé le lendemain : une empreinte ne peut
-- plus être recalculée à partir d'une IP, ni rapprochée d'un autre jour.
CREATE TABLE IF NOT EXISTS sels (jour TEXT PRIMARY KEY, valeur TEXT NOT NULL);

-- Mots de passe refusés (limite les essais de connexion).
CREATE TABLE IF NOT EXISTS echecs (date TEXT NOT NULL DEFAULT (datetime('now')));
