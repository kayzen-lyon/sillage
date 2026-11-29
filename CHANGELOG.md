# Journal des versions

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
