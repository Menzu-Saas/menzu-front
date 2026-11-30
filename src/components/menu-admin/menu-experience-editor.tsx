"use client";

import { ArrowDown, ArrowUp, Flame, Heart, Percent, Sparkles, Star, X } from "lucide-react";
import { useState, useTransition } from "react";
import { Button, Card, IconButton, notify, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Switch } from "@/components/ui";
import { useRestaurantId } from "@/components/admin/current-restaurant";
import { cn } from "@/lib/cn";
import type { MenuExperienceSettings, MenuSectionId } from "@/lib/menu-experience";
import { saveMenuExperienceAction } from "@/server/actions/menu-experience";

const SECTIONS: Record<MenuSectionId, { label: string; hint: string; icon: typeof Star }> = {
  offers: { label: "Ofertas", hint: "Produtos com preço promocional.", icon: Percent },
  bestsellers: { label: "Mais pedidos", hint: "Os campeões de venda dos últimos 30 dias.", icon: Flame },
  favorites: { label: "Favoritos do cliente", hint: "O que o cliente marcou com coração neste aparelho.", icon: Heart },
  featured: { label: "Destaques da loja", hint: "Os produtos que você escolher abaixo.", icon: Star },
};

function moved<T>(items: T[], index: number, direction: number): T[] {
  const next = [...items];
  [next[index], next[index + direction]] = [next[index + direction]!, next[index]!];
  return next;
}

