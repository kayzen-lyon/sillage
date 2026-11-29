# Accessibilité du tableau de bord

Objectif : WCAG 2.2 niveau AA (équivalent RGAA 4.1).

## Dernier audit

| Date | Version | Outil | Pages | Résultat |
| --- | --- | --- | --- | --- |
| 2026-11-29 | 1.0.0 | axe-core 4, règles WCAG 2.0, 2.1 et 2.2 A et AA | Connexion ; onglets Visites (parcours déplié), Entreprises (fiche dépliée), Événements, Performances, Robots d'IA ; thème clair et thème sombre | 0 violation |

Vérifié aussi à la main : navigation au clavier (onglets, boutons, cases), affichage sur un écran de 375 px sans défilement horizontal, chaque graphique doublé d'une description lisible par les lecteurs d'écran, couleurs jamais seules porteuses d'information (les verdicts des Web Vitals sont écrits en toutes lettres), animations coupées avec `prefers-reduced-motion`.

Un outil automatique ne détecte qu'une partie des problèmes. Non testé : lecteurs d'écran réels (NVDA, VoiceOver), agrandissement à 200 % sur tous les onglets.

## Refaire l'audit

```bash
npm run build && npm run db:init:local
npx wrangler dev --var ALLOWED_SITES:site.test --var DASHBOARD_PASSWORD:un-mot-de-passe-de-test
```

Dans le navigateur, sur chaque onglet, exécutez dans la console le script d'axe-core (`node_modules/axe-core/axe.min.js`, servi temporairement depuis `dist/`) puis :

```js
(await axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } })).violations
```

Signalez tout problème dans les tickets du dépôt.
