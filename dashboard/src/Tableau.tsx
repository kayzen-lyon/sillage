import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, LogOut, RefreshCw } from "lucide-react";
import type { Donnees, TypeReseau } from "../../shared/types";
import { Connexion } from "./Connexion";
import { ListeVisites } from "./ListeVisites";
import { Entreprises } from "./Entreprises";
import { Evenements, Performances, RobotsIA } from "./Onglets";
import { regrouper } from "./regrouper";
import { Chiffres, Classements, Courbe } from "./Synthese";

type Onglet = "visites" | "entreprises" | "evenements" | "performances" | "robots";

const PERIODES = [
  { jours: 1, libelle: "24 h" },
  { jours: 7, libelle: "7 jours" },
  { jours: 30, libelle: "30 jours" },
  { jours: 90, libelle: "90 jours" },
];

type Etat =
  | { statut: "chargement" }
  | { statut: "connexion" }
  | { statut: "erreur"; message: string }
  | { statut: "pret"; donnees: Donnees };

async function lire(jours: number, site: string): Promise<Etat> {
  try {
    const r = await fetch(`/api/data?days=${jours}${site ? `&site=${encodeURIComponent(site)}` : ""}`, { cache: "no-store" });
    if (r.status === 401) return { statut: "connexion" };
    if (!r.ok) return { statut: "erreur", message: `Le serveur a répondu ${r.status}.` };
    return { statut: "pret", donnees: (await r.json()) as Donnees };
  } catch {
    return { statut: "erreur", message: "Le serveur ne répond pas. Vérifiez votre connexion à Internet." };
  }
}

