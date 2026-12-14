import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { toast } from "sonner";
import { IS_DEMO, postCorrection, snapshotQuery } from "@/lib/api";
import { addCorrection, useCorrections } from "@/lib/store";
import type { Correction, TableState, TableStatus } from "@/lib/types";

export function useSnapshot() {
  const { data } = useSuspenseQuery(snapshotQuery);
  const local = useCorrections();
  const statusMap = useMemo(() => Object.fromEntries(data.statuses.map((s) => [s.tableId, s])) as Record<string, TableStatus>, [data.statuses]);
  // Backend connecté : les corrections enregistrées dans analysis.db font foi (la plus récente par table).
  const corrections: Correction[] = IS_DEMO ? local.corrections : data.corrections;
  const overrides = useMemo(() => {
    if (IS_DEMO) return local.overrides;
    const server: Record<string, TableState> = {};
    for (const c of [...data.corrections].sort((a, b) => a.at.localeCompare(b.at))) server[c.tableId] = c.corrected;
    return { ...server, ...local.overrides };
  }, [data.corrections, local.overrides]);
  const stateOf = (id: string): TableState => overrides[id] ?? statusMap[id]?.state ?? "indisponible";
  return { ...data, corrections, overrides, statusMap, stateOf };
}

/** Enregistre une correction : affichage immédiat, envoi au backend, puis rechargement. */
export function useSubmitCorrection() {
  const qc = useQueryClient();
  return async (c: Omit<Correction, "id" | "at">) => {
    addCorrection(c);
    try {
      await postCorrection(c);
      await qc.invalidateQueries({ queryKey: snapshotQuery.queryKey });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Correction non enregistrée sur le serveur.");
    }
  };
}
