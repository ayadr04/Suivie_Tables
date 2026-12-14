import { AnimatePresence, motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";

export function KpiCard({ label, value, icon: Icon, tone }: { label: string; value: string; icon: LucideIcon; tone?: string }) {
  return (
    <div className="control-panel relative overflow-hidden rounded-xl border bg-card p-5">
      <div className="absolute left-0 top-0 h-3 w-3 border-l-2 border-t-2" style={{ borderColor: tone ?? "var(--primary)" }} />
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{label}</span>
        <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-secondary/60"><Icon className="h-4 w-4" style={{ color: tone ?? "var(--signal)" }} /></span>
      </div>
      <AnimatePresence mode="popLayout">
        <motion.div key={value} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="mt-3 font-display text-3xl font-bold">
          {value}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
