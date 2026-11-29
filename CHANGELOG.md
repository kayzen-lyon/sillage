# Journal des versions

## 2.0.0 - 2026-11-29

- **Licence** : Business Source License 1.1 (usage gratuit pour vos propres sites, licence commerciale pour les agences et services hébergés, passage à Apache 2.0 quatre ans après chaque version). Les versions 0.1.0 à 1.0.0 restent sous MIT.
- **Statistiques calculées par le serveur** : une tâche planifiée (toutes les 15 minutes) écrit une fois les totaux de chaque jour clos (tables `agregats` et `jours`) ; le jour en cours et les vues filtrées sont calculés en SQL. Fin de la limite de 20 000 lignes envoyées au navigateur : les totaux restent justes sur 25 mois.
- **Nouvelle API** (Hono) : `/api/session`, `/api/stats`, `/api/top`, `/api/temps-reel`, `/api/evenements`, `/api/robots`, `/api/performances`, `/api/entreprises`, `/api/journal`, `/api/export`. `/api/data` est retirée.
- **Tableau de bord refait** (React 19, TanStack Router et Query, React Aria, courbe SVG sur d3) : chiffres clés avec écart sur la période précédente, courbe avec période précédente, lecture au clavier et tableau de données, panneaux filtrables (sources, campagnes, pages, entrées, carte, pays, villes, appareils, navigateurs, systèmes), dates libres, état dans l'adresse, temps réel, journal, export, français et anglais (Lingui).
- **Provenances et campagnes comptées par visite** (première page), comme les pages d'entrée ; filtrer sur une provenance garde toutes les pages de ces visites.
- **Démonstration publique** (`PUBLIC_SITES`) : statistiques lisibles sans connexion ; entreprises, journal et export toujours privés.
- **Site de présentation** (accueil, fonctionnalités, tarifs, installation, confidentialité, licence, accessibilité, mentions légales), en ligne sur sillage.kayzen-lyon.com, mesuré par Sillage lui-même.
- Capacité réaliste de l'offre gratuite corrigée : environ 20 000 pages vues par jour (et non 40 000).
- Tests : 92 tests unitaires et d'intégration, 41 tests de bout en bout Playwright dont l'audit axe-core (WCAG 2.2 AA) en clair, sombre et mobile, captures dans `docs/captures/`.
- Migration : `worker/migrations/0005-v2.0.sql`, et la nouvelle tâche planifiée `"*/15 * * * *"`.

## 1.0.0 — 2026-11-29

- Sillage reste hébergé sur l'offre gratuite de Cloudflare uniquement : aucun serveur ni ordinateur à laisser allumé. La piste d'une version Docker auto-hébergée a été écartée.
- Module facultatif `v.js` : Web Vitals (LCP, INP, CLS) et erreurs JavaScript ; onglet « Performances » au 75e centile.
- Mode « avec consentement » : rien avant `sillage.consentir()`, identifiant aléatoire de 13 mois au plus, haché avec le site, `sillage.retirer()`.
- Audit d'accessibilité : 0 violation WCAG 2.2 AA (axe-core) sur tous les onglets, thèmes clair et sombre ; grille des chiffres corrigée sur mobile.
- Dossier de conformité RGPD (`docs/conformite.md`).
- Migration : `worker/migrations/0004-v1.0.sql`.

## 0.3.0 — 2026-11-29

- Reconnaissance des entreprises, désactivée par défaut (`ENTREPRISES=1`) : table partagée, titulaire du bloc d'adresses (RDAP du RIPE, interrogé avec l'adresse du bloc seulement), DNS inverse ; rapprochement SIREN par l'API publique Recherche d'entreprises, 7 appels par seconde au plus ; cache de 30 jours par bloc, sous une empreinte.
- Filtre anti-nominatif : entreprises individuelles, effectif inconnu, diffusion restreinte et opposition à l'usage commercial toujours masqués.
- Onglet « Entreprises » avec score expliqué (`CIBLE`) et lien vers la fiche publique.
- Alertes par webhook (`ALERTES`), signées en HMAC, une fois par jour et par règle, adresses internes refusées.
- Export CSV des pages vues, valeurs neutralisées pour les tableurs.
- Migration : `worker/migrations/0003-v0.3.sql`.

## 0.2.0 — 2026-11-29

- Accès réservé à un site (secret `SITE_PASSWORDS`) : un client ne voit que son site.
- Événements automatiques : clics sortants, téléchargements, formulaires envoyés (sans leur contenu), clics sur un numéro de téléphone ou une adresse e-mail, objectifs `data-sillage`.
- Temps de lecture actif (page visible) et part de la page parcourue.
- Onglet « Robots d'IA » : passages de GPTBot, ClaudeBot, PerplexityBot et autres, comptés à part ; point `/api/hit` pour les signaler depuis le serveur.
- Parcours enrichi : actions rattachées à chaque étape.
- Tests d'intégration du Worker sur SQLite. Migration : `worker/migrations/0002-v0.2.sql`.

## 0.1.0 — 2026-11-29

- Première version : balise sans cookie, Worker Cloudflare et base D1, tableau de bord multi-site, empreinte du jour sans adresse IP stockée.
