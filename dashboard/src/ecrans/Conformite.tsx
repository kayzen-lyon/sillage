// Conformité : fiche du registre des traitements et paragraphe de confidentialité générés
// à partir de la configuration réelle, vérificateur d'installation, durée de conservation,
// suppression de données et journal d'audit (administrateur). Imprimable pour un DPO.
import { Trans, useLingui } from "@lingui/react/macro";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, CircleCheck, CircleX, Copy, Printer, ShieldCheck, Trash2 } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { lireApi, useSession } from "../api";
import { chemin } from "../base";
import { Erreur, Squelette } from "../composants/Etats";
import { Cadre } from "../composants/Panneau";
import { useRecherche } from "../etat";
import { dateHeure } from "../format";
import { aujourdhui, decaler } from "../recherche";

interface Rubrique {
  rubrique: string;
  contenu: string;
}

interface Donnees {
  configuration: { conservation: number; entreprises: boolean; contact: boolean; ia: boolean; vitesse: boolean; comportement: boolean };
  registre: { fr: Rubrique[]; en: Rubrique[] };
  paragraphe: { fr: string; en: string };
  modifiable: boolean;
  audit: { date: string; action: string; detail: string }[];
}

interface Verification {
  statut: number;
  balise: boolean;
  bonneAdresse: boolean;
  differee: boolean;
  consentement: boolean;
  modules: string[];
  cookies: string[];
  traceurs: string[];
}

async function envoyer(methode: "POST", route: string, corps: unknown): Promise<Record<string, unknown>> {
  const r = await fetch(chemin(`/api/${route}`), { method: methode, credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(corps) });
  const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
  if (!r.ok) throw new Error(typeof j.erreur === "string" ? j.erreur : `Erreur ${r.status}`);
  return j;
}

function Copier({ texte }: { texte: string }) {
  const { t } = useLingui();
  const [fait, setFait] = useState(false);
  return (
    <button
      type="button"
      className="bouton-bord print:hidden"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(texte);
          setFait(true);
          setTimeout(() => setFait(false), 2000);
        } catch {
          /* presse-papiers refusé : le texte reste sélectionnable */
        }
      }}
    >
      {fait ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
      {fait ? t`Copié` : t`Copier le paragraphe`}
    </button>
  );
}

