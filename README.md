<h1 align="center">Sillage</h1>

<p align="center"><b>Mesure d'audience sans cookie, sans bandeau de consentement et sans adresse IP stockée : parcours, provenance, type de réseau, multi-site. Tourne sur l'offre gratuite de Cloudflare Workers et D1. Une alternative à Google Analytics et Plausible.</b></p>

<p align="center">
  <a href="https://sillage.kayzen-lyon.com"><img src="https://img.shields.io/badge/Site-sillage.kayzen--lyon.com-B7481F" alt="Site : sillage.kayzen-lyon.com"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/Licence-BSL--1.1-1F3B61" alt="Licence : BSL-1.1"></a>
  <a href="https://sillage.kayzen-lyon.com"><img src="https://img.shields.io/badge/Plateformes-Cloudflare%20Workers-0BBE6D" alt="Plateformes : Cloudflare Workers"></a>
</p>

<p align="center">
  <a href="https://sillage.kayzen-lyon.com"><img src="docs/captures/site-accueil-clair.png" alt="Capture d'écran du site Sillage" width="860"></a>
</p>

Savoir qui visite votre site, d'où il vient et ce qu'il lit, **sans cookie, sans bandeau de consentement et sans payer de service tiers**.

Site et démonstration en direct : **https://sillage.kayzen-lyon.com**. Sillage est édité par KAYZEN.

Sillage est une petite balise (moins de 2 Ko compressée) et un Worker Cloudflare qui tourne sur l'offre **gratuite** de Cloudflare Workers et D1 : pas de serveur à louer, aucun ordinateur à laisser allumé, en ligne jour et nuit. Pour chaque visite, il donne :

- la ville approximative et le réseau d'accès (opérateur grand public, entreprise ou organisation, hébergeur, relais privé comme iCloud Private Relay) ;
- l'appareil, le navigateur et le système ;
- le parcours page par page, avec le temps de lecture réel (page visible) et la part de la page parcourue ;
- les actions : clics sortants, téléchargements, formulaires envoyés (jamais leur contenu), clics sur un numéro de téléphone ou une adresse e-mail, objectifs que vous marquez ;
- le site de provenance et la campagne (`utm_source`, `utm_medium`, `utm_campaign`) ;
- des classements : pages les plus vues, provenances, entreprises, villes, appareils ;
- plusieurs sites dans un même tableau de bord, avec un accès réservé à chaque site si vous le voulez ;
- les passages des robots des assistants d'IA (ChatGPT, Claude, Perplexity…), comptés à part ;
- en option, les performances réelles de vos pages (Web Vitals) et les erreurs JavaScript ;
- en option, l'entreprise derrière la visite (SIREN, activité, taille), un score expliqué, des alertes et un export CSV, à partir des seules données publiques.

Les autres robots et les hébergeurs sont repérés et masqués par défaut.

## Confidentialité

