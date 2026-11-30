// Résumé en phrases du mode simplifié : ce qu'un client retient sans lire un tableau.
import { Trans, useLingui } from "@lingui/react/macro";
import { useStats, useTop } from "../api";
import { useRecherche } from "../etat";
import { bornes } from "../recherche";
import { duree, ecart, jourLong, nombre, pourcent } from "../format";
import { changerModeSimple } from "../simple";

export default function ResumeSimple() {
  const { t } = useLingui();
  const r = useRecherche();
  const avecComparaison = { ...r, comparer: true };
  const stats = useStats(avecComparaison);
  const source = useTop(r, "provenance", 3);
  const page = useTop(r, "page", 1);
  if (!stats.data) return <div className="h-32 animate-pulse2 rounded-xl bg-muted" aria-hidden="true" />;
  const { totaux, precedent } = stats.data;
  const { de, a } = bornes(r);
  const e = ecart(totaux.visiteurs, precedent?.visiteurs);
  const premiereSource = (source.data?.lignes ?? []).find((l) => l.valeur);
  const premierePage = page.data?.lignes[0]?.valeur;
  const evolution =
    e === null || Math.abs(e) < 0.05
      ? t`C'est à peu près autant que sur la période précédente.`
      : e > 0
        ? t`C'est ${pourcent(e)} de plus que sur la période précédente.`
        : t`C'est ${pourcent(-e)} de moins que sur la période précédente.`;
  return (
    <section className="rounded-xl border border-border bg-card p-6 shadow-e1" aria-labelledby="titre-resume-simple">
      <h2 id="titre-resume-simple" className="font-heading text-lg font-bold text-foreground">
        <Trans>En bref</Trans>
      </h2>
      <div className="mt-3 max-w-prose space-y-3 text-base leading-relaxed text-foreground">
        <p>
          {t`Du ${jourLong(de)} au ${jourLong(a)},`} <strong className="font-semibold">{t`${nombre(totaux.visiteurs)} personnes`}</strong> {t`ont visité le site.`} {evolution}
        </p>
        <p>{t`Elles ont regardé ${nombre(totaux.pv)} pages et sont restées en moyenne ${duree(totaux.duree)} sur chacune.`}</p>
        {premiereSource && <p>{t`Elles arrivent surtout depuis ${premiereSource.valeur}.`}</p>}
        {premierePage && <p>{t`La page la plus consultée est ${premierePage}.`}</p>}
      </div>
      <button type="button" className="lien mt-4 text-sm" onClick={() => changerModeSimple(false)}>
        <Trans>Afficher tous les détails</Trans>
      </button>
    </section>
  );
}
