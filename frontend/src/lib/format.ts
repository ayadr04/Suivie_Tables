import type { TableState } from "./types";

export const STATE_LABEL: Record<TableState, string> = {
  libre: "Libre",
  occupee: "Occupée",
  incertaine: "Incertaine",
  indisponible: "Indisponible",
};

export const STATE_VAR: Record<TableState, string> = {
  libre: "var(--free)",
  occupee: "var(--busy)",
  incertaine: "var(--uncertain)",
  indisponible: "var(--unknown)",
};

export function fmtTime(sec: number | null): string {
  if (sec === null) return "—";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function fmtPct(v: number | null): string {
  return v === null ? "—" : `${Math.round(v * 100)} %`;
}

export function occupancyRate(states: TableState[]): number {
  const known = states.filter((s) => s !== "indisponible");
  if (known.length === 0) return 0;
  return known.filter((s) => s === "occupee").length / known.length;
}

export function toCsv(rows: Array<Record<string, string | number | null>>): string {
  const first = rows[0];
  if (!first) return "";
  const keys = Object.keys(first);
  const esc = (v: string | number | null) => {
    const s = v === null ? "" : String(v);
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [keys.join(","), ...rows.map((r) => keys.map((k) => esc(r[k] ?? null)).join(","))].join("\n");
}

export function downloadText(name: string, text: string, type = "text/csv") {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
