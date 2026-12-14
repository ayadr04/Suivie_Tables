import { createFileRoute } from "@tanstack/react-router";
import { AnimatePresence, motion } from "framer-motion";
import { Image as ImageIcon, LayoutPanelTop, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/AppShell";
import { EmptyState } from "@/components/app/AppShell";
import { MapLegend, RestaurantMap } from "@/components/viz/RestaurantMap";
import { DemoBadge, StateBadge } from "@/components/viz/StateBadge";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useSnapshot, useSubmitCorrection } from "@/hooks/use-snapshot";
import { IS_DEMO } from "@/lib/api";
import { fmtPct, fmtTime, STATE_LABEL } from "@/lib/format";
import { pageHead } from "@/lib/head";
import type { TableState } from "@/lib/types";

export const Route = createFileRoute("/app/carte")({
  head: () => pageHead("Smart Restaurant Map", "Jumeau numérique interactif de votre salle : l'état de chaque table en temps d'analyse."),
  component: SmartMap,
});

function SmartMap() {
  const { zones, statusMap, overrides, stateOf, events } = useSnapshot();
  const [sel, setSel] = useState<string | null>(null);
  const submit = useSubmitCorrection();
  const [mode, setMode] = useState<"plan" | "image">("plan");
  const zone = zones.find((z) => z.id === sel);
  const st = sel ? statusMap[sel] : undefined;

  const correct = (to: TableState) => {
    if (!sel) return;
    const c = { tableId: sel, timeSec: st?.lastChangeSec ?? 0, predicted: stateOf(sel), corrected: to };
    void submit(c);
    toast.success(`${sel} corrigée : ${STATE_LABEL[to]}`);
  };

  return (
    <>
      <PageHeader eyebrow="Digital Twin" title="Smart Restaurant Map" desc="Plan schématique configurable à partir de zones.json — ce n'est pas une reconstruction automatique de la salle." actions={<>{IS_DEMO && <DemoBadge />}
        <ToggleGroup type="single" value={mode} onValueChange={(v) => v && setMode(v as "plan" | "image")} variant="outline">
          <ToggleGroupItem value="plan"><LayoutPanelTop className="h-4 w-4" />Plan</ToggleGroupItem>
          <ToggleGroupItem value="image"><ImageIcon className="h-4 w-4" />Image réelle</ToggleGroupItem>
        </ToggleGroup></>} />
      <div className="relative flex min-h-[calc(100vh-9rem)]">
        <div className="flex-1 p-6 lg:p-8">
          <div className="mb-4"><MapLegend /></div>
          {mode === "plan" ? (
            <div className="rounded-xl border bg-card p-3"><div className="aspect-[96/62]"><RestaurantMap zones={zones} statuses={statusMap} overrides={overrides} selected={sel} onSelect={setSel} /></div></div>
          ) : (
            <EmptyState icon={ImageIcon} title="Aucune image de la salle" desc="Importez une capture de la caméra pour superposer les zones de détection issues de zones.json sur l'image réelle." />
          )}
        </div>
        <AnimatePresence>
          {zone && (
            <motion.aside initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }} className="w-full max-w-sm shrink-0 border-l bg-card p-6 max-lg:absolute max-lg:inset-y-0 max-lg:right-0 max-lg:z-10 max-lg:shadow-xl">
              <div className="flex items-start justify-between">
                <div><div className="font-mono text-xs text-muted-foreground">{zone.id}</div><h2 className="text-2xl font-bold">{zone.label}</h2></div>
                <Button variant="ghost" size="icon" onClick={() => setSel(null)} aria-label="Fermer"><X /></Button>
              </div>
              <div className="mt-3"><StateBadge state={stateOf(zone.id)} /></div>
              <dl className="mt-6 grid grid-cols-2 gap-4 text-sm">
                <div><dt className="text-muted-foreground">Personnes détectées</dt><dd className="font-mono text-lg">{st?.persons ?? "—"}</dd></div>
                <div><dt className="text-muted-foreground">Confiance</dt><dd className="font-mono text-lg">{fmtPct(st?.confidence ?? null)}</dd></div>
                <div><dt className="text-muted-foreground">Occupée depuis</dt><dd className="font-mono text-lg">{fmtTime(st?.occupiedSinceSec ?? null)}</dd></div>
                <div><dt className="text-muted-foreground">Dernier changement</dt><dd className="font-mono text-lg">{fmtTime(st?.lastChangeSec ?? null)}</dd></div>
              </dl>
              <h3 className="mt-8 text-sm font-semibold">Corriger l'état</h3>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {(["libre", "occupee", "incertaine"] as TableState[]).map((s) => <Button key={s} size="sm" variant={stateOf(zone.id) === s ? "default" : "outline"} onClick={() => correct(s)}>{STATE_LABEL[s]}</Button>)}
              </div>
              <h3 className="mt-8 text-sm font-semibold">Historique</h3>
              <ol className="mt-3 space-y-2 text-sm">
                {events.filter((e) => e.tableId === zone.id).map((e) => (
                  <li key={e.id} className="flex items-center gap-2"><span className="w-12 font-mono text-xs text-muted-foreground">{fmtTime(e.timeSec)}</span><StateBadge state={e.from} />→<StateBadge state={e.to} /></li>
                ))}
              </ol>
            </motion.aside>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}
