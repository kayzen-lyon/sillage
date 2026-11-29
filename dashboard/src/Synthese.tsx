import { classer, formaterDuree, LIBELLE_RESEAU, type Visite } from "./regrouper";

const jourParis = new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" }); // AAAA-MM-JJ
const heureParis = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", hourCycle: "h23" });
const libelleJour = new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", day: "numeric", month: "short" });

/** Chiffres de la période, sur une ligne : pas de cartes, un seul niveau de lecture. */
export function Chiffres({ visites }: { visites: Visite[] }) {
  const visiteurs = new Set(visites.map((v) => v.visiteur ?? v.cle)).size;
  const pages = visites.reduce((s, v) => s + v.etapes.length, 0);
  const avecDuree = visites.filter((v) => v.duree !== null);
  const dureeMoyenne = avecDuree.length
    ? Math.round(avecDuree.reduce((s, v) => s + (v.duree ?? 0), 0) / avecDuree.length)
    : null;
  const uneSeulePage = visites.length ? Math.round((visites.filter((v) => v.etapes.length === 1).length / visites.length) * 100) : 0;
  const chiffres: [string, string][] = [
    ["Visiteurs", String(visiteurs)],
    ["Visites", String(visites.length)],
    ["Pages vues", String(pages)],
    ["Durée moyenne", formaterDuree(dureeMoyenne)],
    ["Visites d'une seule page", `${uneSeulePage} %`],
  ];
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-3 lg:grid-cols-5 [&>div:last-child]:col-span-2 lg:[&>div:last-child]:col-span-1">
      {chiffres.map(([libelle, valeur]) => (
        <div key={libelle} className="bg-card px-4 py-3">
          <dt className="text-sm text-muted-foreground">{libelle}</dt>
          <dd className="mt-1 font-display text-2xl font-bold tabular-nums text-foreground">{valeur}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Visiteurs par jour (ou par heure sur 24 h), en barres. */
export function Courbe({ visites, jours }: { visites: Visite[]; jours: number }) {
  const parHeure = jours === 1;
  const cases: { cle: string; libelle: string }[] = [];
  const maintenant = new Date();
  if (parHeure) {
    for (let i = 23; i >= 0; i--) {
      const d = new Date(maintenant.getTime() - i * 3600_000);
      const h = heureParis.format(d);
      cases.push({ cle: `${jourParis.format(d)} ${h}`, libelle: `${h} h` });
    }
  } else {
    for (let i = jours - 1; i >= 0; i--) {
      const cle = jourParis.format(new Date(maintenant.getTime() - i * 86400_000));
      cases.push({ cle, libelle: libelleJour.format(new Date(`${cle}T12:00:00Z`)) });
    }
  }
  const visiteurs = new Map<string, Set<string>>();
  for (const v of visites) {
    const cle = parHeure ? `${jourParis.format(v.debut)} ${heureParis.format(v.debut)}` : jourParis.format(v.debut);
    const s = visiteurs.get(cle) ?? new Set<string>();
    s.add(v.visiteur ?? v.cle);
    visiteurs.set(cle, s);
  }
  const valeurs = cases.map((c) => visiteurs.get(c.cle)?.size ?? 0);
  const max = Math.max(1, ...valeurs);
  const pas = Math.ceil(cases.length / 8);

  return (
    <figure className="rounded-xl border border-border bg-card p-4">
      <figcaption className="text-sm font-semibold text-foreground">
        Visiteurs par {parHeure ? "heure, sur les dernières 24 h" : "jour"}
      </figcaption>
      <div className="mt-4 flex h-32 items-end gap-[3px]" role="img" aria-label={cases.map((c, i) => `${c.libelle} : ${valeurs[i]}`).join(", ")}>
        {cases.map((c, i) => (
          <div key={c.cle} className="group relative flex h-full flex-1 items-end" title={`${c.libelle} : ${valeurs[i]}`}>
            <div
              className="w-full rounded-t-sm bg-accent/80 transition-colors group-hover:bg-primary"
              style={{ height: `${valeurs[i] ? Math.max(4, (valeurs[i] / max) * 100) : 0}%` }}
            />
          </div>
        ))}
      </div>
      <div aria-hidden="true" className="mt-2 flex gap-[3px] text-[11px] text-muted-foreground">
        {cases.map((c, i) => (
          <span key={c.cle} className="flex-1 truncate">
            {i % pas === 0 ? c.libelle : ""}
          </span>
        ))}
      </div>
    </figure>
  );
}

export function Classement({ titre, lignes, vide }: { titre: string; lignes: [string, number][]; vide: string }) {
  const max = Math.max(1, ...lignes.map(([, n]) => n));
  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <h2 className="font-display text-base font-bold text-foreground">{titre}</h2>
      {lignes.length ? (
        <ol className="mt-3 space-y-2">
          {lignes.map(([nom, n]) => (
            <li key={nom} className="relative text-sm">
              <span aria-hidden="true" className="absolute inset-y-0 left-0 rounded bg-secondary" style={{ width: `${(n / max) * 100}%` }} />
              <span className="relative flex justify-between gap-3 px-2 py-1">
                <span className="truncate text-foreground">{nom}</span>
                <span className="tabular-nums text-muted-foreground">{n}</span>
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">{vide}</p>
      )}
    </section>
  );
}

export function Classements({ visites }: { visites: Visite[] }) {
  const pages = visites.flatMap((v) => v.etapes.map((e) => e.page));
  return (
    <div className="space-y-4">
      <Classement titre="Pages les plus vues" lignes={classer(pages, (p) => p.page)} vide="Aucune page vue." />
      <Classement
        titre="Provenance des visites"
        lignes={classer(visites, (v) => v.campagne ?? v.provenance ?? "Accès direct ou inconnu")}
        vide="Aucune visite."
      />
      <Classement
        titre="Entreprises et organisations"
        lignes={classer(visites, (v) => (v.premiere.typeReseau === "entreprise" ? v.premiere.reseau : null))}
        vide="Aucune visite depuis un réseau d'entreprise sur cette période."
      />
      <Classement titre="Villes" lignes={classer(visites, (v) => v.premiere.ville)} vide="Aucune ville connue." />
      <Classement titre="Types de réseau" lignes={classer(visites, (v) => LIBELLE_RESEAU[v.premiere.typeReseau])} vide="—" />
      <Classement titre="Appareils" lignes={classer(visites, (v) => v.premiere.appareil)} vide="—" />
    </div>
  );
}

