import { cn } from "@/lib/cn";

/** Animated "done" mark: the circle pops, then the tick draws. Respects reduced motion (see globals.css). */
export function SuccessCheck({ size = 72, tone = "success", className, label }: {
  size?: number; tone?: "success" | "danger" | "neutral"; className?: string; label?: string;
}) {
  const color = tone === "success" ? "bg-success" : tone === "danger" ? "bg-danger" : "bg-ink";
  return (
    <span role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}
      className={cn("mz-check-pop inline-flex items-center justify-center rounded-full text-white", color, className)}
      style={{ width: size, height: size }}>
      <svg width={size * 0.5} height={size * 0.5} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
        {tone === "danger"
          ? <><path className="mz-check-draw" d="M7 7l10 10" /><path className="mz-check-draw" d="M17 7L7 17" /></>
          : tone === "neutral" ? <path className="mz-check-draw" d="M6 12h12" />
          : <path className="mz-check-draw" d="M5 12.5l4.5 4.5L19 7.5" />}
      </svg>
    </span>
  );
}
