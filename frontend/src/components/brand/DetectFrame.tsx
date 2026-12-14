import { cn } from "@/lib/utils";

/** Cadre de détection inspiré des angles du logo : quatre coins seulement. */
export function DetectFrame({ className, label }: { className?: string; label?: string }) {
  const c = "absolute h-4 w-4 border-primary";
  return (
    <div className={cn("pointer-events-none absolute inset-0", className)} aria-hidden>
      <span className={cn(c, "left-0 top-0 border-l-2 border-t-2")} />
      <span className={cn(c, "right-0 top-0 border-r-2 border-t-2")} />
      <span className={cn(c, "bottom-0 left-0 border-b-2 border-l-2")} />
      <span className={cn(c, "bottom-0 right-0 border-b-2 border-r-2")} />
      {label && (
        <span className="absolute -top-5 left-0 bg-primary px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-primary-foreground">
          {label}
        </span>
      )}
    </div>
  );
}

export function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.18em] text-primary", className)}>
      <span className="h-2 w-2 rotate-45 border-2 border-primary" />
      {children}
    </div>
  );
}
