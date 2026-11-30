// Surveillance quotidienne (tâche de purge, 4 h 17 UTC) : pour chaque site, la veille est
// comparée à la moyenne des 14 jours précédents. Chute, pic ou site muet (balise retirée
// par erreur), pages devenues lentes (LCP) et erreurs JavaScript en hausse déclenchent un
// message ; le lundi, un rapport de la semaine écoulée, le 1er du mois, celui du mois.
// Destination : SURVEILLANCE_WEBHOOK (Slack, Discord, Teams ou tout webhook HTTPS),
// signée par WEBHOOK_SECRET si présent. Sans webhook, rien n'est envoyé.
import { adressePublique, signer } from "./alertes";

export type Genre = "chute" | "pic" | "muet" | "lent" | "erreurs";

export interface Constat {
  site: string;
  genre: Genre;
  hier: number;
  habituel: number;
}

/** Seuils volontairement prudents : pas d'alerte sur un site trop peu visité pour juger. */
export function constater(site: string, hier: number, quatorzeJours: number): Constat | null {
  const habituel = Math.round(quatorzeJours / 14);
  if (habituel >= 5 && hier === 0) return { site, genre: "muet", hier, habituel };
  if (habituel >= 10 && hier < habituel * 0.4) return { site, genre: "chute", hier, habituel };
  if (hier >= 20 && hier > habituel * 2.5) return { site, genre: "pic", hier, habituel };
  return null;
}

/** 75e centile, comme les Web Vitals. */
export function centile75(valeurs: number[]): number | null {
  if (!valeurs.length) return null;
  const s = [...valeurs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.ceil(s.length * 0.75) - 1)];
}

/** Pages devenues lentes : LCP de la veille au-dessus du seuil « bon » (2,5 s) et en
 *  hausse de plus de 30 % sur les 14 jours précédents, avec au moins 5 mesures. */
export function constaterVitesse(site: string, hier: number[], avant: number[]): Constat | null {
  const h = centile75(hier);
  const a = centile75(avant);
  if (hier.length < 5 || h === null || a === null || h <= 2500 || h <= a * 1.3) return null;
  return { site, genre: "lent", hier: h, habituel: a };
}

/** Erreurs JavaScript en hausse : au moins 10 la veille, et plus du triple d'un jour habituel. */
export function constaterErreurs(site: string, hier: number, quatorzeJours: number): Constat | null {
  const habituel = Math.round(quatorzeJours / 14);
  return hier >= 10 && hier > Math.max(1, habituel) * 3 ? { site, genre: "erreurs", hier, habituel } : null;
}

export function message(c: Constat): string {
  const nb = (n: number) => new Intl.NumberFormat("fr-FR").format(n);
  switch (c.genre) {
    case "muet":
      return `⚠️ ${c.site} : aucune visite mesurée hier, contre ${nb(c.habituel)} un jour habituel. Vérifiez que la balise Sillage est toujours en place.`;
    case "chute":
      return `📉 ${c.site} : ${nb(c.hier)} visiteurs hier, contre ${nb(c.habituel)} un jour habituel.`;
    case "pic":
      return `📈 ${c.site} : ${nb(c.hier)} visiteurs hier, contre ${nb(c.habituel)} un jour habituel.`;
    case "lent":
      return `🐢 ${c.site} : les pages ont mis ${(c.hier / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} s à s'afficher hier (LCP, 75e centile), contre ${(c.habituel / 1000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} s d'habitude.`;
    case "erreurs":
      return `🐞 ${c.site} : ${nb(c.hier)} erreurs JavaScript hier, contre ${nb(c.habituel)} un jour habituel.`;
  }
}

const jour = (decalage: number, maintenant: number) => new Date(maintenant + decalage * 86400_000).toISOString().slice(0, 10);

async function visiteurs(db: D1Database, site: string, de: string, a: string): Promise<number> {
  const r = await db.prepare("SELECT COUNT(DISTINCT visiteur) AS n FROM visites WHERE site = ? AND date >= ? AND date < ? AND robot = 0").bind(site, `${de} 00:00:00`, `${a} 00:00:00`).first<{ n: number }>();
  return r?.n ?? 0;
}

/** Visiteurs par jour sur [de, a[, additionnés (même définition que le tableau de bord). */
async function visiteursParJour(db: D1Database, site: string, de: string, a: string): Promise<number> {
  const r = await db
    .prepare("SELECT COALESCE(SUM(n), 0) AS n FROM (SELECT COUNT(DISTINCT visiteur) AS n FROM visites WHERE site = ? AND date >= ? AND date < ? AND robot = 0 GROUP BY substr(date, 1, 10))")
    .bind(site, `${de} 00:00:00`, `${a} 00:00:00`)
    .first<{ n: number }>();
  return r?.n ?? 0;
}

