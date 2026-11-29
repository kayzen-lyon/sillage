import { useState, type FormEvent } from "react";

/** Formulaire de connexion au tableau de bord (POST /api/visites/connexion). */
export function Connexion({ surConnexion }: { surConnexion: () => void }) {
  const [motDePasse, setMotDePasse] = useState("");
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);

  const envoyer = async (e: FormEvent) => {
    e.preventDefault();
    setEnvoi(true);
    setErreur("");
    try {
      const r = await fetch("/api/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ motDePasse }),
      });
      if (r.ok) {
        setMotDePasse("");
        surConnexion();
        return;
      }
      const corps = (await r.json().catch(() => ({}))) as { erreur?: string };
      setErreur(corps.erreur ?? "Connexion impossible.");
    } catch {
      setErreur("Le serveur ne répond pas. Vérifiez votre connexion à Internet.");
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <main className="min-h-[100dvh] grid place-items-center bg-[hsl(var(--surface-sunken))] px-6">
      <form onSubmit={envoyer} className="w-full max-w-sm rounded-2xl border border-border bg-card p-8 shadow-sm">
        <p className="font-display text-sm font-bold tracking-wide text-accent">Sillage</p>
        <h1 className="mt-2 font-display text-2xl font-bold text-foreground">Visites du site</h1>
        <p className="mt-2 text-sm text-muted-foreground">Espace privé. Saisissez le mot de passe défini avec « wrangler secret put DASHBOARD_PASSWORD ».</p>
        <label htmlFor="mot-de-passe" className="mt-6 block text-sm font-semibold text-foreground">
          Mot de passe
        </label>
        <input
          id="mot-de-passe"
          type="password"
          autoComplete="current-password"
          required
          value={motDePasse}
          onChange={(e) => setMotDePasse(e.target.value)}
          aria-invalid={!!erreur}
          aria-describedby={erreur ? "erreur-connexion" : undefined}
          className="mt-2 w-full rounded-lg border border-input bg-background px-3 py-2.5 text-base text-foreground"
        />
        {erreur && (
          <p id="erreur-connexion" role="alert" className="mt-3 text-sm font-medium text-destructive">
            {erreur}
          </p>
        )}
        <button
          type="submit"
          disabled={envoi}
          className="mt-6 w-full rounded-lg bg-primary px-4 py-2.5 font-semibold text-primary-foreground transition-colors hover:bg-primary/90 active:translate-y-px disabled:opacity-60"
        >
          {envoi ? "Connexion…" : "Se connecter"}
        </button>
      </form>
    </main>
  );
}
