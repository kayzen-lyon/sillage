// Alertes : quand une entreprise reconnue fait ce qu'une règle attend, un message
// part vers un webhook (Slack, n8n, Make, votre CRM…), signé, une fois par jour
// et par règle au plus. Règles dans la variable ALERTES (JSON), par exemple :
//   [{"nom": "tarifs", "url": "https://hooks.slack.com/services/…", "format": "slack",
//     "page": "/tarifs", "scoreMin": 4}]
// Le message ne cite que l'entreprise : jamais une personne.
import { noter, type Cible } from "../shared/score";
import type { Organisation } from "./entreprises";

export interface Regle {
  nom: string;
  url: string;
  format?: "json" | "slack";
  /** La page vue doit commencer par ce chemin. */
  page?: string;
  scoreMin?: number;
}

export function lireRegles(valeur: string | undefined): Regle[] {
  if (!valeur) return [];
  try {
    const r = JSON.parse(valeur);
    return Array.isArray(r) ? r.filter((x) => typeof x?.nom === "string" && typeof x?.url === "string") : [];
  } catch {
    return [];
  }
}

/** Adresse de webhook acceptable : https, nom public (pas de réseau interne). */
export function adressePublique(url: string): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.protocol !== "https:" || u.username || u.password) return false;
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!h.includes(".") || /\.(local|internal|localhost|lan|home|corp)$/.test(h) || h === "localhost") return false;
  // Adresses IP : on refuse toutes les plages privées, locales et réservées.
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h)) {
    const [a, b] = h.split(".").map(Number);
    return !(a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224);
  }
  if (h.includes(":")) return !(/^(::1?|fc|fd|fe8|fe9|fea|feb)/.test(h) || h.startsWith("::ffff:"));
  return true;
}

export async function signer(corps: string, secret: string): Promise<string> {
  const cle = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", cle, new TextEncoder().encode(corps));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

interface Contexte {
  db: D1Database;
  site: string;
  page: string;
  cleOrg: string;
  org: Organisation;
  regles: Regle[];
  cible: Cible;
  secret?: string;
  envoyer?: typeof fetch;
}

/** Évalue les règles pour une page vue d'une entreprise reconnue ; renvoie les noms des règles déclenchées. */
export async function declencher(c: Contexte): Promise<string[]> {
  if (c.org.statut !== "entreprise" || !c.regles.length) return [];
  const { results } = await c.db
    .prepare("SELECT page, date FROM visites WHERE org = ? AND date >= datetime('now', '-90 days')")
    .bind(c.cleOrg)
    .all<{ page: string; date: string }>();
  const score = noter(c.org, { pages: results.map((r) => r.page), dates: results.map((r) => r.date) }, c.cible);
  const jour = new Date().toISOString().slice(0, 10);
  const envoyees: string[] = [];

  for (const regle of c.regles) {
    if (regle.page && !c.page.startsWith(regle.page)) continue;
    if (score.total < (regle.scoreMin ?? 0)) continue;
    if (!adressePublique(regle.url)) continue;
    // Une fois par entreprise, par règle et par jour.
    const neuve = await c.db
      .prepare("INSERT OR IGNORE INTO alertes_envoyees (org, regle, jour) VALUES (?, ?, ?) RETURNING org")
      .bind(c.cleOrg, regle.nom, jour)
      .first();
    if (!neuve) continue;

    const message = {
      regle: regle.nom,
      site: c.site,
      page: c.page,
      date: new Date().toISOString(),
      entreprise: { nom: c.org.nom, siren: c.org.siren, naf: c.org.naf, effectif: c.org.effectif, commune: c.org.commune },
      score: { total: score.total, max: score.max, detail: score.detail.filter((l) => l.obtenu).map((l) => l.libelle) },
    };
    const corps =
      regle.format === "slack"
        ? JSON.stringify({
            text: `${c.org.nom} (SIREN ${c.org.siren}) a vu ${c.page} sur ${c.site} — score ${score.total}/${score.max}`,
          })
        : JSON.stringify(message);
    const entetes: Record<string, string> = { "content-type": "application/json", "user-agent": "sillage" };
    if (c.secret) entetes["x-sillage-signature"] = `sha256=${await signer(corps, c.secret)}`;
    try {
      await (c.envoyer ?? fetch)(regle.url, { method: "POST", headers: entetes, body: corps, redirect: "manual", signal: AbortSignal.timeout(5000) });
      envoyees.push(regle.nom);
    } catch {
      /* webhook injoignable : l'alerte du jour est perdue, sans bloquer la mesure */
    }
  }
  return envoyees;
}
