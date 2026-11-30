// Visites FICTIVES du site de démonstration (DEMO_SITE). Générées par jour, de façon
// déterministe (même jour, mêmes visites) : la tâche planifiée peut ajouter au fil
// de la journée les visites déjà « passées » sans jamais les doublonner. Aucune
// donnée réelle : villes, provenances et appareils sont tirés au sort.
// Pas de syntaxe propre à TypeScript hors types : Node peut importer ce fichier tel quel.

export interface VisiteDemo {
  date: string;
  ville: string;
  region: string;
  pays: string;
  page: string;
  provenance: string | null;
  campagne: string | null;
  visiteur: string;
  appareil: string;
  navigateur: string;
  systeme: string;
  duree: number | null;
  defilement: number;
}
export interface EvenementDemo { date: string; visiteur: string; page: string; type: string; cible: string; montant?: number }
export interface RobotDemo { date: string; robot: string; editeur: string; page: string }
export interface PerformanceDemo { date: string; page: string; lcp: number; inp: number; cls: number; appareil: string; pays: string }
export interface JourDemo { visites: VisiteDemo[]; evenements: EvenementDemo[]; robots: RobotDemo[]; performances: PerformanceDemo[] }

type Poids<T> = [T, number][];

const PAGES: Poids<string> = [
  ["/", 34], ["/offres/", 14], ["/tarifs/", 10], ["/blog/mesurer-son-audience-sans-cookie/", 12], ["/blog/rgpd-et-statistiques/", 8],
  ["/blog/choisir-son-hebergeur/", 5], ["/references/", 6], ["/a-propos/", 4], ["/contact/", 7],
];
const PROVENANCES: Poids<string | null> = [
  [null, 34], ["www.google.com", 27], ["www.bing.com", 5], ["duckduckgo.com", 4], ["www.linkedin.com", 8], ["www.qwant.com", 3],
  ["chatgpt.com", 4], ["www.perplexity.ai", 2], ["www.facebook.com", 4], ["github.com", 3], ["news.ycombinator.com", 2],
];
const LIEUX: Poids<[string, string, string]> = [
  [["Paris", "Île-de-France", "FR"], 24], [["Lyon", "Auvergne-Rhône-Alpes", "FR"], 16], [["Marseille", "Provence-Alpes-Côte d'Azur", "FR"], 6],
  [["Toulouse", "Occitanie", "FR"], 5], [["Bordeaux", "Nouvelle-Aquitaine", "FR"], 5], [["Lille", "Hauts-de-France", "FR"], 4],
  [["Nantes", "Pays de la Loire", "FR"], 4], [["Bruxelles", "Bruxelles", "BE"], 6], [["Genève", "Genève", "CH"], 4],
  [["Montréal", "Québec", "CA"], 5], [["Berlin", "Berlin", "DE"], 4], [["London", "England", "GB"], 5], [["New York", "New York", "US"], 5],
  [["Madrid", "Madrid", "ES"], 3], [["Casablanca", "Casablanca-Settat", "MA"], 3], [["Tokyo", "Tokyo", "JP"], 1],
];
const APPAREILS: Poids<[string, string, string]> = [
  [["ordinateur", "Chrome", "Windows"], 30], [["ordinateur", "Firefox", "Windows"], 6], [["ordinateur", "Safari", "macOS"], 13],
  [["ordinateur", "Edge", "Windows"], 8], [["ordinateur", "Chrome", "Linux"], 3], [["mobile", "Safari", "iOS"], 19],
  [["mobile", "Chrome", "Android"], 17], [["tablette", "Safari", "iPadOS"], 4],
];
const CAMPAGNES: Poids<string | null> = [[null, 88], ["newsletter / email / novembre", 6], ["linkedin / social / lancement", 4], ["google / cpc / marque", 2]];
const RECHERCHES: Poids<string> = [["tarifs", 9], ["rgpd", 7], ["cookies", 6], ["installation", 5], ["google analytics", 4], ["facture", 3], ["wordpress", 3], ["export", 2]];
const INTROUVABLES: [string, string][] = [
  ["/offres/2024/", "www.google.com"], ["/offres/2024/", "/blog/"], ["/blog/ancien-article/", "/blog/"], ["/offres/2024/", "/"], ["/tarif/", "www.linkedin.com"],
];
const ROBOTS: [string, string, number][] = [["GPTBot", "OpenAI", 4], ["ClaudeBot", "Anthropic", 3], ["PerplexityBot", "Perplexity", 2], ["Google-Extended", "Google", 1]];