- **Aucune adresse IP n'est enregistrée.** Pour relier les pages d'un même visiteur au cours d'une journée, le serveur calcule `SHA-256(sel du jour | site | IP | navigateur)`. Le sel est tiré au hasard chaque jour et effacé le lendemain : l'empreinte ne peut ni être recalculée à partir d'une IP, ni rapprochée d'un autre jour ou d'un autre site. C'est la méthode de [Plausible](https://plausible.io/data-policy).
- **Rien n'est déposé sur l'appareil du visiteur**, sauf son refus s'il en exprime un.
- La balise n'envoie rien si le navigateur émet le signal **Global Privacy Control**, si la mesure a été refusée, ou si le navigateur est piloté par un robot.
- Les données sont conservées 13 mois par défaut (`RETENTION_MONTHS`), puis effacées par une tâche quotidienne.
- Le tableau de bord n'est pas indexé par les moteurs de recherche.

En France, la CNIL dispense de consentement les outils de mesure d'audience qui respectent certaines conditions ([CNIL](https://www.cnil.fr/fr/cookies-et-autres-traceurs/regles/cookies-solutions-pour-les-outils-de-mesure-daudience)) : finalité limitée à la mesure, données non recoupées, information des visiteurs et droit d'opposition. Un modèle de texte pour votre politique de confidentialité et le bouton d'opposition sont dans [docs/confidentialite.md](docs/confidentialite.md), et un dossier de conformité à compléter (registre, conditions de l'exemption CNIL, analyse d'impact) dans [docs/conformite.md](docs/conformite.md). **Ce n'est pas un avis juridique** : faites valider votre usage, surtout si vous exploitez le nom des entreprises à des fins commerciales.

Sillage n'identifie jamais une personne : pas d'empreinte du navigateur, pas de nom, pas d'e-mail, pas de recoupement avec d'autres services. La reconnaissance des entreprises, désactivée par défaut, masque les entreprises individuelles.

## Installation (environ 15 minutes)

Il vous faut un compte Cloudflare gratuit et Node.js 20 ou plus récent.

1. **Récupérer le code et installer**
   ```bash
   git clone https://github.com/kayzen-lyon/sillage.git && cd sillage
   npm install
   npx wrangler login
   ```
2. **Indiquer vos sites** dans `wrangler.jsonc`, variable `ALLOWED_SITES` : les domaines exacts qui enverront des visites, séparés par des virgules (par exemple `www.example.com,example.com`).
3. **Créer la base**
   ```bash
   npx wrangler d1 create sillage --jurisdiction eu
   ```
   Copiez l'identifiant affiché (`database_id`) dans `wrangler.jsonc`, puis créez les tables :
   ```bash
   npm run db:init
   ```
4. **Choisir le mot de passe du tableau de bord** (12 caractères ou plus)
   ```bash
   npx wrangler secret put DASHBOARD_PASSWORD
   ```
5. **Publier**
   ```bash
   npm run deploy
   ```
   Wrangler affiche l'adresse du Worker, par exemple `https://sillage.<votre-compte>.workers.dev`.
6. **Installer la balise** dans le `<head>` de chaque page de votre site :
   ```html
   <script defer src="https://sillage.<votre-compte>.workers.dev/s.js"></script>
   ```
7. Ouvrez l'adresse du Worker suivie de `/app/`, connectez-vous : les visites arrivent quelques secondes après leur passage. La page d'accueil du Worker présente Sillage ; le fichier `wrangler.kayzen.jsonc` montre une installation complète avec un sous-domaine (`custom_domain`).

Pour rendre les statistiques d'un site lisibles sans connexion, comme une démonstration, ajoutez-le à `PUBLIC_SITES`. Les entreprises, le journal des visites et l'export restent toujours privés.

Pour ne pas compter vos propres visites, ouvrez une fois votre site avec `?sillage=exclure` à la fin de l'adresse, sur chacun de vos appareils (`?sillage=inclure` annule).

## Performances et erreurs (module facultatif)

Ajoutez à côté de la balise :

```html
<script defer src="https://sillage.<votre-compte>.workers.dev/v.js"></script>
```

Le module (0,6 Ko) mesure chez vos vrais visiteurs le LCP (affichage du plus grand élément), l'INP (réactivité) et le CLS (stabilité), et envoie les 5 premières erreurs JavaScript de chaque page (message coupé à 100 caractères). L'onglet « Performances » montre, page par page, la valeur atteinte par 75 % des visites, avec les seuils de Google. Mêmes règles de confidentialité que la balise. Sur un site à une seule page (React, Vue…), une mesure est envoyée par chargement complet.

## Mode « avec consentement » (facultatif)

Par défaut, un visiteur n'est reconnu que sur une journée. Si votre site a un bandeau de consentement, vous pouvez reconnaître les visiteurs qui acceptent d'un jour à l'autre :

```html
<script defer src="https://sillage.<votre-compte>.workers.dev/s.js" data-consentement="requis"></script>
```

Avec `data-consentement="requis"`, la balise n'envoie rien et n'écrit rien avant que votre bandeau appelle `sillage.consentir()`. Elle garde alors un identifiant aléatoire sur l'appareil, valable 13 mois, que le serveur hache avec le site avant de l'utiliser. `sillage.retirer()` l'efface. Ce mode exige le consentement préalable du visiteur : ne l'activez qu'avec un bandeau conforme.

## Accès réservé à un site

Le mot de passe `DASHBOARD_PASSWORD` ouvre tous les sites. Pour donner à un client l'accès à son seul site, ajoutez un secret `SITE_PASSWORDS` au format JSON :

```bash
npx wrangler secret put SITE_PASSWORDS
# puis collez par exemple : {"www.client-a.fr": "un mot de passe long", "www.client-b.fr": "un autre"}
```

Avec ce mot de passe, le client ne voit que les visites de son site, même s'il modifie l'adresse de la page. Changer un mot de passe déconnecte toutes les sessions.

## Événements et objectifs

Sans rien ajouter, la balise enregistre les clics vers un autre site, les téléchargements (PDF, ZIP, documents Office, audio, vidéo…), les formulaires envoyés, et les clics sur un lien `tel:` ou `mailto:`. D'un formulaire, seul son nom part (attribut `data-sillage`, sinon `id`, `name` ou adresse d'envoi) : **jamais ce que le visiteur a saisi**.

