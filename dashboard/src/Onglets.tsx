import type { Evenement, PassageRobot } from "../../shared/types";
import { classer, LIBELLE_EVENEMENT } from "./regrouper";
import { Classement } from "./Synthese";

const quand = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});
const dateDe = (d: string) => new Date(d.replace(" ", "T") + "Z");

/** Onglet Événements : ce que les visiteurs ont fait, au-delà de lire. */
export function Evenements({ evenements }: { evenements: Evenement[] }) {
  if (!evenements.length) {
    return (
      <p className="rounded-xl border border-dashed border-border px-6 py-10 text-center text-sm text-muted-foreground">
        Aucun événement sur cette période. Les clics sortants, téléchargements, formulaires envoyés, clics sur un numéro de
        téléphone ou une adresse e-mail sont enregistrés automatiquement ; marquez vos objectifs avec{" "}
        <code>data-sillage="nom"</code>.
      </p>
    );
  }
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Classement titre="Par type" lignes={classer(evenements, (e) => LIBELLE_EVENEMENT[e.type])} vide="—" />
      <Classement titre="Objectifs atteints" lignes={classer(evenements, (e) => (e.type === "objectif" ? e.cible : null))} vide="Aucun objectif sur cette période." />
      <Classement titre="Liens sortants" lignes={classer(evenements, (e) => (e.type === "sortant" ? e.cible : null))} vide="Aucun lien sortant cliqué." />
      <Classement titre="Fichiers téléchargés" lignes={classer(evenements, (e) => (e.type === "telechargement" ? e.cible : null))} vide="Aucun téléchargement." />
      <Classement titre="Formulaires envoyés" lignes={classer(evenements, (e) => (e.type === "formulaire" ? e.cible || "sans nom" : null))} vide="Aucun formulaire envoyé." />
      <Classement titre="Pages où l'on agit" lignes={classer(evenements, (e) => e.page)} vide="—" />
    </div>
  );
}

/** Onglet Robots d'IA : passages des robots des assistants (ChatGPT, Claude, Perplexity…). */
export function RobotsIA({ robots }: { robots: PassageRobot[] }) {
  return (
    <div className="space-y-4">
      <p className="max-w-3xl text-sm text-muted-foreground">
        Ces robots lisent vos pages pour entraîner ou alimenter les assistants d'IA. Ils ne comptent pas comme visiteurs. La plupart
        n'exécutent pas JavaScript : pour les voir tous, faites signaler leurs passages par votre serveur au point{" "}
        <code>/api/hit</code> (voir le README).
      </p>
      {robots.length ? (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <Classement titre="Éditeurs" lignes={classer(robots, (r) => r.editeur)} vide="—" />
            <Classement titre="Robots" lignes={classer(robots, (r) => r.robot)} vide="—" />
            <Classement titre="Pages les plus lues" lignes={classer(robots, (r) => r.page)} vide="—" />
          </div>
          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Derniers passages de robots d'IA</caption>
              <thead className="border-b border-border text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-2 font-semibold">Date</th>
                  <th scope="col" className="px-4 py-2 font-semibold">Robot</th>
                  <th scope="col" className="px-4 py-2 font-semibold">Éditeur</th>
                  <th scope="col" className="px-4 py-2 font-semibold">Page</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {robots.slice(0, 100).map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2 tabular-nums text-muted-foreground">{quand.format(dateDe(r.date))}</td>
                    <td className="px-4 py-2 text-foreground">{r.robot}</td>
                    <td className="px-4 py-2 text-foreground">{r.editeur}</td>
                    <td className="px-4 py-2 text-foreground">{r.page}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <p className="rounded-xl border border-dashed border-border px-6 py-10 text-center text-sm text-muted-foreground">
          Aucun passage de robot d'IA sur cette période.
        </p>
      )}
    </div>
  );
}
