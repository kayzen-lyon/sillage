// Formulaire de contact : validation et pièges à robots.
import { describe, expect, it } from "vitest";
import { lireMessage } from "../worker/contact";

const maintenant = 1_800_000_000_000;
const valide = { nom: "Jeanne Martin", email: "Jeanne@Exemple.fr", entreprise: "", objet: "licence", message: "Bonjour, une licence pour 12 sites.", langue: "fr", affiche: String(maintenant - 10_000), site_web: "" };

describe("lireMessage", () => {
  it("accepte un message complet et normalise l'adresse", () => {
    const r = lireMessage(valide, maintenant);
    expect(r.ok && r.robot).toBe(false);
    expect(r.ok && r.message.email).toBe("jeanne@exemple.fr");
  });

  it("repère un robot qui remplit le champ piège ou envoie trop vite", () => {
    const piege = lireMessage({ ...valide, site_web: "https://spam.example" }, maintenant);
    const vite = lireMessage({ ...valide, affiche: String(maintenant - 500) }, maintenant);
    expect(piege.ok && piege.robot).toBe(true);
    expect(vite.ok && vite.robot).toBe(true);
  });

  it("sans JavaScript (pas d'horodatage), seul le champ piège joue", () => {
    const r = lireMessage({ ...valide, affiche: undefined }, maintenant);
    expect(r.ok && r.robot).toBe(false);
  });

  it("refuse les champs invalides, avec un message dans la langue du formulaire", () => {
    expect(lireMessage({ ...valide, email: "pas-une-adresse" }, maintenant)).toEqual({ ok: false, erreur: "Indiquez une adresse e-mail valide." });
    expect(lireMessage({ ...valide, objet: "pirate" }, maintenant).ok).toBe(false);
    expect(lireMessage({ ...valide, message: "court" }, maintenant).ok).toBe(false);
    expect(lireMessage({ ...valide, message: "x".repeat(5001) }, maintenant).ok).toBe(false);
    expect(lireMessage({ ...valide, nom: "J", langue: "en" }, maintenant)).toEqual({ ok: false, erreur: "Please enter your name." });
  });
});
