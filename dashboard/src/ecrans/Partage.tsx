// Ouverture d'un lien partagé : le jeton est lu dans l'adresse, envoyé une fois au
// serveur (qui pose une session en lecture seule), puis retiré de l'adresse.
import { Trans, useLingui } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Eye, KeyRound } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { chemin } from "../base";

export default function Partage() {
  const { t } = useLingui();
  const naviguer = useNavigate();
  const client = useQueryClient();
  const jeton = useRef(new URLSearchParams(window.location.search).get("jeton") ?? "");
  const [etat, setEtat] = useState<"ouverture" | "mot-de-passe" | "erreur">("ouverture");
  const [erreur, setErreur] = useState("");
  const [motDePasse, setMotDePasse] = useState("");

  const ouvrir = async (mdp: string) => {
    const r = await fetch(chemin("/api/partage/ouvrir"), {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jeton: jeton.current, motDePasse: mdp }),
    });
    const j = (await r.json().catch(() => ({}))) as { site?: string; erreur?: string; motDePasse?: boolean };
    if (r.ok && j.site) {
      await client.invalidateQueries();
      naviguer({ to: "/", search: { site: j.site } as never, replace: true });
      return;
    }
    if (j.motDePasse) {
      setEtat("mot-de-passe");
      if (mdp) setErreur(j.erreur ?? t`Mot de passe incorrect.`);
      return;
    }
    setEtat("erreur");
    setErreur(j.erreur ?? t`Ce lien ne peut pas être ouvert.`);
  };

  useEffect(() => {
    if (!jeton.current) {
      setEtat("erreur");
      setErreur(t`Adresse incomplète : le lien partagé doit contenir son jeton.`);
      return;
    }
    void ouvrir("");
    // Ouverture unique, au premier affichage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const envoyer = (e: FormEvent) => {
    e.preventDefault();
    setErreur("");
    void ouvrir(motDePasse);
  };

  return (
    <div className="mx-auto max-w-md py-10">
      <div className="rounded-xl border border-border bg-card p-6 shadow-e1">
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-soft text-primary">
          {etat === "mot-de-passe" ? <KeyRound className="h-5 w-5" aria-hidden="true" /> : <Eye className="h-5 w-5" aria-hidden="true" />}
        </span>
        <h1 className="mt-4 text-xl font-bold text-foreground">
          <Trans>Statistiques partagées</Trans>
        </h1>
        {etat === "ouverture" && (
          <p className="mt-2 text-sm text-muted-foreground" role="status">
            <Trans>Ouverture du lien…</Trans>
          </p>
        )}
        {etat === "erreur" && (
          <p className="mt-2 text-sm text-destructive" role="alert">
            {erreur}
          </p>
        )}
        {etat === "mot-de-passe" && (
          <form onSubmit={envoyer} className="mt-4">
            <p className="text-sm text-muted-foreground">
              <Trans>Ce lien est protégé : saisissez le mot de passe que l'on vous a transmis.</Trans>
            </p>
            <label htmlFor="mdp-partage" className="mt-4 block text-sm font-semibold text-foreground">
              {t`Mot de passe`}
            </label>
            <input
              id="mdp-partage"
              type="password"
              autoComplete="off"
              required
              value={motDePasse}
              onChange={(e) => setMotDePasse(e.target.value)}
              aria-describedby={erreur ? "erreur-partage" : undefined}
              className="mt-1 min-h-11 w-full rounded-lg border border-muted-foreground bg-background px-3 text-sm text-foreground"
            />
            {erreur && (
              <p id="erreur-partage" role="alert" className="mt-2 text-sm text-destructive">
                {erreur}
              </p>
            )}
            <button type="submit" className="bouton-plein mt-4 w-full">
              <Trans>Voir les statistiques</Trans>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
