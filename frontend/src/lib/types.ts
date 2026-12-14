/** Shapes mirroring the Python backend outputs (zones.json, states.csv, events.csv, corrections.csv). */
export type TableState = "libre" | "occupee" | "incertaine" | "indisponible";

export interface TableZone {
  id: string;
  label: string;
  shape: "round" | "rect";
  x: number; // plan coordinates (0-1000)
  y: number; // plan coordinates (0-640)
  w: number;
  h: number;
  seats: number;
  /** Polygon in video pixel space, from zones.json */
  polygon: [number, number][];
}

export interface TableStatus {
  tableId: string;
  state: TableState;
  persons: number | null;
  confidence: number | null;
  occupiedSinceSec: number | null;
  lastChangeSec: number | null;
}

export interface TableEvent {
  id: string;
  tableId: string;
  timeSec: number;
  from: TableState;
  to: TableState;
  confidence: number | null;
  videoId: string;
}

export interface Correction {
  id: string;
  tableId: string;
  timeSec: number;
  predicted: TableState;
  corrected: TableState;
  at: string;
  reason?: string;
}

export interface OccupancyPoint {
  timeSec: number;
  occupied: number;
  free: number;
  uncertain: number;
}

export interface VideoInfo {
  id: string;
  name: string;
  fps: number;
  width: number;
  height: number;
  durationSec: number;
  analyzedAt: string;
  /** Chemins relatifs à VITE_RESTAUAI_API_URL (backend Python). */
  annotatedUrl?: string | null;
  sourceUrl?: string | null;
  codec?: string | null;
}

/** Paramètres réellement acceptés par le pipeline Python v5 (api_server.py). */
export interface AnalysisSettings {
  personConfidence: number; // confiance YOLO11n-Pose (personnes)
  tableConfidence: number; // confiance YOLO11n (tables)
  targetFps: 5 | 10 | 15; // images analysées par seconde
  imgsz: 640 | 768 | 960; // résolution YOLO
  zonePadding: number; // élargissement des zones autour des tables détectées
  device: "auto" | "cpu";
}

export const DEFAULT_SETTINGS: AnalysisSettings = {
  personConfidence: 0.2,
  tableConfidence: 0.2,
  targetFps: 10,
  imgsz: 960,
  zonePadding: 0.15,
  device: "auto",
};

export interface BackendSettings extends AnalysisSettings {
  zonesSource: "auto" | "import";
  importedZones: number;
}

export interface JobStatus {
  progress: number;
  done: boolean;
  error?: string | null;
  message?: string;
  runId?: string | null;
}
