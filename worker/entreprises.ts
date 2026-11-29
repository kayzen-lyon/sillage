// Reconnaissance des entreprises, gratuite et côté serveur (activée par ENTREPRISES=1).
//
// L'adresse IP ne sert qu'en mémoire, le temps de la requête. Le registre RIPE
// ne reçoit que l'adresse du bloc (x.y.z.0) ; seul le DNS inverse, demandé au
// résolveur de Cloudflare qui sert déjà la requête, porte sur l'adresse exacte. Le résultat est
// rangé sous une empreinte du bloc d'adresses (/24 en IPv4, /48 en IPv6) :
// tous les visiteurs d'un même bureau partagent la même ligne, et l'adresse
// ne peut pas en être tirée.
//
// Cascade, de la source la plus sûre à la moins sûre :
//   1. table partagée worker/organisations.json (ASN → entreprise, vérifiée à la main) ;
//   2. RDAP du RIPE (titulaire du bloc d'adresses, données publiques) ;
//   3. DNS inverse (nom de domaine de la machine), par DNS sur HTTPS.
// Le nom trouvé est rapproché d'un SIREN par l'API publique Recherche
// d'entreprises (gratuite, sans clé, 7 appels par seconde au plus).
//
// Filtre anti-nominatif : une entreprise n'est jamais nommée si c'est une
// personne physique (entreprise individuelle), si son effectif est nul ou
// inconnu, si sa diffusion est restreinte, ou si elle s'oppose à l'usage
// commercial de ses données. Elle s'affiche alors « petite structure (masquée) ».
import partagees from "./organisations.json";
import { typeDeReseau } from "./classer";

export interface Organisation {
  statut: "entreprise" | "masquee" | "aucune";
  nom: string | null;
  siren: string | null;
  naf: string | null;
  effectif: string | null;
  categorie: string | null;
  commune: string | null;
  region: string | null;
  source: "manuel" | "rdap" | "ptr" | null;
  confiance: "haute" | "moyenne" | "faible" | null;
}

const AUCUNE: Organisation = {
  statut: "aucune",
  nom: null,
  siren: null,
  naf: null,
  effectif: null,
  categorie: null,
  commune: null,
  region: null,
  source: null,
  confiance: null,
};

const CACHE_JOURS = 30;
const APPELS_PAR_SECONDE = 7;
const API = "https://recherche-entreprises.api.gouv.fr/search";

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

/** Préfixe du bloc d'adresses : /24 en IPv4, /48 en IPv6. */
export function prefixe(ip: string): string | null {
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return ip.split(".").slice(0, 3).join(".") + ".0/24";
  if (ip.includes(":")) {
    // Développe « :: » pour garder les trois premiers groupes.
    const [gauche, droite = ""] = ip.split("::");
    const g = gauche ? gauche.split(":") : [];
    const d = droite ? droite.split(":") : [];
    const groupes = [...g, ...Array(Math.max(0, 8 - g.length - d.length)).fill("0"), ...d];
    if (groupes.length !== 8) return null;
    return groupes.slice(0, 3).map((x) => x.toLowerCase().replace(/^0+(?=.)/, "")).join(":") + "::/48";
  }
  return null;
}

/** Clé de la ligne en cache : empreinte du préfixe, jamais l'adresse. */
export async function cleOrganisation(ip: string): Promise<string | null> {
  const p = prefixe(ip);
  if (!p) return null;
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`sillage-org|${p}`))).slice(0, 20);
}

/* ── Noms ──────────────────────────────────────────────────────────────── */

const MOTS_VIDES = new Set([
  "sa", "sas", "sasu", "sarl", "eurl", "sci", "snc", "inc", "ltd", "llc", "gmbh", "ag", "bv", "nv", "spa", "plc", "co", "corp",
  "france", "fr", "de", "du", "des", "la", "le", "les", "et", "d", "l", "the", "of", "and", "group", "groupe", "net", "network",
]);

