// Objectifs : définis ici, sans toucher au site. Une conversion est un visiteur du jour qui
// atteint une page ou déclenche un événement déjà mesuré par la balise. Le taux, la valeur
// en euros, la cible du mois et l'origine des conversions sont calculés par le Worker.
import { Trans, useLingui } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Plus, Target, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { TYPES_EVENEMENT } from "../../../shared/types";
import { creerObjectif, supprimerObjectif, useObjectifs, useOrigines, useRevenus, useSession, type ObjectifVu } from "../api";
import { Erreur, Squelette, Vide } from "../composants/Etats";
import { Cadre } from "../composants/Panneau";
import { useRecherche } from "../etat";
import { ecart, nombre, pourcent } from "../format";
import type { Recherche } from "../recherche";

const euros = (centimes: number) => new Intl.NumberFormat(undefined, { style: "currency", currency: "EUR", maximumFractionDigits: centimes % 100 ? 2 : 0 }).format(centimes / 100);

function useLibellesEvenement() {
  const { t } = useLingui();
  return {
    sortant: t`Clic vers un autre site`,
    telechargement: t`Téléchargement`,
    formulaire: t`Formulaire envoyé`,
    telephone: t`Clic sur un téléphone`,
    email: t`Clic sur une adresse e-mail`,
    objectif: t`Objectif data-sillage`,
    erreur: t`Erreur JavaScript`,
    achat: t`Achat`,
    recherche: t`Recherche sur le site`,
    introuvable: t`Page introuvable`,
    abandon: t`Formulaire abandonné`,
    lien: t`Lien interne suivi`,
    clic: t`Clic (carte)`,
    rage: t`Clics répétés`,
    mort: t`Clic sans effet`,
    video: t`Vidéo`,
    copie: t`Copie de texte`,
    impression: t`Impression`,
    partage: t`Partage`,
  } as Record<string, string>;
}

