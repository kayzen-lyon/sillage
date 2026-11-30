// Surveillance quotidienne (tâche de purge, 4 h 17 UTC) : pour chaque site, la veille est
// comparée à la moyenne des 14 jours précédents. Chute, pic ou site muet (balise retirée
// par erreur) déclenchent un message ; le lundi, un rapport de la semaine écoulée est envoyé.
// Destination : SURVEILLANCE_WEBHOOK (Slack, Discord, Teams ou tout webhook HTTPS),
// signée par WEBHOOK_SECRET si présent. Sans webhook, rien n'est envoyé.
import { adressePublique, signer } from "./alertes";

export type Genre = "chute" | "pic" | "muet";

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

export function message(c: Constat): string {
  const nb = (n: number) => new Intl.NumberFormat("fr-FR").format(n);
  switch (c.genre) {
    case "muet":
      return `⚠️ ${c.site} : aucune visite mesurée hier, contre ${nb(c.habituel)} un jour habituel. Vérifiez que la balise Sillage est toujours en place.`;
    case "chute":
      return `📉 ${c.site} : ${nb(c.hier)} visiteurs hier, contre ${nb(c.habituel)} un jour habituel.`;
    case "pic":
      return `📈 ${c.site} : ${nb(c.hier)} visiteurs hier, contre ${nb(c.habituel)} un jour habituel.`;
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
