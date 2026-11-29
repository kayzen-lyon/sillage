# Journal des versions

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
