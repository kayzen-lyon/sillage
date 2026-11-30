// Qualité du site : disponibilité vérifiée toutes les 15 minutes, échéance du nom de
// domaine, pages analysées chaque jour (SEO, accessibilité, poids), vitesse par appareil
// et par pays, pages lentes les plus vues, erreurs JavaScript regroupées.
import { Trans, useLingui } from "@lingui/react/macro";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Activity, Bug, Gauge, Globe2, RefreshCw } from "lucide-react";
import { lireApi, useSession } from "../api";
import { chemin } from "../base";
import { Erreur, Squelette, Vide } from "../composants/Etats";
import { Cadre } from "../composants/Panneau";
import { useMaj, useRecherche } from "../etat";
import { dateHeure, jourLong, nombre, nomPays, pourcent } from "../format";

interface Page {
  page: string;
  date: string;
  statut: number;
  octets: number | null;
  duree: number | null;
  scripts: number;
  styles: number;
  images: number;
  sans_alt: number;
  titre: string | null;
  description: string | null;
  score: number;
  liste: { id: string; ok: boolean }[];
}

interface Donnees {
  site: string;
  hote: string | null;
  disponibilite: { jour: number | null; mois: number | null; dureeMoyenne: number | null; derniere: { date: string; statut: number; duree: number } | null; incidents: { date: string; statut: number }[] };
  domaine: string | null;
  pages: Page[];
  vitesse: { appareils: { valeur: string; lcp: number | null; mesures: number }[]; pays: { valeur: string; lcp: number | null; mesures: number }[] };
  lentes: { page: string; mesures: number; vues: number }[];
  erreurs: { message: string; page: string; n: number; derniere: string }[];
}

const couleurScore = (s: number) => (s >= 90 ? "text-success" : s >= 60 ? "text-attention" : "text-destructive");
const couleurLcp = (v: number | null) => (v === null ? "text-muted-foreground" : v <= 2500 ? "text-success" : v <= 4000 ? "text-attention" : "text-destructive");
const secondes = (ms: number | null) => (ms === null ? "-" : `${(ms / 1000).toLocaleString(undefined, { maximumFractionDigits: 1 })} s`);

function useLibellesControles(): Record<string, string> {
  const { t } = useLingui();
  return {
    statut: t`La page répond (code 2xx)`,
    titre: t`Titre de 10 à 65 caractères`,
    description: t`Description de 50 à 160 caractères`,
    canonical: t`Adresse canonique déclarée`,
    h1: t`Un seul titre principal (h1)`,
    langue: t`Langue déclarée (lang)`,
    alt: t`Toutes les images ont un texte alternatif`,
    poids: t`HTML de moins de 200 Ko`,
  };
}

