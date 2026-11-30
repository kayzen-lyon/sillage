// Assistant : interface générative. Une question en langage naturel devient une vue
// assemblée à partir du catalogue de composants (shared/genui.ts). L'IA ne choisit que
// les blocs et leurs réglages ; les chiffres viennent des mêmes requêtes que le reste du
// tableau de bord. Sans IA, une vue composée par mots-clés répond quand même.
import { Trans, useLingui } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";
import { Bookmark, Check, Link2, Sparkles, Trash2, Wand2 } from "lucide-react";
import { lazy, Suspense, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { decoderVue, encoderVue, type Bloc, type Vue } from "../../../shared/genui";
import type { DimensionTop } from "../../../shared/stats";
import { composerVue, expliquerJour, resumerPeriode, useJournalIA, useQuotaIA, useSession, useStats, useTop, type ExplicationJour } from "../api";
import Courbe from "../composants/Courbe";
import { Erreur, Squelette, Vide } from "../composants/Etats";
import { Cadre } from "../composants/Panneau";
import { useRecherche } from "../etat";
import { dateHeure, duree, ecart, jourLong, nombre, nomPays, pourcent } from "../format";
import { BASE_APP } from "../base";
import { bornes, decaler, type Recherche } from "../recherche";

const Carte = lazy(() => import("../composants/Carte"));
const CLE_VUES = "sillage-vues";
const VUES_MAX = 12;

type Enregistree = { question: string; vue: Vue };

function lireVues(): Enregistree[] {
  try {
    const brut = JSON.parse(localStorage.getItem(CLE_VUES) ?? "[]") as { question?: unknown; vue?: unknown }[];
    return brut.flatMap((e) => {
      const vue = decoderVue(encoderVue(e.vue as Vue));
      return vue && typeof e.question === "string" ? [{ question: e.question, vue }] : [];
    });
  } catch {
    return [];
  }
}

function useLibelles() {
  const { t } = useLingui();
  const dimensions: Record<DimensionTop, string> = {
    page: t`Pages les plus lues`,
    entree: t`Pages d'entrée`,
    provenance: t`Provenances`,
    pays: t`Pays`,
    ville: t`Villes`,
    appareil: t`Appareils`,
    navigateur: t`Navigateurs`,
    systeme: t`Systèmes`,
    campagne: t`Campagnes`,
  };
  const aides: Record<Bloc["type"], string> = {
    chiffres: t`Visiteurs : personnes distinctes chaque jour, additionnées sur la période. Pages vues : chaque page affichée. Visites d'une page : part des visiteurs repartis après une seule page. Lecture moyenne : temps où l'onglet était visible.`,
    courbe: t`Chaque point est un jour. En pointillés, la période précédente de même durée quand la comparaison est demandée.`,
    classement: t`Les lignes sont classées par visiteurs. La barre montre la part de chaque ligne par rapport à la première.`,
    carte: t`Plus un pays est foncé, plus il a envoyé de visiteurs. La liste des pays donne les mêmes chiffres.`,
    pages_en_baisse: t`Pages dont le nombre de visiteurs a le plus baissé par rapport à la période précédente de même durée.`,
    simulateur: t`Estimation : visiteurs de la période × taux de conversion × valeur d'une conversion. Ce n'est pas une mesure.`,
  };
  return { dimensions, aides };
}

/** Recherche qui porte la vue : site courant, période, comparaison et filtres de la vue. */
const rechercheDe = (vue: Vue, site?: string): Recherche => ({ site, periode: vue.periode, comparer: vue.comparer, filtres: vue.filtres });

function BlocCadre({ titre, aide, children }: { titre: ReactNode; aide: string; children: ReactNode }) {
  return (
    <Cadre titre={titre}>
      {children}
      <details className="mt-4 text-xs text-muted-foreground">
        <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold text-foreground">
          <Trans>Comprendre ce bloc</Trans>
        </summary>
        <p className="mt-1 max-w-prose leading-5">{aide}</p>
      </details>
    </Cadre>
  );
}

function Chiffres({ r, aide }: { r: Recherche; aide: string }) {
  const { t } = useLingui();
  const q = useStats(r);
  if (q.isPending) return <Squelette lignes={2} />;
  if (q.isError) return <Erreur message={q.error.message} />;
  const { totaux, precedent } = q.data;
  const cases = [
    { l: t`Visiteurs`, v: nombre(totaux.visiteurs), e: ecart(totaux.visiteurs, precedent?.visiteurs) },
    { l: t`Pages vues`, v: nombre(totaux.pv), e: ecart(totaux.pv, precedent?.pv) },
    { l: t`Visites d'une page`, v: pourcent(totaux.rebond), e: null },
    { l: t`Lecture moyenne`, v: duree(totaux.duree), e: null },
  ];
  return (
    <BlocCadre titre={<Trans>Chiffres clés</Trans>} aide={aide}>
      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cases.map((c) => (
          <div key={c.l}>
            <dt className="text-xs font-medium text-muted-foreground">{c.l}</dt>
            <dd className="mt-1 font-heading text-2xl font-bold tabular text-foreground">{c.v}</dd>
            {c.e !== null && (
              <dd className={`text-xs font-semibold ${c.e >= 0 ? "text-success" : "text-destructive"}`}>
                {c.e >= 0 ? "+" : "−"}
                {pourcent(Math.abs(c.e))} <span className="font-normal text-muted-foreground">{t`sur la période précédente`}</span>
              </dd>
            )}
          </div>
        ))}
      </dl>
    </BlocCadre>
  );
}

