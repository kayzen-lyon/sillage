// Écrans secondaires : temps réel, entreprises, journal des visites, messages, installation, connexion.
import { chemin } from "../base";
import { Trans, useLingui } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Building2, Download, EyeOff, History, KeyRound, Mail, Radio } from "lucide-react";
import { useState } from "react";
import { connecter, DeuxiemeEtape, useEntreprises, useJournal, useMessages, useSession, useTempsReel } from "../api";
import { Erreur, Squelette, Vide } from "../composants/Etats";
import { Cadre } from "../composants/Panneau";
import { useRecherche } from "../etat";
import { dateHeure, duree, nombre, nomPays } from "../format";
import { parametres } from "../recherche";

export function TempsReel() {
  const { t } = useLingui();
  const r = useRecherche();
  const q = useTempsReel(r.site);
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[320px_1fr]">
      <h1 className="sr-only">
        <Trans>Temps réel</Trans>
      </h1>
      <Cadre titre={<Trans>En ce moment</Trans>}>
        {q.isPending ? (
          <div className="h-16 w-32 animate-pulse2 rounded bg-muted" aria-hidden="true" />
        ) : q.isError ? (
          <Erreur message={q.error.message} reessayer={() => q.refetch()} />
        ) : (
          <div aria-live="polite">
            <p className="flex items-center gap-2.5">
              <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60 motion-reduce:hidden" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-success" />
              </span>
              <span className="font-heading text-5xl font-bold text-foreground tabular">{nombre(q.data.visiteurs)}</span>
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              <Trans>visiteurs ces 30 dernières minutes. Mise à jour toutes les 30 secondes.</Trans>
            </p>
          </div>
        )}
      </Cadre>
      <Cadre titre={<Trans>Pages lues en ce moment</Trans>}>
        {q.isPending ? (
          <Squelette lignes={5} />
        ) : q.isError ? null : !q.data.pages.length ? (
          <Vide icone={Radio} titre={t`Personne en ce moment`}>
            <Trans>Les pages ouvertes ces 30 dernières minutes apparaîtront ici.</Trans>
          </Vide>
        ) : (
          <ul className="divide-y divide-border">
            {q.data.pages.map((p) => (
              <li key={p.valeur} className="flex min-h-[40px] items-center justify-between gap-4 text-sm">
                <span className="min-w-0 truncate text-foreground">{p.valeur}</span>
                <span className="shrink-0 font-semibold tabular">{nombre(p.visiteurs)}</span>
              </li>
            ))}
          </ul>
        )}
      </Cadre>
    </div>
  );
}

const EFFECTIFS: Record<string, string> = { "00": "0", "01": "1-2", "02": "3-5", "03": "6-9", "11": "10-19", "12": "20-49", "21": "50-99", "22": "100-199", "31": "200-249", "32": "250-499", "41": "500-999", "42": "1 000-1 999", "51": "2 000-4 999", "52": "5 000-9 999", "53": "10 000+" };

