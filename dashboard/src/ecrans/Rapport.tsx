// Rapport mensuel, en marque blanche : chiffres du mois et évolution sur le mois
// précédent, courbe, pages, provenances et pays principaux, objectifs, jours inhabituels.
// Pensé pour l'impression (ou l'enregistrement en PDF) et l'envoi à un client. En bas :
// flux RSS des faits marquants et compteur public à intégrer ailleurs.
import { Trans, useLingui } from "@lingui/react/macro";
import { Check, Copy, Printer, Rss } from "lucide-react";
import { useState } from "react";
import { useLienFlux, useMarque, useObjectifs, useSession, useStats, useTendances, useTop } from "../api";
import { chemin } from "../base";
import Courbe from "../composants/Courbe";
import { Erreur, Squelette } from "../composants/Etats";
import { Cadre } from "../composants/Panneau";
import PartagesAdmin from "../composants/PartagesAdmin";
import { useRecherche } from "../etat";
import { compact, duree, ecart, jourLong, nombre, nomPays, pourcent } from "../format";
import { aujourdhui, decaler, type Recherche } from "../recherche";

/** Mois clos le plus récent, au format AAAA-MM. */
const moisPrecedent = () => decaler(`${aujourdhui().slice(0, 7)}-01`, -1).slice(0, 7);
const finDuMois = (mois: string) => decaler(`${decaler(`${mois}-28`, 4).slice(0, 7)}-01`, -1);

function Evolution({ actuel, avant, inverse = false }: { actuel: number | null; avant: number | null | undefined; inverse?: boolean }) {
  const { t } = useLingui();
  const e = ecart(actuel, avant);
  if (e === null) return null;
  const bon = inverse ? e < 0 : e >= 0;
  const couleur = Math.abs(e) < 0.05 ? "text-muted-foreground" : bon ? "text-success" : Math.abs(e) < 0.2 ? "text-attention" : "text-destructive";
  return <span className={`text-sm font-semibold tabular ${couleur}`}>{t`${e >= 0 ? "+" : "-"}${pourcent(Math.abs(e))} sur le mois précédent`}</span>;
}

