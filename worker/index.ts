// Sillage — Worker Cloudflare.
//   POST /api/collect   page vue ou durée, envoyée par la balise (public, domaines autorisés)
//   POST /api/login     connexion au tableau de bord (cookie de session)
//   POST /api/logout
//   GET  /api/data      pages vues de la période (session requise)
// Tout le reste (tableau de bord, balise /s.js) est servi depuis dist/.
//
// L'adresse IP n'est jamais enregistrée. Avec le navigateur et le site, elle
// entre dans l'empreinte du jour : SHA-256(sel du jour | site | IP | User-Agent).
// Le sel est tiré au hasard chaque jour et effacé le lendemain.
import type { Donnees, PageVue } from "../shared/types";
import { lireAppareil, sitesAutorises, typeDeReseau } from "./classer";

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  ALLOWED_SITES?: string;
  RETENTION_MONTHS?: string;
  /** Secret : `wrangler secret put DASHBOARD_PASSWORD`. */
  DASHBOARD_PASSWORD?: string;
}

const LIGNES_MAX = 20000;
const JOURS_POSSIBLES = [1, 7, 30, 90];
const SESSION_JOURS = 30;
const ESSAIS_MAX = 10;
const COOKIE = "sillage_session";

const texte = (v: unknown, max: number): string | null =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;

const hex = (buf: ArrayBuffer): string =>
  [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

const sha256 = (valeur: string) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(valeur));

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

async function empreinte(request: Request, db: D1Database, site: string): Promise<string | null> {
  const ip = request.headers.get("cf-connecting-ip");
  if (!ip) return null;
  const sel = await selDuJour(db);
  return hex(await sha256(`${sel}|${site}|${ip}|${request.headers.get("user-agent") ?? ""}`)).slice(0, 16);
}

/* ── POST /api/collect ─────────────────────────────────────────────────── */

