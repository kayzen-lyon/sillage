// Commandes de la barre du haut : site, période (dont dates libres), comparaison, thème, langue.
import { Trans, useLingui } from "@lingui/react/macro";
import { chemin } from "../base";
import { CalendarRange, Check, ChevronDown, Globe2, Moon, Sun } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, Dialog, Heading, Label, ListBox, ListBoxItem, Modal, ModalOverlay, Popover, Select, SelectValue, Switch } from "react-aria-components";
import { changerLangue, LANGUES, type Langue } from "../i18n";
import { aujourdhui, bornes, PERIODES, type CodePeriode } from "../recherche";
import { useMaj, useRecherche } from "../etat";
import { jourCourt } from "../format";

const champ =
  "flex h-10 min-w-0 cursor-pointer items-center gap-2 rounded-lg border border-border bg-card px-3 text-sm font-semibold text-foreground outline-none transition-colors hover:bg-muted data-[focus-visible]:ring-2 data-[focus-visible]:ring-ring";

function Liste({ children }: { children: ReactNode }) {
  return (
    <Popover offset={6} className="z-dropdown min-w-[var(--trigger-width)] rounded-lg border border-border bg-card p-1 shadow-e3 data-[entering]:animate-slide-down">
      <ListBox className="max-h-80 overflow-auto outline-none">{children}</ListBox>
    </Popover>
  );
}

function Option({ id, children }: { id: string; children: ReactNode }) {
  return (
    <ListBoxItem
      id={id}
      textValue={typeof children === "string" ? children : id}
      className="group flex min-h-[40px] cursor-pointer items-center justify-between gap-6 rounded-md px-3 text-sm text-foreground outline-none data-[focused]:bg-muted"
    >
      {children}
      <Check className="h-4 w-4 text-primary opacity-0 group-data-[selected]:opacity-100" aria-hidden="true" />
    </ListBoxItem>
  );
}

export function ChoixSite({ sites, demo }: { sites: string[]; demo?: string }) {
  const { t } = useLingui();
  const r = useRecherche();
  const maj = useMaj();
  // Le site de démonstration n'a pas d'adresse réelle : jamais affiché par son nom technique.
  const nom = (s: string) => (s === demo ? t`Site d'exemple` : s);
  if (sites.length <= 1) return <p className="truncate px-1 text-sm font-semibold text-foreground">{sites[0] ? nom(sites[0]) : null}</p>;
  return (
    <Select selectedKey={r.site ?? "*"} onSelectionChange={(k) => maj((s) => ({ ...s, site: k === "*" ? undefined : String(k) }))} className="min-w-0">
      <Label className="sr-only">{t`Site`}</Label>
      <Button className={`${champ} max-w-[240px]`}>
        <Globe2 className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <SelectValue className="truncate" />
        <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Button>
      <Liste>
        <Option id="*">{t`Tous les sites`}</Option>
        {sites.map((s) => (
          <Option key={s} id={s}>
            {nom(s)}
          </Option>
        ))}
      </Liste>
    </Select>
  );
}

