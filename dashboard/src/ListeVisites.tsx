import { useState } from "react";
import { ChevronDown, ExternalLink } from "lucide-react";
import type { OrganisationVue } from "../../shared/types";
import { LIBELLE_EVENEMENT, LIBELLE_RESEAU, formaterDuree, nomVisiteur, type Visite } from "./regrouper";

const heure = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" });
const jourHeure = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});
const pays = new Intl.DisplayNames(["fr"], { type: "region" });
const nomPays = (code: string | null) => {
  if (!code) return null;
  try {
    return pays.of(code) ?? code;
  } catch {
    return code;
  }
};

const PAR_PAGE = 50;

interface Props {
  visites: Visite[];
  plusieursJours: boolean;
  /** Affiche le site de chaque visite (plusieurs sites suivis). */
  afficherSite: boolean;
  visiteurFiltre: string | null;
  filtrerVisiteur: (v: string | null) => void;
  /** Entreprises reconnues, par clé de bloc d'adresses. */
  organisations?: Map<string, OrganisationVue>;
}

export function ListeVisites({ visites, plusieursJours, afficherSite, visiteurFiltre, filtrerVisiteur, organisations }: Props) {
  const [ouverte, setOuverte] = useState<string | null>(null);
  const [nombre, setNombre] = useState(PAR_PAGE);

  if (!visites.length) {
    return (
      <p className="rounded-xl border border-dashed border-border px-6 py-10 text-center text-sm text-muted-foreground">
        Aucune visite sur cette période. Les visites apparaissent ici quelques secondes après leur passage.
      </p>
    );
  }

  return (
    <div>
      {visiteurFiltre && (
        <p className="mb-3 flex flex-wrap items-center gap-3 rounded-lg bg-secondary px-4 py-2.5 text-sm">
          Parcours de <strong>{nomVisiteur(visiteurFiltre)}</strong> : {visites.length} visite{visites.length > 1 ? "s" : ""}.
          <button type="button" onClick={() => filtrerVisiteur(null)} className="font-semibold text-primary underline">
            Voir tous les visiteurs
          </button>
        </p>
      )}
      <ol className="divide-y divide-border rounded-xl border border-border bg-card">
        {visites.slice(0, nombre).map((v) => {
          const p = v.premiere;
          const ouvert = ouverte === v.cle;
          const lieu = [p.ville, nomPays(p.pays)].filter(Boolean).join(", ") || "Lieu inconnu";
          const org = p.org ? organisations?.get(p.org) : undefined;
          return (
            <li key={v.cle} className={v.masquee ? "opacity-60" : undefined}>
              <button
                type="button"
                aria-expanded={ouvert}
                onClick={() => setOuverte(ouvert ? null : v.cle)}
                className="grid w-full grid-cols-[4.5rem_1fr_auto] items-start gap-x-4 gap-y-1 px-4 py-3.5 text-left transition-colors hover:bg-secondary/60 sm:grid-cols-[7.5rem_1fr_auto]"
              >
                <span className="pt-0.5 text-sm tabular-nums text-muted-foreground">
                  {(plusieursJours ? jourHeure : heure).format(v.debut)}
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-foreground">
                    {lieu}
                    <span className="font-normal text-muted-foreground"> · {p.reseau ?? "réseau inconnu"}</span>
                  </span>
                  <span className="mt-0.5 block truncate text-sm text-muted-foreground">
                    {LIBELLE_RESEAU[p.typeReseau]}
                    {p.appareil && ` · ${p.appareil}`}
                    {p.navigateur && ` · ${p.navigateur}`}
                    {p.systeme && ` (${p.systeme})`}
                    {p.robot && " · robot"}
                  </span>
                  {org?.statut === "entreprise" && (
                    <span className="mt-0.5 block truncate text-sm font-semibold text-accent">{org.nom} · SIREN {org.siren}</span>
                  )}
                  {org?.statut === "masquee" && <span className="mt-0.5 block text-sm text-muted-foreground">Petite structure (masquée)</span>}
                  <span className="mt-0.5 block truncate text-sm text-foreground">
                    {afficherSite && `${p.site} · `}
                    {v.etapes.length} page{v.etapes.length > 1 ? "s" : ""}
                    {v.duree !== null && ` · ${formaterDuree(v.duree)}`}
                    {v.nbEvenements > 0 && ` · ${v.nbEvenements} action${v.nbEvenements > 1 ? "s" : ""}`} · arrivée sur {p.page}
                    {v.provenance && ` depuis ${v.provenance}`}
                    {v.campagne && ` · campagne ${v.campagne}`}
                  </span>
                </span>
                <ChevronDown
                  aria-hidden="true"
                  className={`mt-1 size-5 text-muted-foreground transition-transform duration-200 ${ouvert ? "rotate-180" : ""}`}
                />
              </button>
              {ouvert && <Parcours visite={v} filtrerVisiteur={filtrerVisiteur} visiteurFiltre={visiteurFiltre} />}
            </li>
          );
        })}
      </ol>
      {visites.length > nombre && (
        <button
          type="button"
          onClick={() => setNombre(nombre + PAR_PAGE)}
          className="mt-4 rounded-lg border border-border-strong px-4 py-2 text-sm font-semibold text-foreground hover:bg-secondary"
        >
          Afficher {Math.min(PAR_PAGE, visites.length - nombre)} visites de plus
        </button>
      )}
    </div>
  );
}