function Verificateur({ sites }: { sites: string[] }) {
  const { t } = useLingui();
  const [url, setUrl] = useState(sites[0] ? `https://${sites[0]}/` : "https://");
  const [res, setRes] = useState<Verification | string | null>(null);
  const [encours, setEncours] = useState(false);
  const verifier = async (e: FormEvent) => {
    e.preventDefault();
    setEncours(true);
    try {
      setRes(await lireApi<Verification>("verifier", new URLSearchParams({ url })));
    } catch (err) {
      setRes(err instanceof Error ? err.message : t`Vérification impossible.`);
    } finally {
      setEncours(false);
    }
  };
  const ligne = (ok: boolean, texte: string) => (
    <li className="flex items-start gap-2">
      {ok ? <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" /> : <CircleX className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />}
      <span className="text-foreground">
        <span className="sr-only">{ok ? t`Correct :` : t`À corriger :`} </span>
        {texte}
      </span>
    </li>
  );
  return (
    <Cadre titre={<Trans>Vérifier l'installation</Trans>} className="print:hidden">
      <p className="mb-3 max-w-prose text-sm text-muted-foreground">
        <Trans>Sillage relit une page de votre site et dit si la balise est bien posée, quels cookies la page dépose elle-même et quels autres traceurs elle charge.</Trans>
      </p>
      <form onSubmit={verifier} className="flex flex-wrap gap-2">
        <label className="sr-only" htmlFor="url-verifier">{t`Adresse de la page`}</label>
        <input id="url-verifier" type="url" required value={url} onChange={(e) => setUrl(e.target.value)} className="min-h-11 min-w-[260px] flex-1 rounded-lg border border-muted-foreground bg-background px-3 font-mono text-sm text-foreground" />
        <button type="submit" className="bouton-plein" disabled={encours}>
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          {encours ? t`Vérification…` : t`Vérifier`}
        </button>
      </form>
      <div aria-live="polite" className="mt-4">
        {typeof res === "string" && <p className="text-sm text-destructive">{res}</p>}
        {res && typeof res !== "string" && (
          <ul className="space-y-1 text-sm">
            {ligne(res.statut >= 200 && res.statut < 400, t`La page répond (code ${res.statut})`)}
            {ligne(res.balise, res.balise ? t`Balise Sillage trouvée` : t`Balise Sillage absente de cette page`)}
            {res.balise && ligne(res.bonneAdresse, res.bonneAdresse ? t`Elle pointe vers cette installation` : t`Elle pointe vers une autre adresse que cette installation`)}
            {res.balise && ligne(res.differee, res.differee ? t`Chargement différé (defer) : la page n'est pas ralentie` : t`Ajoutez defer à la balise pour ne pas ralentir la page`)}
            <li className="text-muted-foreground">
              {res.modules.length ? t`Modules facultatifs présents : ${res.modules.join(", ")}` : t`Aucun module facultatif (c.js, v.js)`}
              {res.consentement && ` · ${t`mode « avec consentement » actif`}`}
            </li>
            <li className="text-muted-foreground">{res.cookies.length ? t`Cookies déposés par la page elle-même (pas par Sillage) : ${res.cookies.join(", ")}` : t`La page ne dépose aucun cookie à l'affichage.`}</li>
            {res.traceurs.length > 0 && <li className="font-semibold text-attention">{t`Autres traceurs chargés, qui demandent en général un consentement : ${res.traceurs.join(", ")}`}</li>}
          </ul>
        )}
      </div>
    </Cadre>
  );
}

function Reglages({ d }: { d: Donnees }) {
  const { t } = useLingui();
  const client = useQueryClient();
  const session = useSession();
  const sites = session.data?.sites ?? [];
  const [mois, setMois] = useState(String(d.configuration.conservation));
  const [message, setMessage] = useState("");
  const [sup, setSup] = useState({ site: sites[0] ?? "", de: decaler(aujourdhui(), -7), a: aujourdhui(), page: "" });
  const confirmation = useRef<HTMLDialogElement>(null);
  const [resultat, setResultat] = useState("");
  const enregistrer = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await envoyer("POST", "conformite/conservation", { mois: Number(mois) });
      setMessage(t`Durée enregistrée : elle s'applique à la prochaine purge, cette nuit.`);
      client.invalidateQueries({ queryKey: ["conformite"] });
    } catch (err) {
      setMessage(err instanceof Error ? err.message : t`Enregistrement impossible.`);
    }
  };
  const effacer = async () => {
    confirmation.current?.close();
    try {
      const r = await envoyer("POST", "donnees/supprimer", { ...sup, page: sup.page || undefined });
      setResultat(t`${String(r.lignes)} lignes effacées.`);
      client.invalidateQueries();
    } catch (err) {
      setResultat(err instanceof Error ? err.message : t`Suppression impossible.`);
    }
  };
  const champ = "min-h-11 rounded-lg border border-muted-foreground bg-background px-3 text-sm text-foreground";
  return (
    <div className="grid gap-6 lg:grid-cols-2 print:hidden">
      <Cadre titre={<Trans>Durée de conservation</Trans>}>
        <form onSubmit={enregistrer} className="flex flex-wrap items-end gap-3">
          <label className="text-sm">
            <span className="mb-1 block font-semibold text-foreground">{t`Pages vues et événements, en mois`}</span>
            <input type="number" min={1} max={25} required value={mois} onChange={(e) => setMois(e.target.value)} className={`${champ} w-28`} />
          </label>
          <button type="submit" className="bouton-plein">
            <Trans>Enregistrer</Trans>
          </button>
        </form>
        <p className="mt-2 max-w-prose text-xs text-muted-foreground">
          <Trans>La CNIL recommande 13 mois au plus pour les données brutes et 25 mois pour les statistiques. Les totaux par jour, sans empreinte, restent gardés 25 mois.</Trans>
        </p>
        {message && (
          <p role="status" className="mt-2 text-sm text-foreground">
            {message}
          </p>
        )}
      </Cadre>
      <Cadre titre={<Trans>Supprimer des données</Trans>}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            confirmation.current?.showModal();
          }}
          className="grid gap-3 sm:grid-cols-2"
        >
          <label className="text-sm sm:col-span-2">
            <span className="mb-1 block font-semibold text-foreground">{t`Site`}</span>
            <select value={sup.site} onChange={(e) => setSup({ ...sup, site: e.target.value })} className={`${champ} w-full`}>
              {sites.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-semibold text-foreground">{t`Du`}</span>
            <input type="date" required value={sup.de} onChange={(e) => setSup({ ...sup, de: e.target.value })} className={`${champ} w-full`} />
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-semibold text-foreground">{t`Au`}</span>
            <input type="date" required value={sup.a} onChange={(e) => setSup({ ...sup, a: e.target.value })} className={`${champ} w-full`} />
          </label>
          <label className="text-sm sm:col-span-2">
            <span className="mb-1 block font-semibold text-foreground">{t`Page seulement (facultatif)`}</span>
            <input value={sup.page} onChange={(e) => setSup({ ...sup, page: e.target.value })} placeholder="/compte/" className={`${champ} w-full font-mono`} />
          </label>
          <div className="sm:col-span-2">
            <button type="submit" className="bouton-bord text-destructive">
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <Trans>Supprimer ces données</Trans>
            </button>
          </div>
        </form>
        {resultat && (
          <p role="status" className="mt-2 text-sm text-foreground">
            {resultat}
          </p>
        )}
        <dialog ref={confirmation} aria-labelledby="titre-suppression" className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-border bg-card p-6 text-foreground shadow-e3 backdrop:bg-black/60">
          <h2 id="titre-suppression" className="font-heading text-lg font-bold">
            <Trans>Supprimer définitivement ?</Trans>
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {sup.page
              ? t`Les pages vues, événements et mesures de ${sup.page} sur ${sup.site}, du ${sup.de} au ${sup.a}, seront effacés. Cette action ne peut pas être annulée.`
              : t`Toutes les données de ${sup.site} du ${sup.de} au ${sup.a} seront effacées, totaux par jour compris. Cette action ne peut pas être annulée.`}
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" className="bouton-bord" onClick={() => confirmation.current?.close()}>
              <Trans>Annuler</Trans>
            </button>
            <button type="button" className="bouton-plein bg-destructive" onClick={effacer}>
              <Trans>Supprimer</Trans>
            </button>
          </div>
        </dialog>
      </Cadre>
    </div>
  );
}

