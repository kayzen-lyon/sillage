// Sillage — Worker Cloudflare.
//   POST /api/collect   page vue, sortie de page ou événement, envoyés par la balise
//                       (public, domaines de ALLOWED_SITES seulement)
//   POST /api/hit       passage d'un robot d'IA, signalé par le serveur du site (clé HIT_KEY)
//   POST /api/login     connexion au tableau de bord (cookie de session)
//   POST /api/logout
//   GET  /api/data      pages vues, événements, robots d'IA et entreprises de la période (session)
//   GET  /api/export    les mêmes pages vues en CSV (session requise)
// Tout le reste (tableau de bord, balise /s.js) est servi depuis dist/.
//
// L'adresse IP n'est jamais enregistrée. Avec le navigateur et le site, elle
// entre dans l'empreinte du jour : SHA-256(sel du jour | site | IP | User-Agent).
// Le sel est tiré au hasard chaque jour et effacé le lendemain.
import { lireCible } from "../shared/score";
import { TYPES_EVENEMENT, type Donnees, type Evenement, type OrganisationVue, type PageVue, type PassageRobot, type Performance, type TypeEvenement } from "../shared/types";
import { declencher, lireRegles } from "./alertes";
import { cleOrganisation, enCache, memoriser, resoudre } from "./entreprises";
import { lireAppareil, robotIA, sitesAutorises, typeDeReseau } from "./classer";

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  ALLOWED_SITES?: string;
  RETENTION_MONTHS?: string;
  /** Secret : accès à tous les sites (`wrangler secret put DASHBOARD_PASSWORD`). */
  DASHBOARD_PASSWORD?: string;
  /** Secret optionnel : accès limité à un site, en JSON {"www.a.fr": "mot de passe"}. */
  SITE_PASSWORDS?: string;
  /** Secret optionnel : clé du point /api/hit pour les robots d'IA. */
  HIT_KEY?: string;
  /** « 1 » active la reconnaissance des entreprises (lire le README avant). */
  ENTREPRISES?: string;
  /** Cible de l'entreprise idéale, en JSON (shared/score.ts). */
  CIBLE?: string;
  /** Règles d'alerte, en JSON (worker/alertes.ts). */
  ALERTES?: string;
  /** Secret optionnel : signe les alertes (en-tête x-sillage-signature). */
  WEBHOOK_SECRET?: string;
}

const LIGNES_MAX = 20000;
const JOURS_POSSIBLES = [1, 7, 30, 90];
const SESSION_JOURS = 30;
const ESSAIS_MAX = 10;
const COOKIE = "sillage_session";
const TOUS = "*";

const texte = (v: unknown, max: number): string | null =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;

const hex = (buf: ArrayBuffer): string =>
  [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

const sha256 = (valeur: string) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(valeur));

/** Égalité en temps indépendant du contenu (comparaison des empreintes). */
const egaux = async (a: string, b: string) => hex(await sha256(a)) === hex(await sha256(b));

const json = (corps: unknown, status = 200, entetes: Record<string, string> = {}) =>
  new Response(JSON.stringify(corps), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...entetes },
  });

const hoteOrigine = (request: Request): string | null => {
  try {
    return new URL(request.headers.get("origin") ?? "").host.toLowerCase();
  } catch {
    return null;
  }
};

const conservation = (env: Env) => {
  const n = Number(env.RETENTION_MONTHS);
  return Number.isInteger(n) && n > 0 && n <= 25 ? n : 13;
};

/** SITE_PASSWORDS lu et filtré sur les sites autorisés ; une valeur illisible est ignorée. */
function motsDePasseSites(env: Env): [string, string][] {
  if (!env.SITE_PASSWORDS) return [];
  try {
    const sites = sitesAutorises(env.ALLOWED_SITES);
    return Object.entries(JSON.parse(env.SITE_PASSWORDS) as Record<string, unknown>)
      .map(([s, m]) => [s.trim().toLowerCase(), m] as const)
      .filter((e): e is [string, string] => sites.includes(e[0]) && typeof e[1] === "string" && e[1].trim().length > 0);
  } catch {
    return [];
  }
}