export const mots = (nom: string): string[] =>
  nom
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((m) => m.length > 1 && !MOTS_VIDES.has(m));

/**
 * Ressemblance entre le nom trouvé et les noms d'une fiche du registre (0 à 1).
 * 1 = mêmes mots. Un seul mot commun ne suffit jamais : « insa » ne doit pas
 * désigner « Alumni INSA Lyon ».
 */
export function ressemblance(trouve: string, registre: string[]): number {
  const a = new Set(mots(trouve));
  if (!a.size) return 0;
  let meilleure = 0;
  for (const nom of registre) {
    const b = new Set(mots(nom));
    if (!b.size) continue;
    const communs = [...a].filter((m) => b.has(m)).length;
    const jaccard = communs / new Set([...a, ...b]).size;
    // Tous les mots du registre retrouvés (sigle, nom court) : bonne piste si le nom trouvé n'est pas bavard.
    const inclus = communs === b.size && a.size <= b.size + 2 ? 0.75 : 0;
    // Tous les mots trouvés présents dans un nom plus long : acceptable à partir de deux mots.
    const contenu = communs === a.size && a.size >= 2 ? 0.6 : 0;
    meilleure = Math.max(meilleure, jaccard, inclus, contenu);
  }
  return meilleure;
}

/** Le nom trouvé et celui du registre désignent-ils la même entreprise ? */
export const memeNom = (trouve: string, registre: string[]) => ressemblance(trouve, registre) >= 0.6;

// Mots qui trahissent un réseau grand public ou technique, pas une entreprise cliente.
const GENERIQUE = /dynamic|dyn|pool|dsl|adsl|vdsl|ftth|fttb|cable|residential|resident|customers?|clients?|subscribers?|broadband|mobile|infrastructure|backbone|nat|cgn|pppoe|wifi|hotspot/i;

/** Nom candidat tiré d'une réponse RDAP, ou null. */
export function nomRdap(rdap: {
  name?: string;
  remarks?: { description?: string[] }[];
  entities?: { roles?: string[]; vcardArray?: [string, [string, unknown, string, string][]] }[];
}): string | null {
  const candidats: string[] = [];
  const remarque = rdap.remarks?.[0]?.description?.join(" ") ?? "";
  // Le RIPE recopie parfois l'ancien objet : on s'arrête avant.
  const descr = remarque.split(/\*{2,}|netname:|descr:/i)[0]?.trim();
  if (descr) candidats.push(descr);
  for (const e of rdap.entities ?? []) {
    if (!e.roles?.some((r) => r === "administrative" || r === "registrant")) continue;
    const fn = e.vcardArray?.[1]?.find((x) => x[0] === "fn")?.[3];
    if (typeof fn === "string" && !/-MNT$|-RIPE$/i.test(fn)) candidats.push(fn);
  }
  if (rdap.name) candidats.push(rdap.name.replace(/^[A-Z]{2}-/, "").replace(/-\d+$/, "").replace(/-/g, " "));
  return (
    candidats.find((c) => c.length >= 3 && c.length <= 120 && !GENERIQUE.test(c) && ["entreprise", "inconnu"].includes(typeDeReseau(c))) ?? null
  );
}

// Domaines des opérateurs grand public : leur DNS inverse ne dit rien de l'entreprise.
const DOMAINES_OPERATEURS = /(^|\.)(orange\.fr|wanadoo\.fr|francetelecom\.net|sfr\.net|sfr\.fr|neufbox\.fr|free\.fr|proxad\.net|freebox\.fr|bbox\.fr|bouyguestelecom\.fr|numericable\.fr|completel\.net|red-?by-?sfr\.fr|lafibre\.info|amazonaws\.com|googleusercontent\.com|cloudfront\.net|akamaitechnologies\.com|ovh\.net|your-server\.de)$/i;

