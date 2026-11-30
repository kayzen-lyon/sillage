// Tendances, sous les chiffres clés : aujourd'hui contre le même jour de la semaine
// dernière à la même heure, jours inhabituels de la période (avec explication à la
// demande), et prévision des 30 prochains jours. Tout est calculé par le Worker.
import { Trans, useLingui } from "@lingui/react/macro";
import { Sparkles, TrendingDown, TrendingUp } from "lucide-react";
import { useState } from "react";
import { expliquerJour, useTendances, type ExplicationJour, type Tendances as Donnees } from "../api";
import { useRecherche } from "../etat";
import { ecart, jourCourt, jourLong, nombre, pourcent } from "../format";
import { Erreur } from "./Etats";

function Aujourdhui({ d }: { d: Donnees["aujourdhui"] }) {
  const { t, i18n } = useLingui();
  const e = ecart(d.actuel.visiteurs, d.avant.visiteurs);
  const jourSemaine = new Intl.DateTimeFormat(i18n.locale, { weekday: "long", timeZone: "UTC" }).format(new Date(`${d.semaineDerniere}T00:00:00Z`));
  const couleur = e === null || Math.abs(e) < 0.05 ? "text-muted-foreground" : e > 0 ? "text-success" : Math.abs(e) < 0.2 ? "text-attention" : "text-destructive";
  return (
    <div>
      <h3 className="text-sm font-semibold text-foreground">
        <Trans>Aujourd'hui</Trans>
      </h3>
      <p className="mt-1 text-sm text-muted-foreground">
        {t`À ${d.heure} (UTC) :`} <strong className="font-heading text-xl font-bold text-foreground tabular">{nombre(d.actuel.visiteurs)}</strong> {t`visiteurs`}
        <br />
        {t`contre ${nombre(d.avant.visiteurs)} ${jourSemaine} dernier à la même heure`}
        {e !== null && <span className={`ml-1 font-semibold tabular ${couleur}`}>({e >= 0 ? "+" : "-"}{pourcent(Math.abs(e))})</span>}
      </p>
    </div>
  );
}

