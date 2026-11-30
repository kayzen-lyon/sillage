// Qualité du site, vérifiée par le Worker lui-même (aucun service tiers payant) :
//   - disponibilité : la page d'accueil est demandée toutes les 15 minutes ;
//   - chaque jour, jusqu'à 6 pages du plan du site (sitemap.xml) sont analysées : code
//     HTTP, temps de réponse, poids du HTML, nombre de scripts, feuilles de style et
//     images, images sans texte alternatif, titre, description, canonical, h1, langue ;
//   - échéance du nom de domaine, lue dans le registre public RDAP de son extension.
// La démonstration n'a pas d'adresse réelle : ses vérifications portent sur DEMO_HOTE.

export const PAGES_ANALYSEES = 6;
const DELAI = 8000;

export interface Analyse {
  statut: number;
  octets: number;
  duree: number;
  scripts: number;
  styles: number;
  images: number;
  sans_alt: number;
  titre: string | null;
  description: string | null;
  canonical: string | null;
  h1: number;
  langue: string | null;
}

const attribut = (balise: string, nom: string) => {
  const m = new RegExp(`\\s${nom}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(balise);
  return m ? (m[1] ?? m[2] ?? m[3] ?? "").trim() : null;
};
const balises = (html: string, nom: string) => html.match(new RegExp(`<${nom}\\b[^>]*>`, "gi")) ?? [];
const decoder = (s: string) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

/** Lecture du HTML d'une page (expressions simples : suffisant pour ces repères). */
export function analyser(html: string, statut: number, duree: number): Analyse {
  const sansCommentaires = html.replace(/<!--[\s\S]*?-->/g, "");
  const metas = balises(sansCommentaires, "meta");
  const liens = balises(sansCommentaires, "link");
  const imgs = balises(sansCommentaires, "img");
  const titre = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(sansCommentaires)?.[1];
  const description = metas.find((m) => attribut(m, "name")?.toLowerCase() === "description");
  const canonical = liens.find((l) => attribut(l, "rel")?.toLowerCase() === "canonical");
  return {
    statut,
    octets: new TextEncoder().encode(html).length,
    duree,
    scripts: balises(sansCommentaires, "script").filter((s) => attribut(s, "src")).length,
    styles: liens.filter((l) => attribut(l, "rel")?.toLowerCase() === "stylesheet").length,
    images: imgs.length,
    sans_alt: imgs.filter((i) => attribut(i, "alt") === null).length,
    titre: titre ? decoder(titre).slice(0, 300) : null,
    description: description ? decoder(attribut(description, "content") ?? "").slice(0, 400) || null : null,
    canonical: canonical ? (attribut(canonical, "href") ?? null) : null,
    h1: balises(sansCommentaires, "h1").length,
    langue: attribut(balises(sansCommentaires, "html")[0] ?? "", "lang"),
  };
}

export interface Controle {
  id: string;
  ok: boolean;
}

/** Contrôles SEO et accessibilité d'une page analysée ; le score est la part de contrôles réussis. */
export function controles(a: Pick<Analyse, "statut" | "titre" | "description" | "canonical" | "h1" | "langue" | "sans_alt" | "octets">): { score: number; liste: Controle[] } {
  const longueur = (s: string | null) => (s ?? "").length;
  const liste: Controle[] = [
    { id: "statut", ok: a.statut >= 200 && a.statut < 300 },
    { id: "titre", ok: longueur(a.titre) >= 10 && longueur(a.titre) <= 65 },
    { id: "description", ok: longueur(a.description) >= 50 && longueur(a.description) <= 160 },
    { id: "canonical", ok: !!a.canonical },
    { id: "h1", ok: a.h1 === 1 },
    { id: "langue", ok: !!a.langue },
    { id: "alt", ok: a.sans_alt === 0 },
    { id: "poids", ok: a.octets <= 200_000 },
  ];
  return { score: Math.round((liste.filter((c) => c.ok).length / liste.length) * 100), liste };
}

/** Hôte réellement vérifié pour un site (la démonstration pointe vers DEMO_HOTE). */
export const hoteDe = (site: string, demo: string | undefined, demoHote: string | undefined) => (site === demo ? (demoHote?.trim() ?? null) : site);

async function demander(url: string, envoyer: typeof fetch): Promise<{ statut: number; duree: number; texte: string }> {
  const debut = Date.now();
  try {
    const r = await envoyer(url, { headers: { "user-agent": "Sillage-qualite (+https://sillage.kayzen-lyon.com)" }, redirect: "follow", signal: AbortSignal.timeout(DELAI) });
    const texte = (r.headers.get("content-type") ?? "").includes("html") || url.endsWith(".xml") ? await r.text() : "";
    return { statut: r.status, duree: Date.now() - debut, texte };
  } catch {
    return { statut: 0, duree: Date.now() - debut, texte: "" };
  }
}

/** Toutes les 15 minutes : la page d'accueil de chaque site répond-elle ? Une seule écriture. */
export async function verifierDisponibilite(db: D1Database, sites: { site: string; hote: string }[], envoyer: typeof fetch = fetch): Promise<void> {
  if (!sites.length) return;
  const mesures = await Promise.all(sites.map(async (s) => ({ site: s.site, ...(await demander(`https://${s.hote}/`, envoyer)) })));
  await db
    .prepare("INSERT INTO disponibilite (site, statut, duree) SELECT json_extract(value, '$.site'), json_extract(value, '$.statut'), json_extract(value, '$.duree') FROM json_each(?)")
    .bind(JSON.stringify(mesures.map(({ site, statut, duree }) => ({ site, statut, duree }))))
    .run();
}

/** Pages à analyser : celles du plan du site, sur le même hôte, accueil en premier. */
export function pagesDuPlan(xml: string, hote: string): string[] {
  const pages = new Set<string>(["/"]);
  for (const m of xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)) {
    try {
      const u = new URL(m[1]);
      if (u.host === hote && !/\.(xml|pdf|jpg|png|webp|avif|svg)$/i.test(u.pathname)) pages.add(u.pathname);
    } catch {
      /* adresse illisible : ignorée */
    }
    if (pages.size >= PAGES_ANALYSEES) break;
  }
  return [...pages];
}

