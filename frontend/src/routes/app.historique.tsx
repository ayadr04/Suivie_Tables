import { createFileRoute, Link } from "@tanstack/react-router";
import { Download, Search } from "lucide-react";
import { PageHeader } from "@/components/app/AppShell";
import { EmptyState } from "@/components/app/AppShell";
import { StateBadge } from "@/components/viz/StateBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useSnapshot } from "@/hooks/use-snapshot";
import { downloadText, fmtPct, fmtTime, STATE_LABEL, STATE_VAR, toCsv } from "@/lib/format";
import { pageHead } from "@/lib/head";
import type { TableState } from "@/lib/types";

export const Route = createFileRoute("/app/historique")({
  validateSearch: (s: Record<string, unknown>): { q?: string | undefined; state?: string | undefined; from?: number | undefined; to?: number | undefined } => ({
    ...(typeof s["q"] === "string" ? { q: s["q"] } : {}),
    ...(typeof s["state"] === "string" ? { state: s["state"] } : {}),
    ...(typeof s["from"] === "number" ? { from: s["from"] } : {}),
    ...(typeof s["to"] === "number" ? { to: s["to"] } : {}),
  }),
  head: () => pageHead("Historique", "Timeline et tableau filtrable de tous les changements d'état des tables."),
  component: HistoryPage,
});

function HistoryPage() {
  const { events, video } = useSnapshot();
  const s = Route.useSearch();
  const navigate = Route.useNavigate();
  const rows = events.filter((e) => (!s.q || e.tableId.toLowerCase().includes(s.q.toLowerCase())) && (!s.state || e.to === s.state) && (s.from === undefined || e.timeSec >= s.from * 60) && (s.to === undefined || e.timeSec <= s.to * 60));
  const dur = video?.durationSec ?? 1;
  const exp = () => downloadText("historique_restauai.csv", toCsv(rows.map((e) => ({ table_id: e.tableId, temps_sec: e.timeSec, de: e.from, vers: e.to, confiance: e.confidence, video: e.videoId }))));
  return (
    <>
      <PageHeader eyebrow="Historique intelligent" title="Événements" desc="Issus de events.csv." actions={<Button variant="outline" onClick={exp} disabled={rows.length === 0}><Download />Exporter CSV</Button>} />
      <div className="space-y-6 p-6 lg:p-8">
        <div className="flex flex-wrap gap-3">
          <div className="relative"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input className="w-48 pl-8" placeholder="Table (ex. T3)" value={s.q ?? ""} onChange={(e) => navigate({ search: (p) => ({ ...p, q: e.target.value || undefined }), replace: true })} /></div>
          <Select value={s.state ?? "all"} onValueChange={(v) => navigate({ search: (p) => ({ ...p, state: v === "all" ? undefined : v }) })}><SelectTrigger className="w-44"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Tous les états</SelectItem>{(Object.keys(STATE_LABEL) as TableState[]).map((k) => <SelectItem key={k} value={k}>{STATE_LABEL[k]}</SelectItem>)}</SelectContent></Select>
          <Input type="number" min={0} className="w-32" placeholder="De (min)" value={s.from ?? ""} onChange={(e) => navigate({ search: (p) => ({ ...p, from: e.target.value === "" ? undefined : Number(e.target.value) }), replace: true })} />
          <Input type="number" min={0} className="w-32" placeholder="À (min)" value={s.to ?? ""} onChange={(e) => navigate({ search: (p) => ({ ...p, to: e.target.value === "" ? undefined : Number(e.target.value) }), replace: true })} />
        </div>
        <div className="relative h-16 rounded-lg border bg-card">
          <div className="absolute inset-x-4 top-1/2 h-px bg-border" />
          {rows.map((e) => <span key={e.id} title={`${e.tableId} → ${STATE_LABEL[e.to]} (${fmtTime(e.timeSec)})`} className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rotate-45 border-2 bg-card" style={{ left: `calc(1rem + ${(e.timeSec / dur) * 100}% * 0.97)`, borderColor: STATE_VAR[e.to] }} />)}
        </div>
        {rows.length === 0 ? <EmptyState icon={Search} title="Aucun événement" desc="Aucun changement d'état ne correspond à ces filtres." /> : (
          <div className="overflow-x-auto rounded-lg border bg-card">
            <Table>
              <TableHeader><TableRow><TableHead>Temps</TableHead><TableHead>Table</TableHead><TableHead>Transition</TableHead><TableHead>Confiance</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>{rows.map((e) => (
                <TableRow key={e.id}><TableCell className="font-mono">{fmtTime(e.timeSec)}</TableCell><TableCell className="font-display font-bold">{e.tableId}</TableCell><TableCell><span className="inline-flex items-center gap-2"><StateBadge state={e.from} />→<StateBadge state={e.to} /></span></TableCell><TableCell className="font-mono">{fmtPct(e.confidence)}</TableCell><TableCell className="text-right"><Button asChild size="sm" variant="ghost"><Link to="/app/studio">Voir dans la vidéo</Link></Button></TableCell></TableRow>
              ))}</TableBody>
            </Table>
          </div>
        )}
      </div>
    </>
  );
}
