// Vue d'ensemble : chiffres clés, courbe, puis panneaux filtrables.
import { Trans, useLingui } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { ArrowDownRight, ArrowUpRight, Bot, FileText, Gauge, Globe2, Megaphone, MonitorSmartphone, MousePointerClick, Radar, Route, Search } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import type { Totaux } from "../../../shared/stats";
import { useAnnotations, useEvenements, usePerformances, useRobots, useSession, useStats, useTendances, useTop, type Mesures } from "../api";
import Courbe, { regrouper, type Mesure, type Pas } from "../composants/Courbe";
import Notes from "../composants/Notes";
import Tendances from "../composants/Tendances";
import ResumeSimple from "../composants/ResumeSimple";
import { useModeSimple } from "../simple";
import { Erreur, Squelette, Vide } from "../composants/Etats";
import Panneau, { Cadre, type Onglet } from "../composants/Panneau";
import { useFiltrer, useRecherche } from "../etat";
import { compact, duree, ecart, nombre, nomPays, pourcent } from "../format";

const Carte = lazy(() => import("../composants/Carte"));

function Variation({ actuel, avant, inverse = false }: { actuel: number | null; avant: number | null | undefined; inverse?: boolean }) {
  const { t } = useLingui();
  const e = ecart(actuel, avant);
  if (e === null) return null;
  const hausse = e >= 0;
  const bon = inverse ? !hausse : hausse;
  const Icone = hausse ? ArrowUpRight : ArrowDownRight;
  const ampleur = Math.abs(e);
  const couleur = ampleur < 0.05 ? "text-muted-foreground" : bon ? "text-success" : ampleur < 0.2 ? "text-attention" : "text-destructive";
  return (
    <span className={`inline-flex items-center gap-0.5 text-xs font-semibold tabular ${couleur}`} title={ampleur < 0.05 ? t`Stable : moins de 5 % d'écart` : undefined}>
      <Icone className="h-3.5 w-3.5" aria-hidden="true" />
      <span className="sr-only">{hausse ? t`en hausse de` : t`en baisse de`}</span>
      {pourcent(Math.abs(e))}
    </span>
  );
}

function Chiffres({ totaux, precedent, mesure, choisir }: { totaux: Totaux; precedent: Totaux | null; mesure: Mesure; choisir: (m: Mesure) => void }) {
  const { t } = useLingui();
  const cases: { id: string; libelle: string; valeur: string; brut: number | null; avant?: number | null; inverse?: boolean; mesure?: Mesure }[] = [
    { id: "visiteurs", libelle: t`Visiteurs`, valeur: compact(totaux.visiteurs), brut: totaux.visiteurs, avant: precedent?.visiteurs, mesure: "visiteurs" },
    { id: "pv", libelle: t`Pages vues`, valeur: compact(totaux.pv), brut: totaux.pv, avant: precedent?.pv, mesure: "pv" },
    { id: "rebond", libelle: t`Visites d'une page`, valeur: pourcent(totaux.rebond), brut: totaux.rebond, avant: precedent?.rebond, inverse: true },
    { id: "duree", libelle: t`Lecture moyenne`, valeur: duree(totaux.duree), brut: totaux.duree, avant: precedent?.duree },
  ];
  return (
    <div className="grid grid-cols-2 divide-border border-b border-border sm:grid-cols-4 sm:divide-x">
      {cases.map((c) => {
        const contenu = (
          <>
            <span className="text-xs font-semibold text-muted-foreground">{c.libelle}</span>
            <span className="mt-1 flex flex-wrap items-baseline gap-x-2">
              <span className="font-heading text-2xl font-bold text-foreground tabular">{c.valeur}</span>
              {precedent && <Variation actuel={c.brut} avant={c.avant} inverse={c.inverse} />}
            </span>
          </>
        );
        const actif = c.mesure === mesure;
        return c.mesure ? (
          <button
            key={c.id}
            type="button"
            aria-pressed={actif}
            onClick={() => choisir(c.mesure!)}
            className={`relative flex flex-col items-start px-5 py-4 text-left transition-colors hover:bg-muted/60 ${actif ? "after:absolute after:inset-x-5 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary" : ""}`}
          >
            {contenu}
          </button>
        ) : (
          <div key={c.id} className="flex flex-col px-5 py-4">
            {contenu}
          </div>
        );
      })}
    </div>
  );
}