Pour suivre un objectif précis, marquez l'élément :

```html
<button data-sillage="demande-de-devis">Demander un devis</button>
```

ou appelez `sillage.objectif("demande-de-devis")` depuis votre code. Les événements apparaissent dans l'onglet « Événements » et dans le parcours de chaque visite.

## Robots des assistants d'IA

Les robots de ChatGPT, Claude, Perplexity et des autres assistants sont comptés à part, dans l'onglet « Robots d'IA », et jamais comme visiteurs. La plupart n'exécutent pas JavaScript : la balise ne les voit donc pas. Pour les compter tous, faites signaler leurs passages par votre serveur :

1. Créez une clé : `npx wrangler secret put HIT_KEY`.
2. Dans votre serveur, envoyez seulement les requêtes des robots d'IA au point `/api/hit`. Exemple avec Express :

```js
const ROBOTS_IA = /GPTBot|OAI-SearchBot|ChatGPT-User|ClaudeBot|Claude-User|Claude-SearchBot|PerplexityBot|Perplexity-User|Applebot|Meta-ExternalAgent|Amazonbot|Bytespider|CCBot|MistralAI-User|DuckAssistBot|cohere-ai/i;

app.use((req, res, next) => {
  const ua = req.get("user-agent") || "";
  if (ROBOTS_IA.test(ua)) {
    fetch("https://sillage.<votre-compte>.workers.dev/api/hit", {
      method: "POST",
      headers: { authorization: `Bearer ${process.env.SILLAGE_HIT_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ site: req.hostname, page: req.path, ua }),
    }).catch(() => {});
  }
  next();
});
```

Le filtre se fait chez vous : les requêtes de vos visiteurs ne sont jamais transmises. Le Worker n'enregistre que les robots qu'il reconnaît (liste dans `worker/classer.ts`).

## Mettre à jour

Sur Cloudflare, appliquez les migrations manquantes dans l'ordre, puis publiez :

```bash
git pull
npm install
npx wrangler d1 execute sillage --remote --file worker/migrations/0002-v0.2.sql   # depuis la v0.1
npx wrangler d1 execute sillage --remote --file worker/migrations/0003-v0.3.sql   # depuis la v0.2
npx wrangler d1 execute sillage --remote --file worker/migrations/0004-v1.0.sql   # depuis la v0.3
npx wrangler d1 execute sillage --remote --file worker/migrations/0005-v2.0.sql   # depuis la v1.0
npm run deploy
```

Depuis la 2.0, la rubrique `triggers` de `wrangler.jsonc` contient deux tâches : `"*/15 * * * *"` calcule les totaux des jours clos (quelques jours par passage, les jours passés sont rattrapés seuls) et `"17 4 * * *"` purge les données trop anciennes. Reportez-les dans votre configuration.

## Mettre à jour depuis la v0.1 (rappel)

```bash
git pull
npm install
npx wrangler d1 execute sillage --remote --file worker/migrations/0002-v0.2.sql
npm run deploy
```

## Reconnaître les entreprises (désactivé par défaut)

Avec `ENTREPRISES` à `"1"` dans `wrangler.jsonc`, Sillage cherche l'entreprise derrière chaque visite, gratuitement et sans service payant :

1. une table partagée et vérifiée à la main (`worker/organisations.json`, numéro de réseau vers SIREN) ;
2. le titulaire du bloc d'adresses dans le registre public du RIPE (RDAP) ;
3. le nom de domaine de la machine (DNS inverse).

Le nom trouvé est rapproché d'un SIREN par l'[API Recherche d'entreprises](https://www.data.gouv.fr/dataservices/api-recherche-dentreprises) de l'État (gratuite, sans clé, 7 appels par seconde au plus, limite respectée par Sillage). Le résultat est gardé 30 jours par bloc d'adresses (/24), sous une empreinte du bloc : jamais l'adresse. La recherche se fait après la réponse à la balise, qui n'attend jamais.

**Ce qui part vers des tiers :** le registre du RIPE reçoit l'adresse du bloc (x.y.z.0), jamais celle du visiteur ; l'API Recherche d'entreprises reçoit un nom d'entreprise ; le DNS inverse est demandé au résolveur de Cloudflare, qui sert déjà la requête.

**Jamais une personne :** une entreprise n'est pas nommée si c'est une entreprise individuelle (donc une personne), si son effectif est nul ou inconnu, si sa diffusion est restreinte, ou si elle s'oppose à l'usage commercial de ses données (champ `opposition_diffusion_commerciale` du registre). Elle s'affiche alors « petite structure (masquée) ».

**Ce qu'il faut savoir avant de l'activer :**

- Seules les organisations qui ont leur propre réseau sont reconnues : grandes entreprises, administrations, universités, certaines ETI. Une PME connectée par Orange, Free ou SFR reste anonyme. Sur un essai de cinq adresses réelles d'organisations publiques, deux ont été nommées correctement et aucune ne l'a été à tort ; ce n'est pas une mesure de couverture.
- Rattacher une visite à une entreprise pour la prospecter va au-delà de la simple mesure d'audience exemptée de consentement par la CNIL. La base possible est l'intérêt légitime, avec information des visiteurs et droit d'opposition. **Faites valider votre usage par un juriste ou un DPO**, et complétez votre politique de confidentialité ([docs/confidentialite.md](docs/confidentialite.md)).

### Score et cible

Réglez l'entreprise idéale dans `CIBLE` (codes NAF ou leurs débuts, tranches d'effectif INSEE, codes région, pages à fort intérêt, seuil). Le score sert aux alertes ci-dessous ; l'onglet « Entreprises » de la 2.0 liste les entreprises de la période avec leurs pages vues, leurs jours de visite et leur dernière visite.

### Alertes

Déclarez des règles dans `ALERTES` : quand une entreprise reconnue voit la page indiquée avec au moins le score demandé, un message part vers le webhook (Slack, n8n, Make, votre CRM), une seule fois par jour et par règle. Format `slack` (texte) ou `json` :

```json
{ "regle": "tarifs", "site": "www.example.com", "page": "/tarifs", "date": "…",
  "entreprise": { "nom": "…", "siren": "…", "naf": "…", "effectif": "…", "commune": "…" },
  "score": { "total": 7, "max": 10, "detail": ["Activité visée (62)", "A vu /tarifs"] } }
