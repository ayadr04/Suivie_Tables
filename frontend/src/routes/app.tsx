import { createFileRoute, Outlet } from "@tanstack/react-router";
import { AppShell } from "@/components/app/AppShell";
import { snapshotQuery } from "@/lib/api";

export const Route = createFileRoute("/app")({
  loader: ({ context }) => context.queryClient.ensureQueryData(snapshotQuery),
  component: () => (
    <AppShell>
      <Outlet />
    </AppShell>
  ),
  errorComponent: ({ error }) => (
    <div className="p-10 text-sm">
      <h1 className="text-lg font-semibold">Impossible de joindre le serveur d'analyse</h1>
      <p className="mt-2 text-muted-foreground">{error instanceof Error ? error.message : "Erreur inconnue."} Vérifiez que le backend Python est démarré.</p>
    </div>
  ),
  notFoundComponent: () => <div className="p-10">Page introuvable.</div>,
});
