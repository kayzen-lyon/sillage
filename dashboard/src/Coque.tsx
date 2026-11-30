// Mise en page commune : barre du haut (bascules au même endroit que sur Nexus),
// onglets, filtres actifs, bandeau de démonstration, pied de page.
import { Trans, useLingui } from "@lingui/react/macro";
import { BASE_APP, chemin, PREFIXE } from "./base";
import Outils from "./composants/Outils";
import BarreFiltres from "./composants/Filtres";
import Palette from "./composants/Palette";
import { useModeSimple } from "./simple";
import { useQueryClient } from "@tanstack/react-query";
import { Link, Outlet, useLocation, useNavigate, useRouterState } from "@tanstack/react-router";
import { BarChart3, LogIn, LogOut } from "lucide-react";
import { useEffect, useState } from "react";
import type { Marque } from "../../shared/stats";
import { deconnecter, ErreurApi, useMarque, useSession } from "./api";
import { Accessibilite } from "./composants/Accessibilite";
import { BasculeTheme, ChoixLangue, ChoixPeriode, ChoixSite, Comparer, ReferenceComparaison } from "./composants/Commandes";
import { Erreur } from "./composants/Etats";
import { useMaj, useRecherche } from "./etat";
import { i18n, type Langue } from "./i18n";
import { jourLong } from "./format";

/** En-tête de marque. Sillage est une marque blanche : seule la démonstration publique
 *  porte le logo Sillage. Chez un client, le tableau de bord d'un site prend l'icône et
 *  le nom de CE site (lus sur le site lui-même, /api/icone) ; pour « tous les sites »,
 *  la marque de l'installation (MARQUE_NOM, MARQUE_LOGO), sinon un en-tête neutre. */
function Enseigne({ demo, marque, site }: { demo: boolean; marque: Marque | undefined; site: string | undefined }) {
  const { t } = useLingui();
  const [iconeKo, setIconeKo] = useState(false);
  useEffect(() => setIconeKo(false), [site]);
  if (!demo && site) {
    return (
      <>
        {iconeKo ? (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-deep font-heading text-lg font-bold uppercase text-white" aria-hidden="true">
            {site.replace(/^www\./, "").charAt(0)}
          </span>
        ) : (
          <img
            src={chemin(`/api/icone?site=${encodeURIComponent(site)}`)}
            width={40}
            height={40}
            alt=""
            onError={() => setIconeKo(true)}
            className="h-10 w-10 shrink-0 rounded-xl object-contain"
          />
        )}
        <span className="sr-only flex-col leading-none sm:not-sr-only sm:flex">
          <span className="font-heading text-xl font-bold tracking-tight text-navy">{site.replace(/^www\./, "")}</span>
          <span className="mt-1 text-xs font-medium text-muted-foreground">
            <Trans>Fréquentation du site</Trans>
          </span>
        </span>
      </>
    );
  }
  if (demo) {
    return (
      <>
        <img src={chemin("/logo/sillage-symbole.webp")} width={38} height={46} alt="" className="h-10 w-auto shrink-0 dark:hidden" />
        <img src={chemin("/logo/sillage-symbole-sombre.webp")} width={38} height={46} alt="" className="hidden h-10 w-auto shrink-0 dark:block" />
        <span className="sr-only flex-col leading-none sm:not-sr-only sm:flex">
          <span className="font-heading text-xl font-bold tracking-tight text-navy">Sillage</span>
          <span className="mt-1 text-xs font-medium text-muted-foreground">
            <Trans>par KAYZEN</Trans>
          </span>
        </span>
      </>
    );
  }
  return (
    <>
      {marque?.logo ? (
        <img src={chemin(marque.logo)} height={40} alt="" className="h-10 w-auto max-w-[120px] shrink-0 object-contain" />
      ) : (
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-deep text-white" aria-hidden="true">
          <BarChart3 className="h-5 w-5" />
        </span>
      )}
      <span className="sr-only flex-col leading-none sm:not-sr-only sm:flex">
        <span className="font-heading text-xl font-bold tracking-tight text-navy">{marque?.nom ?? t`Statistiques`}</span>
        <span className="mt-1 text-xs font-medium text-muted-foreground">
          <Trans>Fréquentation du site</Trans>
        </span>
      </span>
    </>
  );
}

