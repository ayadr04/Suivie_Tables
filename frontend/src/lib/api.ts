/**
 * Couche API vers le backend Python TableVision v5 (api_server.py, FastAPI).
 * Définir VITE_RESTAUAI_API_URL (fichier frontend/.env) pour se connecter. Sans URL : mode démonstration.
 * Endpoints exposés par api_server.py (sans modifier les algorithmes de src/) :
 *  GET  /zones            -> zones.json (+ coordonnées du plan)
 *  GET  /states           -> states.csv (dernier état par table)
 *  GET  /events           -> changements d'état (states.csv)
 *  GET  /observations     -> série temporelle d'occupation
 *  GET  /corrections      -> table corrections de analysis.db
 *  POST /corrections      -> ajoute une correction (management.correct)
 *  GET  /videos/latest    -> result.json + source.json de l'analyse active
 *  GET  /settings, PUT /settings, POST /zones, DELETE /zones
 *  POST /analyze          -> lance l'analyse d'une vidéo, renvoie { jobId }
 *  GET  /jobs/:id         -> { progress: 0-1, done, error, message }
 */
import { queryOptions } from "@tanstack/react-query";
import { demoCorrections, demoEvents, demoOccupancy, demoStatuses, demoVideo, demoZones } from "./demo-data";
import { DEFAULT_SETTINGS } from "./types";
import type { AnalysisSettings, BackendSettings, Correction, JobStatus, OccupancyPoint, TableEvent, TableStatus, TableZone, VideoInfo } from "./types";

const RAW_URL = import.meta.env["VITE_RESTAUAI_API_URL"] as string | undefined;
export const API_URL: string | undefined = RAW_URL ? RAW_URL.replace(/\/+$/, "") : undefined;
export const IS_DEMO = !API_URL;

/** URL absolue d'un fichier servi par le backend (vidéos). */
export function backendUrl(path: string | null | undefined): string | null {
  if (!path || !API_URL) return null;
  return `${API_URL}${path}`;
}

async function errorText(res: Response, fallback: string): Promise<string> {
  try {
    const j = (await res.json()) as { detail?: unknown };
    if (typeof j.detail === "string") return j.detail;
  } catch { /* corps non JSON */ }
  return fallback;
}

async function get<T>(path: string, demo: T): Promise<T> {
  if (!API_URL) return demo;
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`);
  } catch {
    throw new Error(`Le serveur d'analyse ${API_URL} ne répond pas.`);
  }
  if (!res.ok) throw new Error(await errorText(res, `Le serveur d'analyse a répondu ${res.status} pour ${path}.`));
  return (await res.json()) as T;
}

async function send<T>(method: string, path: string, body?: unknown): Promise<T> {
  if (!API_URL) throw new Error("Backend Python non connecté (mode démonstration).");
  const init: RequestInit = body === undefined ? { method } : { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
  const res = await fetch(`${API_URL}${path}`, init);
  if (!res.ok) throw new Error(await errorText(res, `Le serveur d'analyse a répondu ${res.status}.`));
  return (await res.json()) as T;
}

export interface Snapshot {
  zones: TableZone[];
  statuses: TableStatus[];
  events: TableEvent[];
  occupancy: OccupancyPoint[];
  corrections: Correction[];
  video: VideoInfo | null;
}

export async function fetchSnapshot(): Promise<Snapshot> {
  const [zones, statuses, events, occupancy, corrections, video] = await Promise.all([
    get("/zones", demoZones),
    get("/states", demoStatuses),
    get("/events", demoEvents),
    get("/observations", demoOccupancy),
    get("/corrections", demoCorrections),
    get<VideoInfo | null>("/videos/latest", demoVideo),
  ]);
  return { zones, statuses, events, occupancy, corrections, video };
}

export const snapshotQuery = queryOptions({ queryKey: ["snapshot"], queryFn: fetchSnapshot, staleTime: 30_000 });

const demoSettings: BackendSettings = { ...DEFAULT_SETTINGS, zonesSource: "auto", importedZones: 0 };
export const settingsQuery = queryOptions({ queryKey: ["settings"], queryFn: () => get("/settings", demoSettings), staleTime: 30_000 });

export async function saveSettings(s: AnalysisSettings): Promise<BackendSettings> {
  return send<BackendSettings>("PUT", "/settings", s);
}

export async function importZones(zones: unknown): Promise<BackendSettings> {
  return send<BackendSettings>("POST", "/zones", zones);
}

export async function resetZones(): Promise<BackendSettings> {
  return send<BackendSettings>("DELETE", "/zones");
}

export async function startAnalysis(file: File, overrides: Partial<AnalysisSettings> = {}): Promise<{ jobId: string } | null> {
  if (!API_URL) return null;
  const body = new FormData();
  body.append("video", file);
  for (const [k, v] of Object.entries(overrides)) if (v !== undefined && v !== null) body.append(k, String(v));
  let res: Response;
  try {
    res = await fetch(`${API_URL}/analyze`, { method: "POST", body });
  } catch {
    throw new Error(`Le serveur d'analyse ${API_URL} ne répond pas.`);
  }
  if (!res.ok) throw new Error(await errorText(res, "Impossible de lancer l'analyse sur le serveur."));
  return (await res.json()) as { jobId: string };
}

export async function getJob(jobId: string): Promise<JobStatus> {
  const res = await fetch(`${API_URL ?? ""}/jobs/${jobId}`);
  if (!res.ok) throw new Error(await errorText(res, "Suivi de l'analyse indisponible."));
  return (await res.json()) as JobStatus;
}

export async function postCorrection(c: Omit<Correction, "id" | "at">): Promise<void> {
  if (!API_URL) return;
  await send("POST", "/corrections", c);
}
