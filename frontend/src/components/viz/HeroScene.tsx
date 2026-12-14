import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";

/** Illustration animée (pas de données réelles) : arrivée d'un client, détection, installation, changement d'état. */
const STEPS = ["Arrivée d'un client", "Détection de la présence", "Installation à la table T3", "T3 : Libre → Occupée"];

const tables = [
  { x: 70, y: 60, r: true, s: "busy" }, { x: 230, y: 60, r: true, s: "free" }, { x: 380, y: 60, r: false, s: "free" },
  { x: 70, y: 220, r: false, s: "uncertain" }, { x: 230, y: 220, r: true, s: "busy" }, { x: 380, y: 220, r: true, s: "free" },
];

export function HeroScene() {
  const reduce = useReducedMotion();
  const [step, setStep] = useState(3);
  const [playing, setPlaying] = useState(true);
  useEffect(() => {
    if (reduce || !playing) return;
    setStep(0);
    const id = setInterval(() => setStep((s) => (s + 1) % 5), 1600);
    return () => clearInterval(id);
  }, [reduce, playing]);
  const s = Math.min(step, 3);
  const target = { x: 430, y: 160 };
  const person = s === 0 ? { x: 320, y: 322 } : s === 1 ? { x: 330, y: 190 } : target;
  const t3busy = s >= 3;

  return (
    <div className="relative aspect-[520/420] w-full overflow-hidden rounded-xl border border-sidebar-border bg-night text-night-foreground shadow-2xl">
      <div className="absolute inset-0 bg-grid opacity-60" />
      <svg viewBox="0 0 520 420" className="relative h-full w-full">
        <rect x="20" y="20" width="480" height="330" rx="12" fill="oklch(0.21 0.045 262)" stroke="oklch(0.32 0.06 262)" strokeWidth={2} />
        <path d="M30 185 H490" stroke="var(--primary)" strokeOpacity={0.25} strokeWidth={18} strokeDasharray="2 8" />
        <rect x="210" y="344" width="100" height="8" fill="var(--primary)" opacity={0.6} />
        {tables.map((t, i) => {
          const isT3 = i === 2;
          const st = isT3 ? (t3busy ? "busy" : "free") : t.s;
          const c = `var(--${st})`;
          return (
            <g key={i} style={{ transition: "all .6s" }}>
              {t.r ? <circle cx={t.x + 40} cy={t.y + 40} r={34} fill={`color-mix(in oklab, ${c} 25%, transparent)`} stroke={c} strokeWidth={3} style={{ transition: "all .6s" }} />
                : <rect x={t.x} y={t.y} width={100} height={70} rx={8} fill={`color-mix(in oklab, ${c} 25%, transparent)`} stroke={c} strokeWidth={3} style={{ transition: "all .6s" }} />}
              {isT3 && <text x={t.x + 50} y={t.y + 40} textAnchor="middle" className="font-mono text-[12px] font-semibold" fill="var(--night-foreground)">T3</text>}
            </g>
          );
        })}
        {/* client */}
        <motion.g style={{ x: person.x, y: person.y }} animate={{ x: person.x, y: person.y }} initial={false} transition={{ duration: reduce ? 0 : 1.2, ease: "easeInOut" }}>
          <circle r={9} cy={-14} fill="var(--night-foreground)" />
          <rect x={-10} y={-4} width={20} height={22} rx={8} fill="var(--night-foreground)" />
          {s >= 1 && (
            <motion.g initial={{ opacity: 0, scale: 1.4 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.4 }}>
              {[[-22, -30, 1, 1], [22, -30, -1, 1], [-22, 26, 1, -1], [22, 26, -1, -1]].map(([x, y, dx, dy], i) => (
                <path key={i} d={`M${x} ${(y ?? 0) + (dy ?? 1) * 8} V${y} H${(x ?? 0) + (dx ?? 1) * 8}`} stroke="var(--primary)" strokeWidth={2.5} fill="none" />
              ))}
              <rect x={-22} y={-44} width={70} height={13} fill="var(--primary)" />
              <text x={-19} y={-34.5} className="font-mono text-[9px]" fill="white">personne 0.91</text>
            </motion.g>
          )}
        </motion.g>
        {t3busy && (
          <motion.g initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
            <rect x={365} y={30} width={130} height={22} rx={3} fill="var(--busy)" />
            <text x={430} y={45} textAnchor="middle" className="font-mono text-[11px] font-semibold" fill="white">T3 · OCCUPÉE</text>
          </motion.g>
        )}
      </svg>
      <div className="absolute left-3 top-3 rounded-sm border border-sidebar-border bg-night/80 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-night-foreground/70">
        Illustration du fonctionnement
      </div>
      <div className="absolute inset-x-3 bottom-3 flex items-center gap-2 rounded-md border border-sidebar-border bg-night/85 p-2 backdrop-blur-sm">
        <ol className="flex flex-1 gap-1">
          {STEPS.map((l, i) => (
            <li key={l} className={`flex-1 border-t-2 pt-1 text-[10px] leading-tight transition-colors sm:text-[11px] ${i <= s ? "border-primary text-night-foreground" : "border-sidebar-border text-night-foreground/40"}`}>{l}</li>
          ))}
        </ol>
        {!reduce && (
          <button onClick={() => setPlaying((p) => !p)} className="shrink-0 rounded-sm border border-sidebar-border px-2 py-1 text-[10px] text-night-foreground/80 hover:bg-sidebar-accent">
            {playing ? "Pause" : "Lecture"}
          </button>
        )}
      </div>
    </div>
  );
}
