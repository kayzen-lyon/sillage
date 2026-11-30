// Double vérification de l'administrateur : code à usage unique (TOTP, RFC 6238), affiché
// par une application d'authentification (Google Authenticator, Microsoft Authenticator,
// Bitwarden…). Aucun service tiers ni envoi de message : la clé partagée est le secret
// Worker TOTP_SECRET (base32), scannée une fois en QR code.

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export const PAS_S = 30;

export function base32(cle: string): Uint8Array {
  const propre = cle.toUpperCase().replace(/[\s=-]/g, "");
  let bits = "";
  for (const c of propre) {
    const v = BASE32.indexOf(c);
    if (v < 0) throw new Error("Clé TOTP invalide.");
    bits += v.toString(2).padStart(5, "0");
  }
  const octets = new Uint8Array(Math.floor(bits.length / 8));
  for (let i = 0; i < octets.length; i++) octets[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
  return octets;
}

/** Code à 6 chiffres pour un pas de temps donné (HMAC-SHA1, troncature dynamique). */
export async function codeTotp(cle: Uint8Array, pas: number, chiffres = 6): Promise<string> {
  const compteur = new ArrayBuffer(8);
  const vue = new DataView(compteur);
  vue.setUint32(0, Math.floor(pas / 2 ** 32));
  vue.setUint32(4, pas >>> 0);
  const k = await crypto.subtle.importKey("raw", cle, { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const h = new Uint8Array(await crypto.subtle.sign("HMAC", k, compteur));
  const o = h[h.length - 1] & 0x0f;
  const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 10 ** chiffres).padStart(chiffres, "0");
}

/** Pas de temps accepté pour ce code (tolérance d'un pas avant et après), ou null. */
export async function verifierTotp(secret: string, code: string, maintenant = Date.now()): Promise<number | null> {
  if (!/^\d{6}$/.test(code)) return null;
  const cle = base32(secret);
  const pas = Math.floor(maintenant / 1000 / PAS_S);
  for (const d of [0, -1, 1]) if ((await codeTotp(cle, pas + d)) === code) return pas + d;
  return null;
}
