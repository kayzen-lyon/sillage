// Outils de lecture : raccourcis clavier, écran de salle (plein écran, chiffres rafraîchis
// chaque minute) et impression propre de la vue. Les raccourcis ne jouent jamais pendant
// la saisie dans un champ.
import { Trans, useLingui } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";
import { BookOpen, Keyboard, Maximize2, Printer } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useMaj } from "../etat";
import type { CodePeriode } from "../recherche";
import { changerModeSimple, useModeSimple } from "../simple";

const PERIODES: Record<string, CodePeriode> = { j: "jour", h: "hier", s: "7j", m: "30j", t: "90j", a: "12m" };

export default function Outils() {
  const { t } = useLingui();
  const maj = useMaj();
  const client = useQueryClient();
  const aide = useRef<HTMLDialogElement>(null);
  const [salle, setSalle] = useState(false);
  const simple = useModeSimple();

  // Écran de salle : plein écran, rafraîchissement chaque minute ; sortie par Échap.
  useEffect(() => {
    const suivre = () => setSalle(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", suivre);
    return () => document.removeEventListener("fullscreenchange", suivre);
  }, []);
  useEffect(() => {
    if (!salle) return;
    const id = setInterval(() => client.invalidateQueries(), 60_000);
    return () => clearInterval(id);
  }, [salle, client]);
  const pleinEcran = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch?.(() => undefined);

  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      const cible = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || cible.closest("input, textarea, select, [contenteditable='true'], [role='dialog'] [role='listbox']")) return;
      const k = e.key.toLowerCase();
      if (PERIODES[k]) {
        e.preventDefault();
        maj((r) => ({ ...r, periode: PERIODES[k], de: undefined, a: undefined }));
      } else if (k === "c") {
        e.preventDefault();
        maj((r) => ({ ...r, comparer: r.comparer ? undefined : true }));
      } else if (k === "f") {
        e.preventDefault();
        pleinEcran();
      } else if (e.key === "?") {
        e.preventDefault();
        aide.current?.showModal();
      }
    };
    document.addEventListener("keydown", touche);
    return () => document.removeEventListener("keydown", touche);
  }, [maj]);

  const raccourcis: [string, string][] = [
    ["J", t`Aujourd'hui`],
    ["H", t`Hier`],
    ["S", t`7 derniers jours`],
    ["M", t`30 derniers jours`],
    ["T", t`90 derniers jours`],
    ["A", t`12 derniers mois`],
    ["C", t`Activer ou couper la comparaison`],
    ["F", t`Écran de salle (plein écran)`],
    ["Ctrl K", t`Palette de commandes`],
    ["?", t`Afficher cette aide`],
  ];

  const bouton = "flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";
  return (
    <div className="flex items-center gap-1 print:hidden">
      <button type="button" className={`${bouton} ${simple ? "bg-primary-soft text-foreground" : ""}`} onClick={() => changerModeSimple(!simple)} aria-label={t`Mode simplifié`} aria-pressed={simple}>
        <BookOpen className="h-4 w-4" aria-hidden="true" />
      </button>
      <button type="button" className={bouton} onClick={() => window.print()} aria-label={t`Imprimer cette vue`}>
        <Printer className="h-4 w-4" aria-hidden="true" />
      </button>
      <button type="button" className={bouton} onClick={pleinEcran} aria-label={t`Écran de salle (plein écran)`} aria-pressed={salle}>
        <Maximize2 className="h-4 w-4" aria-hidden="true" />
      </button>
      <button type="button" className={bouton} onClick={() => aide.current?.showModal()} aria-label={t`Raccourcis clavier`}>
        <Keyboard className="h-4 w-4" aria-hidden="true" />
      </button>
      <dialog ref={aide} aria-labelledby="titre-raccourcis" className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-border bg-card p-6 text-foreground shadow-e3 backdrop:bg-black/60" onClick={(e) => e.target === aide.current && aide.current.close()}>
        <h2 id="titre-raccourcis" className="font-heading text-lg font-bold">
          <Trans>Raccourcis clavier</Trans>
        </h2>
        <dl className="mt-4 space-y-2 text-sm">
          {raccourcis.map(([k, libelle]) => (
            <div key={k} className="flex items-center justify-between gap-4">
              <dt>{libelle}</dt>
              <dd>
                <kbd className="rounded-md border border-border bg-muted px-2 py-0.5 font-mono text-xs">{k}</kbd>
              </dd>
            </div>
          ))}
        </dl>
        <button type="button" className="bouton-bord mt-5 w-full" onClick={() => aide.current?.close()}>
          <Trans>Fermer</Trans>
        </button>
      </dialog>
    </div>
  );
}
