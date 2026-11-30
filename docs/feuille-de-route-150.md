# Sillage : 150 fonctionnalités à ajouter

Liste établie le 30 novembre 2026 à partir de la documentation publique de Google Analytics 4, Matomo, Plausible, Fathom, Umami, Simple Analytics, Pirsch, PostHog et Clicky. Elle ne reprend pas ce que Sillage fait déjà : visiteurs, pages, provenances, campagnes UTM, pays et villes, appareils, temps réel, objectifs `data-sillage`, Web Vitals, entreprises, robots d'IA, alertes et export CSV.

Contraintes pour chaque ligne : gratuit, Cloudflare seulement (Workers, D1, Workers AI, Cron), sans cookie, sans empreinte du navigateur, aucune entreprise individuelle nommée.

Légende des colonnes :

- **Origine** : **C** si un concurrent l'a déjà, **N** si aucun ne l'a.
- **Effort** : **S** pour une journée au plus, **M** pour deux à cinq jours, **L** au-delà.

## 1. Interface générative (IA)

Le modèle tourne sur Workers AI, gratuit dans la limite d'un quota quotidien. Son rôle est limité :

- **Ce que fait le modèle** : il choisit et paramètre des composants existants du tableau de bord (courbe, tableau, carte, entonnoir, comparaison) à partir d'un schéma JSON validé.
- **Ce qu'il ne fait jamais** : écrire du SQL ou du code exécuté.
- **Où se font les calculs** : tous les chiffres viennent de requêtes déterministes du Worker.

