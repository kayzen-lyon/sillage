// Conformité, générée à partir de la configuration réelle de l'installation :
//   - fiche du registre des traitements (article 30 du RGPD) et paragraphe de politique
//     de confidentialité, en français et en anglais ;
//   - durée de conservation réglable depuis le tableau de bord (1 à 25 mois) ;
//   - journal d'audit des actions sensibles (connexions, exports, suppressions, réglages) ;
//   - suppression des données d'un site sur une période, éventuellement d'une seule page.
// Ces textes décrivent l'outil ; ils ne remplacent pas l'avis d'un juriste ou d'un DPO.

export interface Configuration {
  conservation: number;
  entreprises: boolean;
  contact: boolean;
  ia: boolean;
  vitesse: boolean;
  comportement: boolean;
  exclusions: boolean;
}

export interface Rubrique {
  rubrique: string;
  contenu: string;
}

export function registre(c: Configuration, langue: "fr" | "en"): Rubrique[] {
  const fr = langue === "fr";
  const donnees = [
    fr
      ? "page consultée, provenance (domaine), campagne, pays, région et ville approximatifs, réseau d'accès, type d'appareil, navigateur et système, durée de lecture, défilement, empreinte du jour non réversible"
      : "page viewed, referrer (domain), campaign, approximate country, region and city, access network, device type, browser and system, reading time, scroll depth, non-reversible daily hash",
    c.vitesse ? (fr ? "vitesse d'affichage et erreurs techniques des pages (module v.js)" : "page display speed and technical errors (v.js module)") : null,
    c.comportement
      ? fr
        ? "position arrondie des clics, liens internes suivis, paliers de lecture des vidéos, nombre de copies, impressions et partages (module c.js)"
        : "rounded click positions, internal links followed, video milestones, number of copies, prints and shares (c.js module)"
      : null,
    c.entreprises ? (fr ? "nom, SIREN, NAF, taille et commune d'une personne morale employeuse" : "name, SIREN, NAF code, size and town of an employing legal entity") : null,
  ].filter(Boolean);
  return [
    { rubrique: fr ? "Finalité" : "Purpose", contenu: fr ? "Mesurer la fréquentation du site et le parcours des visiteurs, pour le seul compte de l'éditeur." : "Measure site traffic and visitor journeys, solely on behalf of the publisher." },
    {
      rubrique: fr ? "Base légale" : "Legal basis",
      contenu: fr
        ? `Intérêt légitime ; mesure d'audience exemptée de consentement selon les conditions de la CNIL.${c.entreprises ? " Reconnaissance des entreprises : intérêt légitime, à documenter par une mise en balance écrite." : ""}`
        : `Legitimate interest; audience measurement exempt from consent under the CNIL conditions.${c.entreprises ? " Company recognition: legitimate interest, to be documented in a written balancing test." : ""}`,
    },
    { rubrique: fr ? "Personnes concernées" : "Data subjects", contenu: fr ? "Visiteurs du site." : "Site visitors." },
    { rubrique: fr ? "Données" : "Data", contenu: `${donnees.join(" ; ")}.` },
    {
      rubrique: fr ? "Données jamais enregistrées" : "Data never recorded",
      contenu: fr
        ? `Adresse IP, User-Agent complet, contenu des formulaires, cookie, empreinte du navigateur.${c.exclusions ? " Identifiants glissés dans les adresses masqués avant enregistrement." : ""}`
        : `IP address, full User-Agent, form contents, cookie, browser fingerprint.${c.exclusions ? " Identifiers slipped into addresses masked before recording." : ""}`,
    },
    {
      rubrique: fr ? "Durée de conservation" : "Retention",
      contenu: fr
        ? `Pages vues et événements : ${c.conservation} mois. Totaux par jour sans empreinte : 25 mois. Clé de l'empreinte : effacée chaque jour.${c.contact ? " Messages du formulaire de contact : 3 ans." : ""}`
        : `Page views and events: ${c.conservation} months. Daily totals without hash: 25 months. Hash key: erased every day.${c.contact ? " Contact form messages: 3 years." : ""}`,
    },
    { rubrique: fr ? "Destinataires" : "Recipients", contenu: fr ? "L'éditeur du site et les personnes qu'il autorise." : "The site publisher and the people they authorise." },
    {
      rubrique: fr ? "Sous-traitants" : "Processors",
      contenu: fr
        ? `Cloudflare (Workers, base D1 en Europe)${c.ia ? ", Workers AI de Cloudflare pour les résumés (aucune donnée personnelle transmise)" : ""}${c.entreprises ? ", RIPE NCC (adresse du bloc seulement), API Recherche d'entreprises" : ""}.`
        : `Cloudflare (Workers, D1 database in Europe)${c.ia ? ", Cloudflare Workers AI for summaries (no personal data sent)" : ""}${c.entreprises ? ", RIPE NCC (block address only), French company search API" : ""}.`,
    },
    {
      rubrique: fr ? "Transferts hors de l'Union européenne" : "Transfers outside the EU",
      contenu: fr ? "Cloudflare, société américaine : clauses contractuelles types et Data Privacy Framework." : "Cloudflare, a US company: standard contractual clauses and the Data Privacy Framework.",
    },
    {
      rubrique: fr ? "Sécurité" : "Security",
      contenu: fr
        ? "Accès par mot de passe, double vérification de l'administrateur, session signée (HttpOnly, Secure, SameSite=Strict), essais limités, journal d'audit, aucune clé dans le code."
        : "Password access, two-step verification for the administrator, signed session (HttpOnly, Secure, SameSite=Strict), limited attempts, audit log, no key in the code.",
    },
  ];
}

