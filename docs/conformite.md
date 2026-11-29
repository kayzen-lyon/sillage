# Dossier de conformité RGPD

À compléter par chaque responsable de traitement (l'éditeur du site qui installe Sillage). Ce dossier décrit le fonctionnement de l'outil ; il ne remplace ni un avis juridique ni l'analyse propre à votre site.

## 1. Fiche du registre des traitements (article 30 du RGPD)

| Rubrique | Mesure d'audience (par défaut) | Reconnaissance des entreprises (`ENTREPRISES=1`) | Mode « avec consentement » |
| --- | --- | --- | --- |
| Finalité | Mesurer la fréquentation du site et le parcours des visiteurs | Connaître les organisations qui s'intéressent à vos services | Reconnaître un même visiteur d'un jour à l'autre |
| Base légale | Intérêt légitime ; exemption de consentement CNIL pour la mesure d'audience, sous conditions | Intérêt légitime, à documenter (mise en balance) | Consentement (article 82 de la loi Informatique et Libertés) |
| Personnes concernées | Visiteurs du site | Visiteurs connectés depuis le réseau d'une organisation | Visiteurs qui ont accepté |
| Données | Ville approximative, réseau d'accès, appareil, navigateur, système, pages, durées, défilement, provenance (domaine), campagne, empreinte du jour (non réversible) | En plus : nom, SIREN, NAF, taille et commune d'une **personne morale employeuse** | En plus : identifiant aléatoire gardé 13 mois sur l'appareil, haché avec le site sur le serveur |
| Données exclues | Adresse IP, User-Agent brut, contenu des formulaires, cookie | Entrepreneurs individuels, effectif inconnu, diffusion restreinte, opposition à l'usage commercial | Nom, e-mail, empreinte du navigateur |
| Durée | 13 mois (`RETENTION_MONTHS`) ; sel de l'empreinte effacé chaque jour | Résultat par bloc d'adresses gardé 30 jours | Identifiant : 13 mois au plus, effacé au retrait |
| Destinataires | L'éditeur du site | L'éditeur du site ; webhooks qu'il configure | L'éditeur du site |
| Sous-traitants | Cloudflare (Workers, D1) | En plus : RIPE NCC (reçoit l'adresse du bloc, pas celle du visiteur), API Recherche d'entreprises (reçoit un nom d'entreprise), résolveur DNS de Cloudflare | Aucun de plus |
| Transferts hors UE | Selon l'hébergeur choisi (Cloudflare : clauses contractuelles types et Data Privacy Framework) | Idem | Idem |
| Sécurité | Tableau de bord protégé par mot de passe, cookie de session signé (HttpOnly, Secure, SameSite=Strict), 10 essais par quart d'heure, aucune clé dans le code | Webhooks signés (HMAC), adresses internes refusées | — |

## 2. Conditions de l'exemption CNIL pour la mesure d'audience

D'après la [recommandation de la CNIL](https://www.cnil.fr/fr/cookies-et-autres-traceurs/regles/cookies-solutions-pour-les-outils-de-mesure-daudience), à vérifier pour votre installation :

- [ ] Finalité strictement limitée à la mesure d'audience, pour le compte exclusif de l'éditeur (pas de recoupement avec d'autres traitements).
- [ ] Information des visiteurs dans la politique de confidentialité ([modèle](confidentialite.md)).
- [ ] Possibilité de s'opposer, facilement, sur tous les appareils (bouton `sillage.refuser()` ; signal Global Privacy Control respecté).
- [ ] Données anonymisées ou pseudonymisées, pas de suivi entre sites (l'empreinte inclut le site), durée de vie des traceurs de 13 mois au plus et conservation des données de 25 mois au plus.
- [ ] Pas d'envoi des données à un tiers pour son propre compte.

La reconnaissance des entreprises et les alertes commerciales **sortent** de cette exemption : elles servent la prospection, pas la seule mesure. Leur base est l'intérêt légitime, à justifier par une mise en balance écrite, avec information et droit d'opposition.

## 3. Analyse d'impact (AIPD)

Sillage ne fait ni profilage de personnes, ni décision automatisée, ni traitement à grande échelle de données sensibles. Le mode par défaut ne relève normalement pas de la liste des traitements soumis à AIPD. Activer la reconnaissance des entreprises et les alertes pour de la prospection doit être examiné au regard de la [liste de la CNIL](https://www.cnil.fr/fr/liste-des-traitements-pour-lesquels-une-aipd-est-requise) ; documentez votre conclusion.

## 4. Outil d'auto-évaluation de la CNIL

Remplissez l'[outil d'auto-évaluation des solutions de mesure d'audience](https://cnil.fr/sites/default/files/2025-07/outil_d_auto-evaluation_mesure_d_audience.pdf) (juillet 2025) et conservez-le avec ce dossier.

## 5. Droits des personnes

- **Opposition** : bouton du [modèle](confidentialite.md), `sillage.refuser()`, ou `?sillage=exclure`.
- **Accès, effacement** : le mode par défaut ne garde aucune donnée qui permette de retrouver une personne (pas d'IP, empreinte du jour non réversible) ; une demande ne peut donc pas être rattachée à des lignes, ce qu'il faut expliquer au demandeur. En mode « avec consentement », `sillage.retirer()` efface l'identifiant de l'appareil.

## 6. Validation

| Rubrique | À remplir |
| --- | --- |
| Responsable de traitement | |
| Relecteur juridique ou DPO | |
| Date de validation | |
| Modes activés | ☐ mesure d'audience ☐ entreprises ☐ alertes ☐ avec consentement |
| Mise en balance de l'intérêt légitime (entreprises) | |
