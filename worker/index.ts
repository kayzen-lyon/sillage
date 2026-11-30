// Sillage — Worker Cloudflare (routes déclarées avec Hono en bas de fichier).
//   POST /api/collect      page vue, sortie de page ou événement, envoyés par la balise
//                          (public, domaines de ALLOWED_SITES seulement)
//   POST /api/hit          passage d'un robot d'IA, signalé par le serveur du site (clé HIT_KEY)
//   POST /api/login, /api/logout   session du tableau de bord (cookie)
//   GET  /api/session      sites visibles ; sans session, les sites de démonstration (PUBLIC_SITES)
//   GET  /api/stats        totaux et courbe de la période, et de la période précédente
//   GET  /api/top          classement d'une dimension (pages, provenances, pays…)
//   GET  /api/temps-reel   visiteurs des 30 dernières minutes
//   GET  /api/evenements, /api/robots, /api/performances
//   GET  /api/entreprises, /api/journal, /api/export   (session requise, jamais en démonstration)
//   POST /api/contact, GET /api/messages   formulaire de contact (CONTACT=1)
//   GET, POST, DELETE /api/annotations   notes datées sur la courbe
//   GET, POST, DELETE /api/objectifs   objectifs et conversions
//   GET  /api/parcours/{entonnoir,page,sorties,lecture,heures}   parcours des visiteurs
//   GET  /api/comportement[?page=&ecran=o|m]   clics, liens, vidéos (module c.js)
//   GET  /api/tendances   aujourd'hui contre la semaine dernière, anomalies, prévision
//   GET  /api/compteur?site=   compteur public SVG (COMPTEUR_SITES)
//   GET  /api/qualite?site=   disponibilité, domaine, pages analysées, vitesse, erreurs
//   GET  /api/conformite, POST /api/conformite/conservation, POST /api/donnees/supprimer, GET /api/verifier?url=
//   GET, POST, DELETE /api/partages, POST /api/partage/ouvrir   liens de partage en lecture seule
//   GET  /api/flux?site=&cle=, /api/flux/lien   flux RSS des faits marquants
//   POST /api/ia/vue, /api/ia/resume, GET /api/ia/quota, /api/ia/journal   interface générative
// Tout le reste (site, tableau de bord, balise /s.js) est servi depuis dist/.
//
// L'adresse IP n'est jamais enregistrée. Avec le navigateur et le site, elle
// entre dans l'empreinte du jour : SHA-256(sel du jour | site | IP | User-Agent).
// Le sel est tiré au hasard chaque jour et effacé le lendemain.
import { lireCible } from "../shared/score";
import { Hono, type Context } from "hono";
import { TYPES_EVENEMENT, type OrganisationVue, type TypeEvenement } from "../shared/types";
import { DIMENSIONS_TOP, type DimensionTop, type Marque, type ReponseStats, type Session } from "../shared/stats";
import { rattraper } from "./agreger";
import { enregistrer, lireMessage } from "./contact";
import { verifierTotp } from "./totp";
import { autourDe, entonnoir, heures, lecture, lireEtapes, sorties } from "./parcours";
import { surveiller } from "./surveillance";
import { adresseExclue, masquerPage, masquerTerme, pageExclue } from "./protection";
import { comportementPage, lireClic, pagesAFriction } from "./comportement";
import { tendances } from "./tendances";
import { badge, faits, rss } from "./diffusion";
import { analyserSites, hoteDe, lireQualite, verifierDisponibilite } from "./qualite";
import { conservationEffective, journaliser, lireAudit, lireSuppression, paragraphe, registre, supprimer, type Configuration } from "./conformite";
import { verifierPage } from "./verifier";
import { creerPartage, lirePartage, listerPartages, ouvrirPartage, partageValide, revoquerPartage } from "./partages";
import { lireObjectif, origines, resultat, revenus, type Objectif } from "./objectifs";
import { composerVue, contributions, expliquer, quota, resumer as resumerIA, type Langue } from "./ia";
import { alimenterDemo } from "./demo";
import { classement, clausePeriode, decaler, lireFiltres, lirePeriode, periodePrecedente, tempsReel, totauxEtSerie, type Requete } from "./stats";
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
  /** Sites lisibles sans connexion, en lecture seule (démonstration), séparés par des virgules. */
  PUBLIC_SITES?: string;
  /** Site de démonstration alimenté en visites FICTIVES par la tâche planifiée (doit figurer dans ALLOWED_SITES). */
  DEMO_SITE?: string;
  /** Marque blanche : nom affiché dans le tableau de bord à la place de Sillage. */
  MARQUE_NOM?: string;
  /** Marque blanche : logo servi par ce Worker (chemin commençant par « / », ex. /marque/logo.png). */
  MARQUE_LOGO?: string;
  /** « 1 » : les moteurs de recherche peuvent indexer le site de présentation (instance officielle seulement). */
  INDEXER?: string;
  /** « 1 » : formulaire de contact du site de présentation (/api/contact), messages lus dans le tableau de bord. */
  CONTACT?: string;
  /** Hôte réel vérifié pour le site de démonstration (disponibilité, analyse des pages). */
  DEMO_HOTE?: string;
  /** Sites dont le compteur public de visiteurs (/api/compteur, image SVG) peut être affiché ailleurs. */
  COMPTEUR_SITES?: string;
  /** Workers AI (binding « ai » de wrangler) : interface générative. */
  AI?: { run: (modele: string, entree: unknown) => Promise<unknown> };
  /** « 1 » active les appels au modèle ; sinon la vue de repli, déterministe, répond seule. */
  IA?: string;
  /** Plafond quotidien d'appels au modèle (150 par défaut) : reste dans l'offre gratuite. */
  IA_QUOTA?: string;
  /** Modèle Workers AI (par défaut @cf/meta/llama-3.1-8b-instruct-fast). */
  IA_MODELE?: string;
  /** Installation sous un chemin du site du client (ex. « /visites ») : le tableau de bord y est
   *  servi à la racine, l'API sous <PREFIXE>/api ; rien n'est servi hors de ce chemin. */
  PREFIXE?: string;
  /** Secret : clé TOTP (base32) de la double vérification de l'administrateur. */
  TOTP_SECRET?: string;
  /** Webhook HTTPS (Slack, Discord, Teams…) des alertes de chute, de pic, de site muet et du rapport du lundi. */
  SURVEILLANCE_WEBHOOK?: string;
  /** Pages jamais mesurées, séparées par des virgules (« * » final pour un préfixe). */
  EXCLURE_PAGES?: string;
  /** Adresses IP (ou débuts d'adresse « 203.0.113. ») jamais mesurées : vos propres appareils. */
  EXCLURE_IP?: string;
}

/** Préfixe normalisé (« /visites ») ou chaîne vide. */
const prefixe = (env: Env) => (env.PREFIXE ?? "").trim().replace(/\/+$/, "");

