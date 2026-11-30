// Barre des filtres : filtres actifs (avec leur opérateur), ajout d'un filtre avancé
// (est, n'est pas, contient, ne contient pas) et segments enregistrés dans le navigateur.
import { Trans, useLingui } from "@lingui/react/macro";
import { Bookmark, Filter, Plus, Trash2, X } from "lucide-react";
import { useEffect, useId, useState, type FormEvent } from "react";
import { ecrireFiltre, lireFiltre, OPERATEURS, type Operateur } from "../../../shared/filtres";
import { DIMENSIONS_FILTRE, type DimensionFiltre } from "../../../shared/stats";
import { useTop } from "../api";
import { useMaj, useRecherche } from "../etat";
import { nomPays } from "../format";
import type { Filtres } from "../recherche";

export function useLibellesDimensions(): Record<DimensionFiltre, string> {
  const { t } = useLingui();
  return {
    page: t`Page`,
    provenance: t`Provenance`,
    pays: t`Pays`,
    ville: t`Ville`,
    appareil: t`Appareil`,
    navigateur: t`Navigateur`,
    systeme: t`Système`,
    campagne: t`Campagne`,
  };
}

const CLE_SEGMENTS = "sillage-segments";

interface Segment {
  nom: string;
  filtres: Filtres;
}

function lireSegments(): Segment[] {
  try {
    const brut = JSON.parse(localStorage.getItem(CLE_SEGMENTS) ?? "[]");
    return Array.isArray(brut) ? brut.filter((s) => s && typeof s.nom === "string" && s.filtres && typeof s.filtres === "object").slice(0, 30) : [];
  } catch {
    return [];
  }
}

function useLibellesOperateurs(): Record<Operateur, string> {
  const { t } = useLingui();
  return { est: t`est`, nest: t`n'est pas`, contient: t`contient`, necontient: t`ne contient pas` };
}

function AjoutFiltre({ fermer }: { fermer: () => void }) {
  const { t } = useLingui();
  const r = useRecherche();
  const maj = useMaj();
  const libelles = useLibellesDimensions();
  const operateurs = useLibellesOperateurs();
  const id = useId();
  const [dim, setDim] = useState<DimensionFiltre>("page");
  const [op, setOp] = useState<Operateur>("contient");
  const [valeur, setValeur] = useState("");
  const suggestions = useTop({ ...r, filtres: undefined }, dim, 30);
  const envoyer = (e: FormEvent) => {
    e.preventDefault();
    const v = valeur.trim();
    if (!v) return;
    maj((s) => ({ ...s, filtres: { ...s.filtres, [dim]: ecrireFiltre(op, v) } }));
    fermer();
  };
  return (
    <form onSubmit={envoyer} className="flex w-full flex-wrap items-end gap-2 rounded-lg border border-border bg-card p-3 shadow-e1">
      <label className="text-xs font-semibold text-muted-foreground">
        <span className="mb-1 block">{t`Dimension`}</span>
        <select value={dim} onChange={(e) => setDim(e.target.value as DimensionFiltre)} className="min-h-11 rounded-lg border border-muted-foreground bg-background px-2 text-sm text-foreground">
          {DIMENSIONS_FILTRE.map((d) => (
            <option key={d} value={d}>
              {libelles[d]}
            </option>
          ))}
        </select>
      </label>
      <label className="text-xs font-semibold text-muted-foreground">
        <span className="mb-1 block">{t`Condition`}</span>
        <select value={op} onChange={(e) => setOp(e.target.value as Operateur)} className="min-h-11 rounded-lg border border-muted-foreground bg-background px-2 text-sm text-foreground">
          {OPERATEURS.map((o) => (
            <option key={o} value={o}>
              {operateurs[o]}
            </option>
          ))}
        </select>
      </label>
      <label className="min-w-[200px] flex-1 text-xs font-semibold text-muted-foreground">
        <span className="mb-1 block">{t`Valeur`}</span>
        <input
          value={valeur}
          onChange={(e) => setValeur(e.target.value)}
          list={`${id}-valeurs`}
          maxLength={300}
          required
          placeholder={dim === "page" ? "/blog/" : ""}
          className="min-h-11 w-full rounded-lg border border-muted-foreground bg-background px-3 text-sm text-foreground"
        />
        <datalist id={`${id}-valeurs`}>
          {(suggestions.data?.lignes ?? []).filter((l) => l.valeur).map((l) => (
            <option key={l.valeur} value={l.valeur} />
          ))}
        </datalist>
      </label>
      <div className="flex gap-2">
        <button type="submit" className="bouton-plein">
          <Filter className="h-4 w-4" aria-hidden="true" />
          <Trans>Filtrer</Trans>
        </button>
        <button type="button" className="bouton-bord" onClick={fermer}>
          <Trans>Annuler</Trans>
        </button>
      </div>
    </form>
  );
}

