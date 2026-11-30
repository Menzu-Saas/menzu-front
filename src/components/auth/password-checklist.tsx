"use client";

import { Check } from "lucide-react";
import { passwordChecks } from "@/lib/schemas/auth";
import { cn } from "@/lib/cn";

/** Live list of the password rules; each one turns green as it is met. */
export function PasswordChecklist({ value, id }: { value: string; id?: string }) {
  const checks = passwordChecks(value);
  return (
    <ul id={id} aria-label="Requisitos da senha" className="grid grid-cols-1 gap-1 text-caption sm:grid-cols-2">
      {checks.map((c) => (
        <li key={c.key} className={cn("flex items-center gap-1.5 transition-colors duration-200", c.ok ? "text-success" : "text-ink-muted")}>
          <span
            aria-hidden
            className={cn(
              "inline-flex size-4 items-center justify-center rounded-full border transition-[background-color,border-color,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]",
              c.ok ? "scale-100 border-success bg-success text-white" : "scale-90 border-line bg-surface",
            )}
          >
            {c.ok && <Check size={10} strokeWidth={3} />}
          </span>
          <span>{c.label}</span>
          <span className="sr-only">{c.ok ? "(atendido)" : "(pendente)"}</span>
        </li>
      ))}
    </ul>
  );
}
