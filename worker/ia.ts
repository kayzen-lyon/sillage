// Interface générative côté serveur (Workers AI, offre gratuite de Cloudflare).
//
// Garde-fous :
//   - plafond quotidien d'appels au modèle (IA_QUOTA, 150 par défaut) compté dans D1 : bien
//     en deçà des 10 000 « neurones » gratuits par jour, donc aucune facturation possible ;
//   - le modèle ne reçoit que des totaux agrégés, jamais une visite ni une empreinte ;
//   - sa réponse est validée (shared/genui.ts) ; un résumé dont un nombre n'existe pas dans
//     les données est rejeté au profit d'un texte déterministe ;
//   - sans IA (IA ≠ 1, quota épuisé, erreur), la vue de repli répond quand même.
import { CATALOGUE, SCHEMA_VUE, nombresCites, validerVue, vueDeRepli, type Vue } from "../shared/genui";
import type { LigneTop, Totaux } from "../shared/stats";

export interface EnvIA {
  DB: D1Database;
  AI?: { run: (modele: string, entree: unknown) => Promise<unknown> };
  /** « 1 » active les appels au modèle. */
  IA?: string;
  IA_QUOTA?: string;
  IA_MODELE?: string;
}

const MODELE = "@cf/meta/llama-3.1-8b-instruct-fast";
export type Source = "ia" | "repli";
export type Langue = "fr" | "en";

const quotaTotal = (env: EnvIA) => Math.max(0, Math.min(Number(env.IA_QUOTA) || 150, 1000));

export async function quota(env: EnvIA): Promise<{ restant: number; total: number; actif: boolean }> {
  const total = quotaTotal(env);
  const actif = env.IA === "1" && !!env.AI;
  if (!actif) return { restant: 0, total, actif };
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM ia_journal WHERE source = 'ia' AND date >= date('now')").first<{ n: number }>();
  return { restant: Math.max(0, total - (n?.n ?? 0)), total, actif };
}

async function noter(env: EnvIA, acces: string, genre: string, question: string, source: Source) {
  await env.DB.prepare("INSERT INTO ia_journal (acces, genre, question, source) VALUES (?, ?, ?, ?)").bind(acces, genre, question.slice(0, 500), source).run();
}

/** Appelle le modèle si le quota le permet ; null sinon ou en cas d'échec. */
async function appeler(env: EnvIA, messages: { role: string; content: string }[], schema?: unknown): Promise<string | null> {
  if (!env.AI || env.IA !== "1" || (await quota(env)).restant <= 0) return null;
  try {
    const sortie = (await env.AI.run(env.IA_MODELE || MODELE, {
      messages,
      max_tokens: 600,
      temperature: 0.2,
      ...(schema ? { response_format: { type: "json_schema", json_schema: schema } } : {}),
    })) as { response?: unknown };
    const r = sortie?.response;
    if (typeof r === "string") return r;
    if (r && typeof r === "object") return JSON.stringify(r);
    return null;
  } catch {
    return null;
  }
}

/** Question en langage naturel → vue assemblée à partir du catalogue. */
export async function composerVue(env: EnvIA, acces: string, question: string, langue: Langue, contexte: string): Promise<{ vue: Vue; source: Source }> {
  const q = question.trim().slice(0, 500);
  const reponse = await appeler(
    env,
    [
      {
        role: "system",
        content: `Tu composes une vue de tableau de bord d'audience web. Réponds uniquement par un objet JSON conforme au schéma. Tu n'écris jamais de code ni de SQL.\n${CATALOGUE}\nLe titre est rédigé en ${langue === "en" ? "anglais" : "français"}, court et précis.\nContexte du site : ${contexte}`,
      },
      { role: "user", content: q },
    ],
    SCHEMA_VUE,
  );
  let vue: Vue | null = null;
  if (reponse) {
    try {
      vue = validerVue(JSON.parse(reponse));
    } catch {
      vue = null;
    }
  }
  const source: Source = vue && reponse ? "ia" : "repli";
  // Un appel au modèle compte dans le quota même si sa réponse est rejetée.
  await noter(env, acces, "vue", q, reponse ? "ia" : "repli");
  return { vue: vue ?? vueDeRepli(q, langue), source };
}

export interface DonneesResume {
  de: string;
  a: string;
  totaux: Totaux;
  precedent: Totaux | null;
  provenances: LigneTop[];
  pages: LigneTop[];
}

const fmt = (n: number, langue: Langue) => new Intl.NumberFormat(langue === "en" ? "en-GB" : "fr-FR").format(n);
const ecartPct = (a: number, b: number | undefined | null) => (b ? Math.round(((a - b) / b) * 100) : null);