const EXPORT_MAX = 50000;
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

  let corps: { p?: unknown; r?: unknown; c?: unknown; d?: unknown; s?: unknown; e?: unknown; t?: unknown; m?: unknown; v?: unknown; i?: unknown };
  try {
    const brut = await request.text();
    if (brut.length > 2000) return new Response(null, { status: 413 });
    corps = JSON.parse(brut);
  } catch {
    return new Response(null, { status: 400 });
  }
  const brute = texte(corps.p, 200);
  if (!brute || !brute.startsWith("/")) return new Response(null, { status: 400 });
  // Pages exclues et appareils de l'éditeur : rien n'est enregistré.
  if (pageExclue(brute, env.EXCLURE_PAGES) || adresseExclue(request.headers.get("cf-connecting-ip"), env.EXCLURE_IP)) return new Response(null, { status: 204 });
  const page = masquerPage(brute);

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
      .prepare("INSERT INTO performances (site, page, lcp, inp, cls, appareil, pays) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(site, page, borne(v.lcp, 120000), borne(v.inp, 60000), borne(v.cls, 100), lireAppareil(ua).appareil, texte(((request.cf ?? {}) as Record<string, unknown>).country, 2))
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
    // Position d'un clic (carte des clics) : format strict, sinon refusée.
    if (corps.e === "clic" && !lireClic(corps.t)) return new Response(null, { status: 400 });
    await db
      .prepare("INSERT INTO evenements (site, visiteur, page, type, cible, montant) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(site, visiteur, page, corps.e, corps.e === "recherche" ? masquerTerme(corps.t) : texte(corps.t, 100), corps.e === "achat" ? montantCentimes(corps.m) : null)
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
    await sha256(`sillage-session|${env.DASHBOARD_PASSWORD ?? ""}|${env.SITE_PASSWORDS ?? ""}|${env.TOTP_SECRET ?? ""}`),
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
  // Lien de partage : sa validité (révocation, expiration) est vérifiée par lecteur().
  if (/^partage:\d+$/.test(acces)) return acces;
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
  let codeTotp = "";
  try {
    const corps = (await request.json()) as { motDePasse?: unknown; code?: unknown };
    motDePasse = typeof corps.motDePasse === "string" ? corps.motDePasse.trim() : "";
    codeTotp = typeof corps.code === "string" ? corps.code.replace(/\s/g, "") : "";
  } catch {
    /* corps illisible : traité comme un mot de passe faux */
  }

  let acces: string | null = null;
  if (env.DASHBOARD_PASSWORD && (await egaux(motDePasse, env.DASHBOARD_PASSWORD.trim()))) acces = TOUS;
  for (const [site, mot] of sites) if (!acces && (await egaux(motDePasse, mot.trim()))) acces = site;
  if (!motDePasse || !acces) {
    await env.DB.prepare("INSERT INTO echecs DEFAULT VALUES").run();
    await journaliser(env.DB, "connexion refusée", "mot de passe incorrect");
    return json({ erreur: "Mot de passe incorrect." }, 401);
  }
  // Double vérification de l'administrateur (accès à tous les sites) quand TOTP_SECRET est posé.
  if (acces === TOUS && env.TOTP_SECRET) {
    if (!codeTotp) return json({ erreur: "Saisissez le code de votre application d'authentification.", deuxiemeEtape: true }, 401);
    const pas = await verifierTotp(env.TOTP_SECRET, codeTotp);
    // Un code déjà utilisé est refusé (rejeu), même s'il est encore dans sa fenêtre de 30 s.
    const dernier = await env.DB.prepare("SELECT valeur FROM etat WHERE cle = 'totp:dernier'").first<{ valeur: string }>();
    if (pas === null || (dernier && Number(dernier.valeur) >= pas)) {
      await env.DB.prepare("INSERT INTO echecs DEFAULT VALUES").run();
      await journaliser(env.DB, "connexion refusée", "code de double vérification incorrect");
      return json({ erreur: "Code de vérification incorrect ou déjà utilisé.", deuxiemeEtape: true }, 401);
    }
    await env.DB.prepare("INSERT INTO etat (cle, valeur) VALUES ('totp:dernier', ?) ON CONFLICT(cle) DO UPDATE SET valeur = excluded.valeur").bind(String(pas)).run();
  }
  await journaliser(env.DB, "connexion", acces === TOUS ? "administrateur (tous les sites)" : `accès au site ${acces}`);
  const expiration = String(Date.now() + SESSION_JOURS * 86400_000);
  const code = b64url(acces);
  const jeton = `${expiration}.${code}.${await signer(`${expiration}.${code}`, env)}`;
  return json({ ok: true }, 200, {
    "set-cookie": `${COOKIE}=${jeton}; Path=${prefixe(env)}/api; Max-Age=${SESSION_JOURS * 86400}; HttpOnly; Secure; SameSite=Strict`,
  });
}

function deconnecter(request: Request, env: Env): Response {
  if (request.method !== "POST" || !memeOrigine(request)) return new Response(null, { status: 403 });
  return json({ ok: true }, 200, { "set-cookie": `${COOKIE}=; Path=${prefixe(env)}/api; Max-Age=0; HttpOnly; Secure; SameSite=Strict` });
}


/* ── Lecture des statistiques ──────────────────────────────────────────── */

const listeSites = (valeur: string | undefined) =>
  (valeur ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

/** Sites de démonstration : lisibles sans connexion, et seulement s'ils sont autorisés. */
const sitesPublics = (env: Env) => listeSites(env.PUBLIC_SITES).filter((s) => sitesAutorises(env.ALLOWED_SITES).includes(s));

interface Lecteur {
  acces: string;
  sites: string[];
  /** Vrai pour une vraie session ; faux pour la démonstration publique et les liens partagés. */
  connecte: boolean;
  /** Lien de partage en lecture seule ouvert dans ce navigateur. */
  partage?: { nom: string; site: string; expiration: string | null };
}

async function lecteur(request: Request, env: Env): Promise<Lecteur | null> {
  const acces = await accesSession(request, env);
  // Une session connectée ne voit que de vraies visites : le site de démonstration, aux
  // visites fictives, reste réservé aux visiteurs sans compte.
  const demo = env.DEMO_SITE?.trim();
  if (acces?.startsWith("partage:")) {
    const p = await partageValide(env.DB, Number(acces.slice(8)));
    if (p && sitesAutorises(env.ALLOWED_SITES).includes(p.site)) return { acces: "partage", sites: [p.site], connecte: false, partage: p };
  } else if (acces) return { acces, sites: acces === TOUS ? sitesAutorises(env.ALLOWED_SITES).filter((s) => s !== demo) : [acces], connecte: true };
  const publics = sitesPublics(env);
  return publics.length ? { acces: "public", sites: publics, connecte: false } : null;
}

type C = Context<{ Bindings: Env }>;

/** Sites, période et filtres demandés ; null si la demande est invalide (400). */
function requete(c: C, l: Lecteur): Requete | null {
  const params = new URL(c.req.url).searchParams;
  const periode = lirePeriode(params);
  if (!periode) return null;
  const demande = params.get("site")?.toLowerCase();
  const sites = demande ? l.sites.filter((s) => s === demande) : l.sites;
  if (!sites.length) return null;
  return { ...periode, sites, filtres: lireFiltres(params) };
}

const refus = (c: C) => c.json({ erreur: "Connexion requise." }, 401);
const invalide = (c: C) => c.json({ erreur: "Période ou site invalide." }, 400);

const app = new Hono<{ Bindings: Env }>();

app.use("/api/*", async (c, next) => {
  await next();
  c.res.headers.set("x-robots-tag", "noindex, nofollow");
  c.res.headers.set("x-content-type-options", "nosniff");
  if (!c.res.headers.has("cache-control")) c.res.headers.set("cache-control", "no-store");
});

app.all("/api/collect", (c) => collecter(c.req.raw, c.env, c.executionCtx as unknown as ExecutionContext));
app.all("/api/hit", (c) => signalerRobot(c.req.raw, c.env));
app.all("/api/login", (c) => connecter(c.req.raw, c.env));
app.all("/api/logout", (c) => deconnecter(c.req.raw, c.env));

// Marque blanche : publique, car affichée aussi sur l'écran de connexion. Le logo doit
// être servi par ce Worker (la politique de sécurité n'autorise que la même origine).
app.get("/api/marque", (c) => {
  const nom = c.env.MARQUE_NOM?.trim().slice(0, 60) || null;
  const logo = c.env.MARQUE_LOGO?.trim() ?? "";
  const corps: Marque = { nom, logo: /^\/[\w./-]{1,200}$/.test(logo) && !logo.includes("..") ? logo : null };
  return c.json(corps, 200, { "cache-control": "public, max-age=300" });
});

// Marque blanche automatique : l'icône du site mesuré, lue sur ce site (balises
// <link rel="apple-touch-icon"> ou "icon", puis /apple-touch-icon.png et /favicon.ico)
// et servie depuis ce Worker, car la politique de sécurité n'autorise que la même
// origine. Réservé aux sites de ALLOWED_SITES (pas de requête vers une adresse
// arbitraire) ; SVG refusé (il pourrait porter du script), 300 Ko au plus.
const ICONE_MAX = 300_000;
async function chercherIcone(site: string, ici: string, assets: Fetcher): Promise<Response | null> {
  const base = `https://${site}/`;
  const candidats: string[] = [];
  // Un Worker ne peut pas s'appeler lui-même par son domaine : ses propres fichiers
  // sont lus directement.
  const fetch = (url: string, init?: RequestInit) =>
    new URL(url).hostname === ici ? assets.fetch(new Request(new URL(new URL(url).pathname, "https://assets.local"), init)) : globalThis.fetch(url, init);
  try {
    const page = await fetch(base, { headers: { accept: "text/html" }, redirect: "follow", cf: { cacheTtl: 86400 } } as RequestInit);
    if (page.ok && (page.headers.get("content-type") ?? "").includes("text/html")) {
      const html = (await page.text()).slice(0, 200_000);
      const liens = [...html.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]);
      const href = (l: string) => /\bhref\s*=\s*["']([^"']+)["']/i.exec(l)?.[1];
      const taille = (l: string) => Number(/\bsizes\s*=\s*["'](\d+)x\d+/i.exec(l)?.[1] ?? 0);
      const apple = liens.filter((l) => /rel\s*=\s*["'][^"']*apple-touch-icon/i.test(l));
      const icones = liens.filter((l) => /rel\s*=\s*["'](?:shortcut )?icon["']/i.test(l) && !/\.svg(\?|$)/i.test(href(l) ?? "")).sort((a, b) => taille(b) - taille(a));
      for (const l of [...apple, ...icones]) {
        const h = href(l);
        if (h) candidats.push(new URL(h, page.url || base).toString());
      }
    }
  } catch {
    /* page illisible : on tente les emplacements habituels */
  }
  candidats.push(`${base}apple-touch-icon.png`, `${base}favicon.ico`);
  for (const url of candidats) {
    if (!url.startsWith("https://")) continue;
    try {
      const r = await fetch(url, { redirect: "follow", cf: { cacheTtl: 86400 } } as RequestInit);
      const type = (r.headers.get("content-type") ?? "").split(";")[0].trim();
      if (!r.ok || !/^image\/(png|x-icon|vnd\.microsoft\.icon|webp|jpeg|gif|avif)$/.test(type)) continue;
      const corps = await r.arrayBuffer();
      if (corps.byteLength === 0 || corps.byteLength > ICONE_MAX) continue;
      return new Response(corps, {
        headers: {
          "content-type": type,
          "cache-control": "public, max-age=86400",
          "x-content-type-options": "nosniff",
          "content-security-policy": "default-src 'none'",
        },
      });
    } catch {
      /* suivant */
    }
  }
  return null;
}

app.get("/api/icone", async (c) => {
  const site = (c.req.query("site") ?? "").toLowerCase();
  if (!sitesAutorises(c.env.ALLOWED_SITES).includes(site)) return c.json({ erreur: "Site inconnu." }, 404);
  const cache = (caches as unknown as { default: Cache }).default;
  const cle = new Request(`https://icone.sillage.invalid/${encodeURIComponent(site)}`);
  const enCache = await cache.match(cle);
  // Copie : les en-têtes d'une réponse sortie du cache sont figés, et le traitement
  // commun des /api/* doit pouvoir en ajouter.
  if (enCache) return new Response(enCache.body, enCache);
  const icone = await chercherIcone(site, prefixe(c.env) ? "" : new URL(c.req.url).hostname, c.env.ASSETS);
  if (!icone) return c.json({ erreur: "Aucune icône trouvée." }, 404, { "cache-control": "public, max-age=3600" });
  c.executionCtx.waitUntil(cache.put(cle, icone.clone()));
  return icone;
});

app.get("/api/session", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l) return refus(c);
  const demo = c.env.DEMO_SITE?.trim();
  const corps: Session = {
    acces: l.acces,
    sites: l.sites,
    entreprisesActives: l.connecte && c.env.ENTREPRISES === "1",
    publics: sitesPublics(c.env),
    fictif: !l.connecte && !!demo && l.sites.includes(demo),
    ...(demo && l.sites.includes(demo) ? { demo } : {}),
    messages: l.connecte && l.acces === TOUS && c.env.CONTACT === "1",
    compteurs: listeSites(c.env.COMPTEUR_SITES).filter((s) => l.sites.includes(s)),
    ...(l.partage ? { partage: l.partage } : {}),
  };
  return c.json(corps);
});

app.get("/api/stats", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l) return refus(c);
  const r = requete(c, l);
  if (!r) return invalide(c);
  const mode = c.req.query("comparer");
  const comparer = mode === "1" || mode === "an";
  const avant = mode === "an" ? { de: decaler(r.de, -364), a: decaler(r.a, -364) } : periodePrecedente(r);
  const [actuel, precedent] = await Promise.all([totauxEtSerie(c.env.DB, r), comparer ? totauxEtSerie(c.env.DB, { ...r, ...avant }) : null]);
  const corps: ReponseStats = {
    periode: { de: r.de, a: r.a },
    totaux: actuel.totaux,
    serie: actuel.serie,
    precedent: precedent?.totaux ?? null,
    seriePrecedente: precedent?.serie ?? null,
    provisoire: r.a >= new Date().toISOString().slice(0, 10),
  };
  return c.json(corps);
});

app.get("/api/top", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l) return refus(c);
  const r = requete(c, l);
  const dim = c.req.query("dim") as DimensionTop;
  if (!r || !DIMENSIONS_TOP.includes(dim)) return invalide(c);
  const limite = Math.min(Math.max(Number(c.req.query("limite")) || 10, 1), 500);
  return c.json({ lignes: await classement(c.env.DB, r, dim, limite) });
});

app.get("/api/temps-reel", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l) return refus(c);
  const demande = c.req.query("site")?.toLowerCase();
  const sites = demande ? l.sites.filter((s) => s === demande) : l.sites;
  if (!sites.length) return invalide(c);
  return c.json(await tempsReel(c.env.DB, sites));
});