/** Which rails open the customer's menu and in what order, with a live phone preview. */
export function MenuExperienceEditor({ settings, products }: { settings: MenuExperienceSettings; products: { id: string; name: string }[] }) {
  const rid = useRestaurantId();
  const [config, setConfig] = useState(settings);
  const [saved, setSaved] = useState(JSON.stringify(settings));
  const [pending, startTransition] = useTransition();
  const dirty = JSON.stringify(config) !== saved;

  function save() {
    startTransition(async () => {
      try {
        const result = await saveMenuExperienceAction(rid, config);
        if (!result.ok) { notify.error(result.error ?? "Não foi possível salvar."); return; }
        setSaved(JSON.stringify(config));
        notify.success("Apresentação do cardápio salva.");
      } catch { notify.error("Não foi possível salvar. Tente novamente."); }
    });
  }

  const toggle = (id: MenuSectionId, enabled: boolean) => setConfig({ ...config, sections: config.sections.map((s) => (s.id === id ? { ...s, enabled } : s)) });
  const enabled = config.sections.filter((s) => s.enabled);

  return <Card className="flex flex-col gap-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-h4 font-bold">Apresentação do cardápio</h2>
        <p className="text-body-sm text-ink-muted">Escolha o que aparece no topo do cardápio e em que ordem. Seções sem produtos ficam ocultas.</p>
      </div>
      <Button loading={pending} disabled={!dirty} onClick={save} className="mz-press">Salvar apresentação</Button>
    </div>

    <div className="grid gap-5 lg:grid-cols-[1fr_260px]">
      <div className="flex flex-col gap-5">
        <ol className="flex flex-col gap-2" aria-label="Seções do topo do cardápio">
          {config.sections.map((section, index) => {
            const meta = SECTIONS[section.id];
            const Icon = meta.icon;
            return <li key={section.id} className={cn("flex items-center gap-3 rounded-2xl border p-3 transition-[background-color,border-color,opacity] duration-200",
              section.enabled ? "border-line bg-surface" : "border-dashed border-line bg-surface-muted opacity-70")}>
              <span className="w-5 text-center text-caption font-bold text-ink-faint tabular-nums">{index + 1}</span>
              <span className={cn("inline-flex size-10 shrink-0 items-center justify-center rounded-xl", section.enabled ? "bg-brand-soft text-brand" : "bg-surface text-ink-faint")}><Icon size={18} aria-hidden /></span>
              <label htmlFor={`sec-${section.id}`} className="min-w-0 flex-1">
                <span className="block text-body-sm font-bold">{meta.label}</span>
                <span className="block text-caption text-ink-muted">{meta.hint}</span>
              </label>
              <div className="flex items-center gap-1">
                <IconButton label={`Subir ${meta.label}`} icon={ArrowUp} size={34} variant="muted" disabled={pending || index === 0} onClick={() => setConfig({ ...config, sections: moved(config.sections, index, -1) })} />
                <IconButton label={`Descer ${meta.label}`} icon={ArrowDown} size={34} variant="muted" disabled={pending || index === config.sections.length - 1} onClick={() => setConfig({ ...config, sections: moved(config.sections, index, 1) })} />
                <Switch id={`sec-${section.id}`} checked={section.enabled} disabled={pending} onCheckedChange={(v) => toggle(section.id, v)} />
              </div>
            </li>;
          })}
        </ol>

        <div className="flex flex-col gap-2.5">
          <h3 className="flex items-center gap-2 text-body font-bold"><Sparkles size={16} className="text-brand" aria-hidden /> Produtos de destaque</h3>
          <Select value="" disabled={pending || config.featuredProductIds.length >= 50} onValueChange={(id) => setConfig({ ...config, featuredProductIds: [...config.featuredProductIds, id] })}>
            <SelectTrigger aria-label="Adicionar produto de destaque"><SelectValue placeholder="Adicionar um produto aos destaques" /></SelectTrigger>
            <SelectContent>{products.filter((p) => !config.featuredProductIds.includes(p.id)).map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
          </Select>
          {config.featuredProductIds.length > 0 ? <ul className="flex flex-wrap gap-2">
            {config.featuredProductIds.map((id, index) => {
              const name = products.find((p) => p.id === id)?.name ?? "Produto removido";
              return <li key={id} className="mz-enter inline-flex items-center gap-1 rounded-full border border-line bg-surface py-1 pl-3 pr-1 text-body-sm">
                <span className="text-caption font-bold text-ink-faint">{index + 1}</span>
                <span className="max-w-44 truncate font-semibold">{name}</span>
                <IconButton label={`Mover ${name} para a esquerda`} icon={ArrowUp} size={34} variant="muted" className="-rotate-90" disabled={pending || index === 0} onClick={() => setConfig({ ...config, featuredProductIds: moved(config.featuredProductIds, index, -1) })} />
                <IconButton label={`Remover ${name} dos destaques`} icon={X} size={34} variant="muted" disabled={pending} onClick={() => setConfig({ ...config, featuredProductIds: config.featuredProductIds.filter((x) => x !== id) })} />
              </li>;
            })}
          </ul> : <p className="text-caption text-ink-muted">Nenhum destaque escolhido. Só produtos publicados aparecem para o cliente.</p>}
        </div>
      </div>

      <figure aria-label="Prévia do topo do cardápio" className="hidden flex-col items-center gap-2 lg:flex">
        <div className="w-full rounded-[2rem] border-[6px] border-ink bg-surface p-3 shadow-cta">
          <div className="mb-3 h-16 rounded-2xl mz-gradient-hero" />
          <div className="flex flex-col gap-3">
            {enabled.length === 0 && <p className="py-6 text-center text-caption text-ink-muted">Só as categorias aparecem.</p>}
            {enabled.map((s) => <div key={s.id} className="mz-enter flex flex-col gap-1.5">
              <span className="text-caption font-bold">{SECTIONS[s.id].label}</span>
              <div className="flex gap-1.5 overflow-hidden">
                {[0, 1, 2].map((i) => <span key={i} className="h-12 w-16 shrink-0 rounded-lg bg-surface-muted" />)}
              </div>
            </div>)}
            <span className="text-caption font-bold text-ink-faint">Categorias…</span>
          </div>
        </div>
        <figcaption className="text-caption text-ink-muted">Prévia: como o topo do cardápio fica no celular.</figcaption>
      </figure>
    </div>
  </Card>;
}