| # | Fonctionnalité | Origine | Effort |
|---|---|---|---|
| 1 | Barre « Posez votre question » : « D'où viennent les visiteurs de /tarifs cette semaine ? » assemble la vue adaptée | N | L |
| 2 | Catalogue de composants décrit par un schéma (types, champs, limites) que le modèle doit respecter | N | M |
| 3 | Validation stricte de la réponse du modèle ; repli sur une vue standard si elle est invalide | N | S |
| 4 | Vues générées enregistrables comme onglet personnel | N | M |
| 5 | Vue générée partageable par lien (paramètres dans l'adresse, sans donnée exposée) | N | S |
| 6 | Résumé de la période en trois phrases, chiffres cités et vérifiés | C (GA4 Insights) | M |
| 7 | Explication d'un pic ou d'un creux : sources, pages et pays qui l'expliquent | N | M |
| 8 | Suggestions de questions selon les données du site | N | S |
| 9 | Mini-outils générés : simulateur « si mon taux de conversion passe à X % » | N | M |
| 10 | Rapport hebdomadaire rédigé, lisible dans le tableau de bord | N | M |
| 11 | Traduction automatique des libellés générés en anglais | N | S |
| 12 | Mode « expliquer ce graphique » pour un débutant | N | S |
| 13 | Détection des pages qui perdent des visiteurs, avec hypothèse rédigée | N | M |
| 14 | Classement des provenances inconnues (référents rares) en catégories | N | S |
| 15 | Regroupement des pages par thème (blog, produit, aide) proposé par l'IA, validé à la main | N | M |
| 16 | Questions en langage naturel sur les entreprises (« quelles PME du BTP sont revenues ? ») | N | M |
| 17 | Compteur visible du quota IA restant du jour, et arrêt propre quand il est épuisé | N | S |
| 18 | Journal des questions posées et des vues produites (pour l'éditeur seulement) | N | S |

## 2. Comportement et parcours

| # | Fonctionnalité | Origine | Effort |
|---|---|---|---|
| 19 | Entonnoirs de conversion en étapes (pages ou objectifs) | C | M |
| 20 | Parcours : pages suivantes et précédentes d'une page | C | M |
| 21 | Pages de sortie | C | S |
| 22 | Profondeur de défilement par page (25, 50, 75, 100 %) | C | S |
| 23 | Temps passé par page, médiane et non moyenne | N | S |
| 24 | Pages de destination par campagne | C | S |
| 25 | Recherches internes du site (paramètre `?q=`) | C | S |
| 26 | Recherches internes sans résultat | C | S |
| 27 | Clics sur les liens d'une page (classement par lien) | C | M |
| 28 | Carte de chaleur des clics, sans enregistrement de session | C | L |
| 29 | Détection des clics de rage (clics répétés au même endroit) | C | M |
| 30 | Détection des clics morts (élément qui ne réagit pas) | C | M |
| 31 | Abandons de formulaire par champ, sans lire le contenu | C | M |
| 32 | Lecture complète d'un article (défilement plus temps actif) | N | S |
| 33 | Vidéos : lecture, 25/50/75/100 % (balise `<video>`) | C | M |
| 34 | Copies de texte depuis une page | N | S |
| 35 | Impressions de page | N | S |
| 36 | Partages via le bouton natif du navigateur | N | S |
| 37 | Pages 404 visitées, avec la provenance du lien cassé | C | S |
| 38 | Liens sortants cassés détectés par le Worker | N | M |
| 39 | Visiteurs qui reviennent dans la journée (empreinte du jour) | C | S |
| 40 | Sessions par jour de la semaine et par heure (carte horaire) | C | S |

## 3. Acquisition

| # | Fonctionnalité | Origine | Effort |
|---|---|---|---|
| 41 | Canaux regroupés : recherche, social, e-mail, référents, direct, IA | C | S |
| 42 | Trafic venu des assistants d'IA (ChatGPT, Perplexity, Gemini) comme canal à part | N | S |
| 43 | Mots-clés Google via l'API Search Console (gratuite) | C | L |
| 44 | Positions moyennes et clics Search Console par page | C | L |
| 45 | utm_term et utm_content | C | S |
| 46 | Constructeur de liens UTM avec QR code | C | S |
| 47 | Raccourcisseur de liens de campagne servi par le Worker | N | M |
| 48 | Coût des campagnes saisi à la main, coût par visiteur | C | M |
| 49 | Attribution premier contact et dernier contact dans la journée | C | M |
| 50 | Référents détaillés : page exacte qui vous cite | C | S |
| 51 | Liens entrants nouveaux de la semaine | N | S |
| 52 | Newsletters reconnues (provenances webmail et paramètres) | N | S |
| 53 | QR codes imprimés mesurés (lien de campagne dédié) | N | S |
| 54 | Comparaison de deux campagnes côte à côte | C | S |

## 4. Audience

| # | Fonctionnalité | Origine | Effort |
|---|---|---|---|
| 55 | Langues des navigateurs | C | S |
| 56 | Tailles d'écran regroupées | C | S |
| 57 | Fuseaux horaires des visiteurs | N | S |
| 58 | Régions françaises et départements | C | S |
| 59 | Carte des villes zoomable | C | M |
| 60 | Navigateurs et systèmes avec leur version | C | S |
| 61 | Connexion mobile ou fixe (réseau d'accès Cloudflare) | N | S |
| 62 | Mode sombre préféré par les visiteurs (`prefers-color-scheme`) | N | S |
| 63 | Préférence « réduire les animations » (indicateur d'accessibilité) | N | S |
| 64 | Part des visiteurs avec Global Privacy Control (non mesurés, comptés globalement) | N | S |
| 65 | Nouveaux visiteurs contre visiteurs revenus dans la journée | C | S |

## 5. Entreprises (B2B)

| # | Fonctionnalité | Origine | Effort |
|---|---|---|---|
| 66 | Fiche entreprise : pages lues, jours de visite, évolution | C (Leadfeeder) | M |
| 67 | Score d'intérêt par entreprise (pages clés, retours, durée) | C | M |
| 68 | Listes : entreprises cibles suivies | C | S |
| 69 | Secteurs d'activité (code NAF) en graphique | N | S |
| 70 | Taille des entreprises (tranches d'effectif) en graphique | N | S |
| 71 | Régions des entreprises visiteuses | N | S |
| 72 | Alerte quand une entreprise revient après 30 jours | N | S |
| 73 | Export des entreprises vers un CRM (CSV ou webhook) | C | S |
| 74 | Intégration Twenty et Odoo (webhook signé) | N | M |
| 75 | Masquage des fournisseurs d'accès et des hébergeurs (réseaux non pertinents) | C | S |
| 76 | Exclusion de ses propres clients ou concurrents | N | S |
| 77 | Résumé IA de l'intérêt d'une entreprise (« a lu 3 fois les tarifs ») | N | M |

## 6. Objectifs et revenus

| # | Fonctionnalité | Origine | Effort |
|---|---|---|---|
| 78 | Objectifs définis dans le tableau de bord (page atteinte, événement) sans toucher au site | C | M |
| 79 | Valeur monétaire d'un objectif | C | S |
| 80 | Revenus e-commerce (`sillage.achat({montant})`) | C | M |
| 81 | Panier moyen et taux de conversion | C | S |
| 82 | Produits les plus vus et les plus achetés | C | M |
| 83 | Propriétés personnalisées d'un événement (formule, plan) | C | M |
| 84 | Objectifs par page de destination | C | S |
| 85 | Conversions par canal et par campagne | C | S |
| 86 | Cible mensuelle avec jauge de progression | N | S |

## 7. Tableau de bord et lecture

| # | Fonctionnalité | Origine | Effort |
|---|---|---|---|
| 87 | Comparaison année sur année | C | S |
| 88 | Annotations sur la courbe (« mise en ligne du nouveau site ») | C | S |
| 89 | Annotations automatiques (déploiements, pics détectés) | N | M |
| 90 | Granularité heure, jour, semaine, mois | C | S |
| 91 | Courbes de plusieurs indicateurs superposées | C | M |
| 92 | Filtres « ne contient pas » et expressions | C | M |
| 93 | Segments enregistrés (mobile France via Google) | C | M |
| 94 | Comparaison de deux segments | C | M |
| 95 | Tableaux de bord personnalisés (glisser, déposer les panneaux) | C | L |
| 96 | Plein écran pour un écran de salle (mode télévision) | N | S |
| 97 | Raccourcis clavier (changer de période, d'onglet) | C | S |
| 98 | Palette de commandes (Ctrl+K) | N | M |
| 99 | Mode lecture simplifié pour un client non technique | N | S |
| 100 | Impression et PDF propres d'une vue | N | S |
| 101 | Seuils colorés (vert, orange, rouge) sur les indicateurs | N | S |
| 102 | Prévision des 30 prochains jours (tendance saisonnière) | N | M |
| 103 | Détection d'anomalies avec explication | C (GA4) | M |
| 104 | Vue « aujourd'hui contre même jour la semaine dernière » | N | S |
| 105 | Widget intégrable (compteur public de visiteurs) | C | S |

## 8. Rapports et alertes

| # | Fonctionnalité | Origine | Effort |
|---|---|---|---|
| 106 | Rapport hebdomadaire par webhook (Slack, Discord, Teams) | C | S |
| 107 | Alerte de chute de trafic | C | S |
| 108 | Alerte de pic (article qui décolle) | C | S |
| 109 | Alerte de site muet (balise retirée par erreur) | N | S |
| 110 | Alerte de dégradation des Web Vitals | N | S |
| 111 | Alerte d'erreurs JavaScript en hausse | C | S |
| 112 | Rapport mensuel client en marque blanche | N | M |
| 113 | Flux RSS des faits marquants | N | S |

## 9. Confidentialité et conformité

| # | Fonctionnalité | Origine | Effort |
|---|---|---|---|
| 114 | Registre des traitements généré automatiquement depuis la configuration | N | M |
| 115 | Paragraphe de politique de confidentialité généré, en fr et en en | N | S |
| 116 | Vérificateur : la balise est-elle bien posée, sans cookie, sur toutes les pages | N | M |
| 117 | Exclusion d'adresses IP sans les stocker (liste en empreintes) | C | S |
| 118 | Exclusion de pages (back-office, aperçus) | C | S |
| 119 | Masquage des paramètres sensibles des adresses (token, email) | C | S |
| 120 | Durée de conservation réglable dans le tableau de bord | C | S |
| 121 | Suppression des données d'une période ou d'une page | C | S |
| 122 | Journal d'audit des connexions et des exports | N | S |
| 123 | Rapport de conformité téléchargeable pour un DPO | N | M |

## 10. Comptes, équipes et agences

| # | Fonctionnalité | Origine | Effort |
|---|---|---|---|
| 124 | Plusieurs utilisateurs avec rôles (lecture, administration) | C | L |
| 125 | Liens de partage en lecture seule avec date d'expiration | C | M |
| 126 | Liens de partage protégés par mot de passe | C | S |
| 127 | Double authentification (TOTP, sans service tiers) | C | M |
| 128 | Espace agence : tous les sites clients, état de santé en un coup d'œil | N | M |
| 129 | Marque blanche complète : couleurs du client | C | M |
| 130 | Domaine personnalisé du tableau de bord par client | C | M |
| 131 | Assistant d'installation pas à pas dans le tableau de bord | C | M |

## 11. Intégrations et développeurs

| # | Fonctionnalité | Origine | Effort |
|---|---|---|---|
| 132 | API de lecture documentée avec clés | C | M |
| 133 | Mesure côté serveur (API d'envoi d'événements) | C | S |
| 134 | Extension WordPress | C | M |
| 135 | Modules Next.js, Astro, Nuxt (une ligne) | C | S |
| 136 | Mesure des applications à page unique (changements d'adresse) | C | S |
| 137 | Mode proxy : balise servie depuis le domaine du site | C | S |
| 138 | Import de l'historique Google Analytics (export CSV) | C | L |
| 139 | Import Matomo et Plausible | C | L |
| 140 | Export vers Google Sheets (lien CSV signé) | C | S |
| 141 | Serveur MCP : interroger ses statistiques depuis Claude | N | M |
| 142 | Tests A/B simples (deux variantes, objectif, significativité) | C (PostHog) | L |

## 12. Performance et qualité du site

| # | Fonctionnalité | Origine | Effort |
|---|---|---|---|
| 143 | Web Vitals par appareil et par pays | N | S |
| 144 | Pages les plus lentes avec impact sur les visites | N | S |
| 145 | Erreurs JavaScript regroupées, avec page et navigateur | C | M |
| 146 | Disponibilité du site vérifiée toutes les 15 minutes | C | S |
| 147 | Expiration du certificat et du nom de domaine | N | S |
| 148 | Score SEO technique des pages vues (titre, description, canonical) | N | M |
| 149 | Accessibilité : pages avec images sans texte alternatif | N | M |
| 150 | Poids et nombre de ressources de chaque page vue, avec évolution | N | S |

## Ordre proposé

1. **Lot A, interface générative** (1 à 18) : c'est ce qui distingue le plus Sillage des concurrents, et cela réutilise les composants existants.
2. **Lot B, parcours et objectifs** (19 à 40, puis 78 à 86) : c'est ce que les concurrents ont et que Sillage n'a pas encore.
3. **Lot C, lecture et alertes** (87 à 113).
4. **Lot D, entreprises, conformité et agences** (66 à 77, puis 114 à 131).
5. **Lot E, intégrations et qualité** (132 à 150).

## Limites

- **Cartes de chaleur et tests A/B** : ils demandent beaucoup d'écritures en base. L'offre gratuite de D1 en accepte 100 000 par jour, donc il faudra échantillonner.
- **Workers AI** : son quota gratuit ne couvre qu'un usage modéré, de l'ordre de quelques centaines de questions par jour selon le modèle. Au-delà, la barre de questions s'arrête proprement et le reste du tableau de bord fonctionne.
