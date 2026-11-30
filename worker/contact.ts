// Formulaire de contact du site de présentation (instance officielle, CONTACT=1).
// Les messages restent dans D1 et se lisent dans le tableau de bord (accès « tous les sites ») :
// aucun service d'envoi d'e-mail, aucun tiers. Conservation : 3 ans (purge quotidienne).
//
// Pièges à robots, sans captcha ni traceur :
//   - champ « site_web » invisible pour les humains (honeypot) : rempli = robot ;
//   - délai : un envoi moins de 3 s après l'affichage de la page est écarté (avec JavaScript) ;
//   - au plus 20 messages par heure sur toute l'installation.
// Un robot pris au piège reçoit une réponse de succès, pour ne rien lui apprendre.

export const OBJETS = ["licence", "question", "partenariat", "autre"] as const;
export type Objet = (typeof OBJETS)[number];

export interface Message {
  nom: string;
  email: string;
  entreprise: string;
  objet: Objet;
  message: string;
  langue: "fr" | "en";
}

const LIMITE_HEURE = 20;
const DELAI_MIN_MS = 3000;
const EMAIL = /^[^\s@<>"]{1,64}@[^\s@<>"]{1,190}\.[a-z]{2,24}$/i;

type Resultat = { ok: true; message: Message; robot: boolean } | { ok: false; erreur: string };

const texte = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\r\n/g, "\n").trim().slice(0, max + 1) : "");

/** Valide un envoi (champs du formulaire, JSON ou urlencoded) ; signale les robots. */
export function lireMessage(corps: Record<string, unknown>, maintenant: number): Resultat {
  const langue = corps.langue === "en" ? "en" : "fr";
  const en = langue === "en";
  // « affiche » est posé par site.ts ; sans JavaScript il manque, seul le champ piège joue alors.
  const affiche = Number(corps.affiche);
  const tropVite = corps.affiche !== undefined && corps.affiche !== "" && (!Number.isFinite(affiche) || maintenant - affiche < DELAI_MIN_MS);
  const robot = texte(corps.site_web, 500) !== "" || tropVite;
  const nom = texte(corps.nom, 100);
  const email = texte(corps.email, 254).toLowerCase();
  const entreprise = texte(corps.entreprise, 120);
  const objet = OBJETS.includes(corps.objet as Objet) ? (corps.objet as Objet) : null;
  const message = texte(corps.message, 5000);
  if (nom.length < 2 || nom.length > 100) return { ok: false, erreur: en ? "Please enter your name." : "Indiquez votre nom." };
  if (!EMAIL.test(email)) return { ok: false, erreur: en ? "Please enter a valid email address." : "Indiquez une adresse e-mail valide." };
  if (entreprise.length > 120) return { ok: false, erreur: en ? "Company name is too long." : "Nom d'entreprise trop long." };
  if (!objet) return { ok: false, erreur: en ? "Please choose a subject." : "Choisissez un objet." };
  if (message.length < 10 || message.length > 5000)
    return { ok: false, erreur: en ? "Your message must be 10 to 5,000 characters long." : "Votre message doit compter entre 10 et 5 000 caractères." };
  return { ok: true, robot, message: { nom, email, entreprise, objet, message, langue } };
}

/** Enregistre le message ; « trop » si la limite horaire est atteinte. */
export async function enregistrer(db: D1Database, m: Message): Promise<"ok" | "trop"> {
  const n = await db.prepare("SELECT COUNT(*) AS n FROM messages WHERE date > datetime('now', '-1 hour')").first<{ n: number }>();
  if ((n?.n ?? 0) >= LIMITE_HEURE) return "trop";
  await db
    .prepare("INSERT INTO messages (nom, email, entreprise, objet, message, langue) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(m.nom, m.email, m.entreprise || null, m.objet, m.message, m.langue)
    .run();
  return "ok";
}