/* ── Empreinte du jour ─────────────────────────────────────────────────── */

let selEnMemoire: { jour: string; valeur: string } | null = null;

async function selDuJour(db: D1Database): Promise<string> {
  const jour = new Date().toISOString().slice(0, 10);
  if (selEnMemoire?.jour === jour) return selEnMemoire.valeur;
  const nouveau = hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
  // INSERT OR IGNORE puis relecture : deux requêtes simultanées gardent le même sel.
  await db.prepare("INSERT OR IGNORE INTO sels (jour, valeur) VALUES (?, ?)").bind(jour, nouveau).run();
  const ligne = await db.prepare("SELECT valeur FROM sels WHERE jour = ?").bind(jour).first<{ valeur: string }>();
  await db.prepare("DELETE FROM sels WHERE jour < ?").bind(jour).run();
  selEnMemoire = { jour, valeur: ligne?.valeur ?? nouveau };
  return selEnMemoire.valeur;
}

/** Réservé aux tests : oublie le sel gardé en mémoire. */
export const oublierSel = () => {
  selEnMemoire = null;
};

async function empreinte(request: Request, db: D1Database, site: string): Promise<string | null> {
  const ip = request.headers.get("cf-connecting-ip");
  if (!ip) return null;
  const sel = await selDuJour(db);
  return hex(await sha256(`${sel}|${site}|${ip}|${request.headers.get("user-agent") ?? ""}`)).slice(0, 16);
}

/* ── POST /api/collect ─────────────────────────────────────────────────── */

/** Après la réponse : entreprise du bloc d'adresses (cache, sinon cascade), puis alertes. */
async function traiterEntreprise(ip: string, cle: string, asn: number | null, reseau: string | null, site: string, page: string, env: Env) {
  let org = await enCache(cle, env.DB);
  if (!org) {
    const trouvee = await resoudre(ip, asn, reseau, env.DB);
    if (!trouvee) return; // quota de l'API atteint : on réessaiera à la prochaine visite
    await memoriser(cle, trouvee, env.DB);
    org = trouvee;
  }
  await declencher({ db: env.DB, site, page, cleOrg: cle, org, regles: lireRegles(env.ALERTES), cible: lireCible(env.CIBLE), secret: env.WEBHOOK_SECRET });
}