async function collecter(request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  const site = hoteOrigine(request);
  if (!site || !sitesAutorises(env.ALLOWED_SITES).includes(site)) return new Response(null, { status: 403 });

  let corps: { p?: unknown; r?: unknown; c?: unknown; d?: unknown };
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
  const visiteur = await empreinte(request, db, site);

  // Sortie de page : durée posée sur la dernière vue de cette page par ce visiteur.
  if (corps.d !== undefined) {
    const duree = Number(corps.d);
    if (!visiteur || !Number.isFinite(duree) || duree < 0) return new Response(null, { status: 400 });
    await db
      .prepare(
        "UPDATE visites SET duree = MAX(COALESCE(duree, 0), ?) WHERE id = (SELECT id FROM visites WHERE visiteur = ? AND page = ? ORDER BY id DESC LIMIT 1)",
      )
      .bind(Math.min(Math.round(duree), 6 * 3600), visiteur, page)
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
  const a = lireAppareil(request.headers.get("user-agent") ?? "");
  await db
    .prepare(
      "INSERT INTO visites (site, ville, region, pays, reseau, asn, page, provenance, campagne, visiteur, appareil, navigateur, systeme, robot) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(
      site,
      texte(cf.city, 100),
      texte(cf.region, 100),
      texte(cf.country, 2),
      texte(cf.asOrganization, 150),
      typeof cf.asn === "number" ? cf.asn : null,
      page,
      provenance,
      texte(corps.c, 150),
      visiteur,
      a.appareil,
      a.navigateur,
      a.systeme,
      a.robot ? 1 : 0,
    )
    .run();
  return new Response(null, { status: 204 });
}

/* ── Session du tableau de bord ────────────────────────────────────────── */

const b64url = (buf: ArrayBuffer): string =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function signer(valeur: string, motDePasse: string): Promise<string> {
  const cle = await crypto.subtle.importKey(
    "raw",
    await sha256(`sillage-session|${motDePasse.trim()}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return b64url(await crypto.subtle.sign("HMAC", cle, new TextEncoder().encode(valeur)));
}

/** Jeton « expiration.signature », signé avec une clé tirée du mot de passe :
    changer le mot de passe déconnecte toutes les sessions. */
async function sessionValide(request: Request, env: Env): Promise<boolean> {
  if (!env.DASHBOARD_PASSWORD) return false;
  const jeton = (request.headers.get("cookie") ?? "")
    .split(/;\s*/)
    .find((c) => c.startsWith(`${COOKIE}=`))
    ?.slice(COOKIE.length + 1);
  if (!jeton) return false;
  const [expiration, signature] = jeton.split(".");
  if (!expiration || !signature || Number(expiration) < Date.now()) return false;
  const attendu = await signer(expiration, env.DASHBOARD_PASSWORD);
  // Comparaison des empreintes : durée indépendante du contenu.
  return hex(await sha256(attendu)) === hex(await sha256(signature));
}

const memeOrigine = (request: Request) => hoteOrigine(request) === new URL(request.url).host.toLowerCase();

async function connecter(request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  if (!env.DASHBOARD_PASSWORD) {
    return json({ erreur: "Mot de passe non configuré : lancez « wrangler secret put DASHBOARD_PASSWORD »." }, 503);
  }
  if (!memeOrigine(request)) return new Response(null, { status: 403 });

  const essais = await env.DB.prepare("SELECT COUNT(*) AS n FROM echecs WHERE date > datetime('now', '-15 minutes')").first<{ n: number }>();
  if ((essais?.n ?? 0) >= ESSAIS_MAX) return json({ erreur: "Trop d'essais. Réessayez dans un quart d'heure." }, 429);

  let motDePasse = "";
  try {
    const corps = (await request.json()) as { motDePasse?: unknown };
    motDePasse = typeof corps.motDePasse === "string" ? corps.motDePasse : "";
  } catch {
    /* corps illisible : traité comme un mot de passe faux */
  }
  if (hex(await sha256(motDePasse.trim())) !== hex(await sha256(env.DASHBOARD_PASSWORD.trim()))) {
    await env.DB.prepare("INSERT INTO echecs DEFAULT VALUES").run();
    return json({ erreur: "Mot de passe incorrect." }, 401);
  }
  const expiration = String(Date.now() + SESSION_JOURS * 86400_000);
  const jeton = `${expiration}.${await signer(expiration, env.DASHBOARD_PASSWORD)}`;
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
  if (!(await sessionValide(request, env))) return json({ erreur: "Connexion requise." }, 401);
  const params = new URL(request.url).searchParams;
  const jours = JOURS_POSSIBLES.includes(Number(params.get("days"))) ? Number(params.get("days")) : 7;
  const sites = sitesAutorises(env.ALLOWED_SITES);
  const demande = params.get("site")?.toLowerCase() ?? null;
  const site = demande && sites.includes(demande) ? demande : null;

  const filtre = site ? " AND site = ?" : "";
  const valeurs: unknown[] = [`-${jours} days`, ...(site ? [site] : []), LIGNES_MAX + 1];
  const { results } = await env.DB.prepare(
    `SELECT id, date, site, ville, region, pays, reseau, page, provenance, campagne, visiteur, appareil, navigateur, systeme, robot, duree FROM visites WHERE date >= datetime('now', ?)${filtre} ORDER BY id DESC LIMIT ?`,
  )
    .bind(...valeurs)
    .all<Ligne>();

  const corps: Donnees = {
    jours,
    sites,
    site,
    tronque: results.length > LIGNES_MAX,
    pages: results.slice(0, LIGNES_MAX).map((l) => ({ ...l, robot: l.robot === 1, typeReseau: typeDeReseau(l.reseau) })),
  };
  return json(corps);
}

/* ── Purge quotidienne ─────────────────────────────────────────────────── */

export async function purger(env: Env): Promise<void> {
  await env.DB.prepare("DELETE FROM visites WHERE date < datetime('now', ?)").bind(`-${conservation(env)} months`).run();
  await env.DB.prepare("DELETE FROM sels WHERE jour < ?").bind(new Date().toISOString().slice(0, 10)).run();
  await env.DB.prepare("DELETE FROM echecs WHERE date < datetime('now', '-1 day')").run();
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    let reponse: Response;
    if (pathname === "/api/collect") reponse = await collecter(request, env);
    else if (pathname === "/api/login") reponse = await connecter(request, env);
    else if (pathname === "/api/logout") reponse = deconnecter(request);
    else if (pathname === "/api/data") reponse = await donnees(request, env);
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
