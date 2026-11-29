import type { Evenement, PassageRobot, Performance } from "../../shared/types";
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

/* Seuils de Google pour les Web Vitals (bon, à améliorer, mauvais). */
const SEUILS = { lcp: [2500, 4000], inp: [200, 500], cls: [0.1, 0.25] } as const;
type Mesure = keyof typeof SEUILS;

/** 75e centile : la valeur que 75 % des visites ne dépassent pas (méthode de Google). */
export function centile75(valeurs: number[]): number | null {
  if (!valeurs.length) return null;
  const tries = [...valeurs].sort((a, b) => a - b);
  return tries[Math.min(tries.length - 1, Math.ceil(tries.length * 0.75) - 1)];
}

function Valeur({ mesure, valeur }: { mesure: Mesure; valeur: number | null }) {
  if (valeur === null) return <span className="text-muted-foreground">—</span>;
  const [bon, mauvais] = SEUILS[mesure];
  const verdict = valeur <= bon ? "bon" : valeur <= mauvais ? "à améliorer" : "mauvais";
  const couleur = verdict === "bon" ? "text-foreground" : verdict === "à améliorer" ? "text-foreground" : "text-destructive";
  return (
    <span className={`tabular-nums ${couleur}`}>
      {mesure === "cls" ? valeur.toFixed(2) : `${(valeur / 1000).toFixed(2)} s`}
      <span className="ml-1.5 text-xs text-muted-foreground">({verdict})</span>
    </span>
  );
}

/** Onglet Performances : Web Vitals mesurés par le module v.js. */
export function Performances({ mesures }: { mesures: Performance[] }) {
  if (!mesures.length) {
    return (
      <p className="rounded-xl border border-dashed border-border px-6 py-10 text-center text-sm text-muted-foreground">
        Aucune mesure sur cette période. Ajoutez le module facultatif <code>v.js</code> à côté de la balise pour mesurer la vitesse
        d'affichage, la réactivité et la stabilité de vos pages chez vos vrais visiteurs.
      </p>
    );
  }
  const parPage = new Map<string, Performance[]>();
  for (const m of mesures) parPage.set(m.page, [...(parPage.get(m.page) ?? []), m]);
  const pages = [...parPage.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 15);
  const p75 = (liste: Performance[], cle: Mesure) => centile75(liste.map((m) => m[cle]).filter((x): x is number => x !== null));
  return (
    <div className="space-y-3">
      <p className="max-w-3xl text-sm text-muted-foreground">
        Valeurs atteintes par 75 % des visites, comme le fait Google. LCP : affichage du plus grand élément (bon sous 2,5 s). INP :
        réactivité au clic (bon sous 0,2 s). CLS : stabilité de la mise en page (bon sous 0,1).
      </p>
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Web Vitals par page</caption>
          <thead className="border-b border-border text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 py-2 font-semibold">Page</th>
              <th scope="col" className="px-4 py-2 font-semibold">Mesures</th>
              <th scope="col" className="px-4 py-2 font-semibold">LCP</th>
              <th scope="col" className="px-4 py-2 font-semibold">INP</th>
              <th scope="col" className="px-4 py-2 font-semibold">CLS</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            <tr className="font-semibold">
              <th scope="row" className="px-4 py-2 text-foreground">Tout le site</th>
              <td className="px-4 py-2 tabular-nums">{mesures.length}</td>
              <td className="px-4 py-2"><Valeur mesure="lcp" valeur={p75(mesures, "lcp")} /></td>
              <td className="px-4 py-2"><Valeur mesure="inp" valeur={p75(mesures, "inp")} /></td>
              <td className="px-4 py-2"><Valeur mesure="cls" valeur={p75(mesures, "cls")} /></td>
            </tr>
            {pages.map(([page, liste]) => (
              <tr key={page}>
                <th scope="row" className="px-4 py-2 font-normal text-foreground">{page}</th>
                <td className="px-4 py-2 tabular-nums">{liste.length}</td>
                <td className="px-4 py-2"><Valeur mesure="lcp" valeur={p75(liste, "lcp")} /></td>
                <td className="px-4 py-2"><Valeur mesure="inp" valeur={p75(liste, "inp")} /></td>
                <td className="px-4 py-2"><Valeur mesure="cls" valeur={p75(liste, "cls")} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
