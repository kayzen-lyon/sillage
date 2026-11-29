// Panneau de classement : onglets, lignes avec barre proportionnelle, clic = filtre,
// « Tout afficher » dans une fenêtre avec recherche.
import { Trans, useLingui } from "@lingui/react/macro";
import { Search, X, type LucideIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Dialog, Heading, Modal, ModalOverlay, Tab, TabList, TabPanel, Tabs } from "react-aria-components";
import type { DimensionTop, LigneTop } from "../../../shared/stats";
import { useTop } from "../api";
import { compact, nombre } from "../format";
import type { Recherche } from "../recherche";
import { Erreur, Squelette, Vide } from "./Etats";

export interface Onglet {
  id: string;
  libelle: string;
  dim: DimensionTop;
  /** Libellé d'une valeur brute (pays, provenance vide…). */
  afficher?: (valeur: string) => ReactNode;
  /** Valeur de filtre au clic ; null = non filtrable. */
  filtre?: (valeur: string) => { dim: string; valeur: string } | null;
  vide: { icone: LucideIcon; titre: string; texte?: string };
  colonne?: string;
}

export function Cadre({ titre, actions, children, className = "" }: { titre: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`flex min-w-0 flex-col rounded-xl border border-border bg-card shadow-e1 ${className}`}>
      <div className="flex min-h-[52px] items-center justify-between gap-3 border-b border-border px-4">
        <h2 className="text-[15px] font-semibold text-foreground">{titre}</h2>
        {actions}
      </div>
      <div className="flex-1 p-4">{children}</div>
    </section>
  );
}