async function collecter(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  const site = hoteOrigine(request);
  if (!site || !sitesAutorises(env.ALLOWED_SITES).includes(site)) return new Response(null, { status: 403 });

  let corps: { p?: unknown; r?: unknown; c?: unknown; d?: unknown; s?: unknown; e?: unknown; t?: unknown; v?: unknown; i?: unknown };
  try {
    const brut = await request.text();
    if (brut.length > 2000) return new Response(null, { status: 413 });
    corps = JSON.parse(brut);
  } catch {
    return new Response(null, { status: 400 });
  }
  const page = texte(corps.p, 200);
  if (!page || !page.startsWith("/")) return new Response(null, { status: 400 });

  const db = env.DB;
  const ua = request.headers.get("user-agent") ?? "";

  // Un robot d'assistant d'IA qui exécute la balise : compté à part, jamais comme visite.
  const ia = robotIA(ua);
  if (ia) {
    if (corps.d === undefined && corps.e === undefined) {
      await db.prepare("INSERT INTO robots_ia (site, robot, editeur, page) VALUES (?, ?, ?, ?)").bind(site, ia.robot, ia.editeur, page).run();
    }
    return new Response(null, { status: 204 });
  }

  // Mesures du module v.js : bornées, sans lien avec le visiteur.
  if (corps.v !== undefined) {
    const v = (corps.v ?? {}) as Record<string, unknown>;
    const borne = (x: unknown, max: number) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? Math.min(x, max) : null);
    await db
      .prepare("INSERT INTO performances (site, page, lcp, inp, cls) VALUES (?, ?, ?, ?, ?)")
      .bind(site, page, borne(v.lcp, 120000), borne(v.inp, 60000), borne(v.cls, 100))
      .run();
    return new Response(null, { status: 204 });
  }

  // Mode « avec consentement » : l'identifiant du visiteur, haché avec le site, remplace
  // l'empreinte du jour et relie ses visites d'un jour à l'autre.
  const consenti = typeof corps.i === "string" && /^[0-9a-f]{32}$/.test(corps.i) ? corps.i : null;
  const visiteur = consenti
    ? hex(await sha256(`sillage-consentement|${site}|${consenti}`)).slice(0, 16)
    : await empreinte(request, db, site);

  // Événement : type connu, cible courte, aucune valeur saisie.
  if (corps.e !== undefined) {
    if (!TYPES_EVENEMENT.includes(corps.e as TypeEvenement)) return new Response(null, { status: 400 });
    await db
      .prepare("INSERT INTO evenements (site, visiteur, page, type, cible) VALUES (?, ?, ?, ?, ?)")
      .bind(site, visiteur, page, corps.e, texte(corps.t, 100))
      .run();
    return new Response(null, { status: 204 });
  }

  // Sortie de page : lecture active et défilement, posés sur la dernière vue de cette page.
  if (corps.d !== undefined) {
    const duree = Number(corps.d);
    const defilement = corps.s === undefined ? 0 : Number(corps.s);
    if (!visiteur || !Number.isFinite(duree) || duree < 0 || !Number.isFinite(defilement)) return new Response(null, { status: 400 });
    await db
      .prepare(
        "UPDATE visites SET duree = MAX(COALESCE(duree, 0), ?), defilement = MAX(COALESCE(defilement, 0), ?) WHERE id = (SELECT id FROM visites WHERE visiteur = ? AND page = ? ORDER BY id DESC LIMIT 1)",
      )
      .bind(Math.min(Math.round(duree), 6 * 3600), Math.max(0, Math.min(100, Math.round(defilement))), visiteur, page)
      .run();
    return new Response(null, { status: 204 });
  }

  // Du site de provenance, seul le domaine est gardé, et seulement s'il est externe.
  let provenance: string | null = null;
  try {
    const h = new URL(String(corps.r)).host.toLowerCase();
    if (h && h !== site) provenance = h.slice(0, 100);
  } catch {
    /* pas de provenance exploitable */
  }

  const cf = (request.cf ?? {}) as Record<string, unknown>;
  const a = lireAppareil(ua);
  const reseau = texte(cf.asOrganization, 150);
  const asn = typeof cf.asn === "number" ? cf.asn : null;
  // Reconnaissance des entreprises (si activée) : seulement la clé du bloc est gardée.
  const ip = request.headers.get("cf-connecting-ip");
  const cle = env.ENTREPRISES === "1" && ip && !a.robot ? await cleOrganisation(ip) : null;
  await db
    .prepare(
      "INSERT INTO visites (site, ville, region, pays, reseau, asn, page, provenance, campagne, visiteur, appareil, navigateur, systeme, robot, org) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(
      site,
      texte(cf.city, 100),
      texte(cf.region, 100),
      texte(cf.country, 2),
      reseau,
      asn,
      page,
      provenance,
      texte(corps.c, 150),
      visiteur,
      a.appareil,
      a.navigateur,
      a.systeme,
      a.robot ? 1 : 0,
      cle,
    )
    .run();
  // La recherche se fait après la réponse : la balise n'attend jamais.
  if (cle && ip) ctx.waitUntil(traiterEntreprise(ip, cle, asn, reseau, site, page, env).catch(() => undefined));
  return new Response(null, { status: 204 });
}

/* ── POST /api/hit ─────────────────────────────────────────────────────────
   Les robots des assistants d'IA ne lancent presque jamais de JavaScript : la
   balise ne les voit pas. Le serveur (ou l'intermédiaire) du site peut signaler
   leurs passages ici : {"site": "www.a.fr", "page": "/tarifs", "ua": "<User-Agent>"},
   avec l'en-tête Authorization: Bearer <HIT_KEY>. Seuls les robots d'IA reconnus
   sont gardés ; rien d'autre n'est enregistré. */