/** Générateur pseudo-aléatoire propre à un jour : graine FNV-1a de la date, suite
 *  mulberry32. (Park-Miller donnait des jours voisins presque identiques.) */
function hasardDu(jour: string): () => number {
  let f = 2166136261;
  for (const c of jour) f = Math.imul(f ^ c.charCodeAt(0), 16777619) >>> 0;
  // mulberry32 : bon mélange même pour des graines voisines.
  let a = f;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const choisir = <T>(liste: Poids<T>, h: () => number): T => {
  const total = liste.reduce((s, [, p]) => s + p, 0);
  let x = h() * total;
  for (const [v, p] of liste) if ((x -= p) <= 0) return v;
  return liste[0][0];
};

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 19).replace("T", " ");

/** Zones cliquées sur ordinateur : [x en %, y en px, poids]. Menu, bouton d'appel, contenu, pied. */
const ZONES_CLIC: [number, number, number][] = [
  [8, 30, 6], [52, 30, 5], [62, 30, 6], [72, 30, 4], [88, 30, 7], [38, 470, 14], [52, 470, 6], [30, 1100, 5], [62, 1100, 4], [48, 1700, 4], [70, 2300, 3], [20, 2800, 2],
];

/** Clics, vidéos, copies, impressions et partages fictifs d'une page vue (module c.js). */
function comportementDemo(r: JourDemo, h: () => number, isoDe: (ms: number) => string, instant: number, visiteur: string, page: string, mobile: boolean) {
  let t = instant + 3000;
  const ajouter = (type: string, cible: string) => r.evenements.push({ date: isoDe((t += 1000 + Math.floor(h() * 4000))), visiteur, page, type, cible });
  const clics = h() < 0.35 ? 0 : 1 + Math.floor(h() * 3);
  for (let k = 0; k < clics; k++) {
    const [x, y] = choisir(ZONES_CLIC.map(([zx, zy, p]) => [[zx, zy], p] as [[number, number], number]), h);
    // Sur mobile, la page est plus longue et le contenu occupe toute la largeur.
    const cx = Math.min(100, Math.max(0, Math.round((mobile ? 50 + (x - 50) * 1.4 : x) + (h() - 0.5) * 8)));
    const cy = Math.max(0, Math.round(((mobile ? y * 1.8 : y) + (h() - 0.5) * 60) / 10) * 10);
    ajouter("clic", `${cx},${cy},${mobile ? "m" : "o"}`);
  }
  if (page === "/tarifs/" && h() < 0.02) ajouter("rage", "button Calculer mon tarif");
  if (page === "/offres/" && h() < 0.03) ajouter("mort", "img Capture du tableau de bord");
  if (page === "/" && h() < 0.08) {
    ajouter("video", "presentation-sillage.mp4 · 0");
    for (const [palier, garde] of [["25", 0.72], ["50", 0.7], ["75", 0.66], ["100", 0.6]] as const) {
      if (h() > garde) break;
      ajouter("video", `presentation-sillage.mp4 · ${palier}`);
    }
  }
  if (page.startsWith("/blog/") && h() < 0.05) ajouter("copie", "");
  if (page === "/tarifs/" && h() < 0.015) ajouter("impression", "");
  if (page.startsWith("/blog/") && h() < 0.012) ajouter("partage", `https://demo.sillage.kayzen-lyon.com${page}`);
}