app.get("/api/evenements", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l) return refus(c);
  const r = requete(c, l);
  if (!r) return invalide(c);
  const w = clausePeriode(r.sites, r);
  const { results } = await c.env.DB.prepare(
    `SELECT type, CASE WHEN type = 'introuvable' THEN page || CASE WHEN COALESCE(cible, '') <> '' THEN ' ← ' || cible ELSE '' END ELSE COALESCE(cible, '') END AS cible, COUNT(*) AS n, COUNT(DISTINCT substr(date, 1, 10) || COALESCE(visiteur, id)) AS visiteurs FROM evenements WHERE ${w.sql} AND type <> 'clic' GROUP BY type, cible ORDER BY n DESC LIMIT 100`,
  )
    .bind(...w.valeurs)
    .all();
  return c.json({ lignes: results });
});

app.get("/api/robots", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l) return refus(c);
  const r = requete(c, l);
  if (!r) return invalide(c);
  const w = clausePeriode(r.sites, r);
  const [robots, pages] = await Promise.all([
    c.env.DB.prepare(`SELECT robot, editeur, COUNT(*) AS n FROM robots_ia WHERE ${w.sql} GROUP BY robot, editeur ORDER BY n DESC LIMIT 50`).bind(...w.valeurs).all(),
    c.env.DB.prepare(`SELECT page, COUNT(*) AS n FROM robots_ia WHERE ${w.sql} GROUP BY page ORDER BY n DESC LIMIT 20`).bind(...w.valeurs).all(),
  ]);
  return c.json({ robots: robots.results, pages: pages.results });
});