function Origines({ r, o }: { r: Recherche; o: ObjectifVu }) {
  const { t } = useLingui();
  const q = useOrigines(r, o.id, true);
  if (q.isPending) return <Squelette lignes={3} />;
  if (q.isError) return <Erreur message={q.error.message} />;
  const liste = (titre: string, lignes: { valeur: string; conversions: number }[], vide: string) => (
    <div>
      <h4 className="mb-1 text-xs font-semibold text-foreground">{titre}</h4>
      {lignes.length ? (
        <ul className="space-y-1 text-sm">
          {lignes.map((l) => (
            <li key={l.valeur} className="flex justify-between gap-3 border-b border-border py-1">
              <span className="min-w-0 truncate text-foreground">{l.valeur || vide}</span>
              <span className="shrink-0 tabular text-foreground">{nombre(l.conversions)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">{t`Aucune conversion sur la période`}</p>
      )}
    </div>
  );
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      {liste(t`Provenance des visiteurs convertis`, q.data.provenances, t`Accès direct ou inconnu`)}
      {liste(t`Page d'entrée des visiteurs convertis`, q.data.entrees, "-")}
    </div>
  );
}

function Carte({ r, o, modifiable }: { r: Recherche; o: ObjectifVu; modifiable: boolean }) {
  const { t } = useLingui();
  const client = useQueryClient();
  const libelles = useLibellesEvenement();
  const [ouvert, setOuvert] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const taux = o.visiteurs ? o.conversions / o.visiteurs : 0;
  const [type, ...reste] = o.cible.split(":");
  const description = o.type === "page" ? t`Page ${o.cible}` : `${libelles[type] ?? type}${reste.length ? ` « ${reste.join(":")} »` : ""}`;
  const part = o.cible_mois ? Math.min(1, o.mois / o.cible_mois) : 0;
  const supprimer = async () => {
    if (!confirm(t`Supprimer l'objectif « ${o.nom} » ? Les visites ne sont pas effacées.`)) return;
    try {
      await supprimerObjectif(o.id);
      await client.invalidateQueries({ queryKey: ["objectifs"] });
    } catch (e) {
      setErreur((e as Error).message);
    }
  };
  return (
    <li className="rounded-xl border border-border bg-card p-5 shadow-e1">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-heading text-lg font-semibold text-foreground">{o.nom}</h3>
          <p className="truncate text-xs text-muted-foreground">
            {description}
            {r.site ? "" : ` · ${o.site}`}
          </p>
        </div>
        {modifiable && o.id > 0 && (
          <button type="button" onClick={supprimer} className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:text-destructive" aria-label={t`Supprimer l'objectif ${o.nom}`}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-3">
        <div>
          <dt className="text-xs text-muted-foreground">{t`Conversions`}</dt>
          <dd className="font-heading text-2xl font-bold tabular text-foreground">{nombre(o.conversions)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{t`Taux de conversion`}</dt>
          <dd className="font-heading text-2xl font-bold tabular text-foreground">{pourcent(taux)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">{t`Valeur`}</dt>
          <dd className="font-heading text-2xl font-bold tabular text-foreground">{o.valeur === null ? "-" : euros(o.valeur * o.conversions)}</dd>
        </div>
      </dl>
      {o.cible_mois !== null && (
        <div className="mt-4">
          <div className="flex justify-between text-xs">
            <span id={`jauge-${o.id}`} className="font-semibold text-foreground">{t`Cible du mois`}</span>
            <span className="tabular text-muted-foreground">{t`${nombre(o.mois)} sur ${nombre(o.cible_mois)}`}</span>
          </div>
          <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-labelledby={`jauge-${o.id}`} aria-valuemin={0} aria-valuemax={o.cible_mois} aria-valuenow={o.mois}>
            <div className={`h-full rounded-full ${part >= 1 ? "bg-success" : "bg-primary"}`} style={{ width: `${part * 100}%` }} />
          </div>
        </div>
      )}
      <button type="button" onClick={() => setOuvert((v) => !v)} aria-expanded={ouvert} className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary">
        <ChevronDown className={`h-4 w-4 transition-transform ${ouvert ? "rotate-180" : ""}`} aria-hidden="true" />
        <Trans>D'où viennent les conversions</Trans>
      </button>
      {ouvert && (
        <div className="mt-2">
          <Origines r={r} o={o} />
        </div>
      )}
      {erreur && <Erreur message={erreur} />}
    </li>
  );
}

function NouvelObjectif({ sites, siteActuel }: { sites: string[]; siteActuel?: string }) {
  const { t } = useLingui();
  const client = useQueryClient();
  const libelles = useLibellesEvenement();
  const [site, setSite] = useState(siteActuel ?? sites[0] ?? "");
  const [nom, setNom] = useState("");
  const [type, setType] = useState<"page" | "evenement">("page");
  const [page, setPage] = useState("");
  const [evenement, setEvenement] = useState("formulaire");
  const [precision, setPrecision] = useState("");
  const [valeur, setValeur] = useState("");
  const [cible, setCible] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [encours, setEncours] = useState(false);
  const champ = "min-h-11 w-full rounded-lg border border-muted-foreground bg-background px-3 text-sm text-foreground";
  const envoyer = async (e: FormEvent) => {
    e.preventDefault();
    setErreur(null);
    const euros = valeur.trim() ? Math.round(Number(valeur.replace(",", ".")) * 100) : null;
    const mois = cible.trim() ? Number(cible) : null;
    if ((euros !== null && !Number.isFinite(euros)) || (mois !== null && !Number.isInteger(mois))) {
      setErreur(t`Valeur ou cible mensuelle invalide.`);
      return;
    }
    setEncours(true);
    try {
      await creerObjectif({ site, nom, type, cible: type === "page" ? page.trim() : precision.trim() ? `${evenement}:${precision.trim()}` : evenement, valeur: euros, cible_mois: mois });
      setNom("");
      setPage("");
      setPrecision("");
      setValeur("");
      setCible("");
      await client.invalidateQueries({ queryKey: ["objectifs"] });
    } catch (err) {
      setErreur((err as Error).message);
    } finally {
      setEncours(false);
    }
  };
  return (
    <Cadre titre={<Trans>Nouvel objectif</Trans>}>
      <form onSubmit={envoyer} className="grid gap-4 md:grid-cols-2">
        {sites.length > 1 && (
          <label className="text-sm">
            <span className="mb-1 block font-semibold text-foreground">{t`Site`}</span>
            <select value={site} onChange={(e) => setSite(e.target.value)} className={champ}>
              {sites.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        )}
        <label className="text-sm">
          <span className="mb-1 block font-semibold text-foreground">{t`Nom de l'objectif`}</span>
          <input required minLength={2} maxLength={80} value={nom} onChange={(e) => setNom(e.target.value)} placeholder={t`Ex. : demande de devis`} className={champ} />
        </label>
        <fieldset className="text-sm md:col-span-2">
          <legend className="mb-1 font-semibold text-foreground">{t`Atteint quand le visiteur…`}</legend>
          <div className="flex flex-wrap gap-4">
            <label className="flex min-h-11 items-center gap-2">
              <input type="radio" name="type" checked={type === "page"} onChange={() => setType("page")} />
              {t`voit une page`}
            </label>
            <label className="flex min-h-11 items-center gap-2">
              <input type="radio" name="type" checked={type === "evenement"} onChange={() => setType("evenement")} />
              {t`déclenche un événement`}
            </label>
          </div>
        </fieldset>
        {type === "page" ? (
          <label className="text-sm md:col-span-2">
            <span className="mb-1 block font-semibold text-foreground">{t`Adresse de la page`}</span>
            <input required value={page} onChange={(e) => setPage(e.target.value)} placeholder="/merci/" className={`${champ} font-mono`} aria-describedby="aide-page" />
            <span id="aide-page" className="mt-1 block text-xs text-muted-foreground">{t`Terminez par * pour toutes les pages qui commencent ainsi, ex. /blog/*.`}</span>
          </label>
        ) : (
          <>
            <label className="text-sm">
              <span className="mb-1 block font-semibold text-foreground">{t`Événement`}</span>
              <select value={evenement} onChange={(e) => setEvenement(e.target.value)} className={champ}>
                {TYPES_EVENEMENT.filter((x) => x !== "erreur" && x !== "clic").map((x) => (
                  <option key={x} value={x}>
                    {libelles[x]}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="mb-1 block font-semibold text-foreground">{t`Précision (facultatif)`}</span>
              <input value={precision} onChange={(e) => setPrecision(e.target.value)} placeholder={t`nom du formulaire, du fichier…`} className={champ} />
            </label>
          </>
        )}
        <label className="text-sm">
          <span className="mb-1 block font-semibold text-foreground">{t`Valeur d'une conversion en € (facultatif)`}</span>
          <input inputMode="decimal" value={valeur} onChange={(e) => setValeur(e.target.value)} placeholder="150" className={champ} />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-semibold text-foreground">{t`Cible par mois (facultatif)`}</span>
          <input inputMode="numeric" value={cible} onChange={(e) => setCible(e.target.value.replace(/\D/g, ""))} placeholder="40" className={champ} />
        </label>
        <div className="md:col-span-2">
          {erreur && (
            <p role="alert" className="mb-3 text-sm text-destructive">
              {erreur}
            </p>
          )}
          <button type="submit" className="bouton-plein" disabled={encours}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <Trans>Créer l'objectif</Trans>
          </button>
        </div>
      </form>
    </Cadre>
  );
}

/** Revenus des achats envoyés par sillage.achat(montant, produit). */
function Revenus({ r }: { r: Recherche }) {
  const { t } = useLingui();
  const q = useRevenus(r);
  if (q.isPending) return <Squelette lignes={4} />;
  if (q.isError) return <Erreur message={q.error.message} />;
  const d = q.data;
  if (!d.achats)
    return (
      <Cadre titre={<Trans>Revenus</Trans>}>
        <p className="max-w-prose text-sm text-muted-foreground">
          <Trans>Aucun achat mesuré sur la période. Pour suivre vos ventes, appelez sillage.achat(montant, "produit") sur la page de confirmation de commande, par exemple sillage.achat(49.90, "Offre Essentiel").</Trans>
        </p>
      </Cadre>
    );
  const e = ecart(d.montant, d.precedent);
  const cases = [
    { l: t`Chiffre d'affaires`, v: euros(d.montant), e },
    { l: t`Achats`, v: nombre(d.achats), e: null },
    { l: t`Panier moyen`, v: euros(Math.round(d.montant / d.achats)), e: null },
    { l: t`Visiteurs qui achètent`, v: pourcent(d.visiteurs ? d.acheteurs / d.visiteurs : 0), e: null },
  ];
  return (
    <Cadre titre={<Trans>Revenus</Trans>}>
      <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cases.map((c) => (
          <div key={c.l}>
            <dt className="text-xs text-muted-foreground">{c.l}</dt>
            <dd className="font-heading text-2xl font-bold tabular text-foreground">{c.v}</dd>
            {c.e !== null && (
              <dd className={`text-xs font-semibold ${c.e >= 0 ? "text-success" : "text-destructive"}`}>
                {c.e >= 0 ? "+" : "−"}
                {pourcent(Math.abs(c.e))} <span className="font-normal text-muted-foreground">{t`sur la période précédente`}</span>
              </dd>
            )}
          </div>
        ))}
      </dl>
      {d.produits.length > 0 && (
        <div className="mt-5 overflow-x-auto" tabIndex={0} role="region" aria-label={t`Ventes par produit`}>
          <table className="w-full min-w-[420px] text-sm">
            <caption className="sr-only">{t`Ventes par produit`}</caption>
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="py-2 font-semibold"><Trans>Produit</Trans></th>
                <th scope="col" className="py-2 text-right font-semibold"><Trans>Achats</Trans></th>
                <th scope="col" className="py-2 text-right font-semibold"><Trans>Chiffre d'affaires</Trans></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {d.produits.map((p) => (
                <tr key={p.valeur}>
                  <td className="py-2 text-foreground">{p.valeur || t`Sans nom`}</td>
                  <td className="py-2 text-right tabular text-foreground">{nombre(p.achats)}</td>
                  <td className="py-2 text-right tabular text-foreground">{euros(p.montant)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Cadre>
  );
}

export default function Objectifs() {
  const { t } = useLingui();
  const r = useRecherche();
  const session = useSession();
  const q = useObjectifs(r);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">
          <Trans>Objectifs</Trans>
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          <Trans>Une conversion est un visiteur qui, dans la journée, voit une page ou déclenche un événement choisi. Les objectifs se créent ici, sans modifier le site.</Trans>
        </p>
      </div>
      {q.data && !q.data.modifiable && (
        <p className="rounded-lg border border-primary/30 bg-primary-soft px-4 py-3 text-sm text-foreground">
          <Trans>Objectifs d'exemple de la démonstration. Connectez-vous pour créer les vôtres.</Trans>
        </p>
      )}
      {q.isPending ? (
        <Squelette lignes={6} />
      ) : q.isError ? (
        <Erreur message={q.error.message} reessayer={() => q.refetch()} />
      ) : !q.data.objectifs.length ? (
        <Cadre titre={<Trans>Objectifs</Trans>}>
          <Vide icone={Target} titre={t`Aucun objectif pour le moment`} />
        </Cadre>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {q.data.objectifs.map((o) => (
            <Carte key={o.id} r={r} o={o} modifiable={q.data.modifiable} />
          ))}
        </ul>
      )}
      <Revenus r={r} />
      {q.data?.modifiable && session.data && <NouvelObjectif sites={session.data.sites} siteActuel={r.site} />}
    </div>
  );
}