function Disponibilite({ d }: { d: Donnees }) {
  const { t } = useLingui();
  const dispo = d.disponibilite;
  const enLigne = dispo.derniere && dispo.derniere.statut >= 200 && dispo.derniere.statut < 400;
  const jours = d.domaine ? Math.round((Date.parse(`${d.domaine}T00:00:00Z`) - Date.now()) / 86400_000) : null;
  return (
    <Cadre titre={<Trans>Disponibilité</Trans>}>
      {!dispo.derniere ? (
        <Vide icone={Activity} titre={t`Première vérification dans moins de 15 minutes`} />
      ) : (
        <div className="grid gap-6 md:grid-cols-3">
          <div>
            <p className={`font-heading text-xl font-bold ${enLigne ? "text-success" : "text-destructive"}`}>{enLigne ? t`En ligne` : t`Injoignable`}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {t`Dernière vérification : ${dateHeure(dispo.derniere.date)}, code ${dispo.derniere.statut || "-"}, réponse en ${nombre(dispo.derniere.duree)} ms.`}
            </p>
            {d.hote && d.hote !== d.site && <p className="mt-1 text-xs text-muted-foreground">{t`Hôte vérifié : ${d.hote}`}</p>}
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-xs font-semibold text-muted-foreground">{t`Dernières 24 h`}</dt>
              <dd className="font-heading text-xl font-bold tabular text-foreground">{dispo.jour === null ? "-" : pourcent(dispo.jour)}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-muted-foreground">{t`30 derniers jours`}</dt>
              <dd className="font-heading text-xl font-bold tabular text-foreground">{dispo.mois === null ? "-" : pourcent(dispo.mois)}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-xs font-semibold text-muted-foreground">{t`Temps de réponse moyen`}</dt>
              <dd className="tabular text-foreground">{dispo.dureeMoyenne === null ? "-" : `${nombre(dispo.dureeMoyenne)} ms`}</dd>
            </div>
          </dl>
          <div>
            <h3 className="text-xs font-semibold text-muted-foreground">
              <Trans>Nom de domaine</Trans>
            </h3>
            {d.domaine && jours !== null ? (
              <p className={`mt-1 text-sm ${jours < 30 ? "font-semibold text-destructive" : jours < 90 ? "text-attention" : "text-foreground"}`}>{t`Expire le ${jourLong(d.domaine)}, dans ${nombre(jours)} jours.`}</p>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">{t`Échéance pas encore lue dans le registre public.`}</p>
            )}
            {dispo.incidents.length > 0 && (
              <>
                <h3 className="mt-3 text-xs font-semibold text-muted-foreground">
                  <Trans>Incidents des 30 derniers jours</Trans>
                </h3>
                <ul className="mt-1 space-y-0.5 text-sm">
                  {dispo.incidents.map((i) => (
                    <li key={i.date} className="text-foreground">
                      {t`${dateHeure(i.date)} : code ${i.statut || t`aucune réponse`}`}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>
      )}
    </Cadre>
  );
}

function Pages({ pages }: { pages: Page[] }) {
  const { t } = useLingui();
  const libelles = useLibellesControles();
  return (
    <Cadre titre={<Trans>Pages analysées</Trans>}>
      <p className="mb-3 max-w-prose text-xs text-muted-foreground">
        <Trans>Chaque jour, jusqu'à six pages du plan du site sont relues : référencement, accessibilité des images et poids du HTML (sans les images ni les scripts).</Trans>
      </p>
      {!pages.length ? (
        <Vide icone={Globe2} titre={t`Première analyse cette nuit`} />
      ) : (
        <ul className="divide-y divide-border">
          {pages.map((p) => {
            const echecs = p.liste.filter((c) => !c.ok);
            return (
              <li key={p.page} className="py-3">
                <details>
                  <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                    <span className={`w-12 font-heading text-lg font-bold tabular ${couleurScore(p.score)}`}>{p.score}</span>
                    <span className="min-w-0 flex-1 truncate font-mono text-foreground">{p.page}</span>
                    <span className="tabular text-muted-foreground">{p.octets === null ? "-" : t`${nombre(Math.round(p.octets / 1024))} Ko de HTML`}</span>
                    <span className="tabular text-muted-foreground">{t`${p.scripts} scripts, ${p.styles} styles, ${p.images} images`}</span>
                    {p.sans_alt > 0 && <span className="font-semibold text-destructive">{t`${p.sans_alt} images sans texte alternatif`}</span>}
                  </summary>
                  <div className="mt-2 pl-16 text-sm">
                    {p.titre && <p className="text-foreground">{p.titre}</p>}
                    {p.description && <p className="mt-0.5 text-muted-foreground">{p.description}</p>}
                    {echecs.length ? (
                      <ul className="mt-2 space-y-0.5">
                        {echecs.map((c) => (
                          <li key={c.id} className="text-attention">
                            {t`À corriger : ${libelles[c.id] ?? c.id}`}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-2 text-success">{t`Tous les contrôles sont réussis.`}</p>
                    )}
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </Cadre>
  );
}

function Vitesse({ d }: { d: Donnees }) {
  const { t } = useLingui();
  const appareils: Record<string, string> = { mobile: t`Mobile`, tablette: t`Tablette`, ordinateur: t`Ordinateur`, inconnu: t`Inconnu` };
  const tableau = (titre: string, lignes: { valeur: string; lcp: number | null; mesures: number }[], nom: (v: string) => string) => (
    <div>
      <h3 className="mb-2 text-sm font-semibold text-foreground">{titre}</h3>
      <ul className="space-y-1 text-sm">
        {lignes.map((l) => (
          <li key={l.valeur} className="flex justify-between gap-3 border-b border-border pb-1">
            <span className="text-foreground">{nom(l.valeur)}</span>
            <span className="tabular">
              <span className={`font-semibold ${couleurLcp(l.lcp)}`}>{secondes(l.lcp)}</span> <span className="text-xs text-muted-foreground">{t`(${nombre(l.mesures)} mesures)`}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
  return (
    <Cadre titre={<Trans>Vitesse d'affichage (LCP, 75e centile, 30 jours)</Trans>}>
      {!d.vitesse.appareils.length ? (
        <Vide icone={Gauge} titre={t`Aucune mesure de vitesse`}>
          <p className="text-sm text-muted-foreground">
            <Trans>Ajoutez le module facultatif v.js à côté de la balise pour mesurer LCP, INP et CLS.</Trans>
          </p>
        </Vide>
      ) : (
        <div className="grid gap-6 md:grid-cols-3">
          {tableau(t`Par appareil`, d.vitesse.appareils, (v) => appareils[v] ?? v)}
          {tableau(t`Par pays`, d.vitesse.pays, (v) => (v ? nomPays(v) : t`Inconnu`))}
          <div>
            <h3 className="mb-2 text-sm font-semibold text-foreground">
              <Trans>Pages lentes les plus vues</Trans>
            </h3>
            {d.lentes.length ? (
              <ul className="space-y-1 text-sm">
                {d.lentes.map((l) => (
                  <li key={l.page} className="flex justify-between gap-3 border-b border-border pb-1">
                    <span className="min-w-0 truncate font-mono text-foreground">{l.page}</span>
                    <span className="shrink-0 text-xs tabular text-muted-foreground">{t`${nombre(l.vues)} vues, ${nombre(l.mesures)} lentes`}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-success">{t`Aucune page au-dessus de 2,5 s.`}</p>
            )}
          </div>
        </div>
      )}
    </Cadre>
  );
}

function Erreurs({ d }: { d: Donnees }) {
  const { t } = useLingui();
  return (
    <Cadre titre={<Trans>Erreurs JavaScript regroupées (30 jours)</Trans>}>
      {!d.erreurs.length ? (
        <Vide icone={Bug} titre={t`Aucune erreur relevée`} />
      ) : (
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={t`Erreurs JavaScript regroupées`}>
          <table className="w-full min-w-[560px] text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="py-2 font-semibold"><Trans>Message</Trans></th>
                <th scope="col" className="py-2 font-semibold"><Trans>Page</Trans></th>
                <th scope="col" className="py-2 text-right font-semibold"><Trans>Fois</Trans></th>
                <th scope="col" className="py-2 text-right font-semibold"><Trans>Dernière</Trans></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {d.erreurs.map((e) => (
                <tr key={`${e.message}|${e.page}`}>
                  <td className="max-w-[320px] truncate py-2 font-mono text-xs text-foreground">{e.message || "-"}</td>
                  <td className="max-w-[180px] truncate py-2 font-mono text-xs text-muted-foreground">{e.page}</td>
                  <td className="py-2 text-right tabular font-semibold text-foreground">{nombre(e.n)}</td>
                  <td className="py-2 text-right text-xs text-muted-foreground">{dateHeure(e.derniere)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Cadre>
  );
}

export default function Qualite() {
  const { t } = useLingui();
  const r = useRecherche();
  const maj = useMaj();
  const session = useSession();
  const sites = session.data?.sites ?? [];
  const site = r.site ?? (sites.length === 1 ? sites[0] : undefined);
  const q = useQuery({ queryKey: ["qualite", site], queryFn: () => lireApi<Donnees>("qualite", new URLSearchParams({ site: site ?? "" })), enabled: !!site, staleTime: 60_000 });
  const client = useQueryClient();
  const [analyse, setAnalyse] = useState<"" | "encours" | string>("");
  const admin = session.data?.acces === "*";
  const analyser = async () => {
    if (!site) return;
    setAnalyse("encours");
    const rep = await fetch(chemin(`/api/qualite/analyser?site=${encodeURIComponent(site)}`), { method: "POST", credentials: "same-origin" });
    if (rep.ok) {
      setAnalyse("");
      client.invalidateQueries({ queryKey: ["qualite", site] });
    } else setAnalyse(((await rep.json().catch(() => ({}))) as { erreur?: string }).erreur ?? t`Analyse impossible.`);
  };
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">
          <Trans>Qualité du site</Trans>
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          <Trans>Vérifications faites par Sillage lui-même, sans service tiers : le site répond-il, ses pages sont-elles bien construites, rapides et sans erreur ?</Trans>
        </p>
        {admin && site && (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button type="button" className="bouton-bord" onClick={analyser} disabled={analyse === "encours"}>
              <RefreshCw className={`h-4 w-4 ${analyse === "encours" ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden="true" />
              {analyse === "encours" ? t`Analyse en cours…` : t`Analyser maintenant`}
            </button>
            {analyse && analyse !== "encours" && (
              <p role="alert" className="text-sm text-destructive">
                {analyse}
              </p>
            )}
          </div>
        )}
      </div>
      {!site ? (
        <Cadre titre={<Trans>Choisissez un site</Trans>}>
          <ul className="flex flex-wrap gap-2">
            {sites.map((s) => (
              <li key={s}>
                <button type="button" className="bouton-bord" onClick={() => maj((x) => ({ ...x, site: s }))}>
                  {s === session.data?.demo ? t`Site d'exemple` : s}
                </button>
              </li>
            ))}
          </ul>
        </Cadre>
      ) : q.isPending ? (
        <Squelette lignes={8} />
      ) : q.isError ? (
        <Erreur message={q.error.message} reessayer={() => q.refetch()} />
      ) : (
        <>
          <Disponibilite d={q.data} />
          <Pages pages={q.data.pages} />
          <Vitesse d={q.data} />
          <Erreurs d={q.data} />
        </>
      )}
    </div>
  );
}