/** 75e centile d'une liste de mesures (seuil retenu par les Web Vitals). */
export const centile75 = (valeurs: number[]): number | null => {
  if (!valeurs.length) return null;
  const tri = [...valeurs].sort((a, b) => a - b);
  return tri[Math.min(tri.length - 1, Math.ceil(tri.length * 0.75) - 1)];
};

type Mesure = { page: string; lcp: number | null; inp: number | null; cls: number | null };

const resumer = (liste: Mesure[]) => ({
  n: liste.length,
  lcp: centile75(liste.map((m) => m.lcp).filter((v): v is number => v !== null)),
  inp: centile75(liste.map((m) => m.inp).filter((v): v is number => v !== null)),
  cls: centile75(liste.map((m) => m.cls).filter((v): v is number => v !== null)),
});

app.get("/api/performances", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l) return refus(c);
  const r = requete(c, l);
  if (!r) return invalide(c);
  const w = clausePeriode(r.sites, r);
  const { results } = await c.env.DB.prepare(`SELECT page, lcp, inp, cls FROM performances WHERE ${w.sql} ORDER BY id DESC LIMIT 5000`)
    .bind(...w.valeurs)
    .all<Mesure>();
  const parPage = new Map<string, Mesure[]>();
  for (const m of results) parPage.set(m.page, [...(parPage.get(m.page) ?? []), m]);
  return c.json({
    global: resumer(results),
    pages: [...parPage.entries()]
      .map(([page, liste]) => ({ page, ...resumer(liste) }))
      .sort((a, b) => b.n - a.n)
      .slice(0, 30),
  });
});

/* Entreprises, journal et export : jamais en démonstration publique. */

app.get("/api/entreprises", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l?.connecte) return refus(c);
  const r = requete(c, l);
  if (!r) return invalide(c);
  const w = clausePeriode(r.sites, r);
  const { results: vues } = await c.env.DB.prepare(
    `SELECT org, COUNT(*) AS pv, COUNT(DISTINCT substr(date, 1, 10)) AS jours, MAX(date) AS derniere, GROUP_CONCAT(DISTINCT page) AS pages FROM visites WHERE ${w.sql} AND org IS NOT NULL AND robot = 0 GROUP BY org ORDER BY pv DESC LIMIT 300`,
  )
    .bind(...w.valeurs)
    .all<{ org: string; pv: number; jours: number; derniere: string; pages: string | null }>();
  const orgs = new Map<string, OrganisationVue>();
  const cles = vues.map((v) => v.org);
  for (let i = 0; i < cles.length; i += 90) {
    const paquet = cles.slice(i, i + 90);
    const { results } = await c.env.DB.prepare(
      `SELECT cle, statut, nom, siren, naf, effectif, categorie, commune, region, source, confiance FROM organisations WHERE cle IN (${paquet.map(() => "?").join(", ")})`,
    )
      .bind(...paquet)
      .all<OrganisationVue>();
    for (const o of results) orgs.set(o.cle, o);
  }
  const lignes = vues.flatMap((v) => {
    const o = orgs.get(v.org);
    if (!o || o.statut === "aucune") return [];
    // Entreprise individuelle ou effectif inconnu : jamais de nom, de SIREN ni de commune.
    const masquee = o.statut !== "entreprise";
    return [
      {
        cle: v.org,
        masquee,
        nom: masquee ? null : o.nom,
        siren: masquee ? null : o.siren,
        naf: masquee ? null : o.naf,
        effectif: masquee ? null : o.effectif,
        categorie: masquee ? null : o.categorie,
        commune: masquee ? null : o.commune,
        confiance: o.confiance,
        pv: v.pv,
        jours: v.jours,
        derniere: v.derniere,
        pages: (v.pages ?? "").split(",").slice(0, 12),
      },
    ];
  });
  return c.json({ actives: c.env.ENTREPRISES === "1", lignes });
});

// Formulaire de contact : JSON (site.ts) ou envoi classique sans JavaScript (redirection 303).
app.post("/api/contact", async (c) => {
  if (c.env.CONTACT !== "1") return c.json({ erreur: "Introuvable." }, 404);
  if (!memeOrigine(c.req.raw)) return new Response(null, { status: 403 });
  const json = (c.req.header("content-type") ?? "").includes("application/json");
  let corps: Record<string, unknown> = {};
  try {
    corps = json ? ((await c.req.json()) as Record<string, unknown>) : Object.fromEntries((await c.req.formData()).entries());
  } catch {
    /* corps illisible : rejeté par la validation */
  }
  const r = lireMessage(corps, Date.now());
  const page = corps.langue === "en" ? "/en/contact/" : "/contact/";
  const repondre = (statut: number, erreur?: string) =>
    json ? c.json(erreur ? { erreur } : { ok: true }, statut as 200) : c.redirect(`${page}?${erreur ? "erreur=1" : "envoye=1"}#formulaire`, 303);
  if (!r.ok) return repondre(400, r.erreur);
  if (r.robot) return repondre(200);
  if ((await enregistrer(c.env.DB, r.message)) === "trop") {
    return repondre(429, corps.langue === "en" ? "Too many messages right now. Please email us instead." : "Trop de messages en ce moment. Écrivez-nous plutôt par e-mail.");
  }
  return repondre(200);
});

app.get("/api/messages", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l?.connecte || l.acces !== TOUS || c.env.CONTACT !== "1") return refus(c);
  const { results } = await c.env.DB.prepare("SELECT id, date, nom, email, entreprise, objet, message, langue FROM messages ORDER BY id DESC LIMIT 200").all();
  return c.json({ messages: results });
});

/* ── Parcours (pages vues brutes, sans donnée d'identification) ───────── */

app.get("/api/parcours/:vue", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l) return refus(c);
  const r = requete(c, l);
  if (!r) return invalide(c);
  switch (c.req.param("vue")) {
    case "entonnoir": {
      const etapes = lireEtapes(c.req.query("etapes"));
      if (!etapes) return c.json({ erreur: "De 2 à 5 étapes, chacune commençant par « / »." }, 400);
      return c.json({ etapes: await entonnoir(c.env.DB, r, etapes) });
    }
    case "page": {
      const page = c.req.query("page") ?? "";
      if (!page.startsWith("/") || page.length > 300) return invalide(c);
      return c.json(await autourDe(c.env.DB, r, page));
    }
    case "sorties":
      return c.json({ lignes: await sorties(c.env.DB, r) });
    case "lecture":
      return c.json({ lignes: await lecture(c.env.DB, r) });
    case "heures":
      return c.json({ cases: await heures(c.env.DB, r) });
    default:
      return c.json({ erreur: "Introuvable." }, 404);
  }
});

/* ── Annotations de la courbe ────────────────────────────────────────── */

/** Notes d'exemple de la démonstration, datées par rapport à aujourd'hui : jamais stockées. */
const annotationsDemo = (site: string) => {
  const auj = new Date().toISOString().slice(0, 10);
  return [
    { id: -1, site, jour: decaler(auj, -9), texte: "Article de blog publié" },
    { id: -2, site, jour: decaler(auj, -23), texte: "Campagne LinkedIn lancée" },
  ];
};

// Compteur public : image SVG des visiteurs des 30 derniers jours, pour les sites listés
// dans COMPTEUR_SITES seulement. Mise en cache une heure.
app.get("/api/compteur", async (c) => {
  const site = c.req.query("site")?.toLowerCase() ?? "";
  if (!listeSites(c.env.COMPTEUR_SITES).includes(site) || !sitesAutorises(c.env.ALLOWED_SITES).includes(site)) return c.json({ erreur: "Compteur non activé pour ce site." }, 404);
  const a = new Date().toISOString().slice(0, 10);
  const { totaux } = await totauxEtSerie(c.env.DB, { sites: [site], de: decaler(a, -29), a, filtres: {} });
  return new Response(badge(totaux.visiteurs, c.req.query("langue") === "en" ? "en" : "fr"), {
    headers: { "content-type": "image/svg+xml; charset=utf-8", "cache-control": "public, max-age=3600", "cross-origin-resource-policy": "cross-origin", "x-content-type-options": "nosniff" },
  });
});