```

Avec le secret `WEBHOOK_SECRET` (`npx wrangler secret put WEBHOOK_SECRET`), chaque message porte l'en-tête `x-sillage-signature: sha256=<HMAC du corps>`. Seules les adresses `https` publiques sont acceptées (pas de réseau interne).

### Export

Le bouton « Exporter en CSV » de l'onglet « Journal » télécharge les pages vues de la période, avec l'entreprise et son SIREN quand ils sont connus.

## Limites de l'offre gratuite de Cloudflare

100 000 requêtes par jour pour le Worker et 100 000 lignes écrites par jour dans D1 ([Workers](https://developers.cloudflare.com/workers/platform/limits/), [D1](https://developers.cloudflare.com/d1/platform/pricing/)). Une page vue coûte une requête et une ligne, plus une mise à jour à la sortie et les écritures des index ; les totaux quotidiens et les vues filtrées lisent des lignes (5 millions par jour). Comptez environ **20 000 pages vues par jour** au maximum pour l'ensemble de vos sites. Les versions 1.x annonçaient 40 000 : ce chiffre oubliait les écritures des index.

## Ce qu'il faut savoir

- **Les entreprises ne sont reconnues que si elles ont leur propre réseau.** Une PME connectée par Orange, Free ou SFR apparaît comme « opérateur grand public ». Le nom du réseau vient de Cloudflare.
- Un visiteur revenu un autre jour compte comme un nouveau visiteur : c'est le prix de l'absence de cookie.
- La ville est approximative.

## Développer

```bash
npm run build
npm run e2e:preparer   # base locale remplie de visites fictives
npm run local:essai    # Worker local sur http://localhost:8790, mot de passe essai-local-sillage
npm test               # tests unitaires et d'intégration du Worker (Node 22.5 ou plus récent)
npm run e2e            # tests de bout en bout Playwright, audit axe-core, captures
npm run verify         # tout ce qui précède, plus le poids de la balise et l'absence de clé
```

Les textes du tableau de bord sont en français ; leur traduction anglaise est dans `dashboard/src/locales/en.json` (`npm run i18n` signale tout texte non traduit).

Structure : `tag/` la balise, `worker/` le Worker (Hono), le schéma SQL, les agrégats et les migrations, `web/` le site et la page de l'application, `dashboard/` le tableau de bord (React, TanStack Router et Query, React Aria, Lingui), `shared/` les types communs, `test/` les tests, `docs/captures/` les captures clair, sombre et mobile.

## Feuille de route

- **v0.1** : balise, Worker, tableau de bord, plusieurs sites, installation documentée.
- **v0.2** : un accès par site, événements automatiques (clic sortant, téléchargement, formulaire envoyé, téléphone, e-mail, objectifs), temps de lecture actif et défilement, onglet des robots d'IA.
- **v0.3** : reconnaissance des entreprises (table partagée, RDAP, DNS inverse, rapprochement SIREN avec l'API publique Recherche d'entreprises), entreprises individuelles toujours masquées, score expliqué, alertes signées, export CSV.
- **v1.0** : module Web Vitals et erreurs, mode « avec consentement », audit d'accessibilité WCAG 2.2 AA ([docs/accessibilite.md](docs/accessibilite.md)), dossier de conformité RGPD ([docs/conformite.md](docs/conformite.md)).

- **v2.0** (cette version) : statistiques calculées par le serveur (totaux quotidiens écrits une fois, plus de limite de 20 000 lignes), comparaison de périodes, dates libres, filtres combinables dans l'adresse, carte du monde, temps réel, démonstration publique, tableau de bord en français et en anglais, site de présentation.

## Licence

Depuis la version 2.0, Sillage est distribué sous **Business Source License 1.1** ([LICENSE](LICENSE)) :

- usage gratuit, production comprise, pour mesurer les sites que vous possédez ou exploitez vous-même ;
- une licence commerciale est nécessaire pour l'installer pour des clients ou le proposer comme service hébergé ou géré (contact@kayzen-lyon.fr) ;
- chaque version passe automatiquement sous licence Apache 2.0 quatre ans après sa publication ;
- les versions 0.1.0 à 1.0.0 restent sous licence MIT.

> **À faire relire par un juriste.** Le texte de la licence et ses paramètres ont été rédigés sans avis juridique. Faites-les valider avant d'accorder une licence commerciale.

Composants tiers : [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

---

<!-- kayzen-ecosysteme -->
## Écosystème KAYZEN

Ce projet fait partie des outils publiés par [KAYZEN](https://www.kayzen-lyon.com), agence web et studio produit à Lyon (Tarek Belhadj).
Autres outils : [Kleaner](https://kleaner.kayzen-lyon.com) (nettoyeur PC) · [KAYZEN Flux](https://flux.kayzen-lyon.com) (vidéos et musiques) · [DocuSûr](https://docusur.kayzen-lyon.com) (PDF locaux) · [Kreate](https://kreate.kayzen-lyon.com) (DESIGN.md) · [Konsent](https://konsent.kayzen-lyon.com) (audit RGPD) · [Kloud](https://kloud.kayzen-lyon.com) (Telegram en lecteur) · [Sillage](https://sillage.kayzen-lyon.com) (audience sans cookie) · [Nexus](https://nexus.kayzen-lyon.com) (SEO et IA) · [Sentinel](https://sentinel.kayzen-lyon.com) (pentest IA) · [Omnillink](https://omnillink.kayzen-lyon.com) (API de liens) · [Kosmos](https://kosmos.kayzen-lyon.com) (astronomie).

Un site, une application ou un outil sur mesure ? [Parlons-en](https://www.kayzen-lyon.com/contact) · contact@kayzen-lyon.fr