/** Tableau de bord : visites, parcours, classements. Données : GET /api/data. */
export default function Tableau() {
  const [jours, setJours] = useState(7);
  const [site, setSite] = useState("");
  const [etat, setEtat] = useState<Etat>({ statut: "chargement" });
  const [voirMasquees, setVoirMasquees] = useState(false);
  const [typeReseau, setTypeReseau] = useState<TypeReseau | "tous">("tous");
  const [visiteur, setVisiteur] = useState<string | null>(null);
  const [onglet, setOnglet] = useState<Onglet>("visites");

  const charger = useCallback(() => lire(jours, site).then(setEtat), [jours, site]);

  useEffect(() => {
    let actif = true;
    void lire(jours, site).then((e) => actif && setEtat(e));
    return () => {
      actif = false;
    };
  }, [jours, site]);

  const toutes = useMemo(() => (etat.statut === "pret" ? regrouper(etat.donnees.pages, etat.donnees.evenements) : []), [etat]);
  const nbMasquees = toutes.filter((v) => v.masquee).length;
  const visibles = toutes.filter(
    (v) =>
      (voirMasquees || !v.masquee) &&
      (typeReseau === "tous" || v.premiere.typeReseau === typeReseau) &&
      (!visiteur || v.visiteur === visiteur),
  );

  const deconnecter = async () => {
    await fetch("/api/logout", { method: "POST" }).catch(() => undefined);
    setEtat({ statut: "connexion" });
  };

  if (etat.statut === "connexion") return <Connexion surConnexion={() => void charger()} />;
  const sites = etat.statut === "pret" ? etat.donnees.sites : [];

  return (
    <div className="min-h-[100dvh] bg-[hsl(var(--surface-sunken))]">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div>
            <p className="font-display text-xs font-bold tracking-wide text-accent">Sillage</p>
            <h1 className="font-display text-xl font-bold text-foreground">Visites</h1>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {sites.length > 1 && (
              <label className="inline-flex items-center gap-2 text-sm text-foreground">
                Site
                <select value={site} onChange={(e) => setSite(e.target.value)} className="rounded-lg border border-input bg-card px-2 py-1.5">
                  <option value="">Tous les sites</option>
                  {sites.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div role="group" aria-label="Période" className="inline-flex rounded-lg border border-border bg-background p-1">
              {PERIODES.map((p) => (
                <button
                  key={p.jours}
                  type="button"
                  aria-pressed={jours === p.jours}
                  onClick={() => setJours(p.jours)}
                  className={`rounded-md px-3 py-1.5 text-sm font-semibold transition-colors ${
                    jours === p.jours ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {p.libelle}
                </button>
              ))}
            </div>
            <a
              href={`/api/export?days=${jours}${site ? `&site=${encodeURIComponent(site)}` : ""}`}
              className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-semibold text-foreground hover:bg-secondary"
            >
              <Download aria-hidden="true" className="size-4" /> Exporter (CSV)
            </a>
            <button
              type="button"
              onClick={() => void charger()}
              className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-semibold text-foreground hover:bg-secondary"
            >
              <RefreshCw aria-hidden="true" className="size-4" /> Actualiser
            </button>
            <button
              type="button"
              onClick={() => void deconnecter()}
              className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-muted-foreground hover:text-foreground"
            >
              <LogOut aria-hidden="true" className="size-4" /> Se déconnecter
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-6 py-8">
        {etat.statut === "chargement" && <p className="text-muted-foreground">Chargement des visites…</p>}
        {etat.statut === "erreur" && (
          <p role="alert" className="rounded-lg border border-destructive/40 bg-card px-4 py-3 text-destructive">
            {etat.message}
          </p>
        )}
        {etat.statut === "pret" && (
          <>
            {etat.donnees.pages.length === 0 && <Installation sites={sites} />}
            <Chiffres visites={visibles} />
            <Courbe visites={visibles} jours={etat.donnees.jours} />

            <div role="tablist" aria-label="Vues" className="flex gap-1 border-b border-border">
              {([
                ["visites", `Visites (${visibles.length})`],
                ["entreprises", `Entreprises (${new Set(etat.donnees.organisations.filter((o) => o.statut === "entreprise").map((o) => o.cle)).size})`],
                ["evenements", `Événements (${etat.donnees.evenements.length})`],
                ["performances", `Performances (${etat.donnees.performances.length})`],
                ["robots", `Robots d'IA (${etat.donnees.robots.length})`],
              ] as [Onglet, string][]).map(([id, libelle]) => (
                <button
                  key={id}
                  id={`onglet-${id}`}
                  type="button"
                  role="tab"
                  aria-selected={onglet === id}
                  aria-controls="panneau"
                  onClick={() => setOnglet(id)}
                  className={`-mb-px border-b-2 px-4 py-2 text-sm font-semibold transition-colors ${
                    onglet === id ? "border-accent text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {libelle}
                </button>
              ))}
            </div>

            <div id="panneau" role="tabpanel" aria-labelledby={`onglet-${onglet}`} className="space-y-6">
            {onglet === "entreprises" && (
              <Entreprises
                actives={etat.donnees.entreprisesActives}
                organisations={etat.donnees.organisations}
                pages={etat.donnees.pages}
                cible={etat.donnees.cible}
              />
            )}
            {onglet === "evenements" && <Evenements evenements={etat.donnees.evenements} />}
            {onglet === "performances" && <Performances mesures={etat.donnees.performances} />}
            {onglet === "robots" && <RobotsIA robots={etat.donnees.robots} />}
            {onglet === "visites" && (
            <>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
              <label className="inline-flex items-center gap-2 text-foreground">
                Réseau
                <select
                  value={typeReseau}
                  onChange={(e) => setTypeReseau(e.target.value as TypeReseau | "tous")}
                  className="rounded-lg border border-input bg-card px-2 py-1.5"
                >
                  <option value="tous">Tous</option>
                  <option value="entreprise">Entreprises et organisations</option>
                  <option value="operateur">Opérateurs grand public</option>
                  <option value="relais">Relais privés</option>
                  <option value="hebergeur">Hébergeurs et robots</option>
                </select>
              </label>
              <label className="inline-flex items-center gap-2 text-foreground">
                <input type="checkbox" checked={voirMasquees} onChange={(e) => setVoirMasquees(e.target.checked)} className="size-4 accent-[hsl(var(--accent))]" />
                Afficher les robots et hébergeurs ({nbMasquees})
              </label>
            </div>
            {etat.donnees.tronque && (
              <p className="text-sm text-muted-foreground">Période très chargée : seules les 20 000 dernières pages vues sont affichées.</p>
            )}

            <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
              <section aria-labelledby="titre-visites">
                <h2 id="titre-visites" className="mb-3 font-display text-lg font-bold text-foreground">
                  Visites, de la plus récente à la plus ancienne
                </h2>
                <ListeVisites
                  visites={visibles}
                  plusieursJours={etat.donnees.jours > 1}
                  afficherSite={sites.length > 1 && !site}
                  visiteurFiltre={visiteur}
                  filtrerVisiteur={setVisiteur}
                  organisations={new Map(etat.donnees.organisations.map((o) => [o.cle, o]))}
                />
              </section>
              <aside aria-label="Classements">
                <Classements visites={visibles} />
              </aside>
            </div>
            </>
            )}
            </div>

            <p className="max-w-3xl text-xs leading-relaxed text-muted-foreground">
              Un visiteur est reconnu sur une seule journée, par une empreinte calculée sur le serveur et effacée le lendemain : revenu
              un autre jour, il compte comme nouveau. La ville est approximative ; le réseau est l'opérateur ou l'organisation qui fournit
              la connexion. Pour ne pas compter vos propres visites, ouvrez une fois votre site avec <code>?sillage=exclure</code> à la fin
              de l'adresse, sur chacun de vos appareils.
            </p>
          </>
        )}
      </main>
    </div>
  );
}

/** Aide affichée tant qu'aucune visite n'est arrivée. */
function Installation({ sites }: { sites: string[] }) {
  const balise = `<script defer src="${window.location.origin}/s.js"></script>`;
  return (
    <section className="rounded-xl border border-border bg-card p-5" aria-labelledby="titre-installation">
      <h2 id="titre-installation" className="font-display text-lg font-bold text-foreground">
        Aucune visite pour l'instant
      </h2>
      <p className="mt-2 text-sm text-foreground">
        Ajoutez cette ligne dans le <code>&lt;head&gt;</code> de chaque page de votre site :
      </p>
      <pre className="mt-2 overflow-x-auto rounded-lg bg-secondary px-3 py-2 text-sm">
        <code>{balise}</code>
      </pre>
      <p className="mt-2 text-sm text-muted-foreground">
        Domaines autorisés (variable <code>ALLOWED_SITES</code>) : {sites.length ? sites.join(", ") : "aucun"}.
      </p>
    </section>
  );
}
