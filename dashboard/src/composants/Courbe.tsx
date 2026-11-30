// Courbe de la période (SVG, échelles d3) : période précédente en pointillés,
// lecture au survol et aux flèches du clavier, tableau des données en alternative.
import { Trans, useLingui } from "@lingui/react/macro";
import { scaleLinear } from "d3-scale";
import { area, curveMonotoneX, line } from "d3-shape";
import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { PointSerie } from "../../../shared/stats";
import { compact, jourCourt, jourLong, nombre } from "../format";

const HAUTEUR = 260;
const MARGE = { haut: 16, droite: 12, bas: 28, gauche: 44 };

export type Mesure = "visiteurs" | "pv";

export type Pas = "jour" | "semaine" | "mois";

/** Regroupe une série quotidienne par semaine (commençant le lundi) ou par mois. */
export function regrouper(serie: PointSerie[], pas: Pas): PointSerie[] {
  if (pas === "jour") return serie;
  const groupes = new Map<string, PointSerie>();
  for (const p of serie) {
    const d = new Date(`${p.jour}T00:00:00Z`);
    if (pas === "mois") d.setUTCDate(1);
    else d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    const cle = d.toISOString().slice(0, 10);
    const g = groupes.get(cle) ?? { jour: cle, pv: 0, visiteurs: 0 };
    groupes.set(cle, { jour: cle, pv: g.pv + p.pv, visiteurs: g.visiteurs + p.visiteurs });
  }
  return [...groupes.values()];
}

