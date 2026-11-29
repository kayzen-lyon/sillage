import { useState } from "react";
import { ChevronDown, ExternalLink } from "lucide-react";
import { noter, type Cible, type Score } from "../../shared/score";
import type { OrganisationVue, PageVue } from "../../shared/types";

const quand = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const dateDe = (d: string) => new Date(d.replace(" ", "T") + "Z");

// Tranches d'effectif INSEE.
const EFFECTIFS: Record<string, string> = {
  "01": "1 ou 2", "02": "3 à 5", "03": "6 à 9", "11": "10 à 19", "12": "20 à 49", "21": "50 à 99", "22": "100 à 199",
  "31": "200 à 249", "32": "250 à 499", "41": "500 à 999", "42": "1 000 à 1 999", "51": "2 000 à 4 999", "52": "5 000 à 9 999", "53": "10 000 et plus",
};

interface Ligne {
  org: OrganisationVue;
  pages: PageVue[];
  score: Score;
  derniere: Date;
}

/** Onglet Entreprises : les entreprises reconnues, classées par score. */
export function Entreprises({
  actives,
  organisations,
  pages,
  cible,
}: {
  actives: boolean;
  organisations: OrganisationVue[];
  pages: PageVue[];
  cible: Cible;
}) {
  const [ouverte, setOuverte] = useState<string | null>(null);

  if (!actives) {
    return (
      <div className="rounded-xl border border-dashed border-border px-6 py-8 text-sm text-foreground">
        <p className="font-semibold">La reconnaissance des entreprises est désactivée.</p>
        <p className="mt-2 text-muted-foreground">
          Activez-la avec la variable <code>ENTREPRISES</code> à « 1 ». Lisez d'abord la section « Reconnaître les entreprises » du
          README : rattacher une visite à une entreprise pour la prospecter va au-delà de la simple mesure d'audience, faites valider
          votre usage.
        </p>
      </div>
    );
  }

  const parCle = new Map(organisations.map((o) => [o.cle, o]));
  const groupes = new Map<string, PageVue[]>();
  let masquees = 0;
  for (const p of pages) {
    const o = p.org ? parCle.get(p.org) : undefined;
    if (o?.statut === "masquee") masquees += 1;
    if (o?.statut !== "entreprise") continue;
    groupes.set(o.cle, [...(groupes.get(o.cle) ?? []), p]);
  }
  const lignes: Ligne[] = [...groupes.entries()]
    .map(([cle, ps]) => {
      const org = parCle.get(cle)!;
      return {
        org,
        pages: ps,
        score: noter(org, { pages: ps.map((p) => p.page), dates: ps.map((p) => p.date) }, cible),
        derniere: new Date(Math.max(...ps.map((p) => dateDe(p.date).getTime()))),
      };
    })
    .sort((a, b) => b.score.total - a.score.total || b.derniere.getTime() - a.derniere.getTime());

  return (
    <div className="space-y-4">
      <p className="max-w-3xl text-sm text-muted-foreground">
        {lignes.length} entreprise{lignes.length > 1 ? "s" : ""} reconnue{lignes.length > 1 ? "s" : ""} sur la période.
        {masquees > 0 && ` ${masquees} page${masquees > 1 ? "s" : ""} vue${masquees > 1 ? "s" : ""} par de petites structures, masquées : entreprises individuelles, effectif inconnu ou opposition à l'usage commercial.`}{" "}
        Seules les entreprises qui ont leur propre réseau peuvent être reconnues ; celles qui passent par un opérateur grand public
        restent anonymes.
      </p>
      {lignes.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-6 py-10 text-center text-sm text-muted-foreground">
          Aucune entreprise reconnue sur cette période.
        </p>
      ) : (
        <ol className="divide-y divide-border rounded-xl border border-border bg-card">
          {lignes.map(({ org, pages: ps, score, derniere }) => {
            const ouvert = ouverte === org.cle;
            return (
              <li key={org.cle}>
                <button
                  type="button"
                  aria-expanded={ouvert}
                  onClick={() => setOuverte(ouvert ? null : org.cle)}
                  className="grid w-full grid-cols-[1fr_auto_auto] items-start gap-4 px-4 py-3.5 text-left transition-colors hover:bg-secondary/60"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-foreground">{org.nom}</span>
                    <span className="mt-0.5 block truncate text-sm text-muted-foreground">
                      SIREN {org.siren}
                      {org.naf && ` · NAF ${org.naf}`}
                      {org.effectif && ` · ${EFFECTIFS[org.effectif] ?? org.effectif} salariés`}
                      {org.commune && ` · ${org.commune}`}
                    </span>
                    <span className="mt-0.5 block text-sm text-foreground">
                      {ps.length} page{ps.length > 1 ? "s" : ""} vue{ps.length > 1 ? "s" : ""} · dernière visite {quand.format(derniere)}
                    </span>
                  </span>
                  <span className={`rounded-full px-2.5 py-1 text-sm font-bold tabular-nums ${score.aSuivre ? "bg-primary text-primary-foreground" : "bg-secondary text-foreground"}`}>
                    {score.total}/{score.max}
                    <span className="sr-only">{score.aSuivre ? ", à suivre" : ""}</span>
                  </span>
                  <ChevronDown aria-hidden="true" className={`mt-1 size-5 text-muted-foreground transition-transform duration-200 ${ouvert ? "rotate-180" : ""}`} />
                </button>
                {ouvert && (
                  <div className="grid gap-4 border-t border-border bg-[hsl(var(--surface-sunken))] px-4 py-4 md:grid-cols-2">
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">Pourquoi ce score</h3>
                      <ul className="mt-2 space-y-1 text-sm">
                        {score.detail.map((l) => (
                          <li key={l.libelle} className={l.obtenu ? "text-foreground" : "text-muted-foreground line-through"}>
                            {l.obtenu ? "+" : "0 / "}
                            {l.points} · {l.libelle}
                          </li>
                        ))}
                      </ul>
                      <p className="mt-2 text-xs text-muted-foreground">
                        Source : {org.source === "manuel" ? "table vérifiée" : org.source === "rdap" ? "registre des adresses (RIPE)" : "nom de la machine"}, confiance{" "}
                        {org.confiance}.{" "}
                        <a
                          href={`https://annuaire-entreprises.data.gouv.fr/entreprise/${org.siren}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold text-primary underline"
                        >
                          Fiche publique <ExternalLink aria-hidden="true" className="size-3" />
                          <span className="sr-only">(nouvel onglet)</span>
                        </a>
                      </p>
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">Pages vues</h3>
                      <ol className="mt-2 space-y-1 text-sm text-foreground">
                        {ps.slice(0, 20).map((p) => (
                          <li key={p.id}>
                            <span className="tabular-nums text-muted-foreground">{quand.format(dateDe(p.date))}</span> · {p.page}
                          </li>
                        ))}
                      </ol>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