/** Clé du flux RSS d'un site : signée avec les secrets de l'installation (comme les sessions). */
const cleFlux = async (site: string, env: Env) => (await signer(`flux|${site}`, env)).slice(0, 32);
const lienTableau = (c: C) => `${new URL(c.req.url).origin}${prefixe(c.env) || "/app"}/`;

// Adresse du flux RSS d'un site lisible par la session (ou par la démonstration).
app.get("/api/flux/lien", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l) return refus(c);
  const site = c.req.query("site")?.toLowerCase() ?? "";
  if (!l.sites.includes(site)) return invalide(c);
  return c.json({ url: `${new URL(c.req.url).origin}${prefixe(c.env)}/api/flux?site=${encodeURIComponent(site)}&cle=${await cleFlux(site, c.env)}` });
});

// Flux RSS des faits marquants : jours inhabituels des 60 derniers jours, bilans hebdomadaires.
app.get("/api/flux", async (c) => {
  const site = c.req.query("site")?.toLowerCase() ?? "";
  const cle = c.req.query("cle") ?? "";
  if (!sitesAutorises(c.env.ALLOWED_SITES).includes(site) || !(await egaux(cle, await cleFlux(site, c.env)))) return c.json({ erreur: "Flux introuvable." }, 404);
  const hier = decaler(new Date().toISOString().slice(0, 10), -1);
  const { serie } = await totauxEtSerie(c.env.DB, { sites: [site], de: decaler(hier, -59 - 56), a: hier, filtres: {} });
  const lien = lienTableau(c);
  return new Response(rss(site, faits(site, serie, hier, lien), lien), { headers: { "content-type": "application/rss+xml; charset=utf-8", "cache-control": "private, max-age=3600", "x-robots-tag": "noindex" } });
});

/** Configuration réelle, pour le registre et le paragraphe de confidentialité. */
async function configuration(env: Env, sites: string[]): Promise<Configuration> {
  const marques = sites.map(() => "?").join(", ");
  const types = async (sql: string) => !!(await env.DB.prepare(sql.replace("%s", marques)).bind(...sites).first());
  return {
    conservation: await conservationEffective(env.DB, conservation(env)),
    entreprises: env.ENTREPRISES === "1",
    contact: env.CONTACT === "1",
    ia: env.IA === "1",
    vitesse: sites.length > 0 && (await types("SELECT 1 FROM performances WHERE site IN (%s) LIMIT 1")),
    comportement: sites.length > 0 && (await types("SELECT 1 FROM evenements WHERE site IN (%s) AND type = 'clic' LIMIT 1")),
    exclusions: true,
  };
}

// Liens de partage en lecture seule (administrateur).
app.get("/api/partages", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l?.connecte || l.acces !== TOUS) return refus(c);
  return c.json({ partages: await listerPartages(c.env.DB, l.sites) });
});

app.post("/api/partages", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l?.connecte || l.acces !== TOUS) return refus(c);
  if (!memeOrigine(c.req.raw)) return new Response(null, { status: 403 });
  const p = lirePartage(await c.req.json().catch(() => null), l.sites);
  if (typeof p === "string") return c.json({ erreur: p }, 400);
  const cree = await creerPartage(c.env.DB, p);
  await journaliser(c.env.DB, "partage créé", `${p.site} pour « ${p.nom} »${cree.expiration ? `, jusqu'au ${cree.expiration.slice(0, 10)}` : ", sans limite"}${p.motDePasse ? ", avec mot de passe" : ""}`);
  return c.json({ id: cree.id, url: `${new URL(c.req.url).origin}${prefixe(c.env) || "/app"}/partage?jeton=${cree.jeton}` });
});

app.delete("/api/partages/:id", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l?.connecte || l.acces !== TOUS) return refus(c);
  if (!memeOrigine(c.req.raw)) return new Response(null, { status: 403 });
  const id = Number(c.req.param("id"));
  if (!Number.isInteger(id) || !(await revoquerPartage(c.env.DB, id, l.sites))) return c.json({ erreur: "Lien introuvable." }, 404);
  await journaliser(c.env.DB, "partage révoqué", `lien n° ${id}`);
  return c.json({ ok: true });
});

// Ouverture d'un lien partagé : pose une session en lecture seule, limitée au site du lien.
app.post("/api/partage/ouvrir", async (c) => {
  if (!memeOrigine(c.req.raw)) return new Response(null, { status: 403 });
  const essais = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM echecs WHERE date > datetime('now', '-15 minutes')").first<{ n: number }>();
  if ((essais?.n ?? 0) >= ESSAIS_MAX) return c.json({ erreur: "Trop d'essais. Réessayez dans un quart d'heure." }, 429);
  const corps = (await c.req.json().catch(() => ({}))) as { jeton?: unknown; motDePasse?: unknown };
  const r = await ouvrirPartage(c.env.DB, typeof corps.jeton === "string" ? corps.jeton : "", typeof corps.motDePasse === "string" ? corps.motDePasse : "");
  if (r === "inconnu" || r === "mot-de-passe") {
    if (r === "mot-de-passe" && typeof corps.motDePasse === "string" && corps.motDePasse) await c.env.DB.prepare("INSERT INTO echecs DEFAULT VALUES").run();
    return c.json(r === "inconnu" ? { erreur: "Ce lien n'existe pas, a été révoqué ou a expiré." } : { erreur: "Mot de passe incorrect.", motDePasse: true }, r === "inconnu" ? 404 : 401);
  }
  const fin = Math.min(Date.now() + SESSION_JOURS * 86400_000, r.expiration ? Date.parse(`${r.expiration.replace(" ", "T")}Z`) : Infinity);
  const expiration = String(fin);
  const code = b64url(`partage:${r.id}`);
  const jeton = `${expiration}.${code}.${await signer(`${expiration}.${code}`, c.env)}`;
  return c.json({ site: r.site }, 200, {
    "set-cookie": `${COOKIE}=${jeton}; Path=${prefixe(c.env)}/api; Max-Age=${Math.max(60, Math.round((fin - Date.now()) / 1000))}; HttpOnly; Secure; SameSite=Strict`,
  });
});

// Conformité : registre, paragraphe de confidentialité (fr, en), réglages ; journal pour l'administrateur.
app.get("/api/conformite", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l) return refus(c);
  const cfg = await configuration(c.env, l.sites);
  const admin = l.connecte && l.acces === TOUS;
  return c.json({
    configuration: cfg,
    registre: { fr: registre(cfg, "fr"), en: registre(cfg, "en") },
    paragraphe: { fr: paragraphe(cfg, "fr"), en: paragraphe(cfg, "en") },
    modifiable: admin,
    audit: admin ? await lireAudit(c.env.DB) : [],
  });
});

app.post("/api/conformite/conservation", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l?.connecte || l.acces !== TOUS) return refus(c);
  if (!memeOrigine(c.req.raw)) return new Response(null, { status: 403 });
  const mois = Number(((await c.req.json().catch(() => ({}))) as { mois?: unknown }).mois);
  if (!Number.isInteger(mois) || mois < 1 || mois > 25) return c.json({ erreur: "De 1 à 25 mois." }, 400);
  await c.env.DB.prepare("INSERT INTO etat (cle, valeur) VALUES ('conservation', ?) ON CONFLICT (cle) DO UPDATE SET valeur = excluded.valeur").bind(String(mois)).run();
  await journaliser(c.env.DB, "réglage", `durée de conservation : ${mois} mois`);
  return c.json({ ok: true });
});

app.post("/api/donnees/supprimer", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l?.connecte || l.acces !== TOUS) return refus(c);
  if (!memeOrigine(c.req.raw)) return new Response(null, { status: 403 });
  const d = lireSuppression(await c.req.json().catch(() => null), l.sites);
  if (typeof d === "string") return c.json({ erreur: d }, 400);
  const lignes = await supprimer(c.env.DB, d);
  await journaliser(c.env.DB, "suppression", `${d.site}, du ${d.de} au ${d.a}${d.page ? `, page ${d.page}` : ""} : ${lignes} lignes`);
  return c.json({ lignes });
});

