# PRD — Refonte de sillage.kayzen-lyon.com (2026-12-15)

## Constat
- Site statique (HTML + Tailwind + `web/site.ts`) servi par le Worker `sillage` (Cloudflare), fr + en. Le tableau `/visites`, l'API et la collecte partagent le Worker : hors périmètre.
- Déjà aligné sur www lors de passes précédentes : thème clair sans flash, pied de page en ligne, carte de contact, sélecteur de langue, bouton d'accessibilité, mentions légales EI (SIRET 493 857 262 00098, APE 62.01Z, TVA art. L. 233-3 du CIBS, hébergeur Cloudflare, domaine IONOS), aucun reste de SASU/RCS/capital/Vercel/4791B.
- Écarts restants : pas de bandeau haut, pas d'en-tête qui se replie, pas de méga-menu, pas de barre de progression ni de retour en haut, second CTA du héros « Installer en 10 minutes », police de texte Plus Jakarta Sans (www : Outfit seule), « Lyon » dans le pied de page.
- Lighthouse mobile prod avant : performance 91, accessibilité 100, bonnes pratiques 100, SEO 100.

## Cible
Enveloppe identique à www sur la vitrine seulement ; contenu produit inchangé.

## Lots
1. Gabarit : bandeau (devis gratuit, −30 % jusqu'au 31/12/2026, retiré seul ensuite), en-tête qui se replie, méga-menu (Sillage / agence KAYZEN / 5 applications, aperçu au survol), menu mobile étendu, progression + retour en haut, héros « Réserver un échange de 30 min ».
2. Mentions : déjà conformes, vérifiées par recherche (fr + en).
3. Contenu : « Lyon » retiré du pied de page hors adresse.
4. Langues : fr et en seulement (les seules existantes), hreflang réciproques inchangés, libellés du gabarit traduits en anglais.

## Décisions prises
- Le tableau de bord partage `styles.css` : les nouveautés vont dans `web/vitrine.css`, chargé par `site.ts` seul, pour ne pas toucher `/app` ni `/visites`. Même raison pour `head-site.html` (sans précharger Plus Jakarta Sans) ; `app/index.html` garde `head.html`.
- Premier CTA du héros = démo en direct (CTA propre au produit), second = « Réserver un échange de 30 min ». « Installer gratuitement » reste dans l'en-tête.
- Déclencheur du méga-menu = « Fonctionnalités », comme « Services » chez www.
- Outfit seule sur la vitrine (le tableau de bord garde sa police).
- Pas de nouvelle langue dans cette vague.