export function Entreprises() {
  const { t } = useLingui();
  const r = useRecherche();
  const session = useSession();
  const actif = session.data?.acces !== "public";
  const q = useEntreprises(r, actif);
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-foreground">
        <Trans>Entreprises qui vous visitent</Trans>
      </h1>
      {q.isPending ? (
        <Cadre titre={<Trans>Entreprises</Trans>}>
          <Squelette lignes={8} />
        </Cadre>
      ) : q.isError ? (
        <Erreur message={q.error.message} reessayer={() => q.refetch()} />
      ) : !q.data.actives ? (
        <Cadre titre={<Trans>Reconnaissance désactivée</Trans>}>
          <Vide icone={Building2} titre={t`La reconnaissance des entreprises n'est pas activée`}>
            <Trans>Elle s'active avec la variable ENTREPRISES=1 du Worker. Lisez d'abord la page confidentialité : elle doit être mentionnée dans votre politique.</Trans>
          </Vide>
        </Cadre>
      ) : !q.data.lignes.length ? (
        <Cadre titre={<Trans>Entreprises</Trans>}>
          <Vide icone={Building2} titre={t`Aucune entreprise reconnue sur la période`} />
        </Cadre>
      ) : (
        <section className="overflow-hidden rounded-xl border border-border bg-card shadow-e1">
          <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label={t`Entreprises reconnues sur la période`}>
            <table className="w-full min-w-[760px] text-sm">
              <caption className="sr-only">{t`Entreprises reconnues sur la période`}</caption>
              <thead className="border-b border-border bg-sunken text-left text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    <Trans>Entreprise</Trans>
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    <Trans>Activité</Trans>
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    <Trans>Effectif</Trans>
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">
                    <Trans>Pages vues</Trans>
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold">
                    <Trans>Jours</Trans>
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    <Trans>Dernière visite</Trans>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {q.data.lignes.map((e) => (
                  <tr key={e.cle} className="align-top">
                    <td className="px-4 py-3">
                      {e.masquee ? (
                        <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                          <Trans>Petite structure, masquée</Trans>
                        </span>
                      ) : (
                        <>
                          <p className="font-semibold text-foreground">{e.nom}</p>
                          <p className="text-xs text-muted-foreground">
                            {e.siren ? `SIREN ${e.siren}` : ""}
                            {e.commune ? ` · ${e.commune}` : ""}
                          </p>
                        </>
                      )}
                      <p className="mt-1 truncate text-xs text-muted-foreground" title={e.pages.join(", ")}>
                        {e.pages.slice(0, 3).join(", ")}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{e.naf ?? "-"}</td>
                    <td className="px-4 py-3 text-muted-foreground">{e.effectif ? (EFFECTIFS[e.effectif] ?? e.effectif) : "-"}</td>
                    <td className="px-4 py-3 text-right font-semibold tabular">{nombre(e.pv)}</td>
                    <td className="px-4 py-3 text-right tabular">{nombre(e.jours)}</td>
                    <td className="px-4 py-3 text-muted-foreground">{dateHeure(e.derniere)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-border px-4 py-3 text-xs text-muted-foreground">
            <Trans>Les entreprises individuelles et celles dont l'effectif est inconnu ne sont jamais nommées.</Trans>
          </p>
        </section>
      )}
    </div>
  );
}

/** Messages du formulaire de contact du site (instance officielle, accès à tous les sites). */
export function Messages() {
  const { t } = useLingui();
  const session = useSession();
  const q = useMessages(!!session.data?.messages);
  const objets: Record<string, string> = { licence: t`Licence commerciale`, question: t`Question sur Sillage`, partenariat: t`Partenariat`, autre: t`Autre` };
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold text-foreground">
        <Trans>Messages de contact</Trans>
      </h1>
      <p className="max-w-2xl text-sm text-muted-foreground">
        <Trans>Messages envoyés depuis le formulaire du site, conservés trois ans puis effacés automatiquement. Répondez par e-mail depuis votre messagerie.</Trans>
      </p>
      {!session.data?.messages ? (
        <Cadre titre={<Trans>Messages</Trans>}>
          <Vide icone={Mail} titre={t`Le formulaire de contact n'est pas activé sur cette installation`} />
        </Cadre>
      ) : q.isPending ? (
        <Cadre titre={<Trans>Messages</Trans>}>
          <Squelette lignes={6} />
        </Cadre>
      ) : q.isError ? (
        <Erreur message={q.error.message} reessayer={() => q.refetch()} />
      ) : !q.data.messages.length ? (
        <Cadre titre={<Trans>Messages</Trans>}>
          <Vide icone={Mail} titre={t`Aucun message pour le moment`} />
        </Cadre>
      ) : (
        <ul className="space-y-3">
          {q.data.messages.map((m) => (
            <li key={m.id} className="rounded-xl border border-border bg-card p-5 shadow-e1">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-heading font-semibold text-foreground">
                  {m.nom}
                  {m.entreprise ? <span className="font-normal text-muted-foreground"> · {m.entreprise}</span> : null}
                </p>
                <p className="text-xs text-muted-foreground">
                  {dateHeure(m.date)} · {objets[m.objet] ?? m.objet} · {m.langue.toUpperCase()}
                </p>
              </div>
              <p className="mt-3 whitespace-pre-line text-sm leading-6 text-foreground">{m.message}</p>
              <a className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-primary underline underline-offset-4" href={`mailto:${m.email}`}>
                {t`Répondre à ${m.email}`}
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Journal() {
  const { t } = useLingui();
  const r = useRecherche();
  const session = useSession();
  const actif = session.data?.acces !== "public";
  const q = useJournal(r, actif);
  const appareils: Record<string, string> = { mobile: t`Mobile`, tablette: t`Tablette`, ordinateur: t`Ordinateur` };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-foreground">
          <Trans>Journal des visites</Trans>
        </h1>
        <a href={chemin(`/api/export?${parametres(r)}`)} className="bouton-bord" download>
          <Download className="h-4 w-4" aria-hidden="true" />
          <Trans>Exporter en CSV</Trans>
        </a>
      </div>
      {q.isPending ? (
        <Cadre titre={<Trans>Dernières pages vues</Trans>}>
          <Squelette lignes={10} />
        </Cadre>
      ) : q.isError ? (
        <Erreur message={q.error.message} reessayer={() => q.refetch()} />
      ) : !q.data.lignes.length ? (
        <Cadre titre={<Trans>Dernières pages vues</Trans>}>
          <Vide icone={History} titre={t`Aucune page vue sur la période`} />
        </Cadre>
      ) : (
        <section className="overflow-hidden rounded-xl border border-border bg-card shadow-e1">
          <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label={t`200 dernières pages vues de la période`}>
            <table className="w-full min-w-[820px] text-sm">
              <caption className="sr-only">{t`200 dernières pages vues de la période`}</caption>
              <thead className="border-b border-border bg-sunken text-left text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold"><Trans>Date</Trans></th>
                  <th scope="col" className="px-4 py-3 font-semibold"><Trans>Page</Trans></th>
                  <th scope="col" className="px-4 py-3 font-semibold"><Trans>Provenance</Trans></th>
                  <th scope="col" className="px-4 py-3 font-semibold"><Trans>Lieu</Trans></th>
                  <th scope="col" className="px-4 py-3 font-semibold"><Trans>Appareil</Trans></th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold"><Trans>Lecture</Trans></th>
                  <th scope="col" className="px-4 py-3 font-semibold"><Trans>Visiteur du jour</Trans></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {q.data.lignes.map((l) => (
                  <tr key={l.id}>
                    <td className="whitespace-nowrap px-4 py-2.5 text-muted-foreground">{dateHeure(l.date)}</td>
                    <td className="max-w-[260px] truncate px-4 py-2.5 font-medium text-foreground">
                      {l.page}
                      {r.site ? "" : <span className="ml-1.5 text-xs font-normal text-muted-foreground">{l.site}</span>}
                    </td>
                    <td className="max-w-[180px] truncate px-4 py-2.5 text-muted-foreground">{l.provenance ?? t`Direct`}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{[l.ville, l.pays ? nomPays(l.pays) : null].filter(Boolean).join(", ") || "-"}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">{[l.appareil ? (appareils[l.appareil] ?? l.appareil) : null, l.navigateur].filter(Boolean).join(", ") || "-"}</td>
                    <td className="px-4 py-2.5 text-right tabular">{duree(l.duree)}</td>
                    <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">{l.visiteur?.slice(0, 8) ?? "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

export function Installer() {
  const { t } = useLingui();
  const origine = window.location.origin;
  const balise = `<script defer src="${origine}/s.js"></script>`;
  const [copie, setCopie] = useState(false);
  return (
    <div className="max-w-3xl space-y-5">
      <h1 className="text-2xl font-bold text-foreground">
        <Trans>Installer la balise</Trans>
      </h1>
      <Cadre titre={<Trans>Une ligne dans l'en-tête de vos pages</Trans>}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <pre className="min-w-0 flex-1 overflow-x-auto rounded-lg border border-border bg-sunken p-4 font-mono text-[13px] text-foreground">
            <code>{balise}</code>
          </pre>
          <button
            type="button"
            className="bouton-bord shrink-0"
            onClick={async () => {
              await navigator.clipboard.writeText(balise);
              setCopie(true);
              setTimeout(() => setCopie(false), 1600);
            }}
          >
            {copie ? t`Copié` : t`Copier`}
          </button>
        </div>
        <ul className="mt-4 list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
          <li><Trans>Le domaine de votre site doit figurer dans ALLOWED_SITES, dans wrangler.jsonc.</Trans></li>
          <li><Trans>Moins de 2 Ko compressée, aucun cookie, Global Privacy Control respecté.</Trans></li>
          <li><Trans>Ajoutez ?sillage=exclure à une adresse de votre site pour ne pas compter vos propres visites.</Trans></li>
        </ul>
      </Cadre>
      <Cadre titre={<Trans>Objectifs et vitesse</Trans>}>
        <p className="text-sm text-muted-foreground">
          <Trans>Un attribut data-sillage="devis" sur un bouton compte un objectif à chaque clic. Le module facultatif v.js mesure la vitesse des pages :</Trans>
        </p>
        <pre className="mt-3 overflow-x-auto rounded-lg border border-border bg-sunken p-4 font-mono text-[13px] text-foreground">
          <code>{`<script defer src="${origine}/v.js"></script>`}</code>
        </pre>
        <p className="mt-3 text-sm">
          <a className="lien" href="/installation/">
            <Trans>Guide complet d'installation</Trans>
          </a>
        </p>
      </Cadre>
    </div>
  );
}

export function Connexion() {
  const { t } = useLingui();
  const naviguer = useNavigate();
  const client = useQueryClient();
  const session = useSession();
  const [mot, setMot] = useState("");
  const [code, setCode] = useState("");
  // Deuxième étape : le mot de passe administrateur est bon, le code à usage unique est demandé.
  const [etape2, setEtape2] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const demo = session.data?.acces === "public";
  const site = useRecherche().site;
  return (
    <div className="mx-auto max-w-sm py-10">
      <div className="rounded-xl border border-border bg-card p-7 shadow-e2">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary-soft text-primary">
          <KeyRound className="h-5 w-5" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-2xl font-bold text-foreground">
          <Trans>Connexion</Trans>
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {site ? (
            <Trans>
              Les statistiques de <strong className="font-semibold text-foreground">{site}</strong> sont privées. Saisissez le mot de passe de votre tableau de bord.
            </Trans>
          ) : (
            <Trans>Saisissez le mot de passe de votre tableau de bord.</Trans>
          )}
        </p>
        <form
          className="mt-6 space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setEnvoi(true);
            setErreur(null);
            try {
              await connecter(mot, etape2 ? code : undefined);
              await client.invalidateQueries();
              // Retour au site demandé avant la connexion (ex. ?site=www.kayzen-lyon.com).
              naviguer({ to: "/", search: (site ? { site } : {}) as never });
            } catch (err) {
              if (err instanceof DeuxiemeEtape) {
                // Premier passage : on demande le code sans afficher d'erreur.
                if (etape2) setErreur(err.message);
                setEtape2(true);
                setCode("");
                return;
              }
              setErreur(err instanceof Error ? err.message : t`Connexion impossible.`);
            } finally {
              setEnvoi(false);
            }
          }}
        >
          <div>
            <label htmlFor="mot-de-passe" className="text-sm font-semibold text-foreground">
              <Trans>Mot de passe</Trans>
            </label>
            <input
              id="mot-de-passe"
              type="password"
              autoComplete="current-password"
              required
              value={mot}
              onChange={(e) => setMot(e.target.value)}
              aria-invalid={!!erreur}
              aria-describedby={erreur ? "erreur-connexion" : undefined}
              readOnly={etape2}
              className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 text-foreground read-only:opacity-70"
            />
            {etape2 && (
              <div className="mt-4">
                <label htmlFor="code-totp" className="text-sm font-semibold text-foreground">
                  <Trans>Code de vérification</Trans>
                </label>
                <p id="code-totp-aide" className="mt-0.5 text-xs text-muted-foreground">
                  <Trans>Les 6 chiffres affichés par votre application d'authentification.</Trans>
                </p>
                <input
                  id="code-totp"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  autoFocus
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  aria-invalid={!!erreur}
                  aria-describedby={erreur ? "code-totp-aide erreur-connexion" : "code-totp-aide"}
                  className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 text-center font-mono text-lg tracking-[0.4em] text-foreground"
                />
              </div>
            )}
            {erreur && (
              <p id="erreur-connexion" role="alert" className="mt-2 text-sm text-destructive">
                {erreur}
              </p>
            )}
          </div>
          <button type="submit" disabled={envoi || !mot || (etape2 && code.length !== 6)} className="bouton-plein w-full">
            {envoi ? t`Connexion…` : etape2 ? t`Vérifier le code` : t`Se connecter`}
          </button>
        </form>
        {demo && (
          <p className="mt-5 border-t border-border pt-4 text-sm text-muted-foreground">
            <Trans>
              Pas de compte ? <button type="button" className="lien" onClick={() => naviguer({ to: "/", search: {} as never })}>Voir la démonstration publique</button>.
            </Trans>
          </p>
        )}
      </div>
    </div>
  );
}