// Vérificateur d'installation : la balise est-elle bien posée sur cette page du site ?
app.get("/api/verifier", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l?.connecte) return refus(c);
  let url: URL;
  try {
    url = new URL(c.req.query("url") ?? "");
  } catch {
    return c.json({ erreur: "Adresse invalide." }, 400);
  }
  if (url.protocol !== "https:" || !l.sites.includes(url.host.toLowerCase())) return c.json({ erreur: "Adresse en https d'un de vos sites seulement." }, 400);
  let rep: Response;
  try {
    rep = await fetch(url.href, { headers: { "user-agent": "Sillage-verification (+https://sillage.kayzen-lyon.com)" }, redirect: "follow", signal: AbortSignal.timeout(8000) });
  } catch {
    return c.json({ erreur: "Page injoignable." }, 502);
  }
  const html = (await rep.text()).slice(0, 2_000_000);
  const cookies = (rep.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie?.() ?? [];
  return c.json(verifierPage(html, rep.status, cookies, rep.url || url.href, new URL(c.req.url).host, prefixe(c.env)));
});

// Qualité du site : disponibilité, échéance du domaine, pages analysées, vitesse, erreurs.
app.get("/api/qualite", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l) return refus(c);
  const site = (c.req.query("site") ?? (l.sites.length === 1 ? l.sites[0] : ""))?.toLowerCase();
  if (!site || !l.sites.includes(site)) return c.json({ erreur: "Choisissez un site." }, 400);
  return c.json({ site, hote: hoteDe(site, c.env.DEMO_SITE?.trim(), c.env.DEMO_HOTE), ...(await lireQualite(c.env.DB, site)) });
});

// Analyse immédiate d'un site (administrateur), au plus une fois toutes les 10 minutes.
app.post("/api/qualite/analyser", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l?.connecte || l.acces !== TOUS) return refus(c);
  if (!memeOrigine(c.req.raw)) return new Response(null, { status: 403 });
  const site = c.req.query("site")?.toLowerCase() ?? "";
  const cible = sitesQualite(c.env).find((s) => s.site === site);
  if (!cible || !l.sites.includes(site)) return invalide(c);
  const cle = `qualite:analyse:${site}`;
  const derniere = await c.env.DB.prepare("SELECT valeur FROM etat WHERE cle = ?").bind(cle).first<{ valeur: string }>();
  if (derniere && Date.now() - Number(derniere.valeur) < 600_000) return c.json({ erreur: "Analyse déjà faite il y a moins de 10 minutes." }, 429);
  await c.env.DB.prepare("INSERT INTO etat (cle, valeur) VALUES (?, ?) ON CONFLICT (cle) DO UPDATE SET valeur = excluded.valeur").bind(cle, String(Date.now())).run();
  await verifierDisponibilite(c.env.DB, [cible]);
  await analyserSites(c.env.DB, [cible]);
  return c.json({ ok: true });
});

// Tendances : aujourd'hui contre la semaine dernière, jours anormaux, prévision à 30 jours.
app.get("/api/tendances", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l) return refus(c);
  const r = requete(c, l);
  if (!r) return invalide(c);
  return c.json(await tendances(c.env.DB, r));
});

// Comportement d'une page (module c.js) ; sans page : les pages où l'on clique sans succès.
app.get("/api/comportement", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l) return refus(c);
  const r = requete(c, l);
  if (!r) return invalide(c);
  const page = c.req.query("page");
  if (page === undefined) return c.json({ pages: await pagesAFriction(c.env.DB, r) });
  if (!page.startsWith("/") || page.length > 300) return invalide(c);
  return c.json(await comportementPage(c.env.DB, r, page, c.req.query("ecran") === "m" ? "m" : "o"));
});

app.get("/api/annotations", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l) return refus(c);
  const r = requete(c, l);
  if (!r) return invalide(c);
  const demo = c.env.DEMO_SITE?.trim();
  const { results } = await c.env.DB.prepare(`SELECT id, site, jour, texte FROM annotations WHERE site IN (${r.sites.map(() => "?").join(", ")}) AND jour BETWEEN ? AND ? ORDER BY jour`)
    .bind(...r.sites, r.de, r.a)
    .all<{ id: number; site: string; jour: string; texte: string }>();
  const exemples = demo && r.sites.includes(demo) ? annotationsDemo(demo).filter((a) => a.jour >= r.de && a.jour <= r.a) : [];
  return c.json({ annotations: [...exemples, ...results], modifiable: l.connecte });
});

app.post("/api/annotations", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l?.connecte) return refus(c);
  if (!memeOrigine(c.req.raw)) return new Response(null, { status: 403 });
  const b = (await c.req.json().catch(() => ({}))) as { site?: unknown; jour?: unknown; texte?: unknown };
  const site = typeof b.site === "string" ? b.site.toLowerCase() : "";
  const jour = typeof b.jour === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.jour) ? b.jour : "";
  const texte = typeof b.texte === "string" ? b.texte.trim() : "";
  if (!l.sites.includes(site) || !jour || texte.length < 2 || texte.length > 140) return c.json({ erreur: "Site, date et texte de 2 à 140 caractères." }, 400);
  const ligne = await c.env.DB.prepare("INSERT INTO annotations (site, jour, texte) VALUES (?, ?, ?) RETURNING id").bind(site, jour, texte).first<{ id: number }>();
  return c.json({ id: ligne?.id });
});

app.delete("/api/annotations/:id", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l?.connecte) return refus(c);
  if (!memeOrigine(c.req.raw)) return new Response(null, { status: 403 });
  const res = await c.env.DB.prepare(`DELETE FROM annotations WHERE id = ? AND site IN (${l.sites.map(() => "?").join(", ")})`)
    .bind(Number(c.req.param("id")), ...l.sites)
    .run();
  return res.meta.changes ? c.json({ ok: true }) : c.json({ erreur: "Note introuvable." }, 404);
});

/* ── Objectifs (définis dans le tableau de bord) ────────────────────────── */

const OBJECTIFS_MAX = 50;

/** Objectifs d'exemple du site de démonstration : jamais stockés, toujours en lecture seule. */
const objectifsDemo = (site: string): Objectif[] => [
  { id: -1, site, nom: "Demande de devis", type: "evenement", cible: "formulaire:devis", valeur: 15000, cible_mois: 40 },
  { id: -2, site, nom: "Appel téléphonique", type: "evenement", cible: "telephone", valeur: 8000, cible_mois: null },
  { id: -3, site, nom: "Visite des tarifs", type: "page", cible: "/tarifs/", valeur: null, cible_mois: 300 },
  { id: -4, site, nom: "Lecture du blog", type: "page", cible: "/blog/*", valeur: null, cible_mois: null },
];

async function objectifsDe(env: Env, sites: string[]): Promise<Objectif[]> {
  const demo = env.DEMO_SITE?.trim();
  const { results } = await env.DB.prepare(`SELECT id, site, nom, type, cible, valeur, cible_mois FROM objectifs WHERE site IN (${sites.map(() => "?").join(", ")}) ORDER BY id`)
    .bind(...sites)
    .all<Objectif>();
  return [...(demo && sites.includes(demo) ? objectifsDemo(demo) : []), ...results];
}

app.get("/api/objectifs", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l) return refus(c);
  const r = requete(c, l);
  if (!r) return invalide(c);
  const auj = new Date().toISOString().slice(0, 10);
  const liste = await objectifsDe(c.env, r.sites);
  const resultats = await Promise.all(liste.map(async (o) => ({ ...o, ...(await resultat(c.env.DB, o, r, `${auj.slice(0, 8)}01`, auj)) })));
  return c.json({ objectifs: resultats, modifiable: l.connecte });
});

