// États communs : chargement (squelette à la forme du contenu), vide, erreur.
import { Trans } from "@lingui/react/macro";
import { AlertTriangle, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function Squelette({ lignes = 6, className = "" }: { lignes?: number; className?: string }) {
  return (
    <div className={`space-y-2.5 ${className}`} aria-hidden="true">
      {Array.from({ length: lignes }, (_, i) => (
        <div key={i} className="flex items-center justify-between gap-4">
          <div className="h-4 animate-pulse2 rounded bg-muted" style={{ width: `${78 - i * 9}%` }} />
          <div className="h-4 w-10 animate-pulse2 rounded bg-muted" />
        </div>
      ))}
    </div>
  );
}

export function Vide({ icone: Icone, titre, children }: { icone: LucideIcon; titre: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-4 py-8 text-center">
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Icone className="h-5 w-5" aria-hidden="true" />
      </span>
      <p className="mt-3 text-sm font-semibold text-foreground">{titre}</p>
      {children && <div className="mt-1 max-w-sm text-sm text-muted-foreground">{children}</div>}
    </div>
  );
}

export function Erreur({ message, reessayer }: { message: string; reessayer?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
      <div className="flex-1">
        <p className="font-semibold text-foreground">
          <Trans>Impossible de charger ces données.</Trans>
        </p>
        <p className="mt-0.5 text-muted-foreground">{message}</p>
      </div>
      {reessayer && (
        <button type="button" onClick={reessayer} className="shrink-0 font-semibold text-primary hover:underline">
          <Trans>Réessayer</Trans>
        </button>
      )}
    </div>
  );
}
