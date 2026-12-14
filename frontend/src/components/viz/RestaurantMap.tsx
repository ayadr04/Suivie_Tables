import { motion } from "framer-motion";
import { STATE_LABEL, STATE_VAR } from "@/lib/format";
import type { TableState, TableStatus, TableZone } from "@/lib/types";

const GLYPH: Record<TableState, string> = { libre: "✓", occupee: "●", incertaine: "?", indisponible: "–" };

interface Props {
  zones: TableZone[];
  statuses: Record<string, TableStatus>;
  overrides?: Record<string, TableState>;
  selected?: string | null;
  onSelect?: (id: string) => void;
  showZones?: boolean;
  compact?: boolean;
}

function Chairs({ z }: { z: TableZone }) {
  const out: React.ReactNode[] = [];
  if (z.shape === "round") {
    const r = z.w / 2 + 12;
    for (let i = 0; i < z.seats; i++) {
      const a = (i / z.seats) * Math.PI * 2 - Math.PI / 2;
      out.push(<rect key={i} x={z.x + z.w / 2 + Math.cos(a) * r - 8} y={z.y + z.h / 2 + Math.sin(a) * r - 8} width={16} height={16} rx={4} className="fill-muted stroke-border" />);
    }
  } else {
    const per = Math.ceil(z.seats / 2);
    for (let i = 0; i < per; i++) {
      const cx = z.x + ((i + 0.5) * z.w) / per - 9;
      out.push(<rect key={`t${i}`} x={cx} y={z.y - 22} width={18} height={14} rx={4} className="fill-muted stroke-border" />);
      out.push(<rect key={`b${i}`} x={cx} y={z.y + z.h + 8} width={18} height={14} rx={4} className="fill-muted stroke-border" />);
    }
  }
  return <>{out}</>;
}

export function RestaurantMap({ zones, statuses, overrides = {}, selected, onSelect, showZones = true, compact }: Props) {
  return (
    <svg viewBox="0 0 960 620" className="h-full w-full" role="img" aria-label="Plan schématique du restaurant">
      <defs>
        <pattern id="floor" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M40 0H0V40" fill="none" stroke="var(--grid-line)" />
        </pattern>
      </defs>
      <rect x="10" y="10" width="940" height="600" rx="10" fill="url(#floor)" className="stroke-border" strokeWidth={2} />
      {/* circulation */}
      <path d="M30 240 H930 M30 420 H930" stroke="var(--primary)" strokeOpacity={0.15} strokeWidth={24} strokeDasharray="2 10" />
      {!compact && (
        <>
          <rect x="880" y="20" width="60" height="120" rx="6" className="fill-muted" />
          <text x="910" y="84" textAnchor="middle" className="fill-muted-foreground font-mono text-[11px]" transform="rotate(90 910 84)">CUISINE</text>
          <rect x="420" y="598" width="120" height="12" className="fill-primary/40" />
          <text x="480" y="590" textAnchor="middle" className="fill-muted-foreground font-mono text-[11px]">ENTRÉE</text>
        </>
      )}
      {zones.map((z) => {
        const st = statuses[z.id];
        const state: TableState = overrides[z.id] ?? st?.state ?? "indisponible";
        const color = STATE_VAR[state];
        const isSel = selected === z.id;
        const pad = 26;
        return (
          <g key={z.id} onClick={() => onSelect?.(z.id)} className={onSelect ? "cursor-pointer" : ""} role={onSelect ? "button" : undefined} aria-label={`${z.label} : ${STATE_LABEL[state]}`} tabIndex={onSelect ? 0 : undefined} onKeyDown={(e) => { if (e.key === "Enter") onSelect?.(z.id); }}>
            {showZones && (
              <g stroke={isSel ? "var(--primary)" : color} strokeWidth={isSel ? 3 : 2} fill="none" opacity={isSel ? 1 : 0.7}>
                {[[0, 0, 1, 1], [1, 0, -1, 1], [0, 1, 1, -1], [1, 1, -1, -1]].map(([ox, oy, dx, dy], i) => {
                  const x = z.x - pad + (ox ?? 0) * (z.w + pad * 2);
                  const y = z.y - pad + (oy ?? 0) * (z.h + pad * 2);
                  return <path key={i} d={`M${x} ${y + (dy ?? 1) * 14} V${y} H${x + (dx ?? 1) * 14}`} />;
                })}
              </g>
            )}
            <Chairs z={z} />
            <motion.g initial={false} animate={{ opacity: 1 }}>
              {z.shape === "round" ? (
                <motion.circle cx={z.x + z.w / 2} cy={z.y + z.h / 2} r={z.w / 2} initial={false} animate={{ fill: `color-mix(in oklab, ${color} 22%, var(--card))`, stroke: isSel ? "var(--primary)" : color }} transition={{ duration: 0.6 }} strokeWidth={isSel ? 4 : 2} />
              ) : (
                <motion.rect x={z.x} y={z.y} width={z.w} height={z.h} rx={8} initial={false} animate={{ fill: `color-mix(in oklab, ${color} 22%, var(--card))`, stroke: isSel ? "var(--primary)" : color }} transition={{ duration: 0.6 }} strokeWidth={isSel ? 4 : 2} />
              )}
            </motion.g>
            <text x={z.x + z.w / 2} y={z.y + z.h / 2 - 2} textAnchor="middle" className="fill-foreground font-display text-[18px] font-bold">{z.id}</text>
            <text x={z.x + z.w / 2} y={z.y + z.h / 2 + 16} textAnchor="middle" style={{ fill: color }} className="font-mono text-[11px] font-semibold">{GLYPH[state]} {STATE_LABEL[state].toUpperCase()}</text>
          </g>
        );
      })}
    </svg>
  );
}

export function MapLegend() {
  const items: Array<[TableState | "sel", string, string]> = [
    ["libre", STATE_LABEL.libre, STATE_VAR.libre], ["occupee", STATE_LABEL.occupee, STATE_VAR.occupee],
    ["incertaine", STATE_LABEL.incertaine, STATE_VAR.incertaine], ["indisponible", STATE_LABEL.indisponible, STATE_VAR.indisponible],
    ["sel", "Sélectionnée", "var(--primary)"],
  ];
  return (
    <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
      {items.map(([k, l, c]) => (
        <span key={k} className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: c }} />{k !== "sel" ? GLYPH[k] : "◆"} {l}</span>
      ))}
    </div>
  );
}