function Lieux() {
  const r = useRecherche();
  const filtrer = useFiltrer();
  const q = useTop(r, "pays", 250);
  if (q.isPending) return <div className="aspect-[2/1] animate-pulse2 rounded-lg bg-muted" />;
  if (q.isError) return <Erreur message={q.error.message} reessayer={() => q.refetch()} />;
  return (
    <Suspense fallback={<div className="aspect-[2/1] animate-pulse2 rounded-lg bg-muted" />}>
      <Carte lignes={q.data.lignes.filter((l) => l.valeur)} filtrer={(code) => filtrer("pays", code)} />
    </Suspense>
  );
}

function Actions() {
  const { t } = useLingui();
  const r = useRecherche();
  const q = useEvenements(r);
  const libelles: Record<string, string> = {
    sortant: t`Clic sortant`,
    telechargement: t`Téléchargement`,
    formulaire: t`Formulaire envoyé`,
    telephone: t`Clic sur un téléphone`,
    email: t`Clic sur un e-mail`,
    objectif: t`Objectif`,
    erreur: t`Erreur JavaScript`,
    achat: t`Achat`,
    copie: t`Copie de texte`,
    impression: t`Impression`,
    partage: t`Partage`,
  };
  return (
    <Cadre titre={<Trans>Actions des visiteurs</Trans>}>
      {q.isPending ? (
        <Squelette lignes={5} />
      ) : q.isError ? (
        <Erreur message={q.error.message} reessayer={() => q.refetch()} />
      ) : !q.data.lignes.length ? (
        <Vide icone={MousePointerClick} titre={t`Aucune action sur la période`}>
          <Trans>Les clics sortants, téléchargements, formulaires et objectifs marqués data-sillage apparaîtront ici.</Trans>
        </Vide>
      ) : (
        <ul className="space-y-1">
          {q.data.lignes.filter((l) => !FRICTIONS.includes(l.type) && !PAR_PAGE.includes(l.type)).slice(0, 9).map((l) => (
            <li key={`${l.type}|${l.cible}`} className="flex min-h-[34px] items-center gap-3 rounded-md px-2.5 text-sm">
              <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-xs font-semibold text-muted-foreground">{libelles[l.type] ?? l.type}</span>
              <span className="min-w-0 flex-1 truncate text-foreground">{l.cible || "-"}</span>
              <span className="shrink-0 font-semibold tabular">{nombre(l.n)}</span>
            </li>
          ))}
        </ul>
      )}
    </Cadre>
  );
}

/** Types montrés dans « Recherches et frictions » plutôt que dans les actions. */
const FRICTIONS = ["recherche", "introuvable", "abandon"];
/** Types détaillés dans l'onglet Clics, par page. */
const PAR_PAGE = ["lien", "rage", "mort", "video"];