/** Suffixes publics à deux niveaux les plus courants ; ailleurs, les deux derniers labels. */
const SUFFIXES_DOUBLES = new Set(["co.uk", "org.uk", "ac.uk", "gouv.fr", "asso.fr", "com.fr", "co.jp", "com.au", "net.au", "com.br", "co.nz", "com.mx", "com.tr", "co.za"]);

/** Nom de domaine enregistré d'un hôte : sillage.kayzen-lyon.com → kayzen-lyon.com. */
export function domaineEnregistrable(hote: string): string {
  const labels = hote.toLowerCase().split(".").filter(Boolean);
  const n = SUFFIXES_DOUBLES.has(labels.slice(-2).join(".")) ? 3 : 2;
  return labels.slice(-n).join(".");
}

/** Adresse RDAP du registre d'une extension, d'après l'annuaire officiel de l'IANA. */
export function registreRdap(annuaire: unknown, domaine: string): string | null {
  const extension = domaine.split(".").pop() ?? "";
  const services = (annuaire as { services?: [string[], string[]][] })?.services ?? [];
  const base = services.find(([extensions]) => extensions.includes(extension))?.[1]?.find((u) => u.startsWith("https://"));
  return base ? `${base.replace(/\/?$/, "/")}domain/${domaine}` : null;
}

/** Échéance d'un domaine : annuaire IANA, puis registre de l'extension (Verisign, AFNIC…). */
export async function lireEcheance(domaine: string, envoyer: typeof fetch = fetch): Promise<string | null> {
  const entetes = { accept: "application/rdap+json", "user-agent": "Sillage-qualite (+https://sillage.kayzen-lyon.com)" };
  try {
    const annuaire = await envoyer("https://data.iana.org/rdap/dns.json", { headers: entetes, signal: AbortSignal.timeout(DELAI) });
    const url = annuaire.ok ? registreRdap(await annuaire.json(), domaine) : null;
    if (!url) return null;
    const r = await envoyer(url, { headers: entetes, redirect: "follow", signal: AbortSignal.timeout(DELAI) });
    return r.ok ? echeanceRdap(await r.json()) : null;
  } catch {
    return null;
  }
}

/** Échéance d'un nom de domaine dans une réponse RDAP (événement « expiration »). */
export function echeanceRdap(json: unknown): string | null {
  const evenements = (json as { events?: { eventAction?: string; eventDate?: string }[] })?.events ?? [];
  const e = evenements.find((x) => x.eventAction === "expiration")?.eventDate;
  return e && !Number.isNaN(Date.parse(e)) ? new Date(e).toISOString().slice(0, 10) : null;
}

/** Une fois par jour : analyse des pages et échéance du domaine de chaque site. */
export async function analyserSites(db: D1Database, sites: { site: string; hote: string }[], envoyer: typeof fetch = fetch): Promise<void> {
  const lignes: (Analyse & { site: string; page: string })[] = [];
  const echeances: [string, string][] = [];
  for (const { site, hote } of sites) {
    const plan = await demander(`https://${hote}/sitemap.xml`, envoyer);
    const pages = pagesDuPlan(plan.statut === 200 ? plan.texte : "", hote);
    const analyses = await Promise.all(pages.map(async (page) => ({ page, r: await demander(`https://${hote}${page}`, envoyer) })));
    for (const { page, r } of analyses) lignes.push({ site, page, ...analyser(r.texte, r.statut, r.duree) });
    // Registre injoignable : échéance relue le lendemain.
    const echeance = await lireEcheance(domaineEnregistrable(hote), envoyer);
    if (echeance) echeances.push([site, echeance]);
  }
  const lots: D1PreparedStatement[] = [];
  if (lignes.length) {
    const champs = ["site", "page", "statut", "octets", "duree", "scripts", "styles", "images", "sans_alt", "titre", "description", "canonical", "h1", "langue"] as const;
    lots.push(
      db
        .prepare(
          `INSERT INTO qualite_pages (${champs.join(", ")}, date) SELECT ${champs.map((c) => `json_extract(value, '$.${c}')`).join(", ")}, datetime('now') FROM json_each(?)
           WHERE true ON CONFLICT (site, page) DO UPDATE SET ${champs.slice(2).map((c) => `${c} = excluded.${c}`).join(", ")}, date = excluded.date`,
        )
        .bind(JSON.stringify(lignes)),
    );
  }
  for (const [site, echeance] of echeances) lots.push(db.prepare("INSERT INTO etat (cle, valeur) VALUES (?, ?) ON CONFLICT (cle) DO UPDATE SET valeur = excluded.valeur").bind(`domaine:${site}`, echeance));
  if (lots.length) await db.batch(lots);
}

