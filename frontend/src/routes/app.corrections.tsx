import { createFileRoute } from "@tanstack/react-router";
import { CheckCheck, ImageOff, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, EmptyState, Panel } from "@/components/app/AppShell";
import { DetectFrame } from "@/components/brand/DetectFrame";
import { StateBadge } from "@/components/viz/StateBadge";
import { Button } from "@/components/ui/button";
import { useSnapshot, useSubmitCorrection } from "@/hooks/use-snapshot";
import { fmtPct, fmtTime, STATE_LABEL } from "@/lib/format";
import { pageHead } from "@/lib/head";
import type { TableState } from "@/lib/types";

export const Route = createFileRoute("/app/corrections")({
  head: () => pageHead("AI Review Center", "Supervision humaine : vérifiez et corrigez les prédictions incertaines."),
  component: Review,
});

function Review() {
  const { zones, statusMap, stateOf, corrections, overrides } = useSnapshot();
  const submit = useSubmitCorrection();
  const pending = zones.filter((z) => statusMap[z.id]?.state === "incertaine" && !overrides[z.id]);
  const fix = (tableId: string, to: TableState) => {
    const c = { tableId, timeSec: statusMap[tableId]?.lastChangeSec ?? 0, predicted: statusMap[tableId]?.state ?? "incertaine", corrected: to };
    void submit(c);
    toast.success(`${tableId} : ${STATE_LABEL[to]} — correction enregistrée`);
  };
  return (
    <>
      <PageHeader eyebrow="Human-in-the-Loop" title="AI Review Center" desc="Le modèle signale ses doutes. Vous tranchez. Chaque décision est enregistrée dans analysis.db, sans modifier les prédictions IA." />
      <div className="space-y-8 p-6 lg:p-8">
        {pending.length === 0 ? <EmptyState icon={CheckCheck} title="Tout est vérifié" desc="Aucune prédiction incertaine en attente." /> : (
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {pending.map((z) => {
              const s = statusMap[z.id];
              return (
                <article key={z.id} className="overflow-hidden rounded-lg border bg-card">
                  <div className="relative flex aspect-video items-center justify-center bg-night bg-grid">
                    <div className="relative h-1/2 w-1/2"><DetectFrame label={z.id} /></div>
                    <span className="absolute bottom-2 left-2 flex items-center gap-1 text-[11px] text-night-foreground/60"><ImageOff className="h-3 w-3" />Capture non disponible</span>
                  </div>
                  <div className="space-y-3 p-4">
                    <div className="flex items-center justify-between"><h3 className="font-display text-lg font-bold">{z.label}</h3><StateBadge state={stateOf(z.id)} /></div>
                    <dl className="grid grid-cols-2 text-sm"><div><dt className="text-muted-foreground">Confiance</dt><dd className="font-mono">{fmtPct(s?.confidence ?? null)}</dd></div><div><dt className="text-muted-foreground">Moment</dt><dd className="font-mono">{fmtTime(s?.lastChangeSec ?? null)}</dd></div></dl>
                    <div className="grid grid-cols-3 gap-2">
                      {(["libre", "occupee", "incertaine"] as TableState[]).map((t) => <Button key={t} size="sm" variant="outline" onClick={() => fix(z.id, t)}>{STATE_LABEL[t]}</Button>)}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
        <Panel title="Historique des corrections">
          {corrections.length === 0 ? <EmptyState icon={UserCheck} title="Aucune correction" desc="Les corrections apparaîtront ici." /> : (
            <ul className="divide-y">
              {corrections.map((c) => <li key={c.id} className="flex flex-wrap items-center gap-3 py-2.5 text-sm"><span className="w-10 font-display font-bold">{c.tableId}</span><StateBadge state={c.predicted} />→<StateBadge state={c.corrected} /><span className="font-mono text-xs text-muted-foreground">vidéo {fmtTime(c.timeSec)}</span><span className="ml-auto text-xs text-muted-foreground">{new Date(c.at).toLocaleString("fr-FR")}</span></li>)}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
