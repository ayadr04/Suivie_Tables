import { createFileRoute } from "@tanstack/react-router";
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PageHeader, Panel } from "@/components/app/AppShell";
import { KpiCard } from "@/components/app/KpiCard";
import { DemoBadge } from "@/components/viz/StateBadge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Activity, Clock, HelpCircle, Percent } from "lucide-react";
import { useSnapshot } from "@/hooks/use-snapshot";
import { IS_DEMO } from "@/lib/api";
import { fmtTime } from "@/lib/format";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/app/statistiques")({
  validateSearch: (s: Record<string, unknown>): { table?: string | undefined; range?: string | undefined } => ({
    ...(typeof s["table"] === "string" ? { table: s["table"] } : {}),
    ...(typeof s["range"] === "string" ? { range: s["range"] } : {}),
  }),
  head: () => pageHead("Analytics Center", "Statistiques d'occupation : évolution, durées, changements d'état et incertitudes."),
  component: Stats,
});

const tip = { background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 6, fontSize: 12 };

function Stats() {
  const { zones, occupancy, events, statusMap, video } = useSnapshot();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const table = search.table ?? "all";
  const range = search.range ?? "all";
  const maxT = range === "all" ? Infinity : Number(range) * 60;
  const series = occupancy.filter((p) => p.timeSec <= maxT);
  const evs = events.filter((e) => (table === "all" || e.tableId === table) && e.timeSec <= maxT);
  const avg = series.length ? series.reduce((a, p) => a + p.occupied / zones.length, 0) / series.length : 0;
  const durations = Object.values(statusMap).map((s) => s.occupiedSinceSec).filter((v): v is number => v !== null);
  const avgDur = durations.length ? durations.reduce((a, b) => a + b, 0) / durations.length : null;
  const perTable = zones.map((z) => ({ table: z.id, changements: events.filter((e) => e.tableId === z.id && e.timeSec <= maxT).length, incertitudes: events.filter((e) => e.tableId === z.id && e.to === "incertaine" && e.timeSec <= maxT).length }));
  const set = (k: "table" | "range", v: string) => navigate({ search: (p) => ({ ...p, [k]: v === "all" ? undefined : v }) });

  return (
    <>
      <PageHeader eyebrow="Analytics Center" title="Statistiques d'occupation" actions={IS_DEMO ? <DemoBadge /> : undefined} />
      <div className="space-y-6 p-6 lg:p-8">
        <div className="flex flex-wrap gap-3">
          <Select value={table} onValueChange={(v) => set("table", v)}><SelectTrigger className="w-44"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Toutes les tables</SelectItem>{zones.map((z) => <SelectItem key={z.id} value={z.id}>{z.label}</SelectItem>)}</SelectContent></Select>
          <Select value={video?.id ?? "none"} disabled><SelectTrigger className="w-60"><SelectValue placeholder="Vidéo" /></SelectTrigger><SelectContent>{video && <SelectItem value={video.id}>{video.name}</SelectItem>}</SelectContent></Select>
          <Select value={range} onValueChange={(v) => set("range", v)}><SelectTrigger className="w-44"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Toute la vidéo</SelectItem><SelectItem value="5">5 premières min</SelectItem><SelectItem value="10">10 premières min</SelectItem></SelectContent></Select>
        </div>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <KpiCard label="Taux moyen d'occupation" value={`${Math.round(avg * 100)} %`} icon={Percent} />
          <KpiCard label="Durée moyenne d'occupation" value={fmtTime(avgDur)} icon={Clock} />
          <KpiCard label="Changements d'état" value={String(evs.length)} icon={Activity} />
          <KpiCard label="Passages en incertitude" value={String(evs.filter((e) => e.to === "incertaine").length)} icon={HelpCircle} tone="var(--uncertain)" />
        </div>
        <Panel title="Évolution temporelle de la répartition des états">
          <p className="-mt-2 mb-3 text-xs text-muted-foreground">Nombre de tables dans chaque état à chaque instant de la vidéo (observations.csv).</p>
          <div className="h-72"><ResponsiveContainer><LineChart data={series}><CartesianGrid stroke="var(--border)" vertical={false} /><XAxis dataKey="timeSec" tickFormatter={(v: number) => fmtTime(v)} fontSize={11} stroke="var(--muted-foreground)" /><YAxis fontSize={11} stroke="var(--muted-foreground)" allowDecimals={false} /><Tooltip contentStyle={tip} labelFormatter={(v) => `Temps ${fmtTime(Number(v))}`} /><Legend wrapperStyle={{ fontSize: 12 }} />
            <Line dataKey="occupied" name="Occupées" stroke="var(--busy)" strokeWidth={2} dot={false} /><Line dataKey="free" name="Libres" stroke="var(--free)" strokeWidth={2} dot={false} /><Line dataKey="uncertain" name="Incertaines" stroke="var(--uncertain)" strokeWidth={2} strokeDasharray="4 3" dot={false} /></LineChart></ResponsiveContainer></div>
        </Panel>
        <Panel title="Comparaison entre les tables">
          <div className="h-72"><ResponsiveContainer><BarChart data={perTable}><CartesianGrid stroke="var(--border)" vertical={false} /><XAxis dataKey="table" fontSize={11} stroke="var(--muted-foreground)" /><YAxis fontSize={11} stroke="var(--muted-foreground)" allowDecimals={false} /><Tooltip contentStyle={tip} cursor={{ fill: "var(--muted)" }} /><Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="changements" name="Changements d'état" fill="var(--primary)" radius={[3, 3, 0, 0]} /><Bar dataKey="incertitudes" name="Intervalles incertains" fill="var(--uncertain)" radius={[3, 3, 0, 0]} /></BarChart></ResponsiveContainer></div>
        </Panel>
      </div>
    </>
  );
}
