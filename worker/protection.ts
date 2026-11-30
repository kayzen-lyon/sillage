// Protections appliquées à la collecte, avant tout enregistrement :
//   - masquerPage : un identifiant glissé dans le chemin de la page (adresse e-mail,
//     jeton, numéro long, UUID) devient « :id » ; la balise n'envoie déjà jamais les
//     paramètres d'adresse (?token=…) ;
//   - pageExclue : pages jamais mesurées (EXCLURE_PAGES, « * » final pour un préfixe) ;
//   - adresseExclue : appareils de l'éditeur jamais mesurés (EXCLURE_IP : adresses exactes
//     ou débuts d'adresse comme « 203.0.113. »). L'adresse n'est comparée qu'en mémoire.

const EMAIL = /^[^@/]+@[^@/]+\.[a-z]{2,}$/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Segment qui ressemble à un identifiant plutôt qu'à un mot : à masquer. */
function identifiant(segment: string): boolean {
  let s = segment;
  try {
    s = decodeURIComponent(segment);
  } catch {
    /* segment mal encodé : examiné tel quel */
  }
  if (EMAIL.test(s) || UUID.test(s)) return true;
  if (/^\d{6,}$/.test(s)) return true;
  // Jeton : long, sans tiret ni point, mêlant chiffres et lettres (« a8F3kQ9zP2… »).
  return s.length >= 16 && /^[A-Za-z0-9_+=~]+$/.test(s) && /\d/.test(s) && /[A-Za-z]/.test(s);
}

export function masquerPage(page: string): string {
  return page
    .split("/")
    .map((s) => (s && identifiant(s) ? ":id" : s))
    .join("/");
}

/** Terme d'une recherche interne : minuscules, 60 caractères ; un identifiant (e-mail,
 *  numéro, jeton) saisi dans le champ de recherche est remplacé par « :id ». */
export function masquerTerme(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 60);
  if (!t) return null;
  return t.split(" ").map((m) => (identifiant(m) ? ":id" : m)).join(" ");
}

const liste = (v: string | undefined) =>
  (v ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

export function pageExclue(page: string, regle: string | undefined): boolean {
  return liste(regle).some((m) => (m.endsWith("*") ? page.startsWith(m.slice(0, -1)) : page === m));
}

export function adresseExclue(ip: string | null, regle: string | undefined): boolean {
  if (!ip) return false;
  return liste(regle).some((m) => (/[.:]$/.test(m) ? ip.startsWith(m) : ip === m));
}