/** Nom de domaine utile tiré d'un nom de machine (DNS inverse), ou null. */
export function domainePtr(hote: string): string | null {
  const h = hote.replace(/\.$/, "").toLowerCase();
  if (!h.includes(".") || GENERIQUE.test(h) || /\d+[-.]\d+[-.]\d+/.test(h) || DOMAINES_OPERATEURS.test(h)) return null;
  const parties = h.split(".");
  return parties.slice(-2).join(".");
}

/* ── Sources ───────────────────────────────────────────────────────────── */

type Recherche = (url: string, init?: RequestInit) => Promise<Response>;

async function lireJson<T>(rechercher: Recherche, url: string, init?: RequestInit): Promise<T | null> {
  try {
    const r = await rechercher(url, { ...init, signal: AbortSignal.timeout(4000) });
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
}

async function dnsInverse(ip: string, rechercher: Recherche): Promise<string | null> {
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return null;
  const nom = ip.split(".").reverse().join(".") + ".in-addr.arpa";
  const r = await lireJson<{ Answer?: { type: number; data: string }[] }>(
    rechercher,
    `https://cloudflare-dns.com/dns-query?name=${nom}&type=PTR`,
    { headers: { accept: "application/dns-json" } },
  );
  return r?.Answer?.find((a) => a.type === 12)?.data ?? null;
}

/** Réserve un appel à l'API Recherche d'entreprises ; false si la seconde est pleine. */
async function reserverAppel(db: D1Database): Promise<boolean> {
  const seconde = new Date().toISOString().slice(0, 19);
  const ligne = await db
    .prepare("INSERT INTO quota_api (seconde, n) VALUES (?, 1) ON CONFLICT(seconde) DO UPDATE SET n = n + 1 RETURNING n")
    .bind(seconde)
    .first<{ n: number }>();
  return (ligne?.n ?? 1) <= APPELS_PAR_SECONDE;
}

interface ResultatRegistre {
  siren: string;
  nom_complet?: string;
  nom_raison_sociale?: string | null;
  sigle?: string | null;
  nature_juridique?: string | null;
  activite_principale?: string | null;
  tranche_effectif_salarie?: string | null;
  categorie_entreprise?: string | null;
  etat_administratif?: string | null;
  statut_diffusion?: string | null;
  opposition_diffusion_commerciale?: boolean | null;
  siege?: { libelle_commune?: string | null; region?: string | null };
}

/** Une entreprise peut-elle être nommée ? (filtre anti-nominatif) */
export function nommable(r: ResultatRegistre): boolean {
  const personnePhysique = (r.nature_juridique ?? "").startsWith("1");
  const effectifInconnu = !r.tranche_effectif_salarie || r.tranche_effectif_salarie === "NN" || r.tranche_effectif_salarie === "00";
  const diffusionRestreinte = r.statut_diffusion != null && r.statut_diffusion !== "O";
  return !personnePhysique && !effectifInconnu && !diffusionRestreinte && r.opposition_diffusion_commerciale !== true;
}

function versOrganisation(r: ResultatRegistre, source: Organisation["source"], confiance: Organisation["confiance"]): Organisation {
  if (!nommable(r)) return { ...AUCUNE, statut: "masquee", source, confiance };
  return {
    statut: "entreprise",
    nom: r.nom_complet ?? r.nom_raison_sociale ?? null,
    siren: r.siren,
    naf: r.activite_principale ?? null,
    effectif: r.tranche_effectif_salarie ?? null,
    categorie: r.categorie_entreprise ?? null,
    commune: r.siege?.libelle_commune ?? null,
    region: r.siege?.region ?? null,
    source,
    confiance,
  };
}

/** Rapproche un nom d'un SIREN. undefined = quota atteint, à réessayer plus tard. */
async function chercherSiren(nom: string, db: D1Database, rechercher: Recherche, seuil = 0.6): Promise<ResultatRegistre | null | undefined> {
  if (!(await reserverAppel(db))) return undefined;
  const r = await lireJson<{ results?: ResultatRegistre[] }>(rechercher, `${API}?q=${encodeURIComponent(nom)}&per_page=5&etat_administratif=A`, {
    headers: { "user-agent": "sillage (https://github.com/kayzen-lyon/sillage)" },
  });
  // La fiche qui ressemble le plus, pas la première venue.
  let meilleure: ResultatRegistre | null = null;
  let note = seuil;
  for (const x of r?.results ?? []) {
    const n = ressemblance(nom, [x.nom_complet ?? "", x.nom_raison_sociale ?? "", x.sigle ?? ""]);
    if (n > note || (n === note && !meilleure)) {
      meilleure = x;
      note = n;
    }
  }
  return meilleure;
}

async function siren(siren: string, db: D1Database, rechercher: Recherche): Promise<ResultatRegistre | null | undefined> {
  if (!(await reserverAppel(db))) return undefined;
  const r = await lireJson<{ results?: ResultatRegistre[] }>(rechercher, `${API}?q=${siren}&per_page=1`, {
    headers: { "user-agent": "sillage (https://github.com/kayzen-lyon/sillage)" },
  });
  return r?.results?.find((x) => x.siren === siren) ?? null;
}

/** Cascade complète pour une adresse. undefined = rien de sûr maintenant (quota) : ne rien mettre en cache. */
export async function resoudre(
  ip: string,
  asn: number | null,
  reseau: string | null,
  db: D1Database,
  rechercher: Recherche = fetch,
): Promise<Organisation | undefined> {
  const type = typeDeReseau(reseau);
  if (type === "hebergeur" || type === "relais") return AUCUNE;

  // 1. Table partagée, vérifiée à la main.
  const manuel = asn !== null ? (partagees as Record<string, { siren: string }>)[String(asn)] : undefined;
  if (manuel) {
    const r = await siren(manuel.siren, db, rechercher);
    if (r === undefined) return undefined;
    if (r) return versOrganisation(r, "manuel", "haute");
  }

  // 2. Titulaire du bloc d'adresses (RDAP). Le registre ne reçoit que l'adresse du
  //    bloc (x.y.z.0, ou le début du /48), jamais celle du visiteur.
  const bloc = prefixe(ip)?.split("/")[0];
  const rdap = !bloc ? null : await lireJson<Parameters<typeof nomRdap>[0]>(rechercher, `https://rdap.db.ripe.net/ip/${bloc}`, {
    headers: { accept: "application/rdap+json" },
  });
  const nom = rdap ? nomRdap(rdap) : null;
  if (nom) {
    const r = await chercherSiren(nom, db, rechercher);
    if (r === undefined) return undefined;
    if (r) return versOrganisation(r, "rdap", "moyenne");
  }

  // 3. Nom de domaine de la machine (DNS inverse).
  const hote = await dnsInverse(ip, rechercher);
  const domaine = hote ? domainePtr(hote) : null;
  if (domaine) {
    // Piste la plus fragile : on exige une correspondance plus forte (mieux vaut aucun nom qu'un faux).
    const r = await chercherSiren(domaine.split(".")[0].replace(/-/g, " "), db, rechercher, 0.75);
    if (r === undefined) return undefined;
    if (r) return versOrganisation(r, "ptr", "faible");
  }
  return AUCUNE;
}

/** Ligne en cache encore valable, ou null. */
export async function enCache(cle: string, db: D1Database): Promise<Organisation | null> {
  return db
    .prepare(
      `SELECT statut, nom, siren, naf, effectif, categorie, commune, region, source, confiance FROM organisations WHERE cle = ? AND date > datetime('now', '-${CACHE_JOURS} days')`,
    )
    .bind(cle)
    .first<Organisation>();
}

export async function memoriser(cle: string, o: Organisation, db: D1Database): Promise<void> {
  await db
    .prepare(
      "INSERT OR REPLACE INTO organisations (cle, date, statut, nom, siren, naf, effectif, categorie, commune, region, source, confiance) VALUES (?, datetime('now'), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(cle, o.statut, o.nom, o.siren, o.naf, o.effectif, o.categorie, o.commune, o.region, o.source, o.confiance)
    .run();
}
