"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { Save } from "lucide-react";
import { Button, notify } from "@/components/ui";
import { safely } from "@/components/admin/safely";
import type { FieldErrors } from "@/lib/schemas/auth";
import { cn } from "@/lib/cn";

type Result = { ok: true } | { ok: false; error?: string; fieldErrors?: FieldErrors };
type Entry = { label: string; dirty: boolean; blocked?: boolean; run: () => Promise<Result>; onSaved?: () => void };

type Ctx = {
  setEntry: (id: string, entry: Entry | null) => void;
  setDirty: (id: string, dirty: boolean, label?: string, blocked?: boolean) => void;
  setErrorsFor: (id: string, errors: FieldErrors) => void;
  errorsOf: (id: string) => FieldErrors;
  saveAll: () => void;
  pending: boolean;
};

const SaveAllContext = createContext<Ctx | null>(null);

/**
 * One "Salvar alterações" for the whole settings page: every section registers what it would save, and the bar
 * saves the changed ones in order. Each section keeps its own field errors.
 */
export function SettingsSaveProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const entries = useRef(new Map<string, Entry>());
  const [dirtyMap, setDirtyMap] = useState<Record<string, { label: string; blocked: boolean }>>({});
  const [errors, setErrors] = useState<Record<string, FieldErrors>>({});
  const [pending, startTransition] = useTransition();

  const setEntry = useCallback((id: string, entry: Entry | null) => {
    if (entry) entries.current.set(id, entry); else entries.current.delete(id);
  }, []);
  const setDirty = useCallback((id: string, dirty: boolean, label = "", blocked = false) => {
    setDirtyMap((map) => {
      if (!dirty) { if (!(id in map)) return map; const next = { ...map }; delete next[id]; return next; }
      if (map[id]?.label === label && map[id]?.blocked === blocked) return map;
      return { ...map, [id]: { label, blocked } };
    });
  }, []);
  const setErrorsFor = useCallback((id: string, e: FieldErrors) => setErrors((all) => ({ ...all, [id]: e })), []);
  const errorsOf = useCallback((id: string) => errors[id] ?? {}, [errors]);

  const saveAll = useCallback(() => {
    startTransition(safely(async () => {
      const todo = [...entries.current.entries()].filter(([, e]) => e.dirty && !e.blocked);
      if (todo.length === 0) return;
      const failed: string[] = [];
      for (const [id, entry] of todo) {
        const result = await entry.run();
        if (result.ok) { setErrorsFor(id, {}); entry.onSaved?.(); setDirty(id, false); }
        else {
          setErrorsFor(id, { ...(result.fieldErrors ?? {}), ...(result.error && !result.fieldErrors ? { _form: result.error } : {}) });
          failed.push(entry.label);
        }
      }
      if (failed.length === 0) notify.success(todo.length === 1 ? `${todo[0]![1].label} salvo.` : "Tudo salvo.");
      else notify.error(`Revise ${failed.join(", ")}.`);
      router.refresh();
    }));
  }, [router, setDirty, setErrorsFor]);

  const value = useMemo(() => ({ setEntry, setDirty, setErrorsFor, errorsOf, saveAll, pending }), [setEntry, setDirty, setErrorsFor, errorsOf, saveAll, pending]);
  const labels = Object.values(dirtyMap).map((d) => d.label);
  const blocked = Object.values(dirtyMap).some((d) => d.blocked);

  return <SaveAllContext.Provider value={value}>
    {children}
    {/* Phones: a round button in the bottom-right corner, above the content. */}
    {labels.length > 0 && <button type="button" onClick={saveAll} disabled={blocked || pending}
      aria-label={`Salvar alterações: ${labels.join(", ")}`}
      className="mz-check-pop fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-40 inline-flex size-14 items-center justify-center rounded-full bg-inverse text-white shadow-cta transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.94] disabled:opacity-60 sm:hidden">
      {pending ? <span aria-hidden className="size-5 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : <Save size={22} aria-hidden />}
      <span aria-hidden className="absolute -top-1 -right-1 inline-flex min-w-5 items-center justify-center rounded-full bg-brand px-1 text-caption font-extrabold">{labels.length}</span>
    </button>}
    {/* Tablet and desktop: the bar at the bottom of the page. */}
    <div aria-live="polite" className={cn(
      "pointer-events-none sticky bottom-3 z-30 mt-2 hidden justify-center transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] sm:flex",
      labels.length ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0",
    )}>
      {labels.length > 0 && <div className="pointer-events-auto flex w-full max-w-2xl flex-wrap items-center justify-between gap-3 rounded-2xl bg-inverse px-4 py-3 text-white shadow-cta sm:flex-nowrap">
        <p className="min-w-0 text-body-sm"><span className="font-bold">Alterações não salvas</span><span className="text-white/70"> · {labels.join(", ")}</span></p>
        <Button variant="white" size="md" loading={pending} disabled={blocked} onClick={saveAll} className="w-full shrink-0 sm:w-auto">Salvar alterações</Button>
      </div>}
    </div>
  </SaveAllContext.Provider>;
}

/**
 * A settings section joins the single save: pass whether it changed and how to save it.
 * Returns its field errors (kept per section), a clear helper and the submit handler for Enter.
 */
export function useSectionSave(id: string, label: string, entry: Omit<Entry, "label">) {
  const ctx = useContext(SaveAllContext);
  if (!ctx) throw new Error("useSectionSave must be used inside SettingsSaveProvider");
  const { setEntry, setDirty, setErrorsFor, errorsOf, saveAll, pending } = ctx;
  const latest = useRef(entry);
  useEffect(() => { latest.current = entry; });
  useEffect(() => {
    setEntry(id, { label, get dirty() { return latest.current.dirty; }, get blocked() { return latest.current.blocked; }, run: () => latest.current.run(), onSaved: () => latest.current.onSaved?.() });
    return () => { setEntry(id, null); setDirty(id, false); };
  }, [id, label, setEntry, setDirty]);
  useEffect(() => { setDirty(id, entry.dirty, label, Boolean(entry.blocked)); }, [id, label, entry.dirty, entry.blocked, setDirty]);

  const errors = errorsOf(id);
  const setErrors = (e: FieldErrors) => setErrorsFor(id, e);
  const clear = (...keys: string[]) => {
    if (!keys.some((k) => errors[k])) return;
    const next = { ...errors };
    keys.forEach((k) => delete next[k]);
    setErrorsFor(id, next);
  };
  const submit = (event: { preventDefault(): void }) => { event.preventDefault(); saveAll(); };
  return { pending, errors, setErrors, clear, submit };
}
