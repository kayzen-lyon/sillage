// Palette de commandes (Ctrl+K ou Cmd+K) : aller à un onglet, changer de période,
// comparer, imprimer, passer en plein écran ou en mode simplifié, au clavier.
import { Trans, useLingui } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useMaj } from "../etat";
import type { CodePeriode } from "../recherche";
import { changerModeSimple, useModeSimple } from "../simple";

interface Commande {
  id: string;
  libelle: string;
  groupe: string;
  faire: () => void;
}

/** Recherche tolérante : sans accents ni casse, tous les mots doivent figurer. */
const normaliser = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export default function Palette({ onglets }: { onglets: { to: string; libelle: string }[] }) {
  const { t } = useLingui();
  const maj = useMaj();
  const naviguer = useNavigate();
  const simple = useModeSimple();
  const dialogue = useRef<HTMLDialogElement>(null);
  const champ = useRef<HTMLInputElement>(null);
  const [saisie, setSaisie] = useState("");
  const [actif, setActif] = useState(0);

  const commandes = useMemo<Commande[]>(() => {
    const periode = (p: CodePeriode, libelle: string): Commande => ({ id: `p-${p}`, groupe: t`Période`, libelle, faire: () => maj((r) => ({ ...r, periode: p, de: undefined, a: undefined })) });
    return [
      ...onglets.map((o) => ({ id: `o-${o.to}`, groupe: t`Aller à`, libelle: o.libelle, faire: () => naviguer({ to: o.to, search: (s: object) => s } as never) })),
      periode("jour", t`Aujourd'hui`),
      periode("hier", t`Hier`),
      periode("7j", t`7 derniers jours`),
      periode("30j", t`30 derniers jours`),
      periode("90j", t`90 derniers jours`),
      periode("12m", t`12 derniers mois`),
      { id: "comparer", groupe: t`Lecture`, libelle: t`Activer ou couper la comparaison`, faire: () => maj((r) => ({ ...r, comparer: r.comparer ? undefined : true })) },
      { id: "annee", groupe: t`Lecture`, libelle: t`Comparer à l'an dernier`, faire: () => maj((r) => ({ ...r, comparer: true, reference: "annee" })) },
      { id: "filtres", groupe: t`Lecture`, libelle: t`Effacer tous les filtres`, faire: () => maj((r) => ({ ...r, filtres: undefined })) },
      { id: "simple", groupe: t`Affichage`, libelle: simple ? t`Quitter le mode simplifié` : t`Passer en mode simplifié`, faire: () => changerModeSimple(!simple) },
      { id: "imprimer", groupe: t`Affichage`, libelle: t`Imprimer cette vue`, faire: () => setTimeout(() => window.print(), 50) },
      { id: "salle", groupe: t`Affichage`, libelle: t`Écran de salle (plein écran)`, faire: () => document.documentElement.requestFullscreen?.().catch(() => undefined) },
    ];
  }, [onglets, maj, naviguer, simple, t]);

  const mots = normaliser(saisie).split(/\s+/).filter(Boolean);
  const trouvees = commandes.filter((c) => mots.every((m) => normaliser(`${c.groupe} ${c.libelle}`).includes(m)));

  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSaisie("");
        setActif(0);
        dialogue.current?.showModal();
        champ.current?.focus();
      }
    };
    document.addEventListener("keydown", touche);
    return () => document.removeEventListener("keydown", touche);
  }, []);

  const executer = (c: Commande | undefined) => {
    if (!c) return;
    dialogue.current?.close();
    c.faire();
  };

  return (
    <dialog
      ref={dialogue}
      aria-labelledby="titre-palette"
      className="m-auto mt-[12vh] w-[calc(100%-2rem)] max-w-lg rounded-2xl border border-border bg-card p-0 text-foreground shadow-e3 backdrop:bg-black/60"
      onClick={(e) => e.target === dialogue.current && dialogue.current.close()}
    >
      <h2 id="titre-palette" className="sr-only">
        <Trans>Palette de commandes</Trans>
      </h2>
      <div className="flex items-center gap-2 border-b border-border px-4">
        <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <input
          ref={champ}
          value={saisie}
          onChange={(e) => {
            setSaisie(e.target.value);
            setActif(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActif((i) => Math.min(trouvees.length - 1, i + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActif((i) => Math.max(0, i - 1));
            } else if (e.key === "Enter") {
              e.preventDefault();
              executer(trouvees[actif]);
            }
          }}
          role="combobox"
          aria-expanded="true"
          aria-controls="liste-palette"
          aria-activedescendant={trouvees[actif] ? `cmd-${trouvees[actif].id}` : undefined}
          aria-label={t`Rechercher une commande`}
          placeholder={t`Rechercher une commande…`}
          className="min-h-12 flex-1 bg-transparent text-sm text-foreground outline-none"
        />
        <kbd className="rounded-md border border-border bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">Échap</kbd>
      </div>
      <ul id="liste-palette" role="listbox" aria-label={t`Commandes`} className="max-h-[50vh] overflow-y-auto p-2">
        {trouvees.length ? (
          trouvees.map((c, i) => (
            <li
              key={c.id}
              id={`cmd-${c.id}`}
              role="option"
              aria-selected={i === actif}
              onMouseEnter={() => setActif(i)}
              onClick={() => executer(c)}
              className={`flex min-h-[40px] cursor-pointer items-center justify-between gap-3 rounded-lg px-3 text-sm ${i === actif ? "bg-primary-soft text-foreground" : "text-foreground"}`}
            >
              <span>{c.libelle}</span>
              <span className="text-xs text-muted-foreground">{c.groupe}</span>
            </li>
          ))
        ) : (
          <li className="px-3 py-6 text-center text-sm text-muted-foreground">
            <Trans>Aucune commande ne correspond.</Trans>
          </li>
        )}
      </ul>
    </dialog>
  );
}
