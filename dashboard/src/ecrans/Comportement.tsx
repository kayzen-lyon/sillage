// Clics : ce que les visiteurs font sur une page, d'après le module facultatif c.js.
// Carte des clics (cases de 5 % de large et 50 px de haut), liens internes suivis,
// clics répétés et sans effet, lecture des vidéos, copies, impressions et partages.
import { Trans, useLingui } from "@lingui/react/macro";
import { MousePointerClick } from "lucide-react";
import { useState } from "react";
import { useComportement, usePagesFriction, useTop, type Comportement as Donnees } from "../api";
import { Erreur, Squelette, Vide } from "../composants/Etats";
import { Cadre } from "../composants/Panneau";
import { useRecherche } from "../etat";
import { nombre, pourcent } from "../format";
import type { Recherche } from "../recherche";

const CASE_X = 5;
const CASE_Y = 50;
/** Hauteur affichée de la page : au-delà, les rares clics sont résumés sous la carte. */
const HAUTEUR_VUE = 4000;
/** Hauteur de la miniature de page, en pixels d'écran. */
const MINIATURE = 560;

function Installer() {
  return (
    <p className="max-w-prose text-sm text-muted-foreground">
      <Trans>
        Ces mesures viennent du module facultatif <code className="font-mono text-foreground">c.js</code>, à ajouter après la balise :{" "}
        <code className="font-mono text-foreground">{'<script defer src="…/c.js"></script>'}</code>. Il ne lit jamais ce qui est saisi et suit les mêmes règles de confidentialité que la balise.
      </Trans>
    </p>
  );
}

