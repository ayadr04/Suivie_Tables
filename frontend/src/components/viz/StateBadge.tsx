import { CircleCheck, CircleHelp, CircleSlash, Users } from "lucide-react";
import { STATE_LABEL, STATE_VAR } from "@/lib/format";
import type { TableState } from "@/lib/types";
import { cn } from "@/lib/utils";

export const STATE_ICON = { libre: CircleCheck, occupee: Users, incertaine: CircleHelp, indisponible: CircleSlash } as const;

export function StateBadge({ state, className }: { state: TableState; className?: string }) {
  const Icon = STATE_ICON[state];
  return (
    <span
      className={cn("inline-flex items-center gap-1.5 rounded-sm border px-2 py-0.5 text-xs font-medium", className)}
      style={{ color: STATE_VAR[state], borderColor: `color-mix(in oklab, ${STATE_VAR[state]} 40%, transparent)`, background: `color-mix(in oklab, ${STATE_VAR[state]} 10%, transparent)` }}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {STATE_LABEL[state]}
    </span>
  );
}

export function DemoBadge({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-sm border border-uncertain/40 bg-uncertain/10 px-2 py-0.5 font-mono text-[11px] uppercase tracking-wider text-uncertain", className)}>
      Données de démonstration
    </span>
  );
}