function Segments() {
  const { t } = useLingui();
  const r = useRecherche();
  const maj = useMaj();
  const [segments, setSegments] = useState<Segment[]>([]);
  const [ouvert, setOuvert] = useState(false);
  const [nom, setNom] = useState("");
  useEffect(() => setSegments(lireSegments()), [ouvert]);
  const ecrire = (liste: Segment[]) => {
    setSegments(liste);
    try {
      localStorage.setItem(CLE_SEGMENTS, JSON.stringify(liste));
    } catch {
      /* stockage indisponible : le segment vaut pour cette page seulement */
    }
  };
  const actifs = r.filtres && Object.keys(r.filtres).length ? r.filtres : null;
  const enregistrer = (e: FormEvent) => {
    e.preventDefault();
    const n = nom.trim();
    if (!n || !actifs) return;
    ecrire([{ nom: n.slice(0, 60), filtres: actifs }, ...segments.filter((s) => s.nom !== n)]);
    setNom("");
  };
  return (
    <div className="relative">
      <button type="button" className="inline-flex min-h-[32px] items-center gap-1.5 px-2 text-sm font-semibold text-primary hover:underline" aria-expanded={ouvert} onClick={() => setOuvert((o) => !o)}>
        <Bookmark className="h-4 w-4" aria-hidden="true" />
        <Trans>Segments</Trans>
      </button>
      {ouvert && (
        <div className="absolute left-0 top-full z-dropdown mt-1 w-[320px] max-w-[calc(100vw-2rem)] rounded-lg border border-border bg-card p-3 shadow-e2">
          <p className="text-xs text-muted-foreground">
            <Trans>Un segment garde un ensemble de filtres sous un nom, dans ce navigateur.</Trans>
          </p>
          {segments.length > 0 && (
            <ul className="mt-2 space-y-1">
              {segments.map((s) => (
                <li key={s.nom} className="flex items-center gap-2">
                  <button
                    type="button"
                    className="min-h-[36px] flex-1 truncate rounded-md px-2 text-left text-sm text-foreground hover:bg-muted"
                    onClick={() => {
                      maj((x) => ({ ...x, filtres: s.filtres }));
                      setOuvert(false);
                    }}
                  >
                    {s.nom}
                  </button>
                  <button type="button" className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:text-destructive" aria-label={t`Supprimer le segment ${s.nom}`} onClick={() => ecrire(segments.filter((x) => x.nom !== s.nom))}>
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {actifs ? (
            <form onSubmit={enregistrer} className="mt-3 flex gap-2">
              <label className="sr-only" htmlFor="nom-segment">{t`Nom du segment`}</label>
              <input id="nom-segment" value={nom} onChange={(e) => setNom(e.target.value)} maxLength={60} required placeholder={t`Mobile en France`} className="min-h-10 min-w-0 flex-1 rounded-lg border border-muted-foreground bg-background px-2 text-sm text-foreground" />
              <button type="submit" className="bouton-plein px-3 text-sm">
                <Trans>Enregistrer</Trans>
              </button>
            </form>
          ) : (
            <p className="mt-3 text-xs text-muted-foreground">
              <Trans>Ajoutez des filtres pour pouvoir les enregistrer en segment.</Trans>
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export default function BarreFiltres() {
  const { t } = useLingui();
  const r = useRecherche();
  const maj = useMaj();
  const libelles = useLibellesDimensions();
  const operateurs = useLibellesOperateurs();
  const [ajout, setAjout] = useState(false);
  const filtres = Object.entries(r.filtres ?? {}) as [DimensionFiltre, string][];
  const affiche = (d: DimensionFiltre, v: string) => (d === "pays" ? nomPays(v) : d === "ville" ? v.split("|")[0] || t`Inconnue` : d === "provenance" && !v ? t`Accès direct` : v || t`Inconnu`);
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label={t`Filtres`} role="group">
      {filtres.map(([d, brut]) => {
        const { op, valeur } = lireFiltre(brut);
        return (
          <span key={d} className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-primary/40 bg-primary-soft pl-3 pr-1 text-sm text-foreground">
            <span className="text-muted-foreground">
              {libelles[d]} {op !== "est" && operateurs[op]}
            </span>
            <span className="max-w-[220px] truncate font-semibold">{op === "est" || op === "nest" ? affiche(d, valeur) : valeur}</span>
            <button
              type="button"
              onClick={() =>
                maj((s) => {
                  const f = { ...s.filtres };
                  delete f[d];
                  return { ...s, filtres: Object.keys(f).length ? f : undefined };
                })
              }
              className="flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground hover:bg-card hover:text-foreground"
              aria-label={t`Retirer le filtre ${libelles[d]}`}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </span>
        );
      })}
      {filtres.length > 1 && (
        <button type="button" className="min-h-[32px] px-2 text-sm font-semibold text-primary hover:underline" onClick={() => maj((s) => ({ ...s, filtres: undefined }))}>
          <Trans>Tout effacer</Trans>
        </button>
      )}
      {!ajout && (
        <button type="button" className="inline-flex min-h-[32px] items-center gap-1.5 px-2 text-sm font-semibold text-primary hover:underline" onClick={() => setAjout(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          <Trans>Ajouter un filtre</Trans>
        </button>
      )}
      <Segments />
      {ajout && <AjoutFiltre fermer={() => setAjout(false)} />}
    </div>
  );
}