function BlocCourbe({ r, mesure, aide }: { r: Recherche; mesure: "visiteurs" | "pv"; aide: string }) {
  const q = useStats(r);
  return (
    <BlocCadre titre={mesure === "pv" ? <Trans>Pages vues par jour</Trans> : <Trans>Visiteurs par jour</Trans>} aide={aide}>
      {q.isPending ? <Squelette lignes={5} /> : q.isError ? <Erreur message={q.error.message} /> : <Courbe serie={q.data.serie} precedente={q.data.seriePrecedente} mesure={mesure} />}
    </BlocCadre>
  );
}

function Liste({ lignes, dimension }: { lignes: { valeur: string; visiteurs: number; note?: string }[]; dimension: DimensionTop }) {
  const max = Math.max(1, ...lignes.map((l) => l.visiteurs));
  return (
    <ul className="space-y-1.5">
      {lignes.map((l) => (
        <li key={l.valeur} className="relative flex items-center justify-between gap-3 overflow-hidden rounded-md px-3 py-2 text-sm">
          <span className="absolute inset-y-0 left-0 rounded-md bg-primary/10" style={{ width: `${(l.visiteurs / max) * 100}%` }} aria-hidden="true" />
          <span className="relative min-w-0 truncate text-foreground">{dimension === "pays" ? nomPays(l.valeur) : l.valeur || "-"}</span>
          <span className="relative shrink-0 font-semibold tabular text-foreground">
            {nombre(l.visiteurs)}
            {l.note ? <span className="ml-2 text-xs font-medium text-destructive">{l.note}</span> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

function BlocClassement({ r, dimension, limite, titre, aide }: { r: Recherche; dimension: DimensionTop; limite: number; titre: string; aide: string }) {
  const { t } = useLingui();
  const q = useTop(r, dimension, limite);
  return (
    <BlocCadre titre={titre} aide={aide}>
      {q.isPending ? <Squelette lignes={5} /> : q.isError ? <Erreur message={q.error.message} /> : !q.data.lignes.length ? <Vide icone={Sparkles} titre={t`Aucune donnée sur la période`} /> : <Liste lignes={q.data.lignes} dimension={dimension} />}
    </BlocCadre>
  );
}

function BlocCarte({ r, aide }: { r: Recherche; aide: string }) {
  const q = useTop(r, "pays", 250);
  return (
    <BlocCadre titre={<Trans>Visiteurs par pays</Trans>} aide={aide}>
      {q.isPending ? (
        <Squelette lignes={5} />
      ) : q.isError ? (
        <Erreur message={q.error.message} />
      ) : (
        <Suspense fallback={<Squelette lignes={5} />}>
          <Carte lignes={q.data.lignes} filtrer={() => undefined} />
        </Suspense>
      )}
    </BlocCadre>
  );
}

/** Période précédente de même durée, en dates explicites. */
function precedente(r: Recherche): Recherche {
  const { de, a } = bornes(r);
  const n = Math.round((Date.parse(a) - Date.parse(de)) / 86400_000) + 1;
  return { ...r, periode: "perso", de: decaler(de, -n), a: decaler(de, -1), comparer: false };
}

function BlocBaisse({ r, aide }: { r: Recherche; aide: string }) {
  const { t } = useLingui();
  const actuel = useTop(r, "page", 60);
  const avant = useTop(precedente(r), "page", 60);
  if (actuel.isPending || avant.isPending) return <Squelette lignes={5} />;
  if (actuel.isError || avant.isError) return <Erreur message={(actuel.error ?? avant.error)?.message ?? ""} />;
  const ici = new Map(actuel.data.lignes.map((l) => [l.valeur, l.visiteurs]));
  const baisses = avant.data.lignes
    .map((l) => ({ valeur: l.valeur, avant: l.visiteurs, maintenant: ici.get(l.valeur) ?? 0 }))
    .filter((l) => l.maintenant < l.avant)
    .sort((x, y) => y.avant - y.maintenant - (x.avant - x.maintenant))
    .slice(0, 8)
    .map((l) => ({ valeur: l.valeur, visiteurs: l.maintenant, note: `−${nombre(l.avant - l.maintenant)}` }));
  return (
    <BlocCadre titre={<Trans>Pages en baisse</Trans>} aide={aide}>
      {baisses.length ? <Liste lignes={baisses} dimension="page" /> : <Vide icone={Check} titre={t`Aucune page en baisse sur la période`} />}
    </BlocCadre>
  );
}

function BlocSimulateur({ r, aide }: { r: Recherche; aide: string }) {
  const { t } = useLingui();
  const q = useStats(r);
  const [taux, setTaux] = useState(2);
  const [valeur, setValeur] = useState(50);
  const visiteurs = q.data?.totaux.visiteurs ?? 0;
  const conversions = Math.round((visiteurs * taux) / 100);
  return (
    <BlocCadre titre={<Trans>Simulateur de conversions</Trans>} aide={aide}>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="text-sm">
          <span className="mb-1 block font-semibold text-foreground">{t`Taux de conversion (%)`}</span>
          <input type="number" min={0} max={100} step={0.1} value={taux} onChange={(e) => setTaux(Math.min(100, Math.max(0, Number(e.target.value) || 0)))} className="min-h-11 w-full rounded-lg border border-muted-foreground bg-background px-3" />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-semibold text-foreground">{t`Valeur d'une conversion (€)`}</span>
          <input type="number" min={0} step={1} value={valeur} onChange={(e) => setValeur(Math.max(0, Number(e.target.value) || 0))} className="min-h-11 w-full rounded-lg border border-muted-foreground bg-background px-3" />
        </label>
        <output className="rounded-lg bg-sunken p-3 text-sm" aria-live="polite">
          <span className="block text-muted-foreground">{t`Sur ${nombre(visiteurs)} visiteurs`}</span>
          <span className="block font-heading text-lg font-bold text-foreground">{t`${nombre(conversions)} conversions`}</span>
          <span className="block font-semibold text-foreground">{new Intl.NumberFormat(undefined, { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(conversions * valeur)}</span>
        </output>
      </div>
    </BlocCadre>
  );
}

function VueGeneree({ vue, site }: { vue: Vue; site?: string }) {
  const { dimensions, aides } = useLibelles();
  const r = rechercheDe(vue, site);
  return (
    <div className="space-y-4">
      {vue.blocs.map((b, i) => {
        const cle = `${b.type}-${i}`;
        switch (b.type) {
          case "chiffres":
            return <Chiffres key={cle} r={r} aide={aides.chiffres} />;
          case "courbe":
            return <BlocCourbe key={cle} r={r} mesure={b.mesure} aide={aides.courbe} />;
          case "classement":
            return <BlocClassement key={cle} r={r} dimension={b.dimension} limite={b.limite} titre={dimensions[b.dimension]} aide={aides.classement} />;
          case "carte":
            return <BlocCarte key={cle} r={r} aide={aides.carte} />;
          case "pages_en_baisse":
            return <BlocBaisse key={cle} r={r} aide={aides.pages_en_baisse} />;
          case "simulateur":
            return <BlocSimulateur key={cle} r={r} aide={aides.simulateur} />;
        }
      })}
    </div>
  );
}

function Resume({ r }: { r: Recherche }) {
  const { t, i18n } = useLingui();
  const client = useQueryClient();
  const [etat, setEtat] = useState<{ texte: string; source: string } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [encours, setEncours] = useState(false);
  const lancer = async (rr: Recherche) => {
    setEncours(true);
    setErreur(null);
    try {
      const rep = await resumerPeriode(rr, i18n.locale);
      setEtat(rep);
      client.setQueryData(["ia-quota"], rep.quota);
    } catch (e) {
      setErreur((e as Error).message);
    } finally {
      setEncours(false);
    }
  };
  return (
    <Cadre titre={<Trans>Résumé rédigé</Trans>}>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="bouton-bord" onClick={() => lancer(r)} disabled={encours}>
          <Wand2 className="h-4 w-4" aria-hidden="true" />
          <Trans>Résumer la période affichée</Trans>
        </button>
        <button type="button" className="bouton-bord" onClick={() => lancer({ ...r, periode: "7j", de: undefined, a: undefined })} disabled={encours}>
          <Trans>Rapport de la semaine</Trans>
        </button>
      </div>
      <div aria-live="polite" className="mt-4">
        {encours && <Squelette lignes={2} />}
        {erreur && <Erreur message={erreur} />}
        {etat && !encours && (
          <>
            <p className="max-w-prose text-[15px] leading-7 text-foreground">{etat.texte}</p>
            <p className="mt-2 text-xs text-muted-foreground">
              {etat.source === "ia" ? t`Rédigé par l'IA ; chaque nombre a été vérifié dans vos données.` : t`Rédigé automatiquement à partir de vos données, sans IA.`}
            </p>
          </>
        )}
      </div>
    </Cadre>
  );
}

/** Explication d'un jour : écarts calculés par le serveur, phrase rédigée par l'IA et vérifiée. */
function ExpliquerJour({ r }: { r: Recherche }) {
  const { t, i18n } = useLingui();
  const client = useQueryClient();
  const stats = useStats({ ...r, comparer: false });
  const serie = stats.data?.serie ?? [];
  const pic = serie.reduce<(typeof serie)[number] | null>((m, p) => (!m || p.visiteurs > m.visiteurs ? p : m), null);
  const [jour, setJour] = useState("");
  const [rep, setRep] = useState<ExplicationJour | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [encours, setEncours] = useState(false);
  const choisi = jour || pic?.jour || "";
  const noms = { provenance: t`Provenance`, page: t`Page`, pays: t`Pays` };
  const lancer = async () => {
    if (!choisi) return;
    setEncours(true);
    setErreur(null);
    try {
      const r2 = await expliquerJour(r, choisi, i18n.locale);
      setRep(r2);
      client.setQueryData(["ia-quota"], r2.quota);
    } catch (e) {
      setErreur((e as Error).message);
    } finally {
      setEncours(false);
    }
  };
  return (
    <Cadre titre={<Trans>Expliquer un jour</Trans>}>
      <p className="max-w-prose text-sm text-muted-foreground">
        <Trans>Pourquoi un jour a-t-il eu plus, ou moins, de visiteurs que d'habitude ? Le jour est comparé à la moyenne des 14 jours précédents.</Trans>
      </p>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <label className="text-sm">
          <span className="mb-1 block font-semibold text-foreground">{t`Jour`}</span>
          <input type="date" value={choisi} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setJour(e.target.value)} className="min-h-11 rounded-lg border border-muted-foreground bg-background px-3" />
        </label>
        <button type="button" className="bouton-bord" onClick={lancer} disabled={encours || !choisi}>
          <Wand2 className="h-4 w-4" aria-hidden="true" />
          <Trans>Expliquer</Trans>
        </button>
        {pic && !jour && <span className="pb-3 text-xs text-muted-foreground">{t`Jour le plus fréquenté de la période : ${jourLong(pic.jour)}`}</span>}
      </div>
      <div aria-live="polite" className="mt-4">
        {encours && <Squelette lignes={3} />}
        {erreur && <Erreur message={erreur} />}
        {rep && !encours && (
          <>
            <p className="max-w-prose text-[15px] leading-7 text-foreground">{rep.texte}</p>
            {rep.contributions.length > 0 && (
              <ul className="mt-3 space-y-1 text-sm">
                {rep.contributions.map((c) => {
                  const e = c.jour - c.habituel;
                  return (
                    <li key={`${c.dimension}-${c.valeur}`} className="flex flex-wrap justify-between gap-2 border-b border-border py-1.5">
                      <span className="text-foreground">
                        <span className="text-muted-foreground">{noms[c.dimension]} · </span>
                        {c.dimension === "pays" ? nomPays(c.valeur) : c.valeur || "-"}
                      </span>
                      <span className={`font-semibold tabular ${e >= 0 ? "text-success" : "text-destructive"}`}>
                        {e >= 0 ? "+" : "−"}
                        {nombre(Math.abs(e))} <span className="font-normal text-muted-foreground">{t`(habituel : ${nombre(c.habituel)})`}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="mt-2 text-xs text-muted-foreground">
              {rep.source === "ia" ? t`Rédigé par l'IA ; chaque nombre a été vérifié dans vos données.` : t`Rédigé automatiquement à partir de vos données, sans IA.`}
            </p>
          </>
        )}
      </div>
    </Cadre>
  );
}

function Suggestions({ r, choisir }: { r: Recherche; choisir: (q: string) => void }) {
  const { t } = useLingui();
  const pages = useTop({ ...r, filtres: undefined }, "page", 3);
  const premiere = pages.data?.lignes.find((l) => l.valeur && l.valeur !== "/")?.valeur;
  const liste = [
    t`D'où viennent mes visiteurs cette semaine ?`,
    premiere ? t`Comment évolue ${premiere} sur 90 jours ?` : t`Quelles pages sont les plus lues ce mois-ci ?`,
    t`Quelles pages perdent des visiteurs ?`,
    t`Dans quels pays sont mes visiteurs ?`,
    t`Combien rapporterait un taux de conversion de 3 % ?`,
  ];
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={t`Questions suggérées`}>
      {liste.map((q) => (
        <button key={q} type="button" onClick={() => choisir(q)} className="min-h-11 rounded-full border border-border bg-card px-4 text-left text-sm text-foreground transition-colors hover:border-primary hover:text-primary">
          {q}
        </button>
      ))}
    </div>
  );
}

export default function Assistant() {
  const { t, i18n } = useLingui();
  const r = useRecherche();
  const session = useSession();
  const quota = useQuotaIA();
  const client = useQueryClient();
  const [question, setQuestion] = useState("");
  const [resultat, setResultat] = useState<{ question: string; vue: Vue; source: "ia" | "repli" } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [encours, setEncours] = useState(false);
  const [vues, setVues] = useState<Enregistree[]>(lireVues);
  const [copie, setCopie] = useState(false);
  const admin = !!session.data && session.data.acces === "*";
  const journal = useJournalIA(admin);

  // Vue partagée par lien (?vue=…) : revalidée par le catalogue avant affichage.
  useEffect(() => {
    const code = new URLSearchParams(location.search).get("vue");
    const vue = code ? decoderVue(code) : null;
    if (vue) setResultat({ question: vue.titre, vue, source: "repli" });
  }, []);

  const memoriser = (liste: Enregistree[]) => {
    setVues(liste);
    try {
      localStorage.setItem(CLE_VUES, JSON.stringify(liste));
    } catch {
      /* stockage indisponible */
    }
  };

  const demander = async (q: string) => {
    const texte = q.trim();
    if (texte.length < 3) return;
    setQuestion(texte);
    setEncours(true);
    setErreur(null);
    try {
      const rep = await composerVue(texte, r, i18n.locale);
      setResultat({ question: texte, vue: rep.vue, source: rep.source });
      client.setQueryData(["ia-quota"], rep.quota);
    } catch (e) {
      setErreur((e as Error).message);
    } finally {
      setEncours(false);
    }
  };

  const soumettre = (e: FormEvent) => {
    e.preventDefault();
    demander(question);
  };

  const lien = useMemo(() => (resultat ? `${location.origin}${BASE_APP}/assistant?vue=${encoderVue(resultat.vue)}${r.site ? `&site=${encodeURIComponent(r.site)}` : ""}` : ""), [resultat, r.site]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">
          <Trans>Assistant</Trans>
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          <Trans>Posez une question sur votre audience : l'assistant assemble la vue qui y répond, à partir des composants du tableau de bord. Les chiffres viennent toujours de vos données.</Trans>
        </p>
      </div>

      <form onSubmit={soumettre} className="rounded-xl border border-border bg-card p-4 shadow-e1 sm:p-5">
        <label htmlFor="question-ia" className="mb-2 block font-heading text-sm font-semibold text-foreground">
          <Trans>Votre question</Trans>
        </label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            id="question-ia"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={500}
            placeholder={t`Ex. : d'où viennent les visiteurs de /tarifs/ cette semaine ?`}
            className="min-h-12 flex-1 rounded-xl border border-muted-foreground bg-background px-4 text-[15px] text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
            aria-describedby="quota-ia"
          />
          <button type="submit" className="bouton-plein" disabled={encours || question.trim().length < 3}>
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <Trans>Composer la vue</Trans>
          </button>
        </div>
        <p id="quota-ia" className="mt-2 text-xs text-muted-foreground">
          {quota.data?.actif
            ? t`Questions traitées par l'IA restantes aujourd'hui : ${quota.data.restant} sur ${quota.data.total}. Au-delà, les vues sont composées par mots-clés.`
            : t`Sur cette installation, les vues sont composées par mots-clés, sans IA.`}
        </p>
        <div className="mt-4">
          <Suggestions r={r} choisir={demander} />
        </div>
      </form>

      {vues.length > 0 && (
        <section aria-labelledby="t-vues">
          <h2 id="t-vues" className="mb-2 font-heading text-sm font-semibold text-foreground">
            <Trans>Vues enregistrées</Trans>
          </h2>
          <ul className="flex flex-wrap gap-2">
            {vues.map((v, i) => (
              <li key={`${v.question}-${i}`} className="flex items-center rounded-full border border-border bg-card">
                <button type="button" className="min-h-11 px-4 text-sm text-foreground hover:text-primary" onClick={() => setResultat({ question: v.question, vue: v.vue, source: "repli" })}>
                  {v.vue.titre}
                </button>
                <button type="button" className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:text-destructive" aria-label={t`Retirer la vue ${v.vue.titre}`} onClick={() => memoriser(vues.filter((_, j) => j !== i))}>
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div aria-live="polite">
        {encours && <Squelette lignes={6} />}
        {erreur && <Erreur message={erreur} reessayer={() => demander(question)} />}
      </div>

      {resultat && !encours && (
        <section aria-labelledby="t-vue" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="t-vue" className="text-xl font-bold text-foreground">
                {resultat.vue.titre}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {resultat.source === "ia" ? t`Vue composée par l'IA à partir du catalogue de composants.` : t`Vue composée par mots-clés.`}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="bouton-bord"
                onClick={() => memoriser([{ question: resultat.question, vue: resultat.vue }, ...vues.filter((v) => v.vue.titre !== resultat.vue.titre)].slice(0, VUES_MAX))}
              >
                <Bookmark className="h-4 w-4" aria-hidden="true" />
                <Trans>Enregistrer</Trans>
              </button>
              <button
                type="button"
                className="bouton-bord"
                onClick={async () => {
                  await navigator.clipboard?.writeText(lien);
                  setCopie(true);
                  setTimeout(() => setCopie(false), 1800);
                }}
              >
                <Link2 className="h-4 w-4" aria-hidden="true" />
                {copie ? <Trans>Lien copié</Trans> : <Trans>Copier le lien</Trans>}
              </button>
            </div>
          </div>
          <VueGeneree vue={resultat.vue} site={r.site} />
        </section>
      )}

      <Resume r={r} />

      <ExpliquerJour r={r} />

      {admin && (
        <Cadre titre={<Trans>Journal des questions</Trans>}>
          {journal.isPending ? (
            <Squelette lignes={4} />
          ) : journal.isError ? (
            <Erreur message={journal.error.message} />
          ) : !journal.data.lignes.length ? (
            <Vide icone={Sparkles} titre={t`Aucune question pour le moment`} />
          ) : (
            <ul className="divide-y divide-border text-sm">
              {journal.data.lignes.map((l) => (
                <li key={l.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <span className="text-foreground">{l.question}</span>
                  <span className="text-xs text-muted-foreground">
                    {dateHeure(l.date)} · {l.genre === "resume" ? t`résumé` : t`vue`} · {l.source === "ia" ? t`IA` : t`mots-clés`} · {l.acces === "public" ? t`démonstration` : l.acces}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Cadre>
      )}
    </div>
  );
}