function Classement({ titre, r, dim, afficher }: { titre: string; r: Recherche; dim: "page" | "provenance" | "pays"; afficher?: (v: string) => string }) {
  const { t } = useLingui();
  const q = useTop(r, dim, 5);
  const total = (q.data?.lignes ?? []).reduce((s, l) => s + l.visiteurs, 0) || 1;
  return (
    <div className="break-inside-avoid">
      <h3 className="mb-2 text-sm font-semibold text-foreground">{titre}</h3>
      {q.isPending ? (
        <Squelette lignes={5} />
      ) : (
        <ol className="space-y-1 text-sm">
          {(q.data?.lignes ?? []).map((l) => (
            <li key={l.valeur} className="flex justify-between gap-3 border-b border-border pb-1">
              <span className="min-w-0 truncate text-foreground">{afficher ? afficher(l.valeur) : l.valeur || t`Accès direct`}</span>
              <span className="shrink-0 tabular text-muted-foreground">
                {nombre(l.visiteurs)} <span className="text-xs">({pourcent(l.visiteurs / total)})</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function Copier({ texte, libelle }: { texte: string; libelle: string }) {
  const { t } = useLingui();
  const [fait, setFait] = useState(false);
  return (
    <button
      type="button"
      className="bouton-bord shrink-0"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(texte);
          setFait(true);
          setTimeout(() => setFait(false), 2000);
        } catch {
          /* presse-papiers refusé : le texte reste sélectionnable à côté */
        }
      }}
      aria-label={libelle}
    >
      {fait ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
      {fait ? t`Copié` : t`Copier`}
    </button>
  );
}

function Diffusion({ site }: { site: string | undefined }) {
  const { t } = useLingui();
  const session = useSession();
  const flux = useLienFlux(site);
  const compteur = site && session.data?.compteurs?.includes(site) ? `${location.origin}${chemin(`/api/compteur?site=${encodeURIComponent(site)}`)}` : null;
  return (
    <Cadre titre={<Trans>Diffuser les chiffres</Trans>} className="print:hidden">
      {!site ? (
        <p className="text-sm text-muted-foreground">
          <Trans>Choisissez un site en haut de page pour obtenir son flux et son compteur.</Trans>
        </p>
      ) : (
        <div className="space-y-5">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Rss className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              <Trans>Flux RSS des faits marquants</Trans>
            </h3>
            <p className="mt-1 max-w-prose text-sm text-muted-foreground">
              <Trans>Jours inhabituels et bilan de chaque semaine, à suivre dans un lecteur de flux, sans connexion. L'adresse contient une clé : ne la publiez pas.</Trans>
            </p>
            {flux.data && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <code className="min-w-0 max-w-full flex-1 truncate rounded-md bg-muted px-3 py-2 font-mono text-xs text-foreground">{flux.data.url}</code>
                <Copier texte={flux.data.url} libelle={t`Copier l'adresse du flux`} />
              </div>
            )}
            {flux.isError && <Erreur message={flux.error.message} />}
          </div>
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              <Trans>Compteur public</Trans>
            </h3>
            {compteur ? (
              <>
                <p className="mt-1 text-sm text-muted-foreground">
                  <Trans>Une image à poser sur n'importe quelle page : elle affiche les visiteurs des 30 derniers jours, mise à jour toutes les heures.</Trans>
                </p>
                <img src={compteur} alt={t`Visiteurs des 30 derniers jours`} className="mt-2 h-5" />
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <code className="min-w-0 max-w-full flex-1 truncate rounded-md bg-muted px-3 py-2 font-mono text-xs text-foreground">{`<img src="${compteur}" alt="Visiteurs des 30 derniers jours">`}</code>
                  <Copier texte={`<img src="${compteur}" alt="Visiteurs des 30 derniers jours">`} libelle={t`Copier le code du compteur`} />
                </div>
              </>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">
                <Trans>Désactivé pour ce site. Ajoutez-le au réglage COMPTEUR_SITES de l'installation pour rendre public le nombre de visiteurs des 30 derniers jours.</Trans>
              </p>
            )}
          </div>
        </div>
      )}
    </Cadre>
  );
}

export default function Rapport() {
  const { t, i18n } = useLingui();
  const base = useRecherche();
  const marque = useMarque();
  const session = useSession();
  const siteUnique = base.site ?? (session.data?.sites.length === 1 ? session.data.sites[0] : undefined);
  const [mois, setMois] = useState(moisPrecedent);
  const de = `${mois}-01`;
  const a = finDuMois(mois);
  const r: Recherche = { site: base.site, periode: "perso", de, a, comparer: true };
  const stats = useStats(r);
  const objectifs = useObjectifs(r);
  const tendances = useTendances(r);
  const nomMois = new Intl.DateTimeFormat(i18n.locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${de}T00:00:00Z`));
  const sujet = base.site ? (base.site === session.data?.demo ? t`Site d'exemple` : base.site) : session.data?.fictif ? t`Site d'exemple` : (marque.data?.nom ?? t`tous les sites`);
  const d = stats.data;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 print:hidden">
        <label className="text-sm">
          <span className="mb-1 block font-semibold text-foreground">{t`Mois du rapport`}</span>
          <input type="month" value={mois} max={aujourdhui().slice(0, 7)} onChange={(e) => e.target.value && setMois(e.target.value)} className="min-h-11 rounded-lg border border-muted-foreground bg-background px-3 text-sm text-foreground" />
        </label>
        <button type="button" className="bouton-plein" onClick={() => window.print()}>
          <Printer className="h-4 w-4" aria-hidden="true" />
          <Trans>Imprimer ou enregistrer en PDF</Trans>
        </button>
      </div>

      <article className="space-y-6 rounded-xl border border-border bg-card p-6 shadow-e1 print:border-0 print:p-0 print:shadow-none">
        <header className="border-b border-border pb-4">
          <p className="text-sm text-muted-foreground">{marque.data?.nom ?? t`Statistiques de fréquentation`}</p>
          <h1 className="mt-1 text-2xl font-bold first-letter:uppercase text-foreground">{t`Rapport de ${nomMois}`}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t`${sujet}, du ${jourLong(de)} au ${jourLong(a)}. Mesure sans cookie, chiffres arrêtés en temps universel.`}</p>
        </header>

        {stats.isPending ? (
          <Squelette lignes={4} />
        ) : stats.isError ? (
          <Erreur message={stats.error.message} reessayer={() => stats.refetch()} />
        ) : (
          d && (
            <>
              <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
                {[
                  { l: t`Visiteurs`, v: compact(d.totaux.visiteurs), a: d.totaux.visiteurs, p: d.precedent?.visiteurs },
                  { l: t`Pages vues`, v: compact(d.totaux.pv), a: d.totaux.pv, p: d.precedent?.pv },
                  { l: t`Lecture moyenne`, v: duree(d.totaux.duree), a: d.totaux.duree, p: d.precedent?.duree },
                  { l: t`Visites d'une page`, v: pourcent(d.totaux.rebond), a: d.totaux.rebond, p: d.precedent?.rebond, inverse: true },
                ].map((c) => (
                  <div key={c.l}>
                    <dt className="text-xs font-semibold text-muted-foreground">{c.l}</dt>
                    <dd className="mt-0.5 font-heading text-2xl font-bold text-foreground tabular">{c.v}</dd>
                    <dd>
                      <Evolution actuel={c.a} avant={c.p} inverse={c.inverse} />
                    </dd>
                  </div>
                ))}
              </dl>
              <div className="break-inside-avoid">
                <Courbe serie={d.serie} precedente={null} mesure="visiteurs" pas="jour" annotations={[]} />
              </div>
            </>
          )
        )}

        <div className="grid gap-6 md:grid-cols-3">
          <Classement titre={t`Pages les plus vues`} r={r} dim="page" />
          <Classement titre={t`Provenances`} r={r} dim="provenance" />
          <Classement titre={t`Pays`} r={r} dim="pays" afficher={(v) => (v ? nomPays(v) : t`Inconnu`)} />
        </div>

        {objectifs.data && objectifs.data.objectifs.length > 0 && (
          <section className="break-inside-avoid">
            <h2 className="mb-2 text-base font-semibold text-foreground">
              <Trans>Objectifs</Trans>
            </h2>
            <ul className="space-y-1 text-sm">
              {objectifs.data.objectifs.map((o) => (
                <li key={o.id} className="flex flex-wrap justify-between gap-3 border-b border-border pb-1">
                  <span className="text-foreground">{o.nom}</span>
                  <span className="tabular text-muted-foreground">
                    {t`${nombre(o.conversions)} conversions, soit ${pourcent(o.visiteurs ? o.conversions / o.visiteurs : 0)} des visiteurs`}
                    {o.cible_mois ? ` · ${t`cible ${nombre(o.cible_mois)}`}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {tendances.data && tendances.data.anomalies.length > 0 && (
          <section className="break-inside-avoid">
            <h2 className="mb-2 text-base font-semibold text-foreground">
              <Trans>Jours à retenir</Trans>
            </h2>
            <ul className="space-y-1 text-sm text-foreground">
              {tendances.data.anomalies.map((x) => (
                <li key={x.jour}>
                  {x.sens === "pic"
                    ? t`${jourLong(x.jour)} : pic, ${nombre(x.visiteurs)} visiteurs au lieu d'environ ${nombre(x.attendu)}`
                    : t`${jourLong(x.jour)} : creux, ${nombre(x.visiteurs)} visiteurs au lieu d'environ ${nombre(x.attendu)}`}
                </li>
              ))}
            </ul>
          </section>
        )}
        <footer className="border-t border-border pt-3 text-xs text-muted-foreground">
          <Trans>Rapport établi à partir de mesures d'audience sans cookie : aucune donnée ne permet d'identifier un visiteur.</Trans>
        </footer>
      </article>

      <Diffusion site={siteUnique} />
      {session.data?.acces === "*" && <PartagesAdmin sites={session.data.sites} />}
    </div>
  );
}
