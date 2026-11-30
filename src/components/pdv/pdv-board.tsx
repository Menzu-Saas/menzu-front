"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Banknote, CreditCard, Minus, Plus, QrCode, Search, ShoppingBag, Trash2, Utensils, Wallet } from "lucide-react";
import { useRestaurantId } from "@/components/admin/current-restaurant";
import { Button, Input, ResponsiveSheet, Switch, Textarea } from "@/components/ui";
import { SuccessCheck } from "@/components/ui/success-check";
import { cn } from "@/lib/cn";
import { formatMoney, parseMoneyToCents } from "@/lib/money";
import { addLine, cartTotal, changeDue, lineTotal, setQuantity, toItems, type PdvLine } from "@/lib/pdv";
import { maskPhone } from "@/lib/phone";
import type { FieldErrors } from "@/lib/schemas/auth";
import { createCounterOrderAction } from "@/server/actions/counter";
import { salonOrderAction } from "@/server/actions/salon";
import { cashbackBalanceAction } from "@/server/actions/growth";
import { isValidBrPhone, onlyDigits } from "@/lib/phone";
import type { PublicCategory, PublicProduct } from "@/server/queries/public-menu";
import { ProductImage } from "@/components/menu/product-image";
import { ProductOptionsSheet } from "./product-options-sheet";

type Paid = "CASH" | "CARD" | "PIX";
const PAY: { value: Paid; label: string; icon: typeof Banknote }[] = [
  { value: "CASH", label: "Dinheiro", icon: Banknote },
  { value: "CARD", label: "Cartão", icon: CreditCard },
  { value: "PIX", label: "Pix", icon: QrCode },
];

const Kbd = ({ children }: { children: string }) => <kbd className="hidden rounded border border-line bg-surface-muted px-1 font-mono text-micro text-ink-muted lg:inline">{children}</kbd>;
const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);

/**
 * Counter sale (PDV). Products on the left, the order on the right. Keyboard: P search, B/M counter or table,
 * O note, R payment, Enter generate the order. The database prices and accepts the order.
 */
