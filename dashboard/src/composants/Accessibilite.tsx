// Options d'accessibilité, reprises de kayzen-lyon.com (AccessibilityToggle.tsx) :
// taille du texte, contraste renforcé, police lisible, noir pur OLED. Même clé et mêmes
// classes que le site (web/public/theme.js les applique avant le premier affichage).
import { Trans, useLingui } from "@lingui/react/macro";
import { Accessibility, Eye, Moon, Type, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Reglages = { fontSize: number; highContrast: boolean; dyslexicFont: boolean; oled: boolean };
const CLE = "sillage-a11y";
const DEFAUT: Reglages = { fontSize: 0, highContrast: false, dyslexicFont: false, oled: false };
const TAILLES = ["100%", "112%", "125%"];

const lire = (): Reglages => {
  try {
    return { ...DEFAUT, ...JSON.parse(localStorage.getItem(CLE) ?? "{}") };
  } catch {
    return { ...DEFAUT };
  }
};

/** Suit la classe .dark posée par la bascule de thème : le noir OLED n'agit qu'en sombre. */
function useSombre() {
  const [sombre, setSombre] = useState(() => document.documentElement.classList.contains("dark"));
  useEffect(() => {
    const o = new MutationObserver(() => setSombre(document.documentElement.classList.contains("dark")));
    o.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => o.disconnect();
  }, []);
  return sombre;
}

const bascule = "flex min-h-11 w-full items-center gap-3 rounded-xl border p-3 text-sm font-semibold transition-colors";

export function Accessibilite() {
  const { t } = useLingui();
  const [ouvert, setOuvert] = useState(false);
  const [r, setR] = useState<Reglages>(lire);
  const racine = useRef<HTMLDivElement>(null);
  const bouton = useRef<HTMLButtonElement>(null);
  const sombre = useSombre();
  const libelles = [t`Normal`, t`Grand`, t`Très grand`];

  useEffect(() => {
    try {
      localStorage.setItem(CLE, JSON.stringify(r));
    } catch {
      /* stockage indisponible */
    }
    const html = document.documentElement;
    html.style.fontSize = TAILLES[r.fontSize] ?? "100%";
    html.classList.toggle("high-contrast", r.highContrast);
    html.classList.toggle("dyslexic-font", r.dyslexicFont);
    html.classList.toggle("oled", r.oled);
  }, [r]);

  useEffect(() => {
    if (!ouvert) return;
    const touche = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOuvert(false);
        bouton.current?.focus();
      }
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

  const maj = <K extends keyof Reglages>(cle: K, v: Reglages[K]) => setR((x) => ({ ...x, [cle]: v }));

  return (
    <div
      ref={racine}
      className="fixed bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] left-[max(1rem,env(safe-area-inset-left))] z-overlay md:bottom-[calc(1.5rem+env(safe-area-inset-bottom,0px))] md:left-[max(1.5rem,env(safe-area-inset-left))]"
    >
      <button
        ref={bouton}
        type="button"
        onClick={() => setOuvert((o) => !o)}
        className="flex h-11 w-11 items-center justify-center rounded-full bg-accent text-accent-foreground shadow-e2 transition-colors hover:bg-accent/90"
        aria-label={t`Options d'accessibilité`}
        aria-expanded={ouvert}
        aria-controls="a11y-panneau"
      >
        <Accessibility className="h-5 w-5" aria-hidden="true" />
      </button>
      {ouvert && (
        <div id="a11y-panneau" role="group" aria-label={t`Options d'accessibilité`} className="absolute bottom-14 left-0 w-64 space-y-4 rounded-2xl border border-border bg-card p-5 text-foreground shadow-e3">
          <h2 className="sr-only">
            <Trans>Accessibilité</Trans>
          </h2>
          <p className="font-heading text-sm font-bold" aria-hidden="true">
            <Trans>Accessibilité</Trans>
          </p>
          <div className="space-y-2">
            <p className="font-heading text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground" id="a11y-taille">
              <Trans>Taille du texte</Trans>
            </p>
            <div className="flex items-center gap-2" role="group" aria-labelledby="a11y-taille">
              <button
                type="button"
                onClick={() => maj("fontSize", Math.max(0, r.fontSize - 1))}
                disabled={r.fontSize === 0}
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-border transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
                aria-label={t`Réduire la taille du texte`}
              >
                <ZoomOut className="h-4 w-4" aria-hidden="true" />
              </button>
              <div className="flex-1 text-center text-sm font-semibold" aria-live="polite">
                {libelles[r.fontSize]}
              </div>
              <button
                type="button"
                onClick={() => maj("fontSize", Math.min(2, r.fontSize + 1))}
                disabled={r.fontSize === 2}
                className="flex h-11 w-11 items-center justify-center rounded-xl border border-border transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-40"
                aria-label={t`Augmenter la taille du texte`}
              >
                <ZoomIn className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={() => maj("highContrast", !r.highContrast)}
            aria-pressed={r.highContrast}
            className={`${bascule} ${r.highContrast ? "border-primary bg-primary/10 text-primary" : "border-border hover:bg-muted"}`}
          >
            <Eye className="h-4 w-4" aria-hidden="true" />
            <Trans>Contraste renforcé</Trans>
          </button>
          <button
            type="button"
            onClick={() => maj("dyslexicFont", !r.dyslexicFont)}
            aria-pressed={r.dyslexicFont}
            className={`${bascule} ${r.dyslexicFont ? "border-accent bg-accent/10 text-accent" : "border-border hover:bg-muted"}`}
          >
            <Type className="h-4 w-4" aria-hidden="true" />
            <Trans>Police lisible</Trans>
          </button>
          <button
            type="button"
            onClick={() => maj("oled", !r.oled)}
            aria-pressed={r.oled && sombre}
            disabled={!sombre}
            aria-describedby={sombre ? undefined : "a11y-oled-indice"}
            className={`${bascule} disabled:cursor-not-allowed disabled:opacity-50 ${r.oled && sombre ? "border-foreground bg-muted text-foreground" : "border-border enabled:hover:bg-muted"}`}
          >
            <Moon className="h-4 w-4" aria-hidden="true" />
            <span className="text-left">
              <Trans>Noir pur (OLED)</Trans>
              {!sombre && (
                <span id="a11y-oled-indice" className="block text-xs font-normal text-muted-foreground">
                  <Trans>Disponible en thème sombre</Trans>
                </span>
              )}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setR({ ...DEFAUT })}
            className="min-h-11 w-full text-center text-xs text-muted-foreground underline underline-offset-2 transition-colors hover:text-foreground"
          >
            <Trans>Réinitialiser les options</Trans>
          </button>
        </div>
      )}
    </div>
  );
}
