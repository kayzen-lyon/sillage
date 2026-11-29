// Classements sans état, testés dans test/classer.test.ts.
import type { TypeReseau } from "../shared/types";

const ROBOT =
  /bot\b|bot\/|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|python|curl|wget|httpclient|go-http|java\/|axios|node-fetch|scrapy|facebookexternalhit|embedly|monitor|uptime/i;

/** Appareil, navigateur et système déduits du User-Agent ; seul le résultat est gardé. */
export function lireAppareil(ua: string) {
  const appareil = /iPad|Tablet|Android(?!.*Mobile)/i.test(ua)
    ? "tablette"
    : /Mobi|iPhone|Android/i.test(ua)
      ? "mobile"
      : "ordinateur";
  const navigateur = /Edg(e|A|iOS)?\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /SamsungBrowser/.test(ua)
        ? "Samsung Internet"
        : /Firefox|FxiOS/.test(ua)
          ? "Firefox"
          : /Chrome|CriOS/.test(ua)
            ? "Chrome"
            : /Safari/.test(ua)
              ? "Safari"
              : "Autre";
  const systeme = /iPhone|iPad|iPod/.test(ua)
    ? "iOS"
    : /Android/.test(ua)
      ? "Android"
      : /Windows/.test(ua)
        ? "Windows"
        : /CrOS/.test(ua)
          ? "ChromeOS"
          : /Mac OS X|Macintosh/.test(ua)
            ? "macOS"
            : /Linux/.test(ua)
              ? "Linux"
              : "Autre";
  return { appareil, navigateur, systeme, robot: !ua || ROBOT.test(ua) };
}

/* Type de réseau d'après le nom de son propriétaire (Cloudflare `asOrganization`).
   Classé à l'affichage : corriger une liste corrige aussi l'historique. */

// Relais de confidentialité (iCloud Private Relay, VPN des navigateurs) : derrière,
// de vraies personnes. Testés en premier et jamais masqués.
const RELAIS = /cloudflare|akamai|fastly|apple/i;
const HEBERGEURS =
  /amazon|aws|google|microsoft|azure|digitalocean|digital ocean|ovh|hetzner|scaleway|online s\.?a\.?s|linode|vultr|choopa|oracle|alibaba|tencent|huawei cloud|contabo|leaseweb|m247|egihosting|hostinger|ionos|1&1|datacamp|psychz|colocrossing|hosting|host|data ?cent|server|cloud|vps|zscaler|github|facebook|meta platforms|yandex|baidu|semrush|ahrefs/i;
const OPERATEURS =
  /orange|free sas|free mobile|proxad|\bsfr\b|radiotelephone|bouygues|numericable|completel|la poste|vodafone|telefonica|movistar|telekom|telecom|telcom|mobile|wireless|broadband|cable|comcast|verizon|at&t|charter|spectrum|proximus|swisscom|sunrise|iliad|virgin|ziggo|kpn|telenet|tele2|telia|telenor|unicom|chinanet|ooredoo|djezzy|mobilis|inwi|fibre|fiber|internet service|\bisp\b/i;

export function typeDeReseau(nom: string | null): TypeReseau {
  if (!nom) return "inconnu";
  if (RELAIS.test(nom)) return "relais";
  if (HEBERGEURS.test(nom)) return "hebergeur";
  if (OPERATEURS.test(nom)) return "operateur";
  return "entreprise";
}

/* Robots des assistants d'IA, d'après le jeton que chacun publie dans son User-Agent.
   Sources : pages des éditeurs (OpenAI, Anthropic, Perplexity, Google, Apple, Meta,
   Amazon, ByteDance, Common Crawl, Mistral, DuckDuckGo, Cohere). */
const ROBOTS_IA: [RegExp, string, string][] = [
  [/GPTBot/i, "GPTBot", "OpenAI"],
  [/OAI-SearchBot/i, "OAI-SearchBot", "OpenAI"],
  [/ChatGPT-User/i, "ChatGPT-User", "OpenAI"],
  [/ClaudeBot/i, "ClaudeBot", "Anthropic"],
  [/Claude-User/i, "Claude-User", "Anthropic"],
  [/Claude-SearchBot/i, "Claude-SearchBot", "Anthropic"],
  [/anthropic-ai/i, "anthropic-ai", "Anthropic"],
  [/PerplexityBot/i, "PerplexityBot", "Perplexity"],
  [/Perplexity-User/i, "Perplexity-User", "Perplexity"],
  [/Google-CloudVertexBot/i, "Google-CloudVertexBot", "Google"],
  [/Applebot/i, "Applebot", "Apple"],
  [/Meta-ExternalAgent|meta-externalfetcher/i, "Meta-ExternalAgent", "Meta"],
  [/Amazonbot/i, "Amazonbot", "Amazon"],
  [/Bytespider/i, "Bytespider", "ByteDance"],
  [/CCBot/i, "CCBot", "Common Crawl"],
  [/MistralAI-User/i, "MistralAI-User", "Mistral AI"],
  [/DuckAssistBot/i, "DuckAssistBot", "DuckDuckGo"],
  [/cohere-ai|cohere-training-data-crawler/i, "cohere-ai", "Cohere"],
];

/** Robot d'assistant d'IA reconnu dans le User-Agent, ou null. */
export function robotIA(ua: string): { robot: string; editeur: string } | null {
  for (const [motif, robot, editeur] of ROBOTS_IA) if (motif.test(ua)) return { robot, editeur };
  return null;
}

/** Liste ALLOWED_SITES → domaines en minuscules, sans espaces. */
export const sitesAutorises = (valeur: string | undefined): string[] =>
  (valeur ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
