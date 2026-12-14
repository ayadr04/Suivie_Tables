import type { Correction, OccupancyPoint, TableEvent, TableState, TableStatus, TableZone, VideoInfo } from "./types";

/** Démonstration : données simulées, jamais présentées comme des résultats réels. */
const layout: Array<[string, "round" | "rect", number, number, number, number, number]> = [
  ["T1", "round", 130, 120, 90, 90, 4],
  ["T2", "round", 300, 120, 90, 90, 4],
  ["T3", "rect", 470, 100, 150, 90, 6],
  ["T4", "rect", 690, 100, 150, 90, 6],
  ["T5", "round", 130, 300, 80, 80, 2],
  ["T6", "round", 300, 300, 80, 80, 2],
  ["T7", "rect", 470, 290, 110, 90, 4],
  ["T8", "rect", 640, 290, 110, 90, 4],
  ["T9", "rect", 130, 470, 160, 90, 8],
  ["T10", "round", 380, 480, 90, 90, 4],
  ["T11", "round", 540, 480, 90, 90, 4],
  ["T12", "rect", 700, 470, 140, 90, 6],
];

export const demoZones: TableZone[] = layout.map(([id, shape, x, y, w, h, seats], i) => ({
  id,
  label: `Table ${id.slice(1)}`,
  shape,
  x, y, w, h, seats,
  polygon: [
    [80 + (i % 4) * 280, 60 + Math.floor(i / 4) * 200],
    [260 + (i % 4) * 280, 60 + Math.floor(i / 4) * 200],
    [260 + (i % 4) * 280, 200 + Math.floor(i / 4) * 200],
    [80 + (i % 4) * 280, 200 + Math.floor(i / 4) * 200],
  ],
}));

const states: TableState[] = ["occupee", "libre", "occupee", "incertaine", "libre", "occupee", "occupee", "libre", "occupee", "indisponible", "incertaine", "libre"];

export const demoStatuses: TableStatus[] = demoZones.map((z, i) => {
  const state = states[i] ?? "libre";
  return {
    tableId: z.id,
    state,
    persons: state === "occupee" ? 1 + (i % z.seats) : state === "incertaine" ? 1 : state === "libre" ? 0 : null,
    confidence: state === "indisponible" ? null : state === "incertaine" ? 0.48 + (i % 3) * 0.04 : 0.82 + (i % 5) * 0.03,
    occupiedSinceSec: state === "occupee" ? 120 + i * 37 : null,
    lastChangeSec: state === "indisponible" ? null : 60 + i * 41,
  };
});

export const demoVideo: VideoInfo = {
  id: "demo-salle-principale",
  name: "salle_principale_midi.mp4",
  fps: 25,
  width: 1920,
  height: 1080,
  durationSec: 900,
  analyzedAt: "2026-12-11T12:30:00",
};

const seq: TableState[] = ["libre", "incertaine", "occupee", "incertaine", "libre"];
export const demoEvents: TableEvent[] = demoZones.flatMap((z, i) =>
  [0, 1, 2, 3].map((k) => {
    const from = seq[k] ?? "libre";
    const to = seq[k + 1] ?? "libre";
    return {
      id: `${z.id}-${k}`,
      tableId: z.id,
      timeSec: 30 + i * 23 + k * 170,
      from,
      to,
      confidence: to === "incertaine" ? 0.51 : 0.88,
      videoId: demoVideo.id,
    };
  }),
).sort((a, b) => a.timeSec - b.timeSec);

export const demoOccupancy: OccupancyPoint[] = Array.from({ length: 31 }, (_, i) => {
  const t = i * 30;
  const occupied = Math.round(3 + 5 * Math.sin((i / 30) * Math.PI) + (i % 3));
  const uncertain = i % 4 === 0 ? 2 : 1;
  return { timeSec: t, occupied, uncertain, free: Math.max(0, 12 - occupied - uncertain) };
});

export const demoCorrections: Correction[] = [
  { id: "c1", tableId: "T7", timeSec: 312, predicted: "incertaine", corrected: "occupee", at: "2026-12-11T13:02:00" },
  { id: "c2", tableId: "T2", timeSec: 455, predicted: "occupee", corrected: "libre", at: "2026-12-11T13:10:00" },
];