async function signalerRobot(request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  if (!env.HIT_KEY) return new Response(null, { status: 404 });
  const recu = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!(await egaux(recu, env.HIT_KEY))) return new Response(null, { status: 401 });

  let corps: { site?: unknown; page?: unknown; ua?: unknown };
  try {
    corps = await request.json();
  } catch {
    return new Response(null, { status: 400 });
  }
  const site = texte(corps.site, 200)?.toLowerCase() ?? "";
  const page = texte(corps.page, 200);
  if (!sitesAutorises(env.ALLOWED_SITES).includes(site) || !page?.startsWith("/")) return new Response(null, { status: 400 });
  const ia = robotIA(String(corps.ua ?? ""));
  if (!ia) return new Response(null, { status: 204 });
  await env.DB.prepare("INSERT INTO robots_ia (site, robot, editeur, page) VALUES (?, ?, ?, ?)").bind(site, ia.robot, ia.editeur, page).run();
  return new Response(null, { status: 204 });
}

/* ── Session du tableau de bord ────────────────────────────────────────── */

const b64url = (texteBrut: string) =>
  btoa(String.fromCharCode(...new TextEncoder().encode(texteBrut))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const deB64url = (valeur: string) => {
  const brut = atob(valeur.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(brut, (c) => c.charCodeAt(0)));
};

/** Clé de signature tirée de tous les mots de passe : en changer un déconnecte toutes les sessions. */
async function signer(valeur: string, env: Env): Promise<string> {
  const cle = await crypto.subtle.importKey(
    "raw",
    await sha256(`sillage-session|${env.DASHBOARD_PASSWORD ?? ""}|${env.SITE_PASSWORDS ?? ""}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", cle, new TextEncoder().encode(valeur));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Accès de la session (« * » ou un site), ou null. Jeton : expiration.accès.signature */
async function accesSession(request: Request, env: Env): Promise<string | null> {
  const jeton = (request.headers.get("cookie") ?? "")
    .split(/;\s*/)
    .find((c) => c.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1);
  if (!jeton) return null;
  const [expiration, accesCode, signature] = jeton.split(".");
  if (!expiration || !accesCode || !signature || Number(expiration) < Date.now()) return null;
  if (!(await egaux(await signer(`${expiration}.${accesCode}`, env), signature))) return null;
  let acces: string;
  try {
    acces = deB64url(accesCode);
  } catch {
    return null;
  }
  // Un accès à un site retiré de la configuration ne vaut plus rien.
  if (acces === TOUS) return env.DASHBOARD_PASSWORD ? TOUS : null;
  return motsDePasseSites(env).some(([s]) => s === acces) ? acces : null;
}

const memeOrigine = (request: Request) => hoteOrigine(request) === new URL(request.url).host.toLowerCase();

async function connecter(request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  const sites = motsDePasseSites(env);
  if (!env.DASHBOARD_PASSWORD && !sites.length) {
    return json({ erreur: "Mot de passe non configuré : lancez « wrangler secret put DASHBOARD_PASSWORD »." }, 503);
  }
  if (!memeOrigine(request)) return new Response(null, { status: 403 });

  const essais = await env.DB.prepare("SELECT COUNT(*) AS n FROM echecs WHERE date > datetime('now', '-15 minutes')").first<{ n: number }>();
  if ((essais?.n ?? 0) >= ESSAIS_MAX) return json({ erreur: "Trop d'essais. Réessayez dans un quart d'heure." }, 429);

  let motDePasse = "";
  try {
    const corps = (await request.json()) as { motDePasse?: unknown };
    motDePasse = typeof corps.motDePasse === "string" ? corps.motDePasse.trim() : "";
  } catch {
    /* corps illisible : traité comme un mot de passe faux */
  }

  let acces: string | null = null;
  if (env.DASHBOARD_PASSWORD && (await egaux(motDePasse, env.DASHBOARD_PASSWORD.trim()))) acces = TOUS;
  for (const [site, mot] of sites) if (!acces && (await egaux(motDePasse, mot.trim()))) acces = site;
  if (!motDePasse || !acces) {
    await env.DB.prepare("INSERT INTO echecs DEFAULT VALUES").run();
    return json({ erreur: "Mot de passe incorrect." }, 401);
  }
  const expiration = String(Date.now() + SESSION_JOURS * 86400_000);
  const code = b64url(acces);
  const jeton = `${expiration}.${code}.${await signer(`${expiration}.${code}`, env)}`;
  return json({ ok: true }, 200, {
    "set-cookie": `${COOKIE}=${jeton}; Path=/api; Max-Age=${SESSION_JOURS * 86400}; HttpOnly; Secure; SameSite=Strict`,
  });
}

function deconnecter(request: Request): Response {
  if (request.method !== "POST" || !memeOrigine(request)) return new Response(null, { status: 403 });
  return json({ ok: true }, 200, { "set-cookie": `${COOKIE}=; Path=/api; Max-Age=0; HttpOnly; Secure; SameSite=Strict` });
}

/* ── GET /api/data?days=7&site=example.com ─────────────────────────────── */

type Ligne = Omit<PageVue, "typeReseau" | "robot"> & { robot: number };

async function donnees(request: Request, env: Env): Promise<Response> {
  const acces = await accesSession(request, env);
  if (!acces) return json({ erreur: "Connexion requise." }, 401);
  const params = new URL(request.url).searchParams;
  const jours = JOURS_POSSIBLES.includes(Number(params.get("days"))) ? Number(params.get("days")) : 7;
  const sites = acces === TOUS ? sitesAutorises(env.ALLOWED_SITES) : [acces];
  const demande = params.get("site")?.toLowerCase() ?? null;
  // Un accès limité à un site ne voit que ce site, quoi que demande l'adresse.
  const site = acces !== TOUS ? acces : demande && sites.includes(demande) ? demande : null;

  const filtre = site ? " AND site = ?" : "";
  const valeurs = (limite: number): unknown[] => [`-${jours} days`, ...(site ? [site] : []), limite];
  const [pages, evenements, robots, performances] = await Promise.all([
    env.DB.prepare(
      `SELECT id, date, site, ville, region, pays, reseau, page, provenance, campagne, visiteur, appareil, navigateur, systeme, robot, duree, defilement, org FROM visites WHERE date >= datetime('now', ?)${filtre} ORDER BY id DESC LIMIT ?`,
    )
      .bind(...valeurs(LIGNES_MAX + 1))
      .all<Ligne>(),
    env.DB.prepare(`SELECT id, date, site, visiteur, page, type, cible FROM evenements WHERE date >= datetime('now', ?)${filtre} ORDER BY id DESC LIMIT ?`)
      .bind(...valeurs(LIGNES_MAX))
      .all<Evenement>(),
    env.DB.prepare(`SELECT id, date, site, robot, editeur, page FROM robots_ia WHERE date >= datetime('now', ?)${filtre} ORDER BY id DESC LIMIT ?`)
      .bind(...valeurs(LIGNES_MAX))
      .all<PassageRobot>(),
    env.DB.prepare(`SELECT page, lcp, inp, cls FROM performances WHERE date >= datetime('now', ?)${filtre} ORDER BY id DESC LIMIT ?`)
      .bind(...valeurs(LIGNES_MAX))
      .all<Performance>(),
  ]);

  const cles = [...new Set(pages.results.map((p) => p.org).filter((c): c is string => !!c))];
  const organisations: OrganisationVue[] = [];
  // Par paquets : D1 limite le nombre de paramètres d'une requête.
  for (let i = 0; i < cles.length; i += 90) {
    const paquet = cles.slice(i, i + 90);
    const { results } = await env.DB.prepare(
      `SELECT cle, statut, nom, siren, naf, effectif, categorie, commune, region, source, confiance FROM organisations WHERE cle IN (${paquet.map(() => "?").join(", ")})`,
    )
      .bind(...paquet)
      .all<OrganisationVue>();
    organisations.push(...results);
  }

  const corps: Donnees = {
    jours,
    sites,
    site,
    acces,
    organisations,
    entreprisesActives: env.ENTREPRISES === "1",
    cible: lireCible(env.CIBLE),
    tronque: pages.results.length > LIGNES_MAX,
    pages: pages.results.slice(0, LIGNES_MAX).map((l) => ({ ...l, robot: l.robot === 1, typeReseau: typeDeReseau(l.reseau) })),
    evenements: evenements.results,
    robots: robots.results,
    performances: performances.results,
  };
  return json(corps);
}

/* ── GET /api/export?days=30&site=… : pages vues en CSV ─────────────────── */

const champ = (v: unknown) => {
  const t = v === null || v === undefined ? "" : String(v);
  // Neutralise les formules (=, +, -, @) qu'un tableur exécuterait.
  const sur = /^[=+\-@\t\r]/.test(t) ? `'${t}` : t;
  return /[",;\n]/.test(sur) ? `"${sur.replace(/"/g, '""')}"` : sur;
};

async function exporter(request: Request, env: Env): Promise<Response> {
  const reponse = await donnees(request, env);
  if (!reponse.ok) return reponse;
  const d = (await reponse.json()) as Donnees;
  const orgs = new Map(d.organisations.map((o) => [o.cle, o]));
  const entete = ["date_utc", "site", "page", "ville", "pays", "reseau", "type_reseau", "appareil", "navigateur", "provenance", "campagne", "visiteur_du_jour", "lecture_s", "defilement_pct", "entreprise", "siren", "naf"];
  const lignes = d.pages.map((p) => {
    const o = p.org ? orgs.get(p.org) : undefined;
    const nom = o?.statut === "entreprise" ? o.nom : o?.statut === "masquee" ? "petite structure (masquée)" : "";
    return [p.date, p.site, p.page, p.ville, p.pays, p.reseau, p.typeReseau, p.appareil, p.navigateur, p.provenance, p.campagne, p.visiteur, p.duree, p.defilement, nom, o?.statut === "entreprise" ? o.siren : "", o?.statut === "entreprise" ? o.naf : ""].map(champ).join(",");
  });
  return new Response("\ufeff" + [entete.join(","), ...lignes].join("\r\n"), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="sillage-${d.site ?? "tous-les-sites"}-${d.jours}j.csv"`,
      "cache-control": "no-store",
    },
  });
}

/* ── Purge quotidienne ─────────────────────────────────────────────────── */

export async function purger(env: Env): Promise<void> {
  const age = `-${conservation(env)} months`;
  await env.DB.prepare("DELETE FROM visites WHERE date < datetime('now', ?)").bind(age).run();
  await env.DB.prepare("DELETE FROM evenements WHERE date < datetime('now', ?)").bind(age).run();
  await env.DB.prepare("DELETE FROM robots_ia WHERE date < datetime('now', ?)").bind(age).run();
  await env.DB.prepare("DELETE FROM performances WHERE date < datetime('now', ?)").bind(age).run();
  await env.DB.prepare("DELETE FROM organisations WHERE date < datetime('now', '-30 days')").run();
  await env.DB.prepare("DELETE FROM quota_api WHERE seconde < ?").bind(new Date(Date.now() - 3600_000).toISOString().slice(0, 19)).run();
  await env.DB.prepare("DELETE FROM alertes_envoyees WHERE jour < date('now', '-2 days')").run();
  await env.DB.prepare("DELETE FROM sels WHERE jour < ?").bind(new Date().toISOString().slice(0, 10)).run();
  await env.DB.prepare("DELETE FROM echecs WHERE date < datetime('now', '-1 day')").run();
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const { pathname } = new URL(request.url);
    let reponse: Response;
    if (pathname === "/api/collect") reponse = await collecter(request, env, ctx);
    else if (pathname === "/api/hit") reponse = await signalerRobot(request, env);
    else if (pathname === "/api/login") reponse = await connecter(request, env);
    else if (pathname === "/api/logout") reponse = deconnecter(request);
    else if (pathname === "/api/data") reponse = await donnees(request, env);
    else if (pathname === "/api/export") reponse = await exporter(request, env);
    else return env.ASSETS.fetch(request);
    const sortie = new Response(reponse.body, reponse);
    sortie.headers.set("x-robots-tag", "noindex, nofollow");
    sortie.headers.set("x-content-type-options", "nosniff");
    return sortie;
  },

  async scheduled(_evenement: ScheduledController, env: Env): Promise<void> {
    await purger(env);
  },
} satisfies ExportedHandler<Env>;