app.get("/api/revenus", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l) return refus(c);
  const r = requete(c, l);
  if (!r) return invalide(c);
  const [actuel, avant] = await Promise.all([revenus(c.env.DB, r), revenus(c.env.DB, { ...r, ...periodePrecedente(r) })]);
  return c.json({ ...actuel, precedent: avant.montant });
});

app.get("/api/objectifs/:id/origines", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l) return refus(c);
  const r = requete(c, l);
  if (!r) return invalide(c);
  const o = (await objectifsDe(c.env, r.sites)).find((x) => x.id === Number(c.req.param("id")));
  if (!o) return c.json({ erreur: "Objectif introuvable." }, 404);
  return c.json(await origines(c.env.DB, o, r));
});

app.post("/api/objectifs", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l?.connecte) return refus(c);
  if (!memeOrigine(c.req.raw)) return new Response(null, { status: 403 });
  const o = lireObjectif((await c.req.json().catch(() => ({}))) as Record<string, unknown>, l.sites);
  if (typeof o === "string") return c.json({ erreur: o }, 400);
  const n = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM objectifs WHERE site = ?").bind(o.site).first<{ n: number }>();
  if ((n?.n ?? 0) >= OBJECTIFS_MAX) return c.json({ erreur: `${OBJECTIFS_MAX} objectifs au plus par site.` }, 400);
  const ligne = await c.env.DB.prepare("INSERT INTO objectifs (site, nom, type, cible, valeur, cible_mois) VALUES (?, ?, ?, ?, ?, ?) RETURNING id")
    .bind(o.site, o.nom, o.type, o.cible, o.valeur, o.cible_mois)
    .first<{ id: number }>();
  return c.json({ id: ligne?.id });
});

app.delete("/api/objectifs/:id", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l?.connecte) return refus(c);
  if (!memeOrigine(c.req.raw)) return new Response(null, { status: 403 });
  const id = Number(c.req.param("id"));
  const res = await c.env.DB.prepare(`DELETE FROM objectifs WHERE id = ? AND site IN (${l.sites.map(() => "?").join(", ")})`)
    .bind(id, ...l.sites)
    .run();
  return res.meta.changes ? c.json({ ok: true }) : c.json({ erreur: "Objectif introuvable." }, 404);
});

/* ── Interface générative ─────────────────────────────────────────────── */

const langueDe = (v: unknown): Langue => (v === "en" ? "en" : "fr");

app.get("/api/ia/quota", async (c) => {
  if (!(await lecteur(c.req.raw, c.env))) return refus(c);
  return c.json(await quota(c.env));
});

// Question en langage naturel → vue assemblée (catalogue validé, repli sans IA).
app.post("/api/ia/vue", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l) return refus(c);
  if (!memeOrigine(c.req.raw)) return new Response(null, { status: 403 });
  const corps = (await c.req.json().catch(() => ({}))) as { question?: unknown; langue?: unknown };
  const question = typeof corps.question === "string" ? corps.question.trim() : "";
  if (question.length < 3 || question.length > 500) return c.json({ erreur: "Question de 3 à 500 caractères." }, 400);
  const r = requete(c, l);
  if (!r) return invalide(c);
  // Contexte donné au modèle : les pages les plus lues, pour qu'il puisse filtrer sur une vraie adresse.
  const pages = await classement(c.env.DB, r, "page", 15);
  const contexte = `pages les plus lues : ${pages.map((p) => p.valeur).join(", ") || "aucune"}`;
  const { vue, source } = await composerVue(c.env, l.acces, question, langueDe(corps.langue), contexte);
  return c.json({ vue, source, quota: await quota(c.env) });
});

// Résumé rédigé de la période ; chaque nombre cité est vérifié contre les données.
app.post("/api/ia/resume", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l) return refus(c);
  if (!memeOrigine(c.req.raw)) return new Response(null, { status: 403 });
  const r = requete(c, l);
  if (!r) return invalide(c);
  const avant = periodePrecedente(r);
  const [actuel, precedent, provenances, pages] = await Promise.all([
    totauxEtSerie(c.env.DB, r),
    totauxEtSerie(c.env.DB, { ...r, ...avant }),
    classement(c.env.DB, r, "provenance", 5),
    classement(c.env.DB, r, "page", 5),
  ]);
  const donnees = { de: r.de, a: r.a, totaux: actuel.totaux, precedent: precedent.totaux, provenances, pages };
  const { texte, source } = await resumerIA(c.env, l.acces, donnees, langueDe(c.req.query("langue")));
  return c.json({ texte, source, quota: await quota(c.env) });
});

// Explication d'un jour : écarts à la moyenne des 14 jours précédents, calculés ici ; l'IA ne fait que rédiger.
app.post("/api/ia/expliquer", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l) return refus(c);
  if (!memeOrigine(c.req.raw)) return new Response(null, { status: 403 });
  const r = requete(c, l);
  if (!r || r.de !== r.a) return invalide(c);
  const avant = { ...r, de: decaler(r.de, -14), a: decaler(r.de, -1) };
  const dims = ["provenance", "page", "pays"] as const;
  const [ici, base, totJour, totAvant] = await Promise.all([
    Promise.all(dims.map((d) => classement(c.env.DB, r, d, 40))),
    Promise.all(dims.map((d) => classement(c.env.DB, avant, d, 40))),
    totauxEtSerie(c.env.DB, r),
    totauxEtSerie(c.env.DB, avant),
  ]);
  const parDim = (t: typeof ici) => ({ provenance: t[0], page: t[1], pays: t[2] });
  const donnees = { jour: r.de, visiteurs: totJour.totaux.visiteurs, habituel: Math.round(totAvant.totaux.visiteurs / 14), contributions: contributions(parDim(ici), parDim(base)) };
  const { texte, source } = await expliquer(c.env, l.acces, donnees, langueDe(c.req.query("langue")));
  return c.json({ ...donnees, texte, source, quota: await quota(c.env) });
});

// Journal des questions posées (accès à tous les sites seulement) : aucune donnée de visiteur.
app.get("/api/ia/journal", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l?.connecte || l.acces !== TOUS) return refus(c);
  const { results } = await c.env.DB.prepare("SELECT id, date, acces, genre, question, source FROM ia_journal ORDER BY id DESC LIMIT 100").all();
  return c.json({ lignes: results });
});

app.get("/api/journal", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l?.connecte) return refus(c);
  const r = requete(c, l);
  if (!r) return invalide(c);
  const w = clausePeriode(r.sites, r);
  const { results } = await c.env.DB.prepare(
    `SELECT id, date, site, page, provenance, pays, ville, appareil, navigateur, systeme, duree, defilement, visiteur FROM visites WHERE ${w.sql} AND robot = 0 ORDER BY id DESC LIMIT 200`,
  )
    .bind(...w.valeurs)
    .all();
  return c.json({ lignes: results });
});

