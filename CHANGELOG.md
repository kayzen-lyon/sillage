# Journal des versions

## 0.2.0 — 2026-11-29

- Accès réservé à un site (secret `SITE_PASSWORDS`) : un client ne voit que son site.
- Événements automatiques : clics sortants, téléchargements, formulaires envoyés (sans leur contenu), clics sur un numéro de téléphone ou une adresse e-mail, objectifs `data-sillage`.
- Temps de lecture actif (page visible) et part de la page parcourue.
- Onglet « Robots d'IA » : passages de GPTBot, ClaudeBot, PerplexityBot et autres, comptés à part ; point `/api/hit` pour les signaler depuis le serveur.
- Parcours enrichi : actions rattachées à chaque étape.
- Tests d'intégration du Worker sur SQLite. Migration : `worker/migrations/0002-v0.2.sql`.

## 0.1.0 — 2026-11-29

- Première version : balise sans cookie, Worker Cloudflare et base D1, tableau de bord multi-site, empreinte du jour sans adresse IP stockée.
