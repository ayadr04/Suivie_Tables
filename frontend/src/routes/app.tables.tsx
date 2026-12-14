import { createFileRoute, Link } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/AppShell";
import { StateBadge } from "@/components/viz/StateBadge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useSnapshot } from "@/hooks/use-snapshot";
import { fmtPct, fmtTime } from "@/lib/format";
import { pageHead } from "@/lib/head";

export const Route = createFileRoute("/app/tables")({
  head: () => pageHead("Gestion des tables", "Liste des tables configurées, de leurs zones et de leur dernier état."),
  component: Tables,
});

function Tables() {
  const { zones, statusMap, stateOf } = useSnapshot();
  return (
    <>
      <PageHeader eyebrow="Configuration" title="Gestion des tables" desc="Tables définies dans zones.json, avec leur dernier état (tables_finales.csv)." actions={<Button asChild variant="outline"><Link to="/app/parametres">Configurer les zones</Link></Button>} />
      <div className="p-6 lg:p-8">
        <div className="overflow-x-auto rounded-lg border bg-card">
          <Table>
            <TableHeader><TableRow><TableHead>Table</TableHead><TableHead>Forme</TableHead><TableHead>Places</TableHead><TableHead>État</TableHead><TableHead>Personnes</TableHead><TableHead>Confiance</TableHead><TableHead>Dernier changement</TableHead><TableHead>Zone (px)</TableHead></TableRow></TableHeader>
            <TableBody>
              {zones.map((z) => {
                const s = statusMap[z.id];
                return (
                  <TableRow key={z.id}>
                    <TableCell className="font-display font-bold">{z.id}</TableCell>
                    <TableCell>{z.shape === "round" ? "Ronde" : "Rectangulaire"}</TableCell>
                    <TableCell>{z.seats}</TableCell>
                    <TableCell><StateBadge state={stateOf(z.id)} /></TableCell>
                    <TableCell className="font-mono">{s?.persons ?? "—"}</TableCell>
                    <TableCell className="font-mono">{fmtPct(s?.confidence ?? null)}</TableCell>
                    <TableCell className="font-mono">{fmtTime(s?.lastChangeSec ?? null)}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">{z.polygon.length} points</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </div>
    </>
  );
}
