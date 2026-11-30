// Notes datées de la courbe (« mise en ligne du nouveau site ») : liste de la période,
// ajout et suppression une fois connecté. Les repères sont dessinés par Courbe.tsx.
import { Trans, useLingui } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, StickyNote, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { creerAnnotation, supprimerAnnotation, type Annotation } from "../api";
import { jourLong } from "../format";
import { aujourdhui } from "../recherche";

export default function Notes({ annotations, modifiable, sites, site }: { annotations: Annotation[]; modifiable: boolean; sites: string[]; site?: string }) {
  const { t } = useLingui();
  const client = useQueryClient();
  const [ouvert, setOuvert] = useState(false);
  const [jour, setJour] = useState(aujourdhui());
  const [texte, setTexte] = useState("");
  const [cible, setCible] = useState(site ?? sites[0] ?? "");
  const [erreur, setErreur] = useState<string | null>(null);
  const rafraichir = () => client.invalidateQueries({ queryKey: ["annotations"] });

  const ajouter = async (e: FormEvent) => {
    e.preventDefault();
    setErreur(null);
    try {
      await creerAnnotation({ site: site ?? cible, jour, texte });
      setTexte("");
      setOuvert(false);
      await rafraichir();
    } catch (err) {
      setErreur((err as Error).message);
    }
  };

  if (!annotations.length && !modifiable) return null;
  return (
    <div className="mt-4 border-t border-border pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <StickyNote className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          <Trans>Notes sur la courbe</Trans>
        </h3>
        {modifiable && (
          <button type="button" onClick={() => setOuvert((v) => !v)} aria-expanded={ouvert} className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-primary">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <Trans>Ajouter une note</Trans>
          </button>
        )}
      </div>
      {annotations.length > 0 && (
        <ul className="mt-1 space-y-1 text-sm">
          {annotations.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-3">
              <span>
                <span className="text-xs capitalize text-muted-foreground">{jourLong(a.jour)} · </span>
                <span className="text-foreground">{a.texte}</span>
              </span>
              {modifiable && a.id > 0 && (
                <button
                  type="button"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:text-destructive"
                  aria-label={t`Supprimer la note ${a.texte}`}
                  onClick={async () => {
                    await supprimerAnnotation(a.id).catch((err: Error) => setErreur(err.message));
                    await rafraichir();
                  }}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {ouvert && (
        <form onSubmit={ajouter} className="mt-3 flex flex-wrap items-end gap-3">
          {!site && sites.length > 1 && (
            <label className="text-xs">
              <span className="mb-1 block font-semibold text-foreground">{t`Site`}</span>
              <select value={cible} onChange={(e) => setCible(e.target.value)} className="min-h-11 rounded-lg border border-muted-foreground bg-background px-2 text-sm">
                {sites.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          )}
          <label className="text-xs">
            <span className="mb-1 block font-semibold text-foreground">{t`Date`}</span>
            <input type="date" required value={jour} max={aujourdhui()} onChange={(e) => setJour(e.target.value)} className="min-h-11 rounded-lg border border-muted-foreground bg-background px-2 text-sm" />
          </label>
          <label className="min-w-[220px] flex-1 text-xs">
            <span className="mb-1 block font-semibold text-foreground">{t`Note`}</span>
            <input required minLength={2} maxLength={140} value={texte} onChange={(e) => setTexte(e.target.value)} placeholder={t`Ex. : mise en ligne du nouveau site`} className="min-h-11 w-full rounded-lg border border-muted-foreground bg-background px-3 text-sm" />
          </label>
          <button type="submit" className="bouton-plein">
            <Trans>Enregistrer la note</Trans>
          </button>
        </form>
      )}
      {erreur && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {erreur}
        </p>
      )}
    </div>
  );
}