export async function surveiller(env: { DB: D1Database; SURVEILLANCE_WEBHOOK?: string; WEBHOOK_SECRET?: string }, sites: string[], maintenant = Date.now(), envoyer: typeof fetch = fetch): Promise<string[]> {
  const url = env.SURVEILLANCE_WEBHOOK?.trim();
  if (!url || !adressePublique(url)) return [];
  const lignes: string[] = [];
  const auj = jour(0, maintenant);
  const hier = jour(-1, maintenant);
  for (const site of sites) {
    const c = constater(site, await visiteurs(db(env), site, hier, auj), await visiteursParJour(db(env), site, jour(-15, maintenant), hier));
    if (c) lignes.push(message(c));
    const lcp = async (de: string, a: string) =>
      (await db(env).prepare("SELECT lcp FROM performances WHERE site = ? AND date >= ? AND date < ? AND lcp IS NOT NULL LIMIT 5000").bind(site, `${de} 00:00:00`, `${a} 00:00:00`).all<{ lcp: number }>()).results.map((l) => l.lcp);
    const v = constaterVitesse(site, await lcp(hier, auj), await lcp(jour(-15, maintenant), hier));
    if (v) lignes.push(message(v));
    const erreurs = async (de: string, a: string) =>
      (await db(env).prepare("SELECT COUNT(*) AS n FROM evenements WHERE site = ? AND type = 'erreur' AND date >= ? AND date < ?").bind(site, `${de} 00:00:00`, `${a} 00:00:00`).first<{ n: number }>())?.n ?? 0;
    const e = constaterErreurs(site, await erreurs(hier, auj), await erreurs(jour(-15, maintenant), hier));
    if (e) lignes.push(message(e));
  }
  // Lundi : rapport de la semaine écoulée (lundi à dimanche), comparée à la précédente.
  if (new Date(maintenant).getUTCDay() === 1) {
    for (const site of sites) {
      const semaine = await visiteursParJour(db(env), site, jour(-7, maintenant), auj);
      const avant = await visiteursParJour(db(env), site, jour(-14, maintenant), jour(-7, maintenant));
      if (!semaine && !avant) continue;
      const e = avant ? Math.round(((semaine - avant) / avant) * 100) : null;
      lignes.push(`🗓️ ${site} : ${new Intl.NumberFormat("fr-FR").format(semaine)} visiteurs la semaine dernière${e === null ? "" : ` (${e >= 0 ? "+" : ""}${e} % sur la semaine précédente)`}.`);
    }
  }
  // 1er du mois : rapport du mois écoulé, comparé au mois d'avant.
  const date = new Date(maintenant);
  if (date.getUTCDate() === 1) {
    const debutMois = (decalage: number) => new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + decalage, 1)).toISOString().slice(0, 10);
    const nomMois = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${debutMois(-1)}T00:00:00Z`));
    for (const site of sites) {
      const mois = await visiteursParJour(db(env), site, debutMois(-1), debutMois(0));
      const avant = await visiteursParJour(db(env), site, debutMois(-2), debutMois(-1));
      if (!mois && !avant) continue;
      const e = avant ? Math.round(((mois - avant) / avant) * 100) : null;
      lignes.push(`📊 ${site} : ${new Intl.NumberFormat("fr-FR").format(mois)} visiteurs en ${nomMois}${e === null ? "" : ` (${e >= 0 ? "+" : ""}${e} % sur le mois précédent)`}. Rapport détaillé dans le tableau de bord, onglet Rapport.`);
    }
  }
  if (!lignes.length) return [];
  const corps = JSON.stringify({ text: lignes.join("\n"), content: lignes.join("\n") });
  const entetes: Record<string, string> = { "content-type": "application/json", "user-agent": "sillage" };
  if (env.WEBHOOK_SECRET) entetes["x-sillage-signature"] = `sha256=${await signer(corps, env.WEBHOOK_SECRET)}`;
  try {
    await envoyer(url, { method: "POST", headers: entetes, body: corps, redirect: "manual", signal: AbortSignal.timeout(5000) });
  } catch {
    /* webhook injoignable : le message du jour est perdu, sans bloquer la purge */
  }
  return lignes;
}

const db = (env: { DB: D1Database }) => env.DB;