function Frictions() {
  const { t } = useLingui();
  const r = useRecherche();
  const q = useEvenements(r);
  const lignes = q.data?.lignes ?? [];
  const de = (type: string) => lignes.filter((l) => l.type === type).slice(0, 4);
  const formulaire = (cible: string) => cible.split(" · ")[0];
  const abandonsDe = (nom: string) => lignes.filter((l) => l.type === "abandon" && formulaire(l.cible) === nom).reduce((s, l) => s + l.n, 0);
  const envois = (nom: string) => lignes.find((l) => l.type === "formulaire" && l.cible === nom)?.n ?? 0;
  const groupes = [
    { type: "recherche", titre: t`Ce que les visiteurs cherchent`, aide: t`Termes tapés dans le moteur de recherche du site.` },
    { type: "introuvable", titre: t`Pages introuvables`, aide: t`Adresse en erreur 404, et la page qui y menait.` },
    { type: "abandon", titre: t`Formulaires abandonnés`, aide: t`Commencés puis quittés sans envoi, avec le dernier champ touché.` },
  ];
  return (
    <Cadre titre={<Trans>Recherches et frictions</Trans>} className="lg:col-span-2">
      {q.isPending ? (
        <Squelette lignes={5} />
      ) : q.isError ? (
        <Erreur message={q.error.message} reessayer={() => q.refetch()} />
      ) : !lignes.some((l) => FRICTIONS.includes(l.type)) ? (
        <Vide icone={Search} titre={t`Aucune recherche ni friction sur la période`}>
          <Trans>Les recherches faites sur votre site, les pages introuvables et les formulaires abandonnés apparaîtront ici.</Trans>
        </Vide>
      ) : (
        <div className="grid gap-6 md:grid-cols-3">
          {groupes.map((g) => {
            const liste = de(g.type);
            if (!liste.length) return null;
            return (
              <div key={g.type}>
                <h3 className="px-2.5 text-sm font-semibold text-foreground">{g.titre}</h3>
                <p className="mb-1 px-2.5 text-xs text-muted-foreground">{g.aide}</p>
                <ul className="space-y-0.5">
                  {liste.map((l) => {
                    const nomForm = formulaire(l.cible);
                    const envoyes = g.type === "abandon" ? envois(nomForm) : 0;
                    const abandons = g.type === "abandon" ? abandonsDe(nomForm) : 0;
                    const champ = g.type === "abandon" ? l.cible.split(" · ")[1] : undefined;
                    return (
                      <li key={l.cible} className="flex min-h-[32px] items-center gap-3 rounded-md px-2.5 text-sm">
                        <span className="min-w-0 flex-1 truncate text-foreground">{champ ? t`${nomForm}, arrêté au champ « ${champ} »` : l.cible || "-"}</span>
                        {g.type === "abandon" && envoyes + abandons > 0 && (
                          <span className="shrink-0 text-xs text-muted-foreground">{t`${pourcent(abandons / (envoyes + abandons))} des commencés`}</span>
                        )}
                        <span className="w-12 shrink-0 text-right font-semibold tabular">{nombre(l.n)}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </Cadre>
  );
}

function Robots() {
  const { t } = useLingui();
  const r = useRecherche();
  const q = useRobots(r);
  return (
    <Cadre titre={<Trans>Robots des assistants d'IA</Trans>}>
      {q.isPending ? (
        <Squelette lignes={5} />
      ) : q.isError ? (
        <Erreur message={q.error.message} reessayer={() => q.refetch()} />
      ) : !q.data.robots.length ? (
        <Vide icone={Bot} titre={t`Aucun robot d'IA sur la période`}>
          <Trans>Les passages de GPTBot, ClaudeBot, PerplexityBot et des autres sont comptés ici, jamais comme des visites.</Trans>
        </Vide>
      ) : (
        <ul className="space-y-1">
          {q.data.robots.slice(0, 9).map((l) => (
            <li key={l.robot} className="flex min-h-[34px] items-center gap-3 rounded-md px-2.5 text-sm">
              <span className="min-w-0 flex-1 truncate font-medium text-foreground">{l.robot}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{l.editeur}</span>
              <span className="w-12 shrink-0 text-right font-semibold tabular">{nombre(l.n)}</span>
            </li>
          ))}
        </ul>
      )}
    </Cadre>
  );
}

/** Seuils officiels des Web Vitals (bon / à améliorer / mauvais). */
const SEUILS = { lcp: [2500, 4000], inp: [200, 500], cls: [0.1, 0.25] } as const;

function Note({ cle, valeur }: { cle: keyof typeof SEUILS; valeur: number | null }) {
  const { t } = useLingui();
  if (valeur === null) return <span className="text-muted-foreground">-</span>;
  const [bon, moyen] = SEUILS[cle];
  const etat = valeur <= bon ? { c: "text-success", l: t`bon` } : valeur <= moyen ? { c: "text-foreground", l: t`à améliorer` } : { c: "text-destructive", l: t`mauvais` };
  return (
    <span className={`font-semibold tabular ${etat.c}`}>
      {cle === "cls" ? valeur.toFixed(2) : `${nombre(Math.round(valeur))} ms`}
      <span className="sr-only"> ({etat.l})</span>
    </span>
  );
}

function Performances() {
  const { t } = useLingui();
  const r = useRecherche();
  const q = usePerformances(r);
  const ligne = (libelle: string, m: Mesures, cle?: string) => (
    <tr key={cle ?? libelle}>
      <th scope="row" className="max-w-0 truncate px-3 py-2 text-left font-normal text-foreground">
        {libelle}
      </th>
      <td className="px-3 py-2 text-right">
        <Note cle="lcp" valeur={m.lcp} />
      </td>
      <td className="px-3 py-2 text-right">
        <Note cle="inp" valeur={m.inp} />
      </td>
      <td className="px-3 py-2 text-right">
        <Note cle="cls" valeur={m.cls} />
      </td>
      <td className="px-3 py-2 text-right text-muted-foreground tabular">{nombre(m.n)}</td>
    </tr>
  );
  return (
    <Cadre titre={<Trans>Vitesse des pages (Web Vitals, 75e centile)</Trans>} className="lg:col-span-2">
      {q.isPending ? (
        <Squelette lignes={4} />
      ) : q.isError ? (
        <Erreur message={q.error.message} reessayer={() => q.refetch()} />
      ) : !q.data.global.n ? (
        <Vide icone={Gauge} titre={t`Aucune mesure de vitesse`}>
          <Trans>Ajoutez le module facultatif v.js à côté de la balise pour mesurer LCP, INP et CLS.</Trans>
        </Vide>
      ) : (
        <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label={t`Vitesse par page`}>
          <table className="w-full min-w-[560px] text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2 text-left font-semibold">
                  <Trans>Page</Trans>
                </th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">
                  LCP
                </th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">
                  INP
                </th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">
                  CLS
                </th>
                <th scope="col" className="px-3 py-2 text-right font-semibold">
                  <Trans>Mesures</Trans>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {ligne(t`Tout le site`, q.data.global, "*")}
              {q.data.pages.slice(0, 8).map((p) => ligne(p.page, p, p.page))}
            </tbody>
          </table>
        </div>
      )}
    </Cadre>
  );
}

export default function Synthese() {
  const { t } = useLingui();
  const r = useRecherche();
  const filtrer = useFiltrer();
  const stats = useStats(r);
  const [mesure, setMesure] = useState<Mesure>("visiteurs");
  const [pas, setPas] = useState<Pas>("jour");
  const notes = useAnnotations(r);
  const tendances = useTendances(r);
  const simple = useModeSimple();
  // Jours inhabituels repérés par le Worker : notés automatiquement sur la courbe.
  const reperes = [
    ...(notes.data?.annotations ?? []),
    ...(tendances.data?.anomalies ?? []).map((a) => ({
      jour: a.jour,
      texte: a.sens === "pic" ? t`Pic inhabituel : ${nombre(a.visiteurs)} visiteurs (habituellement ${nombre(a.attendu)})` : t`Creux inhabituel : ${nombre(a.visiteurs)} visiteurs (habituellement ${nombre(a.attendu)})`,
    })),
  ];
  const session = useSession();

  const appareils: Record<string, string> = { mobile: t`Mobile`, tablette: t`Tablette`, ordinateur: t`Ordinateur` };
  const inconnu = t`Inconnu`;
  const filtreSimple = (dim: string) => (v: string) => ({ dim, valeur: v });

  const sources: Onglet[] = [
    { id: "provenance", libelle: t`Provenances`, dim: "provenance", afficher: (v) => v || t`Accès direct ou inconnu`, filtre: filtreSimple("provenance"), vide: { icone: Route, titre: t`Aucune provenance` } },
    { id: "campagne", libelle: t`Campagnes`, dim: "campagne", afficher: (v) => v || t`Sans campagne`, filtre: filtreSimple("campagne"), vide: { icone: Megaphone, titre: t`Aucune campagne`, texte: t`Ajoutez utm_source, utm_medium et utm_campaign à vos liens.` } },
  ];
  const pages: Onglet[] = [
    { id: "page", libelle: t`Les plus vues`, colonne: t`Page`, dim: "page", filtre: filtreSimple("page"), vide: { icone: FileText, titre: t`Aucune page vue` } },
    { id: "entree", libelle: t`Entrées`, colonne: t`Page d'entrée`, dim: "entree", filtre: filtreSimple("page"), vide: { icone: FileText, titre: t`Aucune page d'entrée` } },
  ];
  const lieux: Onglet[] = [
    { id: "carte", libelle: t`Carte`, dim: "pays", vide: { icone: Globe2, titre: "" } },
    { id: "pays", libelle: t`Pays`, dim: "pays", afficher: (v) => (v ? nomPays(v) : inconnu), filtre: filtreSimple("pays"), vide: { icone: Globe2, titre: t`Aucun pays` } },
    { id: "ville", libelle: t`Villes`, dim: "ville", afficher: (v) => { const [ville, pays] = v.split("|"); return ville ? `${ville}${pays ? `, ${nomPays(pays)}` : ""}` : inconnu; }, filtre: filtreSimple("ville"), vide: { icone: Globe2, titre: t`Aucune ville` } },
  ];
  const technique: Onglet[] = [
    { id: "appareil", libelle: t`Appareils`, colonne: t`Appareil`, dim: "appareil", afficher: (v) => appareils[v] ?? (v || inconnu), filtre: filtreSimple("appareil"), vide: { icone: MonitorSmartphone, titre: t`Aucun appareil` } },
    { id: "navigateur", libelle: t`Navigateurs`, colonne: t`Navigateur`, dim: "navigateur", afficher: (v) => v || inconnu, filtre: filtreSimple("navigateur"), vide: { icone: MonitorSmartphone, titre: t`Aucun navigateur` } },
    { id: "systeme", libelle: t`Systèmes`, colonne: t`Système`, dim: "systeme", afficher: (v) => v || inconnu, filtre: filtreSimple("systeme"), vide: { icone: MonitorSmartphone, titre: t`Aucun système` } },
  ];

  const sansVisite = stats.data && stats.data.totaux.pv === 0 && !Object.keys(r.filtres ?? {}).length;

  return (
    <div className="space-y-5">
      <h1 className="sr-only">
        <Trans>Vue d'ensemble de l'audience</Trans>
      </h1>
      {simple && <ResumeSimple />}
      <section className="overflow-hidden rounded-xl border border-border bg-card shadow-e1" aria-label={t`Chiffres clés et courbe`}>
        {stats.isPending ? (
          <div className="p-5">
            <div className="grid grid-cols-2 gap-6 sm:grid-cols-4" aria-hidden="true">
              {[0, 1, 2, 3].map((i) => (
                <div key={i}>
                  <div className="h-3 w-20 animate-pulse2 rounded bg-muted" />
                  <div className="mt-2 h-7 w-24 animate-pulse2 rounded bg-muted" />
                </div>
              ))}
            </div>
            <div className="mt-6 h-[260px] animate-pulse2 rounded-lg bg-muted" />
          </div>
        ) : stats.isError ? (
          <div className="p-5">
            <Erreur message={stats.error.message} reessayer={() => stats.refetch()} />
          </div>
        ) : (
          <div className={stats.isPlaceholderData ? "opacity-60 transition-opacity" : "transition-opacity"}>
            <Chiffres totaux={stats.data.totaux} precedent={stats.data.precedent} mesure={mesure} choisir={setMesure} />
            <div className="px-3 pb-4 pt-5 sm:px-5">
              <div className="mb-2 flex justify-end">
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span>{t`Regrouper`}</span>
                  <select value={pas} onChange={(e) => setPas(e.target.value as Pas)} className="min-h-[36px] rounded-lg border border-border bg-card px-2 text-sm font-semibold text-foreground">
                    <option value="jour">{t`par jour`}</option>
                    <option value="semaine">{t`par semaine`}</option>
                    <option value="mois">{t`par mois`}</option>
                  </select>
                </label>
              </div>
              <Courbe
                serie={regrouper(stats.data.serie, pas)}
                precedente={stats.data.seriePrecedente ? regrouper(stats.data.seriePrecedente, pas) : null}
                mesure={mesure}
                pas={pas}
                annotations={reperes}
                libelleAvant={r.reference === "annee" ? t`Même période l'an dernier` : undefined}
              />
              <Notes annotations={notes.data?.annotations ?? []} modifiable={!!notes.data?.modifiable} sites={session.data?.sites ?? []} site={r.site} />
              {stats.data.provisoire && (
                <p className="mt-2 text-xs text-muted-foreground">
                  <Trans>Les chiffres du jour en cours sont provisoires. Les jours sont comptés en temps universel (UTC).</Trans>
                </p>
              )}
            </div>
          </div>
        )}
      </section>

      {!sansVisite && <Tendances />}

      {sansVisite && (
        <section className="rounded-xl border border-border bg-card p-6 shadow-e1">
          <Vide icone={Radar} titre={t`Aucune visite sur cette période`}>
            <Trans>
              Si vous venez d'installer Sillage, vérifiez que la balise est bien sur vos pages : <Link to="/installer" className="lien">voir comment l'installer</Link>.
            </Trans>
          </Vide>
        </section>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Panneau titre={t`Sources`} onglets={sources} r={r} filtrer={filtrer} />
        <Panneau titre={t`Pages`} onglets={pages} r={r} filtrer={filtrer} />
        <Panneau titre={t`Lieux`} onglets={lieux} r={r} filtrer={filtrer} extra={(id) => (id === "carte" ? <Lieux /> : null)} />
        {!simple && (
          <>
            <Panneau titre={t`Appareils`} onglets={technique} r={r} filtrer={filtrer} />
            <Actions />
            <Robots />
            <Performances />
            <Frictions />
          </>
        )}
      </div>
    </div>
  );
}
