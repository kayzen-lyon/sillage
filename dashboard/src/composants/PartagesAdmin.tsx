// Gestion des liens de partage en lecture seule (administrateur) : création avec durée et
// mot de passe facultatif, liste, révocation. Le lien n'est affiché qu'à sa création.
import { Trans, useLingui } from "@lingui/react/macro";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, Link2, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { lireApi } from "../api";
import { chemin } from "../base";
import { dateHeure, jourLong } from "../format";
import { Cadre } from "./Panneau";

interface Partage {
  id: number;
  site: string;
  nom: string;
  cree: string;
  expiration: string | null;
  protege: boolean;
}

export default function PartagesAdmin({ sites }: { sites: string[] }) {
  const { t } = useLingui();
  const client = useQueryClient();
  const q = useQuery({ queryKey: ["partages"], queryFn: () => lireApi<{ partages: Partage[] }>("partages") });
  const [form, setForm] = useState({ site: sites[0] ?? "", nom: "", jours: "30", motDePasse: "" });
  const [lien, setLien] = useState("");
  const [copie, setCopie] = useState(false);
  const [erreur, setErreur] = useState("");
  const creer = async (e: FormEvent) => {
    e.preventDefault();
    setErreur("");
    const r = await fetch(chemin("/api/partages"), {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ site: form.site, nom: form.nom, jours: form.jours ? Number(form.jours) : null, motDePasse: form.motDePasse || null }),
    });
    const j = (await r.json().catch(() => ({}))) as { url?: string; erreur?: string };
    if (!r.ok || !j.url) return setErreur(j.erreur ?? t`Création impossible.`);
    setLien(j.url);
    setForm({ ...form, nom: "", motDePasse: "" });
    client.invalidateQueries({ queryKey: ["partages"] });
  };
  const revoquer = async (id: number) => {
    await fetch(chemin(`/api/partages/${id}`), { method: "DELETE", credentials: "same-origin" });
    client.invalidateQueries({ queryKey: ["partages"] });
  };
  const champ = "min-h-11 w-full rounded-lg border border-muted-foreground bg-background px-3 text-sm text-foreground";
  return (
    <Cadre titre={<Trans>Liens de partage en lecture seule</Trans>} className="print:hidden">
      <p className="mb-4 max-w-prose text-sm text-muted-foreground">
        <Trans>Donnez à un client ou un collègue l'accès aux statistiques d'un seul site, sans compte : il voit les chiffres, jamais le journal, les entreprises ni l'export, et ne peut rien modifier.</Trans>
      </p>
      <form onSubmit={creer} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm">
          <span className="mb-1 block font-semibold text-foreground">{t`Site`}</span>
          <select value={form.site} onChange={(e) => setForm({ ...form, site: e.target.value })} className={champ}>
            {sites.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-semibold text-foreground">{t`Pour qui`}</span>
          <input required minLength={2} maxLength={80} value={form.nom} onChange={(e) => setForm({ ...form, nom: e.target.value })} placeholder={t`Nom du client`} className={champ} />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-semibold text-foreground">{t`Valable`}</span>
          <select value={form.jours} onChange={(e) => setForm({ ...form, jours: e.target.value })} className={champ}>
            <option value="7">{t`7 jours`}</option>
            <option value="30">{t`30 jours`}</option>
            <option value="90">{t`90 jours`}</option>
            <option value="365">{t`1 an`}</option>
            <option value="">{t`Sans limite`}</option>
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-semibold text-foreground">{t`Mot de passe (facultatif)`}</span>
          <input type="password" autoComplete="new-password" minLength={8} value={form.motDePasse} onChange={(e) => setForm({ ...form, motDePasse: e.target.value })} className={champ} />
        </label>
        <div className="sm:col-span-2 lg:col-span-4">
          <button type="submit" className="bouton-plein">
            <Link2 className="h-4 w-4" aria-hidden="true" />
            <Trans>Créer le lien</Trans>
          </button>
        </div>
      </form>
      {erreur && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {erreur}
        </p>
      )}
      {lien && (
        <div className="mt-4 rounded-lg border border-primary/30 bg-primary-soft p-3" role="status">
          <p className="text-sm font-semibold text-foreground">
            <Trans>Lien créé. Copiez-le maintenant : il ne sera plus affiché.</Trans>
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code className="min-w-0 max-w-full flex-1 truncate rounded-md bg-card px-3 py-2 font-mono text-xs text-foreground">{lien}</code>
            <button
              type="button"
              className="bouton-bord"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(lien);
                  setCopie(true);
                  setTimeout(() => setCopie(false), 2000);
                } catch {
                  /* presse-papiers refusé : le lien reste sélectionnable */
                }
              }}
            >
              {copie ? <Check className="h-4 w-4" aria-hidden="true" /> : <Copy className="h-4 w-4" aria-hidden="true" />}
              {copie ? t`Copié` : t`Copier le lien`}
            </button>
          </div>
        </div>
      )}
      {!!q.data?.partages.length && (
        <ul className="mt-5 divide-y divide-border text-sm">
          {q.data.partages.map((p) => {
            const expire = p.expiration && Date.parse(`${p.expiration.replace(" ", "T")}Z`) < Date.now();
            return (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
                <span className="min-w-0">
                  <span className="font-semibold text-foreground">{p.nom}</span> <span className="text-muted-foreground">· {p.site}</span>
                  <span className="block text-xs text-muted-foreground">
                    {t`créé le ${dateHeure(p.cree)}`} · {expire ? t`expiré` : p.expiration ? t`jusqu'au ${jourLong(p.expiration.slice(0, 10))}` : t`sans limite`}
                    {p.protege && ` · ${t`protégé par mot de passe`}`}
                  </span>
                </span>
                <button type="button" className="bouton-bord text-destructive" onClick={() => revoquer(p.id)} aria-label={t`Révoquer le lien de ${p.nom}`}>
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <Trans>Révoquer</Trans>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Cadre>
  );
}