function Pages({ r, choisir, choisie }: { r: Recherche; choisir: (p: string) => void; choisie: string | undefined }) {
  const { t } = useLingui();
  const q = usePagesFriction(r);
  return (
    <Cadre titre={<Trans>Pages à surveiller</Trans>}>
      <p className="mb-3 max-w-prose text-xs text-muted-foreground">
        <Trans>Clics répétés : trois clics en moins d'une seconde au même endroit, souvent signe d'agacement. Clics sans effet : un élément qui a l'air cliquable et ne réagit pas.</Trans>
      </p>
      {q.isPending ? (
        <Squelette lignes={5} />
      ) : q.isError ? (
        <Erreur message={q.error.message} reessayer={() => q.refetch()} />
      ) : !q.data.pages.length ? (
        <Vide icone={MousePointerClick} titre={t`Aucun clic mesuré sur la période`}>
          <Installer />
        </Vide>
      ) : (
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={t`Pages à surveiller`}>
          <table className="w-full min-w-[480px] text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="py-2 font-semibold"><Trans>Page</Trans></th>
                <th scope="col" className="py-2 text-right font-semibold"><Trans>Clics</Trans></th>
                <th scope="col" className="py-2 text-right font-semibold"><Trans>Clics répétés</Trans></th>
                <th scope="col" className="py-2 text-right font-semibold"><Trans>Clics sans effet</Trans></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {q.data.pages.map((p) => (
                <tr key={p.valeur} className={p.valeur === choisie ? "bg-muted/60" : undefined}>
                  <td className="max-w-[260px] truncate py-1.5">
                    <button type="button" onClick={() => choisir(p.valeur)} className="lien font-mono" aria-current={p.valeur === choisie ? "true" : undefined}>
                      {p.valeur}
                    </button>
                  </td>
                  <td className="py-1.5 text-right tabular text-foreground">{nombre(p.clics)}</td>
                  <td className={`py-1.5 text-right tabular ${p.rage ? "font-semibold text-destructive" : "text-muted-foreground"}`}>{nombre(p.rage)}</td>
                  <td className={`py-1.5 text-right tabular ${p.mort ? "font-semibold text-foreground" : "text-muted-foreground"}`}>{nombre(p.mort)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Cadre>
  );
}

/** Position lisible d'une case : « à 38 % de la largeur, vers 1 275 px (écran 2) ». */
function usePosition() {
  const { t } = useLingui();
  return (x: number, y: number, ecran: "o" | "m") => {
    const largeur = pourcent((x + CASE_X / 2) / 100);
    const hauteur = nombre(y + CASE_Y / 2);
    const numero = Math.floor((y + CASE_Y / 2) / (ecran === "m" ? 700 : 850)) + 1;
    return numero === 1 ? t`à ${largeur} de la largeur, vers ${hauteur} px (premier écran)` : t`à ${largeur} de la largeur, vers ${hauteur} px (écran ${numero})`;
  };
}

function Carte({ d }: { d: Donnees }) {
  const { t } = useLingui();
  const position = usePosition();
  const visibles = d.clics.cases.filter((c) => c.y < HAUTEUR_VUE);
  const max = Math.max(1, ...visibles.map((c) => c.n));
  const bas = Math.min(HAUTEUR_VUE, Math.max(1000, ...visibles.map((c) => c.y + CASE_Y)));
  const lignes = Math.ceil(bas / CASE_Y);
  const grille = new Map(visibles.map((c) => [`${c.x},${c.y}`, c.n]));
  const coupes = d.clics.cases.filter((c) => c.y >= HAUTEUR_VUE).reduce((s, c) => s + c.n, 0);
  const ecran = d.clics.ecran;
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
      <figure className="min-w-0">
        <div className="flex justify-center gap-2">
          <div className="relative w-12 shrink-0 text-right text-[11px] tabular text-muted-foreground" style={{ height: MINIATURE }} aria-hidden="true">
            {Array.from({ length: Math.floor(bas / 500) + 1 }, (_, i) => (
              <span key={i} className="absolute right-0 -translate-y-1/2" style={{ top: `${((i * 500) / bas) * 100}%` }}>
                {nombre(i * 500)}
              </span>
            ))}
          </div>
          {/* Miniature de la page à l'échelle : hauteur fixe, largeur déduite des proportions. */}
          <div
            className="relative max-w-full overflow-hidden rounded-md border border-border bg-background shadow-e1"
            style={{ aspectRatio: `${ecran === "m" ? 375 : 1280} / ${bas}`, height: MINIATURE }}
            role="img"
            aria-label={t`Carte des clics : ${nombre(d.clics.total)} clics. Les zones les plus cliquées sont listées à côté.`}
          >
            <div className="grid h-full w-full" style={{ gridTemplateColumns: `repeat(${100 / CASE_X}, 1fr)`, gridTemplateRows: `repeat(${lignes}, 1fr)` }}>
              {Array.from({ length: lignes }, (_, ly) =>
                Array.from({ length: 100 / CASE_X }, (_, lx) => {
                  const n = grille.get(`${lx * CASE_X},${ly * CASE_Y}`) ?? 0;
                  // Racine carrée : les zones moyennes restent visibles à côté du point le plus chaud.
                  return <span key={`${lx}-${ly}`} className="bg-primary" style={{ opacity: n ? 0.15 + Math.sqrt(n / max) * 0.85 : 0 }} />;
                }),
              )}
            </div>
            {/* Repère du premier écran : ce que le visiteur voit sans faire défiler. */}
            <span className="pointer-events-none absolute inset-x-0 border-t border-dashed border-foreground/40" style={{ top: `${((ecran === "m" ? 700 : 850) / bas) * 100}%` }} aria-hidden="true" />
          </div>
        </div>
        <figcaption className="mt-2 text-xs text-muted-foreground">
          <Trans>Largeur de la fenêtre de gauche à droite, hauteur dans la page en pixels. Le pointillé marque la fin du premier écran.</Trans>
          {coupes > 0 && <> {t`${nombre(coupes)} clics plus bas que ${nombre(HAUTEUR_VUE)} px ne sont pas dessinés.`}</>}
        </figcaption>
      </figure>
      <div>
        <h3 className="mb-2 text-sm font-semibold text-foreground">
          <Trans>Zones les plus cliquées</Trans>
        </h3>
        <ol className="space-y-2 text-sm">
          {d.clics.cases.slice(0, 6).map((c) => (
            <li key={`${c.x},${c.y}`} className="flex justify-between gap-3 border-b border-border pb-1.5">
              <span className="text-foreground">{position(c.x, c.y, ecran)}</span>
              <span className="shrink-0 font-semibold tabular">{pourcent(c.n / (d.clics.total || 1))}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function Liste({ titre, aide, lignes, vide }: { titre: string; aide?: string; lignes: { valeur: string; n: number }[]; vide: string }) {
  return (
    <div>
      <h3 className="text-sm font-semibold text-foreground">{titre}</h3>
      {aide && <p className="text-xs text-muted-foreground">{aide}</p>}
      {lignes.length ? (
        <ul className="mt-2 space-y-0.5 text-sm">
          {lignes.map((l) => (
            <li key={l.valeur} className="flex min-h-[30px] items-center justify-between gap-3 border-b border-border">
              <span className="min-w-0 truncate text-foreground">{l.valeur || "-"}</span>
              <span className="shrink-0 font-semibold tabular">{nombre(l.n)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">{vide}</p>
      )}
    </div>
  );
}

function Videos({ d }: { d: Donnees }) {
  const { t } = useLingui();
  if (!d.videos.length) return null;
  return (
    <Cadre titre={<Trans>Vidéos de la page</Trans>}>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={t`Vidéos de la page`}>
        <table className="w-full min-w-[520px] text-sm">
          <thead className="text-left text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="py-2 font-semibold"><Trans>Vidéo</Trans></th>
              <th scope="col" className="py-2 text-right font-semibold"><Trans>Lancées</Trans></th>
              {["25", "50", "75", "100"].map((p) => (
                <th key={p} scope="col" className="py-2 text-right font-semibold">{t`Vues à ${p} %`}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {d.videos.map((v) => {
              const lancees = v.paliers["0"] ?? 0;
              return (
                <tr key={v.nom}>
                  <td className="max-w-[220px] truncate py-2 text-foreground">{v.nom}</td>
                  <td className="py-2 text-right tabular text-foreground">{nombre(lancees)}</td>
                  {["25", "50", "75", "100"].map((p) => (
                    <td key={p} className="py-2 text-right tabular text-muted-foreground">
                      {lancees ? pourcent(Math.min(1, (v.paliers[p] ?? 0) / lancees)) : "-"}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Cadre>
  );
}

function Page({ r, page }: { r: Recherche; page: string }) {
  const { t } = useLingui();
  const [ecran, setEcran] = useState<"o" | "m">("o");
  const q = useComportement(r, page, ecran);
  const d = q.data;
  return (
    <>
      <Cadre
        titre={t`Carte des clics de ${page}`}
        actions={
          <div className="flex gap-1" role="group" aria-label={t`Type d'écran`}>
            {(["o", "m"] as const).map((e) => (
              <button key={e} type="button" aria-pressed={ecran === e} onClick={() => setEcran(e)} className={`rounded-full px-3 py-1.5 text-sm ${ecran === e ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
                {e === "o" ? t`Ordinateur` : t`Mobile`}
              </button>
            ))}
          </div>
        }
      >
        {q.isPending ? (
          <Squelette lignes={8} />
        ) : q.isError ? (
          <Erreur message={q.error.message} reessayer={() => q.refetch()} />
        ) : !d || !d.clics.total ? (
          <Vide icone={MousePointerClick} titre={t`Aucun clic sur cet écran pour cette page`}>
            {d && d.clics.autreEcran > 0 ? <p className="text-sm text-muted-foreground">{t`${nombre(d.clics.autreEcran)} clics ont été faits sur l'autre type d'écran.`}</p> : <Installer />}
          </Vide>
        ) : (
          <Carte d={d} />
        )}
      </Cadre>
      {d && (
        <Cadre titre={<Trans>Ce que les visiteurs font sur la page</Trans>}>
          <p className="mb-4 text-sm text-muted-foreground">
            {t`Sur ${nombre(d.vues)} vues : ${nombre(d.copies)} copies de texte, ${nombre(d.impressions)} impressions et ${nombre(d.partages)} partages.`}
          </p>
          <div className="grid gap-6 md:grid-cols-3">
            <Liste titre={t`Liens suivis`} aide={t`Pages du site ouvertes depuis celle-ci.`} lignes={d.liens} vide={t`Aucun lien interne suivi.`} />
            <Liste titre={t`Clics répétés`} aide={t`Élément cliqué trois fois de suite.`} lignes={d.rage} vide={t`Aucun clic répété : bonne nouvelle.`} />
            <Liste titre={t`Clics sans effet`} aide={t`Élément d'apparence cliquable qui ne réagit pas.`} lignes={d.mort} vide={t`Aucun clic sans effet.`} />
          </div>
        </Cadre>
      )}
      {d && <Videos d={d} />}
    </>
  );
}

export default function Comportement() {
  const { t } = useLingui();
  const r = useRecherche();
  const top = useTop({ ...r, filtres: undefined }, "page", 30);
  const [page, setPage] = useState<string>();
  const choisie = page ?? top.data?.lignes[0]?.valeur;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">
          <Trans>Clics et comportement</Trans>
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          <Trans>Où les visiteurs cliquent, ce qui les agace et ce qu'ils regardent. Aucune session n'est enregistrée ni rejouée : seuls des comptages sont gardés.</Trans>
        </p>
      </div>
      <Pages r={r} choisir={setPage} choisie={choisie} />
      <label className="block text-sm">
        <span className="mb-1 block font-semibold text-foreground">{t`Page étudiée`}</span>
        <select value={choisie ?? ""} onChange={(e) => setPage(e.target.value)} className="min-h-11 w-full max-w-md rounded-lg border border-muted-foreground bg-background px-3 font-mono text-sm">
          {(top.data?.lignes ?? []).map((l) => (
            <option key={l.valeur} value={l.valeur}>
              {l.valeur}
            </option>
          ))}
          {choisie && !(top.data?.lignes ?? []).some((l) => l.valeur === choisie) && <option value={choisie}>{choisie}</option>}
        </select>
      </label>
      {choisie && <Page r={r} page={choisie} />}
    </div>
  );
}