const champ = (v: unknown) => {
  const t = v === null || v === undefined ? "" : String(v);
  // Neutralise les formules (=, +, -, @) qu'un tableur exécuterait.
  const sur = /^[=+\-@\t\r]/.test(t) ? `'${t}` : t;
  return /[",;\n]/.test(sur) ? `"${sur.replace(/"/g, '""')}"` : sur;
};

app.get("/api/export", async (c) => {
  const l = await lecteur(c.req.raw, c.env);
  if (!l?.connecte) return refus(c);
  const r = requete(c, l);
  if (!r) return invalide(c);
  const w = clausePeriode(r.sites, r);
  const { results } = await c.env.DB.prepare(
    `SELECT v.date, v.site, v.page, v.ville, v.pays, v.reseau, v.appareil, v.navigateur, v.provenance, v.campagne, v.visiteur, v.duree, v.defilement, o.statut, o.nom, o.siren, o.naf
     FROM visites v LEFT JOIN organisations o ON o.cle = v.org WHERE ${w.sql.replace(/\b(site|date)\b/g, "v.$1")} AND v.robot = 0 ORDER BY v.id LIMIT ${EXPORT_MAX}`,
  )
    .bind(...w.valeurs)
    .all<Record<string, unknown>>();
  await journaliser(c.env.DB, "export", `${r.sites.join(", ")}, du ${r.de} au ${r.a} : ${results.length} lignes`);
  const entete = ["date_utc", "site", "page", "ville", "pays", "reseau", "type_reseau", "appareil", "navigateur", "provenance", "campagne", "visiteur_du_jour", "lecture_s", "defilement_pct", "entreprise", "siren", "naf"];
  const lignes = results.map((p) => {
    const ok = p.statut === "entreprise";
    const nom = ok ? p.nom : p.statut === "masquee" ? "petite structure (masquée)" : "";
    return [p.date, p.site, p.page, p.ville, p.pays, p.reseau, typeDeReseau((p.reseau as string | null) ?? null), p.appareil, p.navigateur, p.provenance, p.campagne, p.visiteur, p.duree, p.defilement, nom, ok ? p.siren : "", ok ? p.naf : ""]
      .map(champ)
      .join(",");
  });
  return new Response("﻿" + [entete.join(","), ...lignes].join("\r\n"), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="sillage-${r.sites.length === 1 ? r.sites[0] : "tous-les-sites"}-${r.de}-${r.a}.csv"`,
      "cache-control": "no-store",
    },
  });
});

app.all("/api/*", (c) => c.json({ erreur: "Introuvable." }, 404));
// Le site de présentation n'est indexé que sur l'instance officielle (INDEXER=1) :
// une installation ordinaire ne doit pas apparaître dans les moteurs de recherche.
app.get("/robots.txt", (c) =>
  c.text(
    c.env.INDEXER === "1"
      ? `User-agent: *
Allow: /
Disallow: /app/
Disallow: /api/

Sitemap: ${new URL("/sitemap.xml", c.req.url).href}
`
      : "User-agent: *\nDisallow: /\n",
    200,
    { "cache-control": "public, max-age=3600" },
  ),
);
app.use("*", async (c, next) => {
  await next();
  if (c.env.INDEXER !== "1" && !c.req.path.startsWith("/api/")) {
    c.res = new Response(c.res.body, c.res);
    c.res.headers.set("x-robots-tag", "noindex, nofollow");
  }
});

// Toutes les adresses de l'application (/app/temps-reel…) servent la même page.
app.get("/app/*", (c) => c.env.ASSETS.fetch(new Request(new URL("/app/", c.req.url), c.req.raw)));
app.all("*", (c) => c.env.ASSETS.fetch(c.req.raw));

/* ── Purge quotidienne ─────────────────────────────────────────────────── */

export async function purger(env: Env): Promise<void> {
  const age = `-${await conservationEffective(env.DB, conservation(env))} months`;
  await env.DB.prepare("DELETE FROM visites WHERE date < datetime('now', ?)").bind(age).run();
  await env.DB.prepare("DELETE FROM evenements WHERE date < datetime('now', ?)").bind(age).run();
  await env.DB.prepare("DELETE FROM robots_ia WHERE date < datetime('now', ?)").bind(age).run();
  await env.DB.prepare("DELETE FROM performances WHERE date < datetime('now', ?)").bind(age).run();
  // Les agrégats ne contiennent aucune empreinte : gardés 25 mois pour comparer d'une année à l'autre.
  await env.DB.prepare("DELETE FROM agregats WHERE jour < date('now', '-25 months')").run();
  await env.DB.prepare("DELETE FROM jours WHERE jour < date('now', '-25 months')").run();
  await env.DB.prepare("DELETE FROM organisations WHERE date < datetime('now', '-30 days')").run();
  await env.DB.prepare("DELETE FROM quota_api WHERE seconde < ?").bind(new Date(Date.now() - 3600_000).toISOString().slice(0, 19)).run();
  await env.DB.prepare("DELETE FROM alertes_envoyees WHERE jour < date('now', '-2 days')").run();
  await env.DB.prepare("DELETE FROM sels WHERE jour < ?").bind(new Date().toISOString().slice(0, 10)).run();
  await env.DB.prepare("DELETE FROM echecs WHERE date < datetime('now', '-1 day')").run();
  // Messages de contact : 3 ans après leur réception (prospection, recommandation CNIL).
  await env.DB.prepare("DELETE FROM ia_journal WHERE date < datetime('now', '-90 days')").run();
  await env.DB.prepare("DELETE FROM messages WHERE date < datetime('now', '-3 years')").run();
  await env.DB.prepare("DELETE FROM disponibilite WHERE date < datetime('now', '-90 days')").run();
  await env.DB.prepare("DELETE FROM audit WHERE date < datetime('now', '-1 year')").run();
}

/** Sites vérifiés par la surveillance de qualité, avec l'hôte réellement interrogé. */
const sitesQualite = (env: Env) =>
  sitesAutorises(env.ALLOWED_SITES)
    .map((site) => ({ site, hote: hoteDe(site, env.DEMO_SITE?.trim(), env.DEMO_HOTE) }))
    .filter((s): s is { site: string; hote: string } => !!s.hote);

const sansContexte = { waitUntil: (p: Promise<unknown>) => void p.catch(() => undefined), passThroughOnException: () => undefined, props: {} } as unknown as ExecutionContext;

/** La tâche « 17 4 * * * » purge ; l'autre (toutes les 15 minutes) agrège les jours clos. */
const CRON_PURGE = "17 4 * * *";

/** Montant d'un achat en centimes : nombre fini de 0 à 1 000 000 €, sinon rien. */
export function montantCentimes(m: unknown): number | null {
  return typeof m === "number" && Number.isFinite(m) && m >= 0 && m <= 1_000_000 ? Math.round(m * 100) : null;
}

/** Installation sous un chemin : <PREFIXE>/api/… → /api/…, fichiers → eux-mêmes, toute autre
 *  adresse → l'application (/app/…). Hors du préfixe : introuvable. Null sans préfixe. */
export function sousPrefixe(request: Request, env: Env): Request | null {
  const p = prefixe(env);
  if (!p) return null;
  const url = new URL(request.url);
  if (url.pathname !== p && !url.pathname.startsWith(`${p}/`)) return new Request(new URL("/api/introuvable", url), request);
  const reste = url.pathname.slice(p.length) || "/";
  const fichier = /^\/(api|assets|fonts|flags|logo|kayzen|qr)\//.test(reste) || /\.[a-z0-9]{2,5}$/i.test(reste);
  url.pathname = fichier ? reste : `/app${reste}`;
  return new Request(url, request);
}

export default {
  // Sans contexte (tests), les tâches lancées après la réponse sont simplement attendues en arrière-plan.
  fetch: (request: Request, env: Env, ctx?: ExecutionContext) => app.fetch(sousPrefixe(request, env) ?? request, env, ctx ?? sansContexte),

  async scheduled(evenement: ScheduledController, env: Env): Promise<void> {
    if (evenement.cron === CRON_PURGE) {
      await purger(env);
      const demo = env.DEMO_SITE?.trim();
      await surveiller(env, sitesAutorises(env.ALLOWED_SITES).filter((s) => s !== demo));
      await analyserSites(env.DB, sitesQualite(env));
    }
    else {
      // Démonstration : d'abord les visites fictives écoulées, puis l'agrégation avec
      // le budget de requêtes restant (50 requêtes D1 au plus par appel).
      const demo = env.DEMO_SITE?.trim();
      const faites = demo && sitesAutorises(env.ALLOWED_SITES).includes(demo) ? await alimenterDemo(env.DB, demo) : 0;
      await verifierDisponibilite(env.DB, sitesQualite(env));
      await rattraper(env.DB, sitesAutorises(env.ALLOWED_SITES), Date.now(), 44 - faites);
    }
  },
} satisfies ExportedHandler<Env>;