function DatesLibres({ ouvert, fermer }: { ouvert: boolean; fermer: () => void }) {
  const { t } = useLingui();
  const r = useRecherche();
  const maj = useMaj();
  const b = bornes(r);
  const [de, setDe] = useState(b.de);
  const [a, setA] = useState(b.a);
  const auj = aujourdhui();
  const valide = de && a && de <= a && a <= auj;
  return (
    <ModalOverlay isOpen={ouvert} onOpenChange={(o) => !o && fermer()} isDismissable className="fixed inset-0 z-overlay flex items-start justify-center bg-navy-deep/40 p-4 pt-[12vh]">
      <Modal className="w-full max-w-md">
        <Dialog className="rounded-xl border border-border bg-card p-6 shadow-e3 outline-none">
          <Heading slot="title" className="text-lg font-semibold text-foreground">
            <Trans>Choisir deux dates</Trans>
          </Heading>
          <form
            className="mt-4 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!valide) return;
              maj((s) => ({ ...s, periode: "perso", de, a }));
              fermer();
            }}
          >
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm font-semibold text-foreground">
                <Trans>Du</Trans>
                <input type="date" required value={de} max={auj} onChange={(e) => setDe(e.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 font-normal" />
              </label>
              <label className="block text-sm font-semibold text-foreground">
                <Trans>Au</Trans>
                <input type="date" required value={a} max={auj} onChange={(e) => setA(e.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-input bg-background px-3 font-normal" />
              </label>
            </div>
            {!valide && <p className="text-sm text-destructive">{t`La date de début doit précéder la date de fin, et ni l'une ni l'autre ne peut être future.`}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={fermer} className="bouton-bord">
                <Trans>Annuler</Trans>
              </button>
              <button type="submit" disabled={!valide} className="bouton-plein">
                <Trans>Afficher cette période</Trans>
              </button>
            </div>
          </form>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

export function ChoixPeriode() {
  const { t } = useLingui();
  const r = useRecherche();
  const maj = useMaj();
  const [libres, setLibres] = useState(false);
  const libelles: Record<CodePeriode, string> = {
    jour: t`Aujourd'hui`,
    hier: t`Hier`,
    "7j": t`7 derniers jours`,
    "30j": t`30 derniers jours`,
    "90j": t`90 derniers jours`,
    "12m": t`12 derniers mois`,
    perso: t`Dates libres…`,
  };
  const actuelle = r.periode ?? "30j";
  const b = bornes(r);
  return (
    <>
      <Select
        selectedKey={actuelle}
        onSelectionChange={(k) => {
          if (k === "perso") setLibres(true);
          else maj((s) => ({ ...s, periode: k as CodePeriode, de: undefined, a: undefined }));
        }}
      >
        <Label className="sr-only">{t`Période`}</Label>
        <Button className={champ}>
          <CalendarRange className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <SelectValue className="truncate">{() => (actuelle === "perso" ? `${jourCourt(b.de)} - ${jourCourt(b.a)}` : libelles[actuelle])}</SelectValue>
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </Button>
        <Liste>
          {PERIODES.map((p) => (
            <Option key={p} id={p}>
              {libelles[p]}
            </Option>
          ))}
        </Liste>
      </Select>
      {libres && <DatesLibres ouvert={libres} fermer={() => setLibres(false)} />}
    </>
  );
}

export function Comparer() {
  const r = useRecherche();
  const maj = useMaj();
  return (
    <Switch isSelected={!!r.comparer} onChange={(v) => maj((s) => ({ ...s, comparer: v || undefined }))} className="group flex min-h-[40px] cursor-pointer items-center gap-2 text-sm font-semibold text-foreground">
      <span className="flex h-5 w-9 shrink-0 items-center rounded-full border border-border-strong bg-muted px-0.5 transition-colors group-data-[selected]:border-primary group-data-[selected]:bg-primary group-data-[focus-visible]:ring-2 group-data-[focus-visible]:ring-ring group-data-[focus-visible]:ring-offset-2">
        <span className="h-3.5 w-3.5 rounded-full bg-card shadow-e1 transition-transform duration-200 group-data-[selected]:translate-x-4" />
      </span>
      <Trans>Comparer</Trans>
    </Switch>
  );
}

/** Référence de la comparaison, proposée quand elle est active. */
export function ReferenceComparaison() {
  const { t } = useLingui();
  const r = useRecherche();
  const maj = useMaj();
  if (!r.comparer) return null;
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="sr-only">{t`Comparer à`}</span>
      <select
        value={r.reference ?? "precedente"}
        onChange={(e) => maj((s) => ({ ...s, reference: e.target.value === "annee" ? "annee" : undefined }))}
        className="min-h-[40px] rounded-lg border border-border bg-card px-2 text-sm font-semibold text-foreground"
      >
        <option value="precedente">{t`à la période précédente`}</option>
        <option value="annee">{t`à l'an dernier`}</option>
      </select>
    </label>
  );
}

/** Thème, comme kayzen-lyon.com : libellé FIXE « Thème sombre » et aria-pressed ;
 *  seule l'icône change (un nom qui change avec l'état se contredisait avec lui). */
export function BasculeTheme() {
  const { t } = useLingui();
  const [sombre, setSombre] = useState(() => document.documentElement.classList.contains("dark"));
  useEffect(() => {
    document.documentElement.classList.toggle("dark", sombre);
    document.documentElement.style.colorScheme = sombre ? "dark" : "light";
    try {
      localStorage.setItem("sillage-theme", sombre ? "sombre" : "clair");
    } catch {
      /* le choix vaut pour cette visite */
    }
  }, [sombre]);
  return (
    <button
      type="button"
      className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground"
      onClick={() => setSombre((v) => !v)}
      aria-label={t`Thème sombre`}
      aria-pressed={sombre}
    >
      {sombre ? <Sun className="h-5 w-5" aria-hidden="true" /> : <Moon className="h-5 w-5" aria-hidden="true" />}
    </button>
  );
}

const DRAPEAUX: Record<Langue, string> = { fr: "fr", en: "gb" };

/** Sélecteur de langue de kayzen-lyon.com (LanguageSwitcher) : drapeau seul dans le
 *  déclencheur, panneau des langues sous leur propre nom (endonyme). Le drapeau est
 *  décoratif, le texte porte le sens ; Échap ferme et rend le focus, les flèches
 *  parcourent la liste, un clic ou un focus hors du composant le referme. */
export function ChoixLangue({ langue, changer }: { langue: Langue; changer: (l: Langue) => void }) {
  const { t } = useLingui();
  const [ouvert, setOuvert] = useState(false);
  const racine = useRef<HTMLDivElement>(null);
  const declencheur = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!ouvert) return;
    racine.current?.querySelector<HTMLButtonElement>("[role='menuitem']")?.focus();
    const touche = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOuvert(false);
        declencheur.current?.focus();
        return;
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const items = Array.from(racine.current?.querySelectorAll<HTMLButtonElement>("[role='menuitem']") ?? []);
      if (!items.length) return;
      e.preventDefault();
      const i = items.indexOf(document.activeElement as HTMLButtonElement);
      items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length].focus();
    };
    const clic = (e: MouseEvent) => {
      if (!racine.current?.contains(e.target as Node)) setOuvert(false);
    };
    document.addEventListener("keydown", touche);
    document.addEventListener("mousedown", clic);
    return () => {
      document.removeEventListener("keydown", touche);
      document.removeEventListener("mousedown", clic);
    };
  }, [ouvert]);
  const choisir = (l: Langue) => {
    setOuvert(false);
    declencheur.current?.focus();
    if (l === langue) return;
    changerLangue(l);
    changer(l);
  };
  return (
    <div
      ref={racine}
      className="relative"
      onBlur={(e) => {
        const suivant = e.relatedTarget as Node | null;
        if (suivant && !e.currentTarget.contains(suivant)) setOuvert(false);
      }}
    >
      <button
        ref={declencheur}
        type="button"
        onClick={() => setOuvert((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={ouvert}
        aria-label={t`Langue : ${LANGUES[langue]}`}
        className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground"
      >
        <img src={chemin(`/flags/${DRAPEAUX[langue]}.svg`)} alt="" width={22} height={16} className="h-4 w-[22px] rounded-[2px] object-cover shadow-[0_0_0_1px_hsl(var(--border))]" />
      </button>
      {ouvert && (
        <div role="menu" aria-label={t`Choisir la langue`} className="absolute end-0 top-full z-dropdown mt-2 min-w-[13rem] rounded-2xl border border-border bg-card py-2 shadow-e3">
          {(Object.keys(LANGUES) as Langue[]).map((l) => {
            const actif = l === langue;
            return (
              <button
                key={l}
                type="button"
                role="menuitem"
                lang={l}
                onClick={() => choisir(l)}
                aria-current={actif ? "true" : undefined}
                className={`flex w-full items-center gap-3 px-4 py-2.5 text-start font-heading text-sm font-semibold transition-colors duration-150 ${actif ? "bg-muted/60 text-primary" : "text-foreground hover:bg-muted"}`}
              >
                <img src={chemin(`/flags/${DRAPEAUX[l]}.svg`)} alt="" width={22} height={16} className="h-4 w-[22px] shrink-0 rounded-[2px] object-cover shadow-[0_0_0_1px_hsl(var(--border))]" />
                <span className="flex-1">{LANGUES[l]}</span>
                {actif && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