/** Lecture pour le tableau de bord. */
export async function lireQualite(db: D1Database, site: string, maintenant = Date.now()) {
  const depuis = (jours: number) => new Date(maintenant - jours * 86400_000).toISOString().slice(0, 19).replace("T", " ");
  const [jour, mois, dernier, incidents, pages, domaine, vitesse, lentes, erreurs] = await Promise.all([
    db.prepare("SELECT COUNT(*) AS n, SUM(statut BETWEEN 200 AND 399) AS ok FROM disponibilite WHERE site = ? AND date >= ?").bind(site, depuis(1)).first<{ n: number; ok: number }>(),
    db.prepare("SELECT COUNT(*) AS n, SUM(statut BETWEEN 200 AND 399) AS ok, CAST(AVG(duree) AS INTEGER) AS duree FROM disponibilite WHERE site = ? AND date >= ?").bind(site, depuis(30)).first<{ n: number; ok: number; duree: number | null }>(),
    db.prepare("SELECT date, statut, duree FROM disponibilite WHERE site = ? ORDER BY id DESC LIMIT 1").bind(site).first<{ date: string; statut: number; duree: number }>(),
    db.prepare("SELECT date, statut FROM disponibilite WHERE site = ? AND date >= ? AND NOT (statut BETWEEN 200 AND 399) ORDER BY id DESC LIMIT 10").bind(site, depuis(30)).all<{ date: string; statut: number }>(),
    db.prepare("SELECT * FROM qualite_pages WHERE site = ? ORDER BY page").bind(site).all<Analyse & { page: string; date: string }>(),
    db.prepare("SELECT valeur FROM etat WHERE cle = ?").bind(`domaine:${site}`).first<{ valeur: string }>(),
    db
      .prepare("SELECT COALESCE(appareil, 'inconnu') AS appareil, COALESCE(pays, '') AS pays, lcp FROM performances WHERE site = ? AND date >= ? AND lcp IS NOT NULL LIMIT 5000")
      .bind(site, depuis(30))
      .all<{ appareil: string; pays: string; lcp: number }>(),
    db
      .prepare(
        `SELECT p.page AS page, COUNT(*) AS mesures, (SELECT COUNT(*) FROM visites v WHERE v.site = p.site AND v.page = p.page AND v.date >= ? AND v.robot = 0) AS vues
         FROM performances p WHERE p.site = ? AND p.date >= ? AND p.lcp > 2500 GROUP BY p.page ORDER BY vues DESC LIMIT 8`,
      )
      .bind(depuis(30), site, depuis(30))
      .all<{ page: string; mesures: number; vues: number }>(),
    db
      .prepare("SELECT COALESCE(cible, '') AS message, page, COUNT(*) AS n, MAX(date) AS derniere FROM evenements WHERE site = ? AND type = 'erreur' AND date >= ? GROUP BY cible, page ORDER BY n DESC LIMIT 15")
      .bind(site, depuis(30))
      .all<{ message: string; page: string; n: number; derniere: string }>(),
  ]);
  const p75 = (v: number[]) => {
    if (!v.length) return null;
    const s = [...v].sort((a, b) => a - b);
    return s[Math.min(s.length - 1, Math.ceil(s.length * 0.75) - 1)];
  };
  const grouper = (cle: "appareil" | "pays") => {
    const m = new Map<string, number[]>();
    for (const l of vitesse.results) m.set(l[cle], [...(m.get(l[cle]) ?? []), l.lcp]);
    return [...m.entries()].map(([valeur, v]) => ({ valeur, lcp: p75(v), mesures: v.length })).sort((a, b) => b.mesures - a.mesures).slice(0, 8);
  };
  return {
    disponibilite: {
      jour: jour?.n ? (jour.ok ?? 0) / jour.n : null,
      mois: mois?.n ? (mois.ok ?? 0) / mois.n : null,
      dureeMoyenne: mois?.duree ?? null,
      derniere: dernier ?? null,
      incidents: incidents.results,
    },
    domaine: domaine?.valeur ?? null,
    pages: pages.results.map((p) => ({ ...p, ...controles(p) })),
    vitesse: { appareils: grouper("appareil"), pays: grouper("pays") },
    lentes: lentes.results,
    erreurs: erreurs.results,
  };
}
