// Parcours : entonnoir de conversion, pages avant et après une page, pages de sortie,
// lecture et défilement par page, fréquentation par jour et par heure. Tout est calculé
// par le Worker sur les pages vues de la période (même journée, même empreinte du jour).
import { Trans, useLingui } from "@lingui/react/macro";
import { ArrowRight, Filter, Plus, Route, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useAutourDe, useEntonnoir, useHeures, useLecture, useSorties, useTop } from "../api";
import { Erreur, Squelette, Vide } from "../composants/Etats";
import { Cadre } from "../composants/Panneau";
import { useRecherche } from "../etat";
import { duree, nombre, pourcent } from "../format";
import type { Recherche } from "../recherche";

const ETAPES_MAX = 5;

function Entonnoir({ r }: { r: Recherche }) {
  const { t } = useLingui();
  const top = useTop({ ...r, filtres: undefined }, "page", 5);
  const proposees = (top.data?.lignes ?? []).map((l) => l.valeur);
  const [saisie, setSaisie] = useState<string[] | null>(null);
  const [etapes, setEtapes] = useState<string[]>([]);
  const champs = saisie ?? (proposees.length >= 2 ? proposees.slice(0, 2) : ["/", ""]);
  const q = useEntonnoir(r, etapes);
  const maj = (i: number, v: string) => setSaisie(champs.map((c, j) => (j === i ? v : c)));
  const valides = champs.map((c) => c.trim()).filter((c) => c.startsWith("/"));
  const calculer = (e: FormEvent) => {
    e.preventDefault();
    if (valides.length >= 2) setEtapes(valides);
  };
  const premier = q.data?.etapes[0]?.visiteurs ?? 0;
  return (
    <Cadre titre={<Trans>Entonnoir de conversion</Trans>}>
      <p className="max-w-prose text-sm text-muted-foreground">
        <Trans>Combien de visiteurs passent par ces pages, dans cet ordre, au cours d'une même journée ? Terminez une adresse par * pour inclure toutes les pages qui commencent ainsi.</Trans>
      </p>
      <form onSubmit={calculer} className="mt-4 space-y-2">
        <datalist id="pages-connues">
          {proposees.map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
        {champs.map((c, i) => (
          <div key={i} className="flex items-center gap-2">
            <label htmlFor={`etape-${i}`} className="w-20 shrink-0 text-sm font-semibold text-foreground">
              {t`Étape ${i + 1}`}
            </label>
            <input
              id={`etape-${i}`}
              list="pages-connues"
              value={c}
              onChange={(e) => maj(i, e.target.value)}
              placeholder="/tarifs/"
              className="min-h-11 flex-1 rounded-lg border border-muted-foreground bg-background px-3 font-mono text-sm text-foreground"
            />
            {champs.length > 2 && (
              <button type="button" onClick={() => setSaisie(champs.filter((_, j) => j !== i))} className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:text-destructive" aria-label={t`Retirer l'étape ${i + 1}`}>
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        ))}
        <div className="flex flex-wrap gap-2 pt-2">
          {champs.length < ETAPES_MAX && (
            <button type="button" className="bouton-bord" onClick={() => setSaisie([...champs, ""])}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <Trans>Ajouter une étape</Trans>
            </button>
          )}
          <button type="submit" className="bouton-plein" disabled={valides.length < 2}>
            <Filter className="h-4 w-4" aria-hidden="true" />
            <Trans>Calculer l'entonnoir</Trans>
          </button>
        </div>
      </form>
      <div aria-live="polite" className="mt-5">
        {q.isFetching && !q.data && <Squelette lignes={3} />}
        {q.isError && <Erreur message={q.error.message} />}
        {q.data && (
          <ol className="space-y-3">
            {q.data.etapes.map((e, i) => {
              const part = premier ? e.visiteurs / premier : 0;
              const avant = i > 0 ? q.data.etapes[i - 1].visiteurs : 0;
              return (
                <li key={e.etape}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                    <span className="font-mono text-foreground">
                      {i + 1}. {e.etape}
                    </span>
                    <span className="font-semibold tabular text-foreground">
                      {nombre(e.visiteurs)} <span className="font-normal text-muted-foreground">({pourcent(part)})</span>
                    </span>
                  </div>
                  <div className="mt-1 h-3 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(part * 100, e.visiteurs ? 2 : 0)}%` }} />
                  </div>
                  {i > 0 && avant > 0 && <p className="mt-1 text-xs text-muted-foreground">{t`${pourcent(1 - e.visiteurs / avant)} perdus depuis l'étape précédente`}</p>}
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </Cadre>
  );
}

function Voisines({ titre, lignes, vide }: { titre: string; lignes: { valeur: string | null; n: number }[]; vide: string }) {
  const total = lignes.reduce((s, l) => s + l.n, 0) || 1;
  return (
    <div>
      <h3 className="mb-2 font-heading text-sm font-semibold text-foreground">{titre}</h3>
      <ul className="space-y-1 text-sm">
        {lignes.map((l) => (
          <li key={l.valeur ?? "-"} className="flex justify-between gap-3 border-b border-border py-1.5">
            <span className={`min-w-0 truncate ${l.valeur ? "font-mono text-foreground" : "italic text-muted-foreground"}`}>{l.valeur ?? vide}</span>
            <span className="shrink-0 tabular text-foreground">{pourcent(l.n / total)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AutourDe({ r }: { r: Recherche }) {
  const { t } = useLingui();
  const top = useTop({ ...r, filtres: undefined }, "page", 20);
  const [page, setPage] = useState<string>();
  const choisie = page ?? top.data?.lignes[0]?.valeur;
  const q = useAutourDe(r, choisie);
  return (
    <Cadre titre={<Trans>Avant et après une page</Trans>}>
      <label className="text-sm">
        <span className="mb-1 block font-semibold text-foreground">{t`Page`}</span>
        <select value={choisie ?? ""} onChange={(e) => setPage(e.target.value)} className="min-h-11 w-full max-w-md rounded-lg border border-muted-foreground bg-background px-3 font-mono text-sm">
          {(top.data?.lignes ?? []).map((l) => (
            <option key={l.valeur} value={l.valeur}>
              {l.valeur}
            </option>
          ))}
        </select>
      </label>
      <div className="mt-4">
        {q.isPending ? (
          <Squelette lignes={4} />
        ) : q.isError ? (
          <Erreur message={q.error.message} />
        ) : (
          <div className="grid gap-6 md:grid-cols-[1fr_auto_1fr] md:items-start">
            <Voisines titre={t`Page vue juste avant`} lignes={q.data.avant} vide={t`Arrivée sur le site`} />
            <ArrowRight className="mx-auto hidden h-5 w-5 text-muted-foreground md:block" aria-hidden="true" />
            <Voisines titre={t`Page vue juste après`} lignes={q.data.apres} vide={t`Départ du site`} />
          </div>
        )}
      </div>
    </Cadre>
  );
}

function Sorties({ r }: { r: Recherche }) {
  const { t } = useLingui();
  const q = useSorties(r);
  return (
    <Cadre titre={<Trans>Pages de sortie</Trans>}>
      {q.isPending ? (
        <Squelette lignes={5} />
      ) : q.isError ? (
        <Erreur message={q.error.message} />
      ) : !q.data.lignes.length ? (
        <Vide icone={Route} titre={t`Aucune donnée sur la période`} />
      ) : (
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={t`Pages de sortie`}>
          <table className="w-full min-w-[420px] text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="py-2 font-semibold"><Trans>Page</Trans></th>
                <th scope="col" className="py-2 text-right font-semibold"><Trans>Sorties</Trans></th>
                <th scope="col" className="py-2 text-right font-semibold"><Trans>Taux de sortie</Trans></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {q.data.lignes.map((l) => (
                <tr key={l.valeur}>
                  <td className="max-w-[280px] truncate py-2 font-mono text-foreground">{l.valeur}</td>
                  <td className="py-2 text-right tabular text-foreground">{nombre(l.sorties)}</td>
                  <td className="py-2 text-right tabular text-foreground">{pourcent(l.sorties / l.pv)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Cadre>
  );
}

function Lecture({ r }: { r: Recherche }) {
  const { t } = useLingui();
  const q = useLecture(r);
  const part = (n: number, sur: number) => (sur ? pourcent(n / sur) : "-");
  return (
    <Cadre titre={<Trans>Lecture et défilement par page</Trans>}>
      <p className="mb-3 max-w-prose text-xs text-muted-foreground">
        <Trans>Lecture médiane : la moitié des lectures dure moins, l'autre moitié plus (onglet visible seulement). Défilement : part des lectures arrivées au moins à ce niveau de la page.</Trans>
      </p>
      {q.isPending ? (
        <Squelette lignes={5} />
      ) : q.isError ? (
        <Erreur message={q.error.message} />
      ) : !q.data.lignes.length ? (
        <Vide icone={Route} titre={t`Aucune donnée sur la période`} />
      ) : (
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={t`Lecture et défilement par page`}>
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="py-2 font-semibold"><Trans>Page</Trans></th>
                <th scope="col" className="py-2 text-right font-semibold"><Trans>Vues</Trans></th>
                <th scope="col" className="py-2 text-right font-semibold"><Trans>Lecture médiane</Trans></th>
                <th scope="col" className="py-2 text-right font-semibold">25 %</th>
                <th scope="col" className="py-2 text-right font-semibold">50 %</th>
                <th scope="col" className="py-2 text-right font-semibold">75 %</th>
                <th scope="col" className="py-2 text-right font-semibold">90 %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {q.data.lignes.map((l) => (
                <tr key={l.valeur}>
                  <td className="max-w-[240px] truncate py-2 font-mono text-foreground">{l.valeur}</td>
                  <td className="py-2 text-right tabular text-foreground">{nombre(l.pv)}</td>
                  <td className="py-2 text-right tabular text-foreground">{duree(l.mediane)}</td>
                  <td className="py-2 text-right tabular text-muted-foreground">{part(l.d25, l.mesures)}</td>
                  <td className="py-2 text-right tabular text-muted-foreground">{part(l.d50, l.mesures)}</td>
                  <td className="py-2 text-right tabular text-muted-foreground">{part(l.d75, l.mesures)}</td>
                  <td className="py-2 text-right tabular text-muted-foreground">{part(l.d90, l.mesures)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Cadre>
  );
}

function Heures({ r }: { r: Recherche }) {
  const { t, i18n } = useLingui();
  const q = useHeures(r);
  // Lundi en premier ; strftime('%w') donne 0 pour dimanche.
  const ordre = [1, 2, 3, 4, 5, 6, 0];
  const nomJour = (j: number) => new Intl.DateTimeFormat(i18n.locale, { weekday: "short", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 10, 1 + j)));
  const grille = new Map((q.data?.cases ?? []).map((c) => [`${c.jour}-${c.heure}`, c.visiteurs]));
  const max = Math.max(1, ...(q.data?.cases ?? []).map((c) => c.visiteurs));
  return (
    <Cadre titre={<Trans>Fréquentation par jour et par heure</Trans>}>
      <p className="mb-3 text-xs text-muted-foreground">
        <Trans>Visiteurs distincts par créneau d'une heure, en temps universel (UTC). Plus la case est foncée, plus le créneau est fréquenté.</Trans>
      </p>
      {q.isPending ? (
        <Squelette lignes={7} />
      ) : q.isError ? (
        <Erreur message={q.error.message} />
      ) : (
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={t`Fréquentation par jour et par heure`}>
          <table className="w-full min-w-[720px] border-separate border-spacing-0.5 text-xs">
            <caption className="sr-only">{t`Visiteurs par jour de la semaine et par heure (UTC)`}</caption>
            <thead>
              <tr>
                <th scope="col" className="w-12" />
                {Array.from({ length: 24 }, (_, h) => (
                  <th key={h} scope="col" className="font-normal tabular text-muted-foreground">
                    {h % 3 === 0 ? h : <span className="sr-only">{h}</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ordre.map((j) => (
                <tr key={j}>
                  <th scope="row" className="pr-2 text-left font-semibold capitalize text-foreground">
                    {nomJour(j)}
                  </th>
                  {Array.from({ length: 24 }, (_, h) => {
                    const n = grille.get(`${j}-${h}`) ?? 0;
                    return (
                      <td key={h} className="h-7 rounded-sm bg-primary" style={{ opacity: n ? 0.12 + (n / max) * 0.88 : 0.04 }} title={t`${nombre(n)} visiteurs`}>
                        <span className="sr-only">{nombre(n)}</span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Cadre>
  );
}

export default function Parcours() {
  const r = useRecherche();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">
          <Trans>Parcours des visiteurs</Trans>
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          <Trans>Comment les visiteurs circulent sur le site au cours d'une même journée. Aucun parcours ne relie deux journées, et aucun visiteur n'est identifié.</Trans>
        </p>
      </div>
      <Entonnoir r={r} />
      <AutourDe r={r} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Sorties r={r} />
        <Lecture r={r} />
      </div>
      <Heures r={r} />
    </div>
  );
}
