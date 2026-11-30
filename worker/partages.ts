// Liens de partage en lecture seule : l'administrateur crée un lien pour un site, avec une
// date d'expiration et, s'il le veut, un mot de passe. Celui qui l'ouvre lit les
// statistiques de ce site seulement, sans journal, entreprises, export ni modification.
// Seule l'empreinte SHA-256 du jeton est gardée : le lien n'est affiché qu'à sa création.

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const sha = async (s: string) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
const aleatoire = (octets: number) => {
  const a = crypto.getRandomValues(new Uint8Array(octets));
  return btoa(String.fromCharCode(...a)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

export interface Partage {
  id: number;
  site: string;
  nom: string;
  cree: string;
  expiration: string | null;
  protege: boolean;
}

export function lirePartage(b: unknown, sites: string[]): { site: string; nom: string; jours: number | null; motDePasse: string | null } | string {
  const x = (b ?? {}) as Record<string, unknown>;
  const site = typeof x.site === "string" ? x.site.toLowerCase() : "";
  const nom = typeof x.nom === "string" ? x.nom.trim() : "";
  const jours = x.jours === null || x.jours === undefined || x.jours === "" ? null : Number(x.jours);
  const motDePasse = typeof x.motDePasse === "string" && x.motDePasse ? x.motDePasse : null;
  if (!sites.includes(site)) return "Site inconnu.";
  if (nom.length < 2 || nom.length > 80) return "Donnez un nom de 2 à 80 caractères (par exemple le nom du client).";
  if (jours !== null && (!Number.isInteger(jours) || jours < 1 || jours > 365)) return "Durée de 1 à 365 jours, ou sans limite.";
  if (motDePasse !== null && (motDePasse.length < 8 || motDePasse.length > 200)) return "Mot de passe de 8 caractères au moins.";
  return { site, nom, jours, motDePasse };
}

export async function creerPartage(db: D1Database, p: { site: string; nom: string; jours: number | null; motDePasse: string | null }, maintenant = Date.now()) {
  const jeton = aleatoire(24);
  const sel = p.motDePasse ? aleatoire(16) : null;
  const expiration = p.jours ? new Date(maintenant + p.jours * 86400_000).toISOString().slice(0, 19).replace("T", " ") : null;
  const ligne = await db
    .prepare("INSERT INTO partages (site, nom, jeton, expiration, sel, mot_de_passe) VALUES (?, ?, ?, ?, ?, ?) RETURNING id")
    .bind(p.site, p.nom, await sha(jeton), expiration, sel, p.motDePasse && sel ? await sha(`${sel}|${p.motDePasse}`) : null)
    .first<{ id: number }>();
  return { id: ligne?.id ?? 0, jeton, expiration };
}

export async function listerPartages(db: D1Database, sites: string[]): Promise<Partage[]> {
  if (!sites.length) return [];
  const { results } = await db
    .prepare(`SELECT id, site, nom, cree, expiration, mot_de_passe IS NOT NULL AS protege FROM partages WHERE site IN (${sites.map(() => "?").join(", ")}) ORDER BY id DESC`)
    .bind(...sites)
    .all<Omit<Partage, "protege"> & { protege: number }>();
  return results.map((r) => ({ ...r, protege: !!r.protege }));
}

export async function revoquerPartage(db: D1Database, id: number, sites: string[]): Promise<boolean> {
  if (!sites.length) return false;
  const r = await db.prepare(`DELETE FROM partages WHERE id = ? AND site IN (${sites.map(() => "?").join(", ")})`).bind(id, ...sites).run();
  return (r.meta?.changes ?? 0) > 0;
}

const actif = (expiration: string | null, maintenant: number) => !expiration || Date.parse(`${expiration.replace(" ", "T")}Z`) > maintenant;

/** Ouvre un lien : jeton connu, non expiré, et mot de passe exact s'il en a un. */
export async function ouvrirPartage(db: D1Database, jeton: string, motDePasse: string, maintenant = Date.now()): Promise<{ id: number; site: string; expiration: string | null } | "inconnu" | "mot-de-passe"> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(jeton)) return "inconnu";
  const p = await db.prepare("SELECT id, site, expiration, sel, mot_de_passe FROM partages WHERE jeton = ?").bind(await sha(jeton)).first<{ id: number; site: string; expiration: string | null; sel: string | null; mot_de_passe: string | null }>();
  if (!p || !actif(p.expiration, maintenant)) return "inconnu";
  if (p.mot_de_passe && (!p.sel || (await sha(`${p.sel}|${motDePasse}`)) !== p.mot_de_passe)) return "mot-de-passe";
  return { id: p.id, site: p.site, expiration: p.expiration };
}

/** Partage encore valable (session en cours), ou null s'il a été révoqué ou a expiré. */
export async function partageValide(db: D1Database, id: number, maintenant = Date.now()): Promise<{ site: string; nom: string; expiration: string | null } | null> {
  const p = await db.prepare("SELECT site, nom, expiration FROM partages WHERE id = ?").bind(id).first<{ site: string; nom: string; expiration: string | null }>();
  return p && actif(p.expiration, maintenant) ? p : null;
}