/** Toutes les visites fictives d'un jour (AAAA-MM-JJ), en temps universel. */
export function jourDemo(jour: string): JourDemo {
  const h = hasardDu(jour);
  const debutJour = Date.parse(`${jour}T00:00:00Z`);
  const semaine = [0, 6].includes(new Date(debutJour).getUTCDay()) ? 0.62 : 1;
  // Tendance lente sur l'année, pour que la courbe et la comparaison aient du relief.
  const tendance = 1 + 0.25 * Math.sin(debutJour / (86400_000 * 58));
  const nbVisiteurs = Math.round((78 + h() * 46) * semaine * tendance);
  const r: JourDemo = { visites: [], evenements: [], robots: [], performances: [] };
  for (let v = 0; v < nbVisiteurs; v++) {
    const visiteur = `demo${jour.replace(/-/g, "")}${v.toString(36).padStart(3, "0")}`;
    const [ville, region, pays] = choisir(LIEUX, h);
    const [appareil, navigateur, systeme] = choisir(APPAREILS, h);
    const provenance = choisir(PROVENANCES, h);
    const campagne = choisir(CAMPAGNES, h);
    const nb = h() < 0.44 ? 1 : 2 + Math.floor(h() * 4);
    // Heures de bureau surtout, avec une traîne le soir.
    const heure = h() < 0.82 ? 7 + h() * 12 : h() * 24;
    const debut = debutJour + Math.floor(heure * 3600_000);
    let instant = debut;
    let precedente = "";
    for (let p = 0; p < nb; p++) {
      const page = p === 0 ? (h() < 0.5 ? "/" : choisir(PAGES, h)) : choisir(PAGES, h);
      const duree = h() < 0.85 ? Math.round(10 + h() * 170) : null;
      // Lien interne suivi depuis la page précédente (module c.js).
      if (p > 0 && page !== precedente) r.evenements.push({ date: iso(instant - 2000), visiteur, page: precedente, type: "lien", cible: page });
      r.visites.push({
        date: iso(instant), ville, region, pays, page, provenance: p === 0 ? provenance : null, campagne: p === 0 ? campagne : null,
        visiteur, appareil, navigateur, systeme, duree, defilement: Math.round(25 + h() * 75),
      });
      comportementDemo(r, h, iso, instant, visiteur, page, appareil === "mobile");
      precedente = page;
      instant += (duree ?? 30) * 1000 + 4000;
    }
    const fin = iso(instant);
    if (h() < 0.07) r.evenements.push({ date: fin, visiteur, page: "/contact/", type: "formulaire", cible: "devis" });
    if (h() < 0.05) r.evenements.push({ date: fin, visiteur, page: "/offres/", type: "telechargement", cible: "brochure.pdf" });
    if (h() < 0.06) r.evenements.push({ date: fin, visiteur, page: "/blog/choisir-son-hebergeur/", type: "sortant", cible: "developers.cloudflare.com" });
    if (h() < 0.03) r.evenements.push({ date: fin, visiteur, page: "/contact/", type: "telephone", cible: "accueil" });
    // Achats fictifs (offres de la boutique d'exemple), montants en centimes.
    if (h() < 0.025) {
      const offre = h() < 0.6 ? ["Offre Essentiel", 4900] : h() < 0.8 ? ["Offre Pro", 14900] : ["Accompagnement", 49000];
      r.evenements.push({ date: fin, visiteur, page: "/offres/", type: "achat", cible: offre[0] as string, montant: offre[1] as number });
    }
    // Recherches internes, pages introuvables et formulaires abandonnés, tous fictifs.
    if (h() < 0.06) r.evenements.push({ date: fin, visiteur, page: "/blog/", type: "recherche", cible: choisir(RECHERCHES, h) });
    // Le tirage qui suit un test rare est biaisé : l'adresse dépend du rang du visiteur.
    if (h() < 0.015) {
      const [page404, origine] = INTROUVABLES[v % INTROUVABLES.length];
      r.evenements.push({ date: fin, visiteur, page: page404, type: "introuvable", cible: origine });
    }
    if (h() < 0.03) r.evenements.push({ date: fin, visiteur, page: "/contact/", type: "abandon", cible: "devis" });
  }
  for (const [robot, editeur, n] of ROBOTS) {
    for (let k = 0; k < n; k++) r.robots.push({ date: iso(debutJour + Math.floor(h() * 86400_000)), robot, editeur, page: choisir(PAGES, h) });
  }
  for (let k = 0; k < 14; k++) {
    // Le mobile est plus lent : c'est ce que la vue par appareil doit montrer.
    const mobile = h() < 0.4;
    r.performances.push({
      date: iso(debutJour + Math.floor((8 + h() * 12) * 3600_000)), page: choisir(PAGES, h),
      lcp: Math.round((mobile ? 1700 : 1100) + h() * (mobile ? 2600 : 1600)), inp: Math.round(50 + h() * 200), cls: Math.round(h() * 150) / 1000,
      appareil: mobile ? "mobile" : "ordinateur", pays: choisir(LIEUX, h)[2],
    });
  }
  return r;
}