export function PdvBoard({ categories, cashOpen, salon }: {
  categories: PublicCategory[]; cashOpen: boolean;
  /** Floor mode: the order goes to this table or tab's bill (paid when the bill is closed). */
  salon?: { tableId?: string; tabId?: string; label: string };
}) {
  const rid = useRestaurantId();
  const [category, setCategory] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [lines, setLines] = useState<PdvLine[]>([]);
  const [picking, setPicking] = useState<PublicProduct | null>(null);
  const [type, setType] = useState<"PICKUP" | "DINE_IN">("PICKUP");
  const [table, setTable] = useState("");
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [showNotes, setShowNotes] = useState(false);
  const [paid, setPaid] = useState<Paid>("CASH");
  const [paidNow, setPaidNow] = useState(true);
  const [given, setGiven] = useState("");
  const [cashback, setCashback] = useState<{ phone: string; cents: number } | null>(null);
  const [useCashback, setUseCashback] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [done, setDone] = useState<{ number: number; total: number; orderId: string; cashOpen: boolean; paidNow: boolean } | null>(null);
  const [pending, startTransition] = useTransition();
  const searchRef = useRef<HTMLInputElement>(null);
  const notesRef = useRef<HTMLTextAreaElement>(null);
  const submitRef = useRef<() => void>(() => {});

  const products = useMemo(() => categories.flatMap((c) => c.products.map((p) => ({ ...p, categoryName: c.name }))), [categories]);
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => p.available && (!category || p.categoryId === category) && (!q || p.name.toLowerCase().includes(q)));
  }, [products, category, query]);
  const total = cartTotal(lines);
  const givenCents = given.trim() ? parseMoneyToCents(given) : null;
  const change = paid === "CASH" ? changeDue(total, givenCents) : null;
  const cashbackAvailable = cashback && cashback.phone === onlyDigits(phone) ? cashback.cents : 0;

  function pick(p: PublicProduct) {
    const needsChoice = p.variants.some((v) => v.available) || p.addonGroups.length > 0;
    if (needsChoice) { setPicking(p); return; }
    setLines((l) => addLine(l, { productId: p.id, name: p.name, variantId: null, variantName: null, unitCents: p.promoPriceCents ?? p.priceCents, quantity: 1, addons: [], notes: "" }));
  }

  function reset() {
    setLines([]); setPhone(""); setName(""); setNotes(""); setShowNotes(false); setGiven(""); setTable(""); setErrors({});
  }

  function submit() {
    if (pending || lines.length === 0) return;
    setErrors({});
    startTransition(async () => {
      if (salon) {
        const res = await salonOrderAction(rid, { tableId: salon.tableId, tabId: salon.tabId }, { items: toItems(lines), notes: notes || undefined, customerName: name || undefined });
        if (!res.ok) { setErrors({ _form: res.error }); return; }
        setDone({ number: res.number, total, orderId: "", cashOpen, paidNow: false });
        reset();
        return;
      }
      const res = await createCounterOrderAction(rid, {
        type, tableNumber: type === "DINE_IN" ? Number(table) || null : null, customerName: name, customerPhone: phone,
        notes: notes || undefined, items: toItems(lines), paidWith: paid, paidNow, useCashback: useCashback && cashbackAvailable > 0,
        changeForCents: paid === "CASH" && givenCents ? givenCents : null,
      });
      if (!res.ok) { setErrors({ ...(res.fieldErrors ?? {}), ...(res.error ? { _form: res.error } : {}) }); return; }
      setDone({ number: res.number, total: res.totalCents, orderId: res.orderId, cashOpen: res.cashOpen, paidNow: res.paidNow });
      setUseCashback(false); setCashback(null);
      reset();
    });
  }
  useEffect(() => { submitRef.current = submit; });

  // Cashback of the typed phone (counter only).
  useEffect(() => {
    const digits = onlyDigits(phone);
    if (salon || !isValidBrPhone(digits)) return;
    let stop = false;
    const t = window.setTimeout(async () => {
      const res = await cashbackBalanceAction(rid, digits).catch(() => null);
      if (!stop) setCashback(res?.found && res.cents > 0 ? { phone: digits, cents: res.cents } : null);
    }, 400);
    return () => { stop = true; window.clearTimeout(t); };
  }, [phone, rid, salon]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey || picking || done) return;
      if (e.key === "Enter" && !(e.target instanceof HTMLTextAreaElement)) { e.preventDefault(); submitRef.current(); return; }
      if (isTyping(e.target)) { if (e.key === "Escape") (e.target as HTMLElement).blur(); return; }
      const k = e.key.toLowerCase();
      if (k === "p") { e.preventDefault(); searchRef.current?.focus(); }
      else if (k === "b") setType("PICKUP");
      else if (k === "m") setType("DINE_IN");
      else if (k === "o") { e.preventDefault(); setShowNotes(true); setTimeout(() => notesRef.current?.focus(), 0); }
      else if (k === "r") setPaid((p) => PAY[(PAY.findIndex((x) => x.value === p) + 1) % PAY.length]!.value);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [picking, done]);

  return <div className="grid min-h-[calc(100dvh-8rem)] gap-4 lg:grid-cols-[1fr_380px]">
    {/* Products */}
    <section aria-label="Produtos" className="flex min-w-0 flex-col gap-3 rounded-3xl border border-line bg-surface p-4">
      <div className="flex items-center gap-2 rounded-2xl border border-line bg-surface-muted px-3 focus-within:border-accent">
        <Search size={18} className="text-ink-muted" aria-hidden />
        <label htmlFor="pdv-search" className="sr-only">Pesquisar produto</label>
        <input id="pdv-search" ref={searchRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Pesquisar produto"
          className="min-h-11 min-w-0 flex-1 bg-transparent text-body outline-none" autoComplete="off" />
        <Kbd>P</Kbd>
      </div>
      <nav aria-label="Categorias" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {[{ id: null, name: "Todos" }, ...categories.map((c) => ({ id: c.id, name: c.name }))].map((c) => (
          <button key={c.id ?? "all"} type="button" onClick={() => setCategory(c.id)} aria-pressed={category === c.id}
            className={cn("mz-press shrink-0 rounded-full border px-3.5 py-1.5 text-body-sm font-bold", category === c.id ? "border-ink bg-ink text-white" : "border-line text-ink-secondary hover-fine:bg-surface-muted")}>{c.name}</button>
        ))}
      </nav>
      {visible.length === 0 ? <p className="py-10 text-center text-body-sm text-ink-muted">Nenhum produto encontrado.</p>
        : <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
          {visible.map((p, i) => <li key={p.id} className="mz-enter" style={{ ["--i" as string]: Math.min(i, 12) }}>
            <button type="button" onClick={() => pick(p)} className="mz-press flex h-full w-full flex-col overflow-hidden rounded-2xl border border-line bg-surface text-left hover-fine:border-line-strong">
              <span className="relative aspect-[4/3] w-full bg-surface-muted">
                <ProductImage url={p.imageUrl} alt="" className="absolute inset-0 size-full" sizes="180px" />
              </span>
              <span className="flex flex-1 flex-col gap-1 p-2.5">
                <span className="line-clamp-2 text-body-sm font-bold">{p.name}</span>
                <span className="mt-auto text-body-sm font-extrabold text-brand tabular-nums">{formatMoney(p.promoPriceCents ?? p.priceCents)}</span>
              </span>
            </button>
          </li>)}
        </ul>}
    </section>

    {/* Order */}
    <section aria-label="Pedido" className="flex min-w-0 flex-col rounded-3xl border border-line bg-surface lg:sticky lg:top-4 lg:max-h-[calc(100dvh-6rem)]">
      {salon ? <div className="flex items-center justify-between gap-2 border-b border-line p-3">
        <span className="inline-flex items-center gap-2 text-subheading"><Utensils size={18} className="text-brand" aria-hidden />{salon.label}</span>
        <Link href="/painel/salao" className="text-body-sm font-bold text-ink-muted hover-fine:text-ink">Voltar ao salão</Link>
      </div> : <div className="flex items-center gap-1.5 border-b border-line p-3" role="radiogroup" aria-label="Tipo de pedido">
        {([["PICKUP", "Balcão", ShoppingBag, "B"], ["DINE_IN", "Mesa", Utensils, "M"]] as const).map(([v, label, Icon, key]) => (
          <button key={v} type="button" role="radio" aria-checked={type === v} onClick={() => setType(v)}
            className={cn("mz-press flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2 text-body-sm font-bold", type === v ? "bg-ink text-white" : "text-ink-secondary hover-fine:bg-surface-muted")}>
            <Icon size={16} aria-hidden />{label}<Kbd>{key}</Kbd>
          </button>
        ))}
        {!cashOpen && <Link href="/painel/caixa" className="ml-1 rounded-lg bg-warning-soft px-2 py-1 text-caption font-bold text-warning" title="Abra o caixa para registrar as vendas">Caixa fechado</Link>}
      </div>}

      <ul className="flex min-h-40 flex-1 flex-col gap-2 overflow-y-auto p-3" aria-label="Itens do pedido">
        {lines.length === 0 && <li className="m-auto max-w-56 py-8 text-center text-body-sm text-ink-muted">Toque nos produtos ao lado para montar o pedido.</li>}
        {lines.map((l) => <li key={l.key} className="mz-enter rounded-2xl border border-line p-2.5">
          <div className="flex items-start justify-between gap-2">
            <span className="min-w-0 text-body-sm font-bold">{l.name}{l.variantName && <span className="font-normal text-ink-muted"> · {l.variantName}</span>}</span>
            <span className="shrink-0 text-body-sm font-bold tabular-nums">{formatMoney(lineTotal(l))}</span>
          </div>
          {(l.addons.length > 0 || l.notes) && <p className="mt-0.5 text-caption text-ink-muted">{[...l.addons.map((a) => `+ ${a.quantity > 1 ? a.quantity + "x " : ""}${a.name}`), l.notes && `“${l.notes}”`].filter(Boolean).join(" · ")}</p>}
          <div className="mt-2 flex items-center gap-1.5">
            <button type="button" aria-label={`Diminuir ${l.name}`} onClick={() => setLines((x) => setQuantity(x, l.key, l.quantity - 1))} className="mz-press inline-flex size-7 items-center justify-center rounded-lg border border-line">{l.quantity === 1 ? <Trash2 size={13} /> : <Minus size={13} />}</button>
            <span className="w-6 text-center text-body-sm font-bold tabular-nums">{l.quantity}</span>
            <button type="button" aria-label={`Aumentar ${l.name}`} onClick={() => setLines((x) => setQuantity(x, l.key, l.quantity + 1))} className="mz-press inline-flex size-7 items-center justify-center rounded-lg border border-line"><Plus size={13} /></button>
          </div>
        </li>)}
      </ul>

      <div className="flex flex-col gap-2.5 border-t border-line p-3">
        {showNotes ? <Textarea ref={notesRef} rows={2} maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Observação do pedido" aria-label="Observação do pedido" />
          : <button type="button" onClick={() => setShowNotes(true)} className="flex w-fit items-center gap-1.5 text-body-sm font-bold text-brand">+ Observação do pedido <Kbd>O</Kbd></button>}
        {salon ? <Input placeholder="Nome do cliente (opcional)" aria-label="Nome do cliente" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          : <div className="grid grid-cols-2 gap-2">
          <Input inputMode="tel" placeholder="(DDD) telefone" aria-label="Telefone do cliente" value={phone} onChange={(e) => setPhone(maskPhone(e.target.value))} invalid={Boolean(errors.customerPhone) || undefined} />
          <Input placeholder="Nome do cliente" aria-label="Nome do cliente" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} invalid={Boolean(errors.customerName) || undefined} />
        </div>}
        {!salon && cashbackAvailable > 0 && <label className="mz-enter flex items-center justify-between gap-2 rounded-xl border border-success/30 bg-success-soft px-3 py-2 text-body-sm">
          <span><strong>Cashback disponível:</strong> {formatMoney(cashbackAvailable)}</span>
          <Switch checked={useCashback} onCheckedChange={setUseCashback} aria-label="Usar cashback neste pedido" />
        </label>}
        {!salon && type === "DINE_IN" && <Input inputMode="numeric" placeholder="Número da mesa" aria-label="Número da mesa" value={table} onChange={(e) => setTable(e.target.value.replace(/\D/g, "").slice(0, 3))} invalid={Boolean(errors.tableNumber) || undefined} />}

        {!salon && <>
        <div role="radiogroup" aria-label="Forma de pagamento" className="grid grid-cols-3 gap-1.5">
          {PAY.map(({ value, label, icon: Icon }) => <button key={value} type="button" role="radio" aria-checked={paid === value} onClick={() => setPaid(value)}
            className={cn("mz-press flex flex-col items-center gap-1 rounded-xl border py-2 text-caption font-bold", paid === value ? "border-brand bg-brand-soft text-ink" : "border-line text-ink-secondary")}>
            <Icon size={16} aria-hidden />{label}
          </button>)}
        </div>
        <div className="flex items-center justify-between gap-2 text-body-sm">
          <label htmlFor="pdv-paid" className="flex items-center gap-2 font-semibold"><Wallet size={15} aria-hidden /> Pago agora <Kbd>R</Kbd></label>
          <Switch id="pdv-paid" checked={paidNow} onCheckedChange={setPaidNow} />
        </div>
        {paid === "CASH" && paidNow && <div className="flex items-center gap-2">
          <Input inputMode="decimal" placeholder="Valor recebido" aria-label="Valor recebido em dinheiro" value={given} onChange={(e) => setGiven(e.target.value.replace(/[^\d.,]/g, ""))} />
          <span className="shrink-0 text-body-sm">{change !== null ? <>Troco <strong className="tabular-nums">{formatMoney(change)}</strong></> : <span className="text-ink-muted">Troco —</span>}</span>
        </div>}
        </>}

        {Object.values(errors).length > 0 && <p role="alert" className="mz-shake text-caption font-semibold text-danger">{errors._form ?? Object.values(errors)[0]}</p>}

        <div className="flex items-center justify-between rounded-2xl bg-surface-muted px-3.5 py-2.5">
          <span className="text-body-sm font-bold">Total</span>
          <span className="text-2xl font-extrabold tabular-nums">{formatMoney(total)}</span>
        </div>
        <Button size="lg" loading={pending} disabled={lines.length === 0} onClick={submit} className="min-h-13">{salon ? "Enviar para a cozinha" : "Gerar pedido"} <Kbd>Enter</Kbd></Button>
      </div>
    </section>

    {picking && <ProductOptionsSheet product={picking} onClose={() => setPicking(null)} onAdd={(line) => setLines((l) => addLine(l, line))} />}

    <ResponsiveSheet open={done !== null} onOpenChange={(open) => { if (!open) { setDone(null); setTimeout(() => searchRef.current?.focus(), 0); } }} title={salon ? "Pedido enviado" : "Pedido gerado"} size="sm">
      {done && <div role="status" className="flex flex-col items-center gap-3 py-4 text-center">
        <SuccessCheck size={88} />
        <p className="text-3xl font-extrabold">#{done.number}</p>
        {salon ? <>
          <p className="text-body-sm text-ink-secondary">{formatMoney(done.total)} na conta da {salon.label.toLowerCase()}. Já foi para a cozinha.</p>
          <div className="mt-2 flex w-full gap-2">
            <Link href="/painel/salao" className="mz-press flex min-h-11 flex-1 items-center justify-center rounded-xl border border-line font-bold">Voltar ao salão</Link>
            <Button className="flex-1" onClick={() => setDone(null)}>Mais itens</Button>
          </div>
        </> : <>
          <p className="text-body-sm text-ink-secondary">{formatMoney(done.total)} · {done.paidNow ? "pago" : "a receber"}{done.paidNow && !done.cashOpen ? " (caixa fechado: não entrou no caixa)" : ""}</p>
          <div className="mt-2 flex w-full gap-2">
            <a href={`/painel/pedidos/${done.orderId}/imprimir?autoprint=1`} target="_blank" rel="noopener" className="mz-press flex min-h-11 flex-1 items-center justify-center rounded-xl border border-line font-bold">Imprimir</a>
            <Button className="flex-1" onClick={() => setDone(null)}>Novo pedido</Button>
          </div>
        </>}
      </div>}
    </ResponsiveSheet>
  </div>;
}
