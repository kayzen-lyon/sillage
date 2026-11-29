// Commandes de la barre du haut : site, période (dont dates libres), comparaison, thème, langue.
import { Trans, useLingui } from "@lingui/react/macro";
import { CalendarRange, Check, ChevronDown, Globe2, Moon, Sun } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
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

export function ChoixSite({ sites }: { sites: string[] }) {
  const { t } = useLingui();
  const r = useRecherche();
  const maj = useMaj();
  if (sites.length <= 1) return <p className="truncate px-1 text-sm font-semibold text-foreground">{sites[0]}</p>;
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
            {s}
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

export function BasculeTheme() {
  const { t } = useLingui();
  const [sombre, setSombre] = useState(() => document.documentElement.classList.contains("dark"));
  useEffect(() => {
    document.documentElement.classList.toggle("dark", sombre);
    try {
      localStorage.setItem("sillage-theme", sombre ? "sombre" : "clair");
    } catch {
      /* le choix vaut pour cette visite */
    }
  }, [sombre]);
  return (
    <button type="button" className="bouton-icone" onClick={() => setSombre((v) => !v)} aria-label={sombre ? t`Passer en mode clair` : t`Passer en mode sombre`}>
      {sombre ? <Sun className="h-[18px] w-[18px]" aria-hidden="true" /> : <Moon className="h-[18px] w-[18px]" aria-hidden="true" />}
    </button>
  );
}

export function ChoixLangue({ langue, changer }: { langue: Langue; changer: (l: Langue) => void }) {
  const { t } = useLingui();
  return (
    <Select
      selectedKey={langue}
      onSelectionChange={(k) => {
        changerLangue(k as Langue);
        changer(k as Langue);
      }}
    >
      <Label className="sr-only">{t`Langue`}</Label>
      <Button className="flex h-11 cursor-pointer items-center gap-1 rounded-full px-3 text-sm font-semibold uppercase text-muted-foreground outline-none hover:bg-muted hover:text-foreground data-[focus-visible]:ring-2 data-[focus-visible]:ring-ring">
        <SelectValue>{langue}</SelectValue>
        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
      </Button>
      <Liste>
        {(Object.keys(LANGUES) as Langue[]).map((l) => (
          <Option key={l} id={l}>
            {LANGUES[l]}
          </Option>
        ))}
      </Liste>
    </Select>
  );
}