export default function Coque() {
  const { t } = useLingui();
  const session = useSession();
  const location = useLocation();
  const naviguer = useNavigate();
  const client = useQueryClient();
  const [langue, setLangue] = useState<Langue>(i18n.locale as Langue);
  // Connexion et ouverture d'un lien partagé : écrans sans barre de commandes.
  const surConnexion = /\/(connexion|partage)$/.test(location.pathname);
  // Pendant le passage vers /connexion, l'Outlet montre encore l'écran précédent, qui
  // lançait ses requêtes sur un site refusé : on attend que la transition soit terminée.
  const connexionAffichee = useRouterState({ select: (st) => st.resolvedLocation?.pathname ?? "" });
  const connexionAfficheeOk = /\/(connexion|partage)$/.test(connexionAffichee);

  // Sans session ni démonstration : écran de connexion.
  useEffect(() => {
    if (session.error instanceof ErreurApi && session.error.statut === 401 && !surConnexion) naviguer({ to: "/connexion" });
  }, [session.error, surConnexion, naviguer]);

  const s = session.data;
  const connecte = !!s && s.acces !== "public" && s.acces !== "partage";
  const partage = s?.partage;
  const marque = useMarque().data;
  const recherche = useRecherche();
  const maj = useMaj();
  // Un lien vers un site privé (ex. /visites de kayzen-lyon.com → ?site=www.kayzen-lyon.com)
  // ouvert sans connexion : la démonstration ne lit que ses propres sites, et chaque
  // requête répondait « Période ou site invalide ». On demande la connexion en gardant
  // le site dans l'adresse, pour y revenir ensuite ; connecté, un site non autorisé est retiré.
  const siteRefuse = !!s && !!recherche.site && !s.sites.includes(recherche.site);
  useEffect(() => {
    if (!siteRefuse || surConnexion) return;
    if (connecte) maj((r) => ({ ...r, site: undefined }));
    else naviguer({ to: "/connexion", search: { site: recherche.site } as never });
  }, [siteRefuse, surConnexion, connecte, maj, naviguer, recherche.site]);
  const demo = !!s && s.acces === "public" && !surConnexion && !siteRefuse;
  // Le site dont on lit les chiffres : celui de l'adresse, ou le seul site accessible.
  const siteAffiche = demo ? undefined : (recherche.site ?? (connecte && s && s.sites.length === 1 ? s.sites[0] : undefined));

  useEffect(() => {
    const nom = siteAffiche?.replace(/^www\./, "") ?? marque?.nom;
    document.title = demo ? t`Sillage · Démonstration` : nom ? t`${nom} · Statistiques` : t`Statistiques`;
  }, [demo, marque?.nom, siteAffiche, t]);
  const simple = useModeSimple();
  const tous = [
    { to: "/", libelle: t`Vue d'ensemble` },
    { to: "/temps-reel", libelle: t`Temps réel` },
    { to: "/parcours", libelle: t`Parcours` },
    { to: "/clics", libelle: t`Clics` },
    { to: "/objectifs", libelle: t`Objectifs` },
    { to: "/assistant", libelle: t`Assistant` },
    { to: "/rapport", libelle: t`Rapport` },
    { to: "/qualite", libelle: t`Qualité` },
    { to: "/conformite", libelle: t`Conformité` },
    ...(connecte ? [{ to: "/entreprises", libelle: t`Entreprises` }, { to: "/journal", libelle: t`Journal` }] : []),
    ...(s?.messages ? [{ to: "/messages", libelle: t`Messages` }] : []),
    { to: "/installer", libelle: t`Installer` },
  ];
  // Mode simplifié : la vue d'ensemble et le rapport suffisent à un client non technique.
  const onglets = simple ? tous.filter((o) => o.to === "/" || o.to === "/rapport") : tous;

  return (
    <div className="flex min-h-[100dvh] flex-col bg-sunken">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-toast focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground">
        <Trans>Aller au contenu</Trans>
      </a>
      <header className="sticky top-0 z-header border-b border-border bg-background/95 backdrop-blur-sm">
        <div className="mx-auto flex h-20 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <a href={demo ? "/" : `${BASE_APP}/`} className="flex shrink-0 items-center gap-2.5 rounded-lg">
            <Enseigne demo={demo} marque={marque} site={siteAffiche} />
          </a>
          <div className="flex items-center gap-2">
            <ChoixLangue langue={langue} changer={setLangue} />
            <BasculeTheme />
            {connecte || partage ? (
              <button
                type="button"
                className="relative ml-1 flex min-h-[44px] items-center gap-2 rounded-full px-3 text-sm font-heading font-semibold text-foreground hover:bg-muted"
                onClick={async () => {
                  await deconnecter();
                  client.clear();
                  naviguer({ to: "/connexion" });
                }}
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span className="sr-only sm:not-sr-only">
                  <Trans>Déconnexion</Trans>
                </span>
              </button>
            ) : (
              !surConnexion && (
                <Link to="/connexion" className="bouton-plein ml-1 px-4">
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  <span className="sr-only sm:not-sr-only">
                    <Trans>Connexion</Trans>
                  </span>
                </Link>
              )
            )}
          </div>
        </div>
        {!surConnexion && s && (
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="flex items-center justify-between gap-2">
            <nav aria-label={t`Sections du tableau de bord`} className="-mb-px flex min-w-0 gap-1 overflow-x-auto">
              {onglets.map((o) => (
                <Link
                  key={o.to}
                  to={o.to}
                  search={(prev: Record<string, unknown>) => prev}
                  activeOptions={{ exact: true, includeSearch: false }}
                  className="flex min-h-[44px] shrink-0 items-center border-b-2 border-transparent px-3 text-sm font-heading font-semibold text-muted-foreground transition-colors hover:text-foreground data-[status=active]:border-primary data-[status=active]:text-foreground"
                >
                  {o.libelle}
                </Link>
              ))}
            </nav>
            <Outils />
            <Palette onglets={tous} />
            </div>
          </div>
        )}
      </header>

      <main id="contenu" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {session.isError && !(session.error instanceof ErreurApi && session.error.statut === 401) && <Erreur message={session.error.message} reessayer={() => session.refetch()} />}
        {s && !surConnexion && !siteRefuse && (
          <>
            {partage && (
              <p className="mb-5 rounded-lg border border-primary/30 bg-primary-soft px-4 py-3 text-sm text-foreground">
                {partage.expiration
                  ? t`Accès partagé en lecture seule aux statistiques de ${partage.site}, pour ${partage.nom}, valable jusqu'au ${jourLong(partage.expiration.slice(0, 10))}.`
                  : t`Accès partagé en lecture seule aux statistiques de ${partage.site}, pour ${partage.nom}.`}
              </p>
            )}
            {s.acces === "public" && s.fictif && (
              <p className="mb-5 rounded-lg border border-primary/30 bg-primary-soft px-4 py-3 text-sm text-foreground">
                <Trans>
                  Démonstration : vous explorez un <strong className="font-semibold">site d'exemple</strong> dont toutes les visites sont fictives, générées au fil de la journée. Connectez-vous pour voir vos propres chiffres.
                </Trans>
              </p>
            )}
            {s.acces === "public" && !s.fictif && (
              <p className="mb-5 rounded-lg border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
                <Trans>
                  Démonstration publique : vous voyez les vraies visites de <strong className="font-semibold text-foreground">{s.sites.join(", ")}</strong>. Les entreprises et le journal des visites ne sont jamais publics.
                </Trans>
              </p>
            )}
            <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-2">
              <ChoixSite sites={s.sites} demo={s.demo} />
              <ChoixPeriode />
              <Comparer />
              <ReferenceComparaison />
            </div>
            <div className="mb-5">
              <BarreFiltres />
            </div>
          </>
        )}
        {(surConnexion ? connexionAfficheeOk : s && !siteRefuse) && <Outlet />}
      </main>

      <footer className="border-t border-border bg-background">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 text-xs text-muted-foreground sm:px-6">
          <p>
            {/* Installé sous le site d'un client, « / » mènerait à son accueil : on vise le site de Sillage. */}
            <a href={PREFIXE ? "https://sillage.kayzen-lyon.com/" : "/"} className="font-semibold text-foreground hover:underline">
              Powered by Sillage, by KAYZEN
            </a>
          </p>
          <p className="flex gap-4">
            <a href="/confidentialite/" className="hover:text-foreground">
              <Trans>Confidentialité</Trans>
            </a>
            <a href="/accessibilite/" className="hover:text-foreground">
              <Trans>Accessibilité</Trans>
            </a>
            <a href="/mentions-legales/" className="hover:text-foreground">
              <Trans>Mentions légales</Trans>
            </a>
          </p>
        </div>
      </footer>
      <Accessibilite />
    </div>
  );
}
