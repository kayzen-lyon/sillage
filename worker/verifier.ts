// Vérificateur d'installation : relit une page du site et dit si la balise Sillage y est
// bien posée (bonne adresse, chargement différé, modules facultatifs, mode consentement),
// quels cookies la page elle-même dépose, et quels autres traceurs connus elle charge.
// Ces derniers, eux, demandent en général un bandeau de consentement.

export interface Verification {
  statut: number;
  balise: boolean;
  bonneAdresse: boolean;
  differee: boolean;
  consentement: boolean;
  modules: string[];
  cookies: string[];
  traceurs: string[];
}

const TRACEURS: [RegExp, string][] = [
  [/googletagmanager\.com|google-analytics\.com|gtag\(/i, "Google Analytics ou Tag Manager"],
  [/connect\.facebook\.net|fbq\(/i, "Pixel Meta (Facebook)"],
  [/static\.hotjar\.com/i, "Hotjar"],
  [/clarity\.ms/i, "Microsoft Clarity"],
  [/snap\.licdn\.com/i, "LinkedIn Insight"],
  [/analytics\.tiktok\.com/i, "Pixel TikTok"],
  [/matomo\.(js|php)/i, "Matomo"],
];

const attribut = (balise: string, nom: string) => {
  const m = new RegExp(`\\s${nom}(?:\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+)))?`, "i").exec(balise);
  return m ? (m[1] ?? m[2] ?? m[3] ?? "") : null;
};

/** Analyse le HTML d'une page et les en-têtes Set-Cookie de sa réponse. */
export function verifierPage(html: string, statut: number, setCookie: string[], urlPage: string, hoteSillage: string, prefixe: string): Verification {
  const scripts = html.replace(/<!--[\s\S]*?-->/g, "").match(/<script\b[^>]*>/gi) ?? [];
  const sources = scripts
    .map((s) => ({ balise: s, src: attribut(s, "src") }))
    .filter((s): s is { balise: string; src: string } => !!s.src)
    .map((s) => {
      try {
        return { ...s, url: new URL(s.src, urlPage) };
      } catch {
        return null;
      }
    })
    .filter((s): s is { balise: string; src: string; url: URL } => !!s);
  const chemin = (nom: string) => `${prefixe}/${nom}`;
  const tag = sources.find((s) => s.url.pathname.endsWith("/s.js"));
  const modules = ["c.js", "v.js"].filter((m) => sources.some((s) => s.url.host === hoteSillage && s.url.pathname === chemin(m)));
  return {
    statut,
    balise: !!tag,
    bonneAdresse: !!tag && tag.url.host === hoteSillage && tag.url.pathname === chemin("s.js"),
    differee: !!tag && (attribut(tag.balise, "defer") !== null || attribut(tag.balise, "async") !== null),
    consentement: !!tag && attribut(tag.balise, "data-consentement") === "requis",
    modules,
    cookies: [...new Set(setCookie.map((c) => c.split("=")[0].trim()).filter(Boolean))].slice(0, 20),
    traceurs: TRACEURS.filter(([motif]) => motif.test(html)).map(([, nom]) => nom),
  };
}
