// Diffusion hors du tableau de bord :
//   - compteur public (image SVG) pour les sites listés dans COMPTEUR_SITES ;
//   - flux RSS des faits marquants (jours inhabituels, bilans hebdomadaires), protégé
//     par une clé signée propre au site, pour un lecteur de flux qui ne se connecte pas.
import type { PointSerie } from "../shared/stats";
import { decaler } from "./stats";
import { anomalies } from "./tendances";

const echapper = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
const nb = (n: number, langue: string) => new Intl.NumberFormat(langue === "en" ? "en-GB" : "fr-FR").format(n);

/** Largeur approximative d'un texte en 11 px (police sans empattement courante). */
const largeur = (texte: string) => Math.round([...texte].reduce((s, c) => s + (/[0-9]/.test(c) ? 6.4 : /[ .,]/.test(c) ? 3.4 : /[A-Z]/.test(c) ? 7.6 : 6.2), 0)) + 12;

/** Badge « visiteurs (30 jours) | 1 234 », sobre et lisible en clair comme en sombre. */
export function badge(visiteurs: number, langue: string): string {
  const gauche = langue === "en" ? "visitors (30 days)" : "visiteurs (30 jours)";
  const droite = nb(visiteurs, langue);
  const lg = largeur(gauche);
  const ld = largeur(droite);
  const total = lg + ld;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${total}" height="20" role="img" aria-label="${echapper(`${gauche} : ${droite}`)}"><title>${echapper(`${gauche} : ${droite}`)}</title><rect width="${lg}" height="20" rx="3" fill="#1f3b63"/><rect x="${lg}" width="${ld}" height="20" rx="3" fill="#f3f5f8"/><rect x="${lg - 3}" width="6" height="20" fill="#1f3b63"/><g font-family="Verdana,DejaVu Sans,sans-serif" font-size="11"><text x="${lg / 2}" y="14" fill="#ffffff" text-anchor="middle">${echapper(gauche)}</text><text x="${lg + ld / 2}" y="14" fill="#1f3b63" text-anchor="middle" font-weight="bold">${echapper(droite)}</text></g></svg>`;
}

export interface Fait {
  date: string;
  titre: string;
  lien: string;
}

/** Faits marquants : jours inhabituels et bilan de chaque semaine close (lundi à dimanche). */
export function faits(site: string, serie: PointSerie[], hier: string, lienTableau: string): Fait[] {
  const liste: Fait[] = [];
  const debut = decaler(hier, -59);
  for (const a of anomalies(serie, debut, hier)) {
    liste.push({
      date: a.jour,
      titre: `${site} : ${a.sens === "pic" ? "pic" : "creux"} le ${a.jour}, ${nb(a.visiteurs, "fr")} visiteurs au lieu d'environ ${nb(a.attendu, "fr")}`,
      lien: `${lienTableau}?site=${encodeURIComponent(site)}&periode=perso&de=${a.jour}&a=${a.jour}`,
    });
  }
  const parJour = new Map(serie.map((p) => [p.jour, p.visiteurs]));
  const somme = (de: string) => Array.from({ length: 7 }, (_, i) => parJour.get(decaler(de, i)) ?? 0).reduce((s, v) => s + v, 0);
  // Dernier dimanche clos, puis les 7 semaines d'avant.
  let dimanche = hier;
  while (new Date(`${dimanche}T00:00:00Z`).getUTCDay() !== 0) dimanche = decaler(dimanche, -1);
  for (let k = 0; k < 8; k++) {
    const lundi = decaler(dimanche, -6 - 7 * k);
    const semaine = somme(lundi);
    const avant = somme(decaler(lundi, -7));
    if (!semaine && !avant) continue;
    const e = avant ? Math.round(((semaine - avant) / avant) * 100) : null;
    liste.push({
      date: decaler(lundi, 7),
      titre: `${site} : ${nb(semaine, "fr")} visiteurs la semaine du ${lundi}${e === null ? "" : ` (${e >= 0 ? "+" : ""}${e} % sur la précédente)`}`,
      lien: `${lienTableau}?site=${encodeURIComponent(site)}&periode=perso&de=${lundi}&a=${decaler(lundi, 6)}`,
    });
  }
  return liste.sort((a, b) => (a.date < b.date ? 1 : -1));
}

export function rss(site: string, liste: Fait[], lienTableau: string): string {
  const date = (j: string) => new Date(`${j}T06:00:00Z`).toUTCString();
  const items = liste
    .map((f) => `<item><title>${echapper(f.titre)}</title><link>${echapper(f.lien)}</link><guid isPermaLink="false">${echapper(`${site}|${f.date}|${f.titre}`)}</guid><pubDate>${date(f.date)}</pubDate></item>`)
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${echapper(`Faits marquants : ${site}`)}</title><link>${echapper(lienTableau)}</link><description>${echapper(`Jours inhabituels et bilans hebdomadaires de ${site}, par Sillage.`)}</description><language>fr</language>${items}</channel></rss>`;
}
