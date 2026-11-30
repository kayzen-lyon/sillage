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
  defilement INTEGER,        -- part de la page parcourue, en %
  org TEXT                   -- clé du bloc d'adresses (empreinte du préfixe), lien vers organisations
);
CREATE INDEX IF NOT EXISTS visites_site_date ON visites (site, date);
CREATE INDEX IF NOT EXISTS visites_visiteur ON visites (visiteur, id);
CREATE INDEX IF NOT EXISTS visites_org ON visites (org);

-- Entreprise derrière un bloc d'adresses (/24 en IPv4, /48 en IPv6), si la
-- reconnaissance est activée (ENTREPRISES=1). La clé est une empreinte du
-- préfixe, jamais l'adresse. statut : entreprise, masquee (entreprise
-- individuelle, effectif inconnu, opposition à l'usage commercial) ou aucune.
CREATE TABLE IF NOT EXISTS organisations (
  cle TEXT PRIMARY KEY,
  date TEXT NOT NULL DEFAULT (datetime('now')),
  statut TEXT NOT NULL,
  nom TEXT,
  siren TEXT,
  naf TEXT,                  -- code d'activité (NAF)
  effectif TEXT,             -- tranche d'effectif INSEE
  categorie TEXT,            -- PME, ETI, GE
  commune TEXT,
  region TEXT,               -- code région INSEE du siège
  source TEXT,               -- manuel, rdap, ptr
  confiance TEXT             -- haute, moyenne, faible
);

-- Appels à l'API Recherche d'entreprises par seconde (limite : 7 par seconde).
CREATE TABLE IF NOT EXISTS quota_api (seconde TEXT PRIMARY KEY, n INTEGER NOT NULL);

-- Alertes déjà envoyées : une par entreprise, par règle et par jour.
CREATE TABLE IF NOT EXISTS alertes_envoyees (
  org TEXT NOT NULL,
  regle TEXT NOT NULL,
  jour TEXT NOT NULL,
  PRIMARY KEY (org, regle, jour)
);

-- Événements : clic sortant, téléchargement, formulaire envoyé (jamais ses valeurs),
-- clic sur un numéro de téléphone ou une adresse e-mail, objectif personnalisé.
CREATE TABLE IF NOT EXISTS evenements (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL DEFAULT (datetime('now')),
  site TEXT NOT NULL,
  visiteur TEXT,
  page TEXT NOT NULL,
  type TEXT NOT NULL,        -- sortant, telechargement, formulaire, telephone, email, objectif
  cible TEXT,                -- domaine de destination, nom du fichier, du formulaire, de l'objectif ou du produit
  montant INTEGER            -- achat seulement : montant en centimes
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

-- Performances mesurées par le module facultatif v.js (Web Vitals), une ligne par page vue.
CREATE TABLE IF NOT EXISTS performances (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL DEFAULT (datetime('now')),
  site TEXT NOT NULL,
  page TEXT NOT NULL,
  lcp INTEGER,               -- millisecondes
  inp INTEGER,               -- millisecondes
  cls REAL,
  appareil TEXT,
  pays TEXT
);
CREATE INDEX IF NOT EXISTS performances_site_date ON performances (site, date);

-- Sel de l'empreinte, un par jour, effacé le lendemain : une empreinte ne peut
-- plus être recalculée à partir d'une IP, ni rapprochée d'un autre jour.
CREATE TABLE IF NOT EXISTS sels (jour TEXT PRIMARY KEY, valeur TEXT NOT NULL);

-- Mots de passe refusés (limite les essais de connexion).
CREATE TABLE IF NOT EXISTS echecs (date TEXT NOT NULL DEFAULT (datetime('now')));

-- v2.0 : agrégats quotidiens écrits une fois par la tâche planifiée (worker/agreger.ts).
-- Les visiteurs sont comptés par jour : les additionner sur plusieurs jours est exact.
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

-- Notes datées affichées sur la courbe (« mise en ligne du nouveau site »).
CREATE TABLE IF NOT EXISTS annotations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  site TEXT NOT NULL,
  jour TEXT NOT NULL,
  texte TEXT NOT NULL,
  date TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS annotations_site_jour ON annotations (site, jour);

-- Vérification de la page d'accueil toutes les 15 minutes ; gardée 90 jours.
CREATE TABLE IF NOT EXISTS disponibilite (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL DEFAULT (datetime('now')),
  site TEXT NOT NULL,
  statut INTEGER NOT NULL,   -- code HTTP, 0 si injoignable
  duree INTEGER              -- millisecondes
);
CREATE INDEX IF NOT EXISTS disponibilite_site_date ON disponibilite (site, date);

-- Dernière analyse de chaque page (une ligne par page, remplacée chaque jour).
CREATE TABLE IF NOT EXISTS qualite_pages (
  site TEXT NOT NULL,
  page TEXT NOT NULL,
  date TEXT NOT NULL DEFAULT (datetime('now')),
  statut INTEGER NOT NULL,
  octets INTEGER,            -- poids du HTML seul
  duree INTEGER,             -- temps de réponse du HTML, millisecondes
  scripts INTEGER,
  styles INTEGER,
  images INTEGER,
  sans_alt INTEGER,          -- images sans attribut alt
  titre TEXT,
  description TEXT,
  canonical TEXT,
  h1 INTEGER,
  langue TEXT,
  PRIMARY KEY (site, page)
);

CREATE TABLE IF NOT EXISTS audit (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL DEFAULT (datetime('now')),
  action TEXT NOT NULL,
  detail TEXT NOT NULL
);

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