export function paragraphe(c: Configuration, langue: "fr" | "en"): string {
  if (langue === "en") {
    return [
      `Cookieless website statistics. To measure traffic, we record for each page view: the approximate city and internet access network determined by our host, the device and browser type, the page viewed, the time spent, the referring site and the link campaign. To link page views within a single day, our server computes a hash from your IP address and browser with a key drawn at random every day and erased the next day: your IP address is not stored and nothing is placed on your device. Legal basis: our legitimate interest in measuring traffic. Data kept for ${c.conservation} months. You can object with the button below; the Global Privacy Control signal is also respected.`,
      c.vitesse ? "We also measure page display speed and responsiveness, and the technical errors they encounter in your browser, unlinked to your visit." : "",
      c.comportement ? "We also count where clicks land on a page (rounded position), which internal links are followed and how far videos are watched, without ever recording your session or anything you type." : "",
      c.entreprises
        ? "From the address block of your connection, we also look up the organisation that holds it in public registries. Only the name of an employing legal entity is kept; sole traders are never named. Legal basis: our legitimate interest in knowing which organisations are interested in our services."
        : "",
    ]
      .filter(Boolean)
      .join(" ");
  }
  return [
    `Statistiques de fréquentation sans cookie. Pour mesurer la fréquentation du site, nous enregistrons pour chaque page vue : la ville approximative et le réseau d'accès à Internet déduits par notre hébergeur, le type d'appareil et de navigateur, la page consultée, le temps passé, le site de provenance et la campagne d'un lien. Pour relier les pages vues au cours d'une même journée, notre serveur calcule une empreinte à partir de votre adresse IP et de votre navigateur, avec une clé tirée au hasard chaque jour et effacée le lendemain : votre adresse IP n'est pas enregistrée et rien n'est déposé sur votre appareil. Fondement : notre intérêt légitime à mesurer la fréquentation du site. Données conservées ${c.conservation} mois. Vous pouvez vous y opposer avec le bouton ci-dessous ; le signal Global Privacy Control est aussi respecté.`,
    c.vitesse ? "Nous mesurons aussi la vitesse d'affichage et la réactivité des pages, et les erreurs techniques qu'elles rencontrent dans votre navigateur, sans lien avec votre visite." : "",
    c.comportement ? "Nous comptons aussi où les clics tombent sur une page (position arrondie), quels liens internes sont suivis et jusqu'où les vidéos sont regardées, sans jamais enregistrer votre session ni ce que vous saisissez." : "",
    c.entreprises
      ? "Nous cherchons aussi, à partir du bloc d'adresses de votre connexion, l'organisation qui en est titulaire dans les registres publics. Seul le nom d'une personne morale employeuse est retenu ; les entrepreneurs individuels ne sont jamais nommés. Fondement : notre intérêt légitime à connaître les organisations qui s'intéressent à nos services."
      : "",
  ]
    .filter(Boolean)
    .join(" ");
}