function Parcours({
  visite,
  visiteurFiltre,
  filtrerVisiteur,
}: {
  visite: Visite;
  visiteurFiltre: string | null;
  filtrerVisiteur: (v: string | null) => void;
}) {
  const debut = visite.debut.getTime();
  return (
    <div className="border-t border-border bg-[hsl(var(--surface-sunken))] px-4 py-4">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <span className="font-semibold text-foreground">{nomVisiteur(visite.visiteur)}</span>
        {visite.visiteur && (
          <span className="text-muted-foreground">
            {visite.rang === 1 ? "première visite de la journée" : `${visite.rang}e visite de la journée`}
          </span>
        )}
        {visite.visiteur && visiteurFiltre !== visite.visiteur && (
          <button
            type="button"
            onClick={() => filtrerVisiteur(visite.visiteur)}
            className="font-semibold text-primary underline"
          >
            Toutes ses visites
          </button>
        )}
      </div>
      <ol className="relative space-y-3 border-l-2 border-border pl-5">
        {visite.etapes.map(({ page, duree, evenements }) => {
          const ecart = Math.round((new Date(page.date.replace(" ", "T") + "Z").getTime() - debut) / 1000);
          return (
            <li key={page.id} className="relative">
              <span aria-hidden="true" className="absolute -left-[1.6rem] top-1.5 size-2.5 rounded-full bg-accent" />
              <a
                href={`https://${page.site}${page.page}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-foreground underline-offset-4 hover:underline"
              >
                {page.page}
                <ExternalLink aria-hidden="true" className="size-3.5 text-muted-foreground" />
                <span className="sr-only">(nouvel onglet)</span>
              </a>
              <span className="block text-xs text-muted-foreground">
                {ecart === 0 ? "arrivée" : `+${formaterDuree(ecart)}`} ·{" "}
                {duree === null ? "temps de lecture inconnu" : `${formaterDuree(duree)} de lecture`}
                {page.defilement !== null && ` · ${page.defilement} % de la page parcourus`}
              </span>
              {evenements.length > 0 && (
                <ul className="mt-1 space-y-0.5 text-xs text-foreground">
                  {evenements.map((e) => (
                    <li key={e.id}>
                      <span className="font-semibold">{LIBELLE_EVENEMENT[e.type]}</span>
                      {e.cible && ` : ${e.cible}`}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
