import { createFileRoute, Link } from "@tanstack/react-router";
import { CircleCheck, CircleHelp, Film, Percent, Table2, Users } from "lucide-react";
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { KpiCard } from "@/components/app/KpiCard";
import { PageHeader, Panel } from "@/components/app/AppShell";
import { DemoBadge, StateBadge } from "@/components/viz/StateBadge";
import { RestaurantMap } from "@/components/viz/RestaurantMap";
import { Button } from "@/components/ui/button";
import { useSnapshot } from "@/hooks/use-snapshot";
import { IS_DEMO } from "@/lib/api";
import { fmtTime, occupancyRate, STATE_LABEL, STATE_VAR } from "@/lib/format";
import { pageHead } from "@/lib/head";
import type { TableState } from "@/lib/types";

export const Route = createFileRoute("/app/")({
  head: () => pageHead("Vue d'ensemble", "Indicateurs clés de l'occupation des tables de votre restaurant."),
  component: Overview,
});

function Overview() {
  const { zones, statusMap, stateOf, occupancy, events, video } = useSnapshot();
  const states = zones.map((z) => stateOf(z.id));
  const count = (s: TableState) => states.filter((x) => x === s).length;
  const pie = (["libre", "occupee", "incertaine", "indisponible"] as TableState[]).map((s) => ({ name: STATE_LABEL[s], value: count(s), color: STATE_VAR[s] })).filter((d) => d.value > 0);
  return (
    <>
      <PageHeader eyebrow="Vue d'ensemble" title="Votre salle, en un coup d'œil" desc={video ? `Dernière vidéo analysée : ${video.name}` : "Aucune vidéo analysée."} actions={<>{IS_DEMO && <DemoBadge />}<Button asChild><Link to="/app/studio">Nouvelle analyse</Link></Button></>} />
      <div className="space-y-6 p-6 lg:p-8">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          <KpiCard label="Tables" value={String(zones.length)} icon={Table2} />
          <KpiCard label="Occupées" value={String(count("occupee"))} icon={Users} tone="var(--busy)" />
          <KpiCard label="Libres" value={String(count("libre"))} icon={CircleCheck} tone="var(--free)" />
          <KpiCard label="Incertaines" value={String(count("incertaine"))} icon={CircleHelp} tone="var(--uncertain)" />
          <KpiCard label="Taux d'occupation" value={`${Math.round(occupancyRate(states) * 100)} %`} icon={Percent} />
        </div>
        <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
          <Panel title="Plan du restaurant" action={<Button asChild size="sm" variant="ghost"><Link to="/app/carte">Ouvrir la Smart Map</Link></Button>}>
            <div className="aspect-[96/62]"><RestaurantMap zones={zones} statuses={statusMap} compact /></div>
          </Panel>
          <Panel title="Répartition des états">
            <div className="h-56">
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={pie} dataKey="value" innerRadius={55} outerRadius={85} paddingAngle={2} stroke="none">
                    {pie.map((d) => <Cell key={d.name} fill={d.color} />)}
                  </Pie>
                  <Tooltip contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 6 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <ul className="mt-2 grid grid-cols-2 gap-2 text-sm">
              {pie.map((d) => <li key={d.name} className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: d.color }} />{d.name} <span className="ml-auto font-mono">{d.value}</span></li>)}
            </ul>
          </Panel>
        </div>
        <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
          <Panel title="Tables occupées au fil de la vidéo">
            <div className="h-60">
              <ResponsiveContainer>
                <AreaChart data={occupancy}>
                  <CartesianGrid stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="timeSec" tickFormatter={(v: number) => fmtTime(v)} stroke="var(--muted-foreground)" fontSize={11} />
                  <YAxis stroke="var(--muted-foreground)" fontSize={11} allowDecimals={false} />
                  <Tooltip labelFormatter={(v) => `Temps ${fmtTime(Number(v))}`} contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 6 }} />
                  <Area type="monotone" dataKey="occupied" name="Occupées" stroke="var(--primary)" fill="var(--primary)" fillOpacity={0.15} strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Panel>
          <Panel title="Derniers événements" action={<Button asChild size="sm" variant="ghost"><Link to="/app/historique">Tout voir</Link></Button>}>
            <ol className="relative space-y-4 border-l pl-5">
              {events.slice(-6).reverse().map((e) => (
                <li key={e.id} className="relative">
                  <span className="absolute -left-[25px] top-1 h-2.5 w-2.5 rotate-45 border-2 bg-card" style={{ borderColor: STATE_VAR[e.to] }} />
                  <div className="flex items-center gap-2 text-sm"><span className="font-semibold">{e.tableId}</span><StateBadge state={e.to} /><span className="ml-auto font-mono text-xs text-muted-foreground">{fmtTime(e.timeSec)}</span></div>
                </li>
              ))}
            </ol>
          </Panel>
        </div>
        {video && (
          <Panel title="Dernière vidéo analysée">
            <div className="flex flex-wrap items-center gap-6">
              <div className="relative flex h-24 w-40 items-center justify-center overflow-hidden rounded-md bg-night bg-grid"><Film className="h-6 w-6 text-night-foreground/60" /></div>
              <dl className="grid grid-cols-2 gap-x-8 gap-y-1 text-sm sm:grid-cols-4">
                <div><dt className="text-muted-foreground">Fichier</dt><dd className="font-mono">{video.name}</dd></div>
                <div><dt className="text-muted-foreground">Résolution</dt><dd className="font-mono">{video.width}×{video.height}</dd></div>
                <div><dt className="text-muted-foreground">FPS</dt><dd className="font-mono">{video.fps}</dd></div>
                <div><dt className="text-muted-foreground">Durée</dt><dd className="font-mono">{fmtTime(video.durationSec)}</dd></div>
              </dl>
              <Button asChild variant="outline" className="ml-auto"><Link to="/app/studio">Ouvrir dans le Studio</Link></Button>
            </div>
          </Panel>
        )}
      </div>
    </>
  );
}