function Lignes({ lignes, onglet, filtrer, max }: { lignes: LigneTop[]; onglet: Onglet; filtrer: (dim: string, valeur: string) => void; max: number }) {
  const { t } = useLingui();
  return (
    <ul className="space-y-1" aria-label={onglet.libelle}>
      {lignes.map((l) => {
        const cible = onglet.filtre ? onglet.filtre(l.valeur) : null;
        const contenu = (
          <>
            <span className="absolute inset-y-0 left-0 rounded-md bg-primary/10 dark:bg-primary/15" style={{ width: `${Math.max(2, (l.visiteurs / max) * 100)}%` }} aria-hidden="true" />
            <span className="relative min-w-0 flex-1 truncate text-left">{onglet.afficher ? onglet.afficher(l.valeur) : l.valeur}</span>
            <span className="relative shrink-0 font-semibold text-foreground tabular">{compact(l.visiteurs)}</span>
          </>
        );
        return (
          <li key={l.valeur}>
            {cible ? (
              <button
                type="button"
                onClick={() => filtrer(cible.dim, cible.valeur)}
                className="relative flex min-h-[34px] w-full items-center gap-3 rounded-md px-2.5 text-sm text-foreground transition-colors hover:bg-muted"
                title={t`Filtrer sur cette valeur`}
              >
                {contenu}
              </button>
            ) : (
              <div className="relative flex min-h-[34px] items-center gap-3 rounded-md px-2.5 text-sm text-foreground">{contenu}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function ContenuOnglet({ r, onglet, filtrer, toutVoir }: { r: Recherche; onglet: Onglet; filtrer: (dim: string, valeur: string) => void; toutVoir: () => void }) {
  const q = useTop(r, onglet.dim, 9);
  if (q.isPending) return <Squelette lignes={7} />;
  if (q.isError) return <Erreur message={q.error.message} reessayer={() => q.refetch()} />;
  const lignes = q.data.lignes;
  if (!lignes.length)
    return (
      <Vide icone={onglet.vide.icone} titre={onglet.vide.titre}>
        {onglet.vide.texte}
      </Vide>
    );
  return (
    <div className={q.isPlaceholderData ? "opacity-60 transition-opacity" : "transition-opacity"}>
      <div className="mb-1.5 flex justify-between px-2.5 text-xs font-semibold text-muted-foreground">
        <span>{onglet.colonne ?? onglet.libelle}</span>
        <span>
          <Trans>Visiteurs</Trans>
        </span>
      </div>
      <Lignes lignes={lignes} onglet={onglet} filtrer={filtrer} max={lignes[0].visiteurs} />
      {lignes.length >= 9 && (
        <button type="button" onClick={toutVoir} className="mt-3 min-h-[32px] px-2.5 text-sm font-semibold text-primary hover:underline">
          <Trans>Tout afficher</Trans>
        </button>
      )}
    </div>
  );
}

function FenetreTout({ r, onglet, ouvert, fermer, filtrer }: { r: Recherche; onglet: Onglet; ouvert: boolean; fermer: () => void; filtrer: (dim: string, valeur: string) => void }) {
  const { t } = useLingui();
  const q = useTop(r, onglet.dim, 500);
  const [texte, setTexte] = useState("");
  const lignes = (q.data?.lignes ?? []).filter((l) => !texte || l.valeur.toLowerCase().includes(texte.toLowerCase()));
  return (
    <ModalOverlay isOpen={ouvert} onOpenChange={(o) => !o && fermer()} isDismissable className="fixed inset-0 z-overlay flex items-start justify-center bg-navy-deep/40 p-4 pt-[8vh] backdrop-blur-[2px]">
      <Modal className="w-full max-w-2xl">
        <Dialog className="flex max-h-[80vh] flex-col rounded-xl border border-border bg-card shadow-e3 outline-none">
          <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
            <Heading slot="title" className="text-base font-semibold text-foreground">
              {onglet.libelle}
            </Heading>
            <button type="button" onClick={fermer} className="bouton-icone" aria-label={t`Fermer`}>
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
          <div className="border-b border-border px-5 py-3">
            <label className="relative block">
              <span className="sr-only">
                <Trans>Rechercher dans la liste</Trans>
              </span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <input
                value={texte}
                onChange={(e) => setTexte(e.target.value)}
                placeholder={t`Rechercher`}
                className="h-10 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground"
              />
            </label>
          </div>
          <div className="overflow-auto px-3 py-3">
            {q.isPending ? (
              <Squelette lignes={10} className="px-2" />
            ) : q.isError ? (
              <Erreur message={q.error.message} reessayer={() => q.refetch()} />
            ) : (
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-2 py-2 font-semibold">
                      {onglet.colonne ?? onglet.libelle}
                    </th>
                    <th scope="col" className="px-2 py-2 text-right font-semibold">
                      <Trans>Visiteurs</Trans>
                    </th>
                    <th scope="col" className="px-2 py-2 text-right font-semibold">
                      <Trans>Pages vues</Trans>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {lignes.map((l) => {
                    const cible = onglet.filtre ? onglet.filtre(l.valeur) : null;
                    return (
                      <tr key={l.valeur}>
                        <td className="max-w-0 px-2 py-2">
                          {cible ? (
                            <button
                              type="button"
                              className="block max-w-full truncate text-left text-foreground hover:text-primary hover:underline"
                              onClick={() => {
                                filtrer(cible.dim, cible.valeur);
                                fermer();
                              }}
                            >
                              {onglet.afficher ? onglet.afficher(l.valeur) : l.valeur}
                            </button>
                          ) : (
                            <span className="block truncate">{onglet.afficher ? onglet.afficher(l.valeur) : l.valeur}</span>
                          )}
                        </td>
                        <td className="px-2 py-2 text-right font-semibold tabular">{nombre(l.visiteurs)}</td>
                        <td className="px-2 py-2 text-right text-muted-foreground tabular">{nombre(l.pv)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

export default function Panneau({ titre, onglets, r, filtrer, extra }: { titre: ReactNode; onglets: Onglet[]; r: Recherche; filtrer: (dim: string, valeur: string) => void; extra?: (id: string) => ReactNode }) {
  const [choisi, setChoisi] = useState(onglets[0].id);
  const [tout, setTout] = useState(false);
  const onglet = onglets.find((o) => o.id === choisi) ?? onglets[0];
  return (
    <section className="flex min-w-0 flex-col rounded-xl border border-border bg-card shadow-e1">
      <Tabs selectedKey={choisi} onSelectionChange={(k) => setChoisi(String(k))} className="flex flex-1 flex-col">
        <div className="flex min-h-[52px] flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-border px-4 py-1">
          <h2 className="text-[15px] font-semibold text-foreground">{titre}</h2>
          {onglets.length > 1 && (
            <TabList aria-label={typeof titre === "string" ? titre : undefined} className="-mr-1 flex gap-0.5">
              {onglets.map((o) => (
                <Tab
                  key={o.id}
                  id={o.id}
                  className="flex min-h-[36px] cursor-pointer items-center rounded-md px-2.5 text-[13px] font-semibold text-muted-foreground outline-none transition-colors hover:text-foreground data-[focus-visible]:ring-2 data-[focus-visible]:ring-ring data-[selected]:bg-muted data-[selected]:text-foreground"
                >
                  {o.libelle}
                </Tab>
              ))}
            </TabList>
          )}
        </div>
        {onglets.map((o) => (
          <TabPanel key={o.id} id={o.id} className="flex-1 p-4 outline-none">
            {extra?.(o.id) ?? <ContenuOnglet r={r} onglet={o} filtrer={filtrer} toutVoir={() => setTout(true)} />}
          </TabPanel>
        ))}
      </Tabs>
      {tout && <FenetreTout r={r} onglet={onglet} ouvert={tout} fermer={() => setTout(false)} filtrer={filtrer} />}
    </section>
  );
}