/** Durée de conservation : réglage du tableau de bord s'il existe, sinon RETENTION_MONTHS. */
export async function conservationEffective(db: D1Database, parDefaut: number): Promise<number> {
  const l = await db.prepare("SELECT valeur FROM etat WHERE cle = 'conservation'").first<{ valeur: string }>();
  const n = Number(l?.valeur);
  return Number.isInteger(n) && n >= 1 && n <= 25 ? n : parDefaut;
}

export async function journaliser(db: D1Database, action: string, detail: string): Promise<void> {
  await db.prepare("INSERT INTO audit (action, detail) VALUES (?, ?)").bind(action.slice(0, 40), detail.slice(0, 300)).run();
}

export async function lireAudit(db: D1Database, limite = 100) {
  const { results } = await db.prepare("SELECT date, action, detail FROM audit ORDER BY id DESC LIMIT ?").bind(limite).all<{ date: string; action: string; detail: string }>();
  return results;
}

const JOUR = /^\d{4}-\d{2}-\d{2}$/;

/** Demande de suppression validée, ou message d'erreur. */
export function lireSuppression(b: unknown, sites: string[]): { site: string; de: string; a: string; page: string | null } | string {
  const x = (b ?? {}) as Record<string, unknown>;
  const site = typeof x.site === "string" ? x.site.toLowerCase() : "";
  const de = typeof x.de === "string" ? x.de : "";
  const a = typeof x.a === "string" ? x.a : "";
  const page = typeof x.page === "string" && x.page.trim() ? x.page.trim() : null;
  if (!sites.includes(site)) return "Site inconnu.";
  if (!JOUR.test(de) || !JOUR.test(a) || de > a) return "Période invalide.";
  if (page !== null && (!page.startsWith("/") || page.length > 300)) return "La page doit commencer par « / ».";
  return { site, de, a, page };
}

/** Efface les données d'un site sur [de, a] (une seule page si précisée). Renvoie le nombre de lignes. */
export async function supprimer(db: D1Database, d: { site: string; de: string; a: string; page: string | null }): Promise<number> {
  const debut = `${d.de} 00:00:00`;
  const fin = `${d.a} 23:59:59`;
  const parPage = d.page ? " AND page = ?" : "";
  const v = d.page ? [d.site, debut, fin, d.page] : [d.site, debut, fin];
  const tables = ["visites", "evenements", "performances", "robots_ia"];
  const lots = tables.map((t) => db.prepare(`DELETE FROM ${t} WHERE site = ? AND date >= ? AND date <= ?${parPage}`).bind(...v));
  // Totaux par jour : effacés sur la période ; pour une seule page, ses lignes par page.
  if (d.page) lots.push(db.prepare("DELETE FROM agregats WHERE site = ? AND jour >= ? AND jour <= ? AND dim IN ('page', 'entree') AND valeur = ?").bind(d.site, d.de, d.a, d.page));
  else {
    lots.push(db.prepare("DELETE FROM agregats WHERE site = ? AND jour >= ? AND jour <= ?").bind(d.site, d.de, d.a));
    lots.push(db.prepare("DELETE FROM jours WHERE site = ? AND jour >= ? AND jour <= ?").bind(d.site, d.de, d.a));
  }
  const resultats = await db.batch(lots);
  return resultats.reduce((s, r) => s + ((r as { meta?: { changes?: number } }).meta?.changes ?? 0), 0);
}