/** Nombres que le résumé a le droit de citer : ceux des données, et rien d'autre. */
export function nombresPermis(d: DonneesResume): Set<number> {
  const s = new Set<number>([d.totaux.visiteurs, d.totaux.pv]);
  if (d.totaux.rebond !== null) s.add(Math.round(d.totaux.rebond * 100));
  if (d.totaux.duree !== null) {
    s.add(d.totaux.duree);
    s.add(Math.floor(d.totaux.duree / 60));
    s.add(d.totaux.duree % 60);
  }
  if (d.precedent) {
    s.add(d.precedent.visiteurs).add(d.precedent.pv);
    for (const e of [ecartPct(d.totaux.visiteurs, d.precedent.visiteurs), ecartPct(d.totaux.pv, d.precedent.pv)]) if (e !== null) s.add(Math.abs(e));
  }
  for (const l of [...d.provenances, ...d.pages]) s.add(l.visiteurs).add(l.pv);
  const jours = Math.round((Date.parse(d.a) - Date.parse(d.de)) / 86400_000) + 1;
  s.add(jours);
  for (const date of [d.de, d.a]) for (const partie of date.split("-")) s.add(Number(partie));
  return s;
}

export function resumeVerifie(texte: string, d: DonneesResume): boolean {
  const permis = nombresPermis(d);
  return texte.length > 20 && texte.length < 900 && nombresCites(texte).every((n) => permis.has(n));
}

/** Résumé déterministe : utilisé quand l'IA est absente ou que sa réponse échoue à la vérification. */
export function resumeDeRepli(d: DonneesResume, langue: Langue): string {
  const en = langue === "en";
  const v = fmt(d.totaux.visiteurs, langue);
  const pv = fmt(d.totaux.pv, langue);
  const e = d.precedent ? ecartPct(d.totaux.visiteurs, d.precedent.visiteurs) : null;
  const tendance =
    e === null ? "" : en ? ` That is ${Math.abs(e)} % ${e >= 0 ? "more" : "fewer"} than the previous period.` : ` C'est ${Math.abs(e)} % de ${e >= 0 ? "plus" : "moins"} que sur la période précédente.`;
  const source = d.provenances.find((l) => l.valeur && l.valeur !== "(direct)");
  const page = d.pages[0];
  const p1 = en ? `${v} visitors viewed ${pv} pages.${tendance}` : `${v} visiteurs ont vu ${pv} pages.${tendance}`;
  const p2 = source ? (en ? ` The leading source is ${source.valeur} (${fmt(source.visiteurs, langue)} visitors).` : ` La première provenance est ${source.valeur} (${fmt(source.visiteurs, langue)} visiteurs).`) : "";
  const p3 = page ? (en ? ` The most-read page is ${page.valeur}.` : ` La page la plus lue est ${page.valeur}.`) : "";
  return (p1 + p2 + p3).trim();
}

export async function resumer(env: EnvIA, acces: string, d: DonneesResume, langue: Langue): Promise<{ texte: string; source: Source }> {
  const donnees = {
    periode: `${d.de} → ${d.a}`,
    visiteurs: d.totaux.visiteurs,
    pages_vues: d.totaux.pv,
    visites_une_page_pct: d.totaux.rebond === null ? null : Math.round(d.totaux.rebond * 100),
    lecture_moyenne_s: d.totaux.duree,
    periode_precedente: d.precedent ? { visiteurs: d.precedent.visiteurs, pages_vues: d.precedent.pv } : null,
    ecart_visiteurs_pct: d.precedent ? ecartPct(d.totaux.visiteurs, d.precedent.visiteurs) : null,
    provenances: d.provenances.slice(0, 5).map((l) => ({ nom: l.valeur, visiteurs: l.visiteurs })),
    pages: d.pages.slice(0, 5).map((l) => ({ chemin: l.valeur, visiteurs: l.visiteurs })),
  };
  const texte = await appeler(env, [
    {
      role: "system",
      content: `Tu résumes l'audience d'un site en trois phrases au plus, en ${langue === "en" ? "anglais" : "français"}, ton factuel, sans conseil ni superlatif. Tu ne cites QUE des nombres présents dans les données, recopiés à l'identique (pourcentages en entiers). Pas de liste, pas de titre.`,
    },
    { role: "user", content: JSON.stringify(donnees) },
  ]);
  const propre = texte?.replace(/\s+/g, " ").trim() ?? "";
  const valide = !!propre && resumeVerifie(propre, d);
  await noter(env, acces, "resume", `${d.de}..${d.a}`, texte ? "ia" : "repli");
  return valide ? { texte: propre, source: "ia" } : { texte: resumeDeRepli(d, langue), source: "repli" };
}