function Anomalies({ liste }: { liste: Donnees["anomalies"] }) {
  const { t, i18n } = useLingui();
  const r = useRecherche();
  const [ouvert, setOuvert] = useState<string>();
  const [explications, setExplications] = useState<Record<string, ExplicationJour | string>>({});
  const expliquer = async (jour: string) => {
    setOuvert(jour);
    if (explications[jour]) return;
    try {
      const rep = await expliquerJour(r, jour, i18n.locale);
      setExplications((x) => ({ ...x, [jour]: rep }));
    } catch (err) {
      setExplications((x) => ({ ...x, [jour]: err instanceof Error ? err.message : t`Explication impossible.` }));
    }
  };
  return (
    <div>
      <h3 className="text-sm font-semibold text-foreground">
        <Trans>Jours inhabituels</Trans>
      </h3>
      {!liste.length ? (
        <p className="mt-1 text-sm text-muted-foreground">
          <Trans>Aucun jour nettement hors de l'habitude sur la période.</Trans>
        </p>
      ) : (
        <ul className="mt-1 space-y-2 text-sm">
          {liste.map((a) => {
            const Icone = a.sens === "pic" ? TrendingUp : TrendingDown;
            const x = explications[a.jour];
            return (
              <li key={a.jour}>
                <div className="flex items-start gap-2">
                  <Icone className={`mt-0.5 h-4 w-4 shrink-0 ${a.sens === "pic" ? "text-success" : "text-attention"}`} aria-hidden="true" />
                  <span className="text-foreground">
                    {a.sens === "pic"
                      ? t`${jourLong(a.jour)} : pic, ${nombre(a.visiteurs)} visiteurs au lieu d'environ ${nombre(a.attendu)}`
                      : t`${jourLong(a.jour)} : creux, ${nombre(a.visiteurs)} visiteurs au lieu d'environ ${nombre(a.attendu)}`}
                    {" "}
                    <button type="button" className="lien text-xs" onClick={() => expliquer(a.jour)} aria-expanded={ouvert === a.jour}>
                      <Trans>Expliquer</Trans>
                    </button>
                  </span>
                </div>
                {ouvert === a.jour && (
                  <p className="mt-1 rounded-md bg-muted/60 px-3 py-2 text-sm text-foreground" aria-live="polite">
                    {!x ? t`Analyse en cours…` : typeof x === "string" ? x : x.texte}
                    {x && typeof x !== "string" && x.source === "ia" && (
                      <span className="ml-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <Sparkles className="h-3 w-3" aria-hidden="true" />
                        <Trans>rédigé par l'IA, chiffres vérifiés</Trans>
                      </span>
                    )}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Prevision({ jours }: { jours: Donnees["prevision"] }) {
  const { t } = useLingui();
  const total = jours.reduce((s, j) => s + j.visiteurs, 0);
  const bas = jours.reduce((s, j) => s + j.bas, 0);
  const haut = jours.reduce((s, j) => s + j.haut, 0);
  if (!jours.length || !total) {
    return (
      <div>
        <h3 className="text-sm font-semibold text-foreground">
          <Trans>Prévision à 30 jours</Trans>
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          <Trans>Il faut quelques semaines d'historique pour estimer la suite.</Trans>
        </p>
      </div>
    );
  }
  const max = Math.max(1, ...jours.map((j) => j.haut));
  const L = 300;
  const H = 70;
  const x = (i: number) => (i / (jours.length - 1)) * L;
  const y = (v: number) => H - (v / max) * (H - 4);
  const bande = `${jours.map((j, i) => `${x(i)},${y(j.haut)}`).join(" ")} ${[...jours].reverse().map((j, i) => `${x(jours.length - 1 - i)},${y(j.bas)}`).join(" ")}`;
  const ligne = jours.map((j, i) => `${x(i)},${y(j.visiteurs)}`).join(" ");
  return (
    <div>
      <h3 className="text-sm font-semibold text-foreground">
        <Trans>Prévision à 30 jours</Trans>
      </h3>
      <p className="mt-1 text-sm text-muted-foreground">
        {t`Environ`} <strong className="font-heading text-xl font-bold text-foreground tabular">{nombre(total)}</strong> {t`visiteurs d'ici le ${jourCourt(jours[jours.length - 1].jour)}`}
        <br />
        {t`fourchette habituelle : ${nombre(bas)} à ${nombre(haut)}`}
      </p>
      <svg viewBox={`0 0 ${L} ${H}`} preserveAspectRatio="none" className="mt-2 h-16 w-full" role="img" aria-label={t`Prévision jour par jour, de ${nombre(Math.min(...jours.map((j) => j.visiteurs)))} à ${nombre(Math.max(...jours.map((j) => j.visiteurs)))} visiteurs par jour.`}>
        <polygon points={bande} className="fill-primary/15" />
        <polyline points={ligne} fill="none" className="stroke-primary" strokeWidth={1.5} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
      </svg>
      <p className="mt-1 text-xs text-muted-foreground">
        <Trans>Estimation : habitude de chaque jour de la semaine sur huit semaines, corrigée de la tendance récente.</Trans>
      </p>
    </div>
  );
}

export default function Tendances() {
  const { t } = useLingui();
  const r = useRecherche();
  const q = useTendances(r);
  if (q.isPending) return <div className="h-36 animate-pulse2 rounded-xl bg-muted" aria-hidden="true" />;
  if (q.isError) return <Erreur message={q.error.message} reessayer={() => q.refetch()} />;
  return (
    <section className="grid gap-6 rounded-xl border border-border bg-card p-5 shadow-e1 md:grid-cols-3" aria-label={t`Tendances`}>
      <Aujourdhui d={q.data.aujourdhui} />
      <Anomalies liste={q.data.anomalies} />
      <Prevision jours={q.data.prevision} />
    </section>
  );
}