export default function Conformite() {
  const { t, i18n } = useLingui();
  const r = useRecherche();
  const session = useSession();
  const langue = i18n.locale.startsWith("en") ? "en" : "fr";
  const q = useQuery({ queryKey: ["conformite", r.site], queryFn: () => lireApi<Donnees>("conformite"), staleTime: 60_000 });
  const sites = session.data?.sites ?? [];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            <Trans>Conformité</Trans>
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            <Trans>Documents générés à partir de la configuration réelle de cette installation. Ils décrivent l'outil et ne remplacent pas l'avis d'un juriste ou de votre DPO.</Trans>
          </p>
        </div>
        <button type="button" className="bouton-bord print:hidden" onClick={() => window.print()}>
          <Printer className="h-4 w-4" aria-hidden="true" />
          <Trans>Imprimer le dossier pour le DPO</Trans>
        </button>
      </div>
      {q.isPending ? (
        <Squelette lignes={8} />
      ) : q.isError ? (
        <Erreur message={q.error.message} reessayer={() => q.refetch()} />
      ) : (
        <>
          <Cadre titre={<Trans>Fiche du registre des traitements (article 30 du RGPD)</Trans>}>
            <dl className="divide-y divide-border text-sm">
              {q.data.registre[langue].map((x) => (
                <div key={x.rubrique} className="grid gap-1 py-2.5 sm:grid-cols-[220px_1fr] sm:gap-4">
                  <dt className="font-semibold text-foreground">{x.rubrique}</dt>
                  <dd className="text-muted-foreground">{x.contenu}</dd>
                </div>
              ))}
            </dl>
          </Cadre>
          <Cadre titre={<Trans>Paragraphe pour votre politique de confidentialité</Trans>} actions={<Copier texte={q.data.paragraphe[langue]} />}>
            <blockquote className="max-w-prose border-l-0 text-sm leading-relaxed text-foreground">{q.data.paragraphe[langue]}</blockquote>
            <p className="mt-3 text-xs text-muted-foreground print:hidden">
              <Trans>Placez-le avec le bouton d'opposition décrit dans la documentation (docs/confidentialite.md). L'autre langue s'obtient en changeant la langue de l'interface.</Trans>
            </p>
          </Cadre>
          {session.data?.acces !== "public" && <Verificateur sites={sites} />}
          {q.data.modifiable && <Reglages d={q.data} />}
          {q.data.modifiable && (
            <Cadre titre={<Trans>Journal d'audit</Trans>}>
              {!q.data.audit.length ? (
                <p className="text-sm text-muted-foreground">
                  <Trans>Aucune action enregistrée pour le moment.</Trans>
                </p>
              ) : (
                <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={t`Journal d'audit`}>
                  <table className="w-full min-w-[520px] text-sm">
                    <thead className="text-left text-xs text-muted-foreground">
                      <tr>
                        <th scope="col" className="py-2 font-semibold"><Trans>Date</Trans></th>
                        <th scope="col" className="py-2 font-semibold"><Trans>Action</Trans></th>
                        <th scope="col" className="py-2 font-semibold"><Trans>Détail</Trans></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {q.data.audit.map((a, i) => (
                        <tr key={`${a.date}-${i}`}>
                          <td className="whitespace-nowrap py-2 text-muted-foreground">{dateHeure(a.date)}</td>
                          <td className={`py-2 font-semibold ${a.action === "connexion refusée" ? "text-destructive" : "text-foreground"}`}>{a.action}</td>
                          <td className="py-2 text-muted-foreground">{a.detail}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Cadre>
          )}
        </>
      )}
    </div>
  );
}
