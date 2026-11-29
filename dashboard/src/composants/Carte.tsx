// Carte des visiteurs par pays (contours Natural Earth, domaine public), chargée à part.
// Reprise de la carte de /visites (kayzen-lyon.com). Clic sur un pays = filtre.
import { useLingui } from "@lingui/react/macro";
import { geoNaturalEarth1, geoPath } from "d3-geo";
import pays from "i18n-iso-countries";
import { useMemo, useState } from "react";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import monde from "world-atlas/countries-110m.json";
import type { LigneTop } from "../../../shared/stats";
import { nombre, nomPays } from "../format";

const LARGEUR = 800;
const HAUTEUR = 400;
const topologie = monde as unknown as Topology<{ countries: GeometryCollection<{ name: string }> }>;
const contours = feature(topologie, topologie.objects.countries).features.filter((f) => f.id !== "010");
const trace = geoPath(geoNaturalEarth1().fitSize([LARGEUR, HAUTEUR], { type: "FeatureCollection", features: contours }));

export default function Carte({ lignes, filtrer }: { lignes: LigneTop[]; filtrer: (code: string) => void }) {
  const { t } = useLingui();
  const [survol, setSurvol] = useState<{ nom: string; valeur: number; x: number; y: number } | null>(null);
  const parNumero = useMemo(() => {
    const m = new Map<string, { code: string; valeur: number }>();
    for (const l of lignes) {
      const n = l.valeur && pays.alpha2ToNumeric(l.valeur);
      if (n) m.set(n, { code: l.valeur, valeur: l.visiteurs });
    }
    return m;
  }, [lignes]);
  const max = Math.max(1, ...lignes.map((l) => l.visiteurs));

  return (
    <div className="relative" onPointerLeave={() => setSurvol(null)}>
      <svg viewBox={`0 0 ${LARGEUR} ${HAUTEUR}`} className="block h-auto w-full" role="img" aria-label={t`Carte des visiteurs par pays. Les mêmes chiffres sont dans l'onglet Pays.`}>
        {contours.map((f) => {
          const d = trace(f);
          if (!d) return null;
          const donnee = parNumero.get(String(f.id));
          return (
            <path
              key={String(f.id)}
              d={d}
              className={donnee ? "cursor-pointer" : undefined}
              fill={donnee ? `hsl(var(--serie) / ${0.22 + (donnee.valeur / max) * 0.78})` : "hsl(var(--muted))"}
              stroke="hsl(var(--card))"
              strokeWidth="0.6"
              onClick={() => donnee && filtrer(donnee.code)}
              onPointerMove={(e) => {
                const r = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
                setSurvol({ nom: donnee ? nomPays(donnee.code) : f.properties.name, valeur: donnee?.valeur ?? 0, x: e.clientX - r.left, y: e.clientY - r.top });
              }}
            />
          );
        })}
      </svg>
      {survol && (
        <div className="pointer-events-none absolute z-dropdown rounded-lg border border-border bg-card px-3 py-1.5 text-xs shadow-e3" style={{ left: survol.x + 12, top: survol.y + 12 }}>
          <span className="font-semibold text-foreground">{survol.nom}</span>
          <span className="ml-2 text-muted-foreground tabular">{nombre(survol.valeur)}</span>
        </div>
      )}
    </div>
  );
}