export default function Courbe({
  serie,
  precedente,
  mesure,
  annotations = [],
  libelleAvant,
  pas = "jour",
}: {
  serie: PointSerie[];
  precedente: PointSerie[] | null;
  mesure: Mesure;
  annotations?: { jour: string; texte: string }[];
  libelleAvant?: string;
  pas?: Pas;
}) {
  const { t } = useLingui();
  const boite = useRef<HTMLDivElement>(null);
  const [largeur, setLargeur] = useState(720);
  const [actif, setActif] = useState<number | null>(null);
  const [tableau, setTableau] = useState(false);
  const idTableau = useId();

  // Largeur mesurée avant le premier affichage, puis suivie (rotation, fenêtre redimensionnée).
  useLayoutEffect(() => {
    const el = boite.current;
    if (!el) return;
    const mesurer = () => setLargeur(Math.max(280, Math.round(el.getBoundingClientRect().width)));
    mesurer();
    const o = new ResizeObserver(mesurer);
    o.observe(el);
    return () => o.disconnect();
  }, []);

  const valeur = (p: PointSerie) => p[mesure];
  const { x, y, trace, fond, traceAvant } = useMemo(() => {
    const max = Math.max(1, ...serie.map(valeur), ...(precedente ?? []).map(valeur));
    const x = scaleLinear()
      .domain([0, Math.max(1, serie.length - 1)])
      .range([MARGE.gauche, largeur - MARGE.droite]);
    const y = scaleLinear()
      .domain([0, max])
      .nice(4)
      .range([HAUTEUR - MARGE.bas, MARGE.haut]);
    const ligne = line<PointSerie>()
      .x((_, i) => x(i))
      .y((p) => y(valeur(p)))
      .curve(curveMonotoneX);
    const surface = area<PointSerie>()
      .x((_, i) => x(i))
      .y0(y(0))
      .y1((p) => y(valeur(p)))
      .curve(curveMonotoneX);
    return { x, y, trace: ligne(serie) ?? "", fond: surface(serie) ?? "", traceAvant: precedente ? (ligne(precedente.slice(0, serie.length)) ?? "") : "" };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serie, precedente, mesure, largeur]);

  const graduationsX = useMemo(() => {
    const n = Math.min(serie.length, largeur < 520 ? 4 : 7);
    if (serie.length <= 1) return [0];
    return Array.from({ length: n }, (_, i) => Math.round((i * (serie.length - 1)) / (n - 1)));
  }, [serie.length, largeur]);

  const choisir = (clientX: number) => {
    const r = boite.current?.getBoundingClientRect();
    if (!r) return;
    const i = Math.round(x.invert(clientX - r.left));
    setActif(Math.max(0, Math.min(serie.length - 1, i)));
  };

  const indexDe = (jour: string) => {
    let i = -1;
    serie.forEach((p, j) => {
      if (p.jour <= jour) i = j;
    });
    return i;
  };
  const reperes = annotations.map((a) => ({ ...a, i: indexDe(a.jour) })).filter((a) => a.i >= 0);
  const libelle = mesure === "visiteurs" ? t`Visiteurs` : t`Pages vues`;
  const avantLibelle = libelleAvant ?? t`Période précédente`;
  const total = serie.reduce((s, p) => s + valeur(p), 0);
  const point = actif !== null ? serie[actif] : null;
  const avant = actif !== null && precedente ? precedente[actif] : null;

  return (
    <div>
      <div ref={boite} className="relative" onPointerLeave={() => setActif(null)}>
        <svg
          viewBox={`0 0 ${largeur} ${HAUTEUR}`}
          className="block h-auto w-full touch-none select-none outline-none"
          tabIndex={0}
          role="img"
          aria-label={pas === "jour" ? t`Courbe des ${libelle.toLowerCase()} par jour : ${nombre(total)} sur la période. Flèches gauche et droite pour lire chaque jour.` : pas === "semaine" ? t`Courbe des ${libelle.toLowerCase()} par semaine : ${nombre(total)} sur la période. Flèches gauche et droite pour lire chaque semaine.` : t`Courbe des ${libelle.toLowerCase()} par mois : ${nombre(total)} sur la période. Flèches gauche et droite pour lire chaque mois.`}
          onPointerMove={(e) => choisir(e.clientX)}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
              e.preventDefault();
              setActif((i) => Math.max(0, Math.min(serie.length - 1, (i ?? (e.key === "ArrowRight" ? -1 : serie.length)) + (e.key === "ArrowRight" ? 1 : -1))));
            }
            if (e.key === "Escape") setActif(null);
          }}
          onBlur={() => setActif(null)}
        >
          {y.ticks(4).map((v) => (
            <g key={v}>
              <line x1={MARGE.gauche} x2={largeur - MARGE.droite} y1={y(v)} y2={y(v)} stroke="hsl(var(--border))" strokeDasharray={v === 0 ? undefined : "2 4"} />
              <text x={MARGE.gauche - 8} y={y(v)} dy="0.32em" textAnchor="end" className="fill-muted-foreground text-[11px] tabular">
                {compact(v)}
              </text>
            </g>
          ))}
          {graduationsX.map((i) => (
            <text key={i} x={x(i)} y={HAUTEUR - 8} textAnchor={i === 0 ? "start" : i === serie.length - 1 ? "end" : "middle"} className="fill-muted-foreground text-[11px]">
              {serie[i] ? jourCourt(serie[i].jour) : ""}
            </text>
          ))}
          <path d={fond} fill="hsl(var(--serie) / 0.12)" />
          {traceAvant && <path d={traceAvant} fill="none" stroke="hsl(var(--serie-2))" strokeWidth="1.5" strokeDasharray="4 4" />}
          <path d={trace} fill="none" stroke="hsl(var(--serie))" strokeWidth="2.25" strokeLinejoin="round" />
          {reperes.map((a) => (
            <g key={`${a.jour}-${a.texte}`} aria-hidden="true">
              <line x1={x(a.i)} x2={x(a.i)} y1={MARGE.haut} y2={HAUTEUR - MARGE.bas} stroke="hsl(var(--primary))" strokeWidth="1.25" strokeDasharray="3 3" />
              <circle cx={x(a.i)} cy={MARGE.haut} r="4" fill="hsl(var(--primary))" />
            </g>
          ))}
          {point && actif !== null && (
            <g>
              <line x1={x(actif)} x2={x(actif)} y1={MARGE.haut} y2={HAUTEUR - MARGE.bas} stroke="hsl(var(--border-strong))" />
              <circle cx={x(actif)} cy={y(valeur(point))} r="4.5" fill="hsl(var(--card))" stroke="hsl(var(--serie))" strokeWidth="2.25" />
            </g>
          )}
        </svg>
        {point && actif !== null && (
          <div
            role="status"
            className="pointer-events-none absolute top-2 z-dropdown min-w-[170px] rounded-lg border border-border bg-card px-3 py-2 text-xs shadow-e3"
            style={x(actif) > largeur / 2 ? { right: largeur - x(actif) + 12 } : { left: x(actif) + 12 }}
          >
            <p className="font-semibold capitalize text-foreground">{jourLong(point.jour)}</p>
            <p className="mt-1 flex justify-between gap-4 text-muted-foreground">
              <span>{libelle}</span>
              <span className="font-semibold text-foreground tabular">{nombre(valeur(point))}</span>
            </p>
            {reperes
              .filter((a) => a.i === actif)
              .map((a) => (
                <p key={a.texte} className="mt-1 font-medium text-primary">
                  {a.texte}
                </p>
              ))}
            {avant && (
              <p className="mt-0.5 flex justify-between gap-4 text-muted-foreground">
                <span>{avantLibelle}</span>
                <span className="tabular">{nombre(valeur(avant))}</span>
              </p>
            )}
          </div>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded bg-serie" aria-hidden="true" />
            {libelle}
          </span>
          {precedente && (
            <span className="flex items-center gap-1.5">
              <span className="h-0 w-4 border-t-2 border-dashed border-serie-2" aria-hidden="true" />
              {avantLibelle}
            </span>
          )}
        </div>
        <button type="button" className="min-h-[32px] font-semibold text-primary hover:underline" aria-expanded={tableau} aria-controls={idTableau} onClick={() => setTableau((v) => !v)}>
          {tableau ? <Trans>Masquer le tableau</Trans> : <Trans>Afficher les données en tableau</Trans>}
        </button>
      </div>
      {tableau && (
        <div id={idTableau} className="mt-3 max-h-72 overflow-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <caption className="sr-only">{t`${libelle} par jour`}</caption>
            <thead className="sticky top-0 bg-sunken text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2 font-semibold">
                  <Trans>Jour</Trans>
                </th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">
                  <Trans>Visiteurs</Trans>
                </th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">
                  <Trans>Pages vues</Trans>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {serie.map((p) => (
                <tr key={p.jour}>
                  <th scope="row" className="px-3 py-1.5 text-left font-normal capitalize">
                    {jourLong(p.jour)}
                  </th>
                  <td className="px-3 py-1.5 text-right tabular">{nombre(p.visiteurs)}</td>
                  <td className="px-3 py-1.5 text-right tabular">{nombre(p.pv)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
