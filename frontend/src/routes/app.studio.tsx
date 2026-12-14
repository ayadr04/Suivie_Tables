import { createFileRoute } from "@tanstack/react-router";
import { Download, FileJson, Play, ScanEye, Upload } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { DetectFrame } from "@/components/brand/DetectFrame";
import { StateBadge } from "@/components/viz/StateBadge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Slider } from "@/components/ui/slider";
import { useSnapshot } from "@/hooks/use-snapshot";
import { backendUrl, getJob, IS_DEMO, settingsQuery, snapshotQuery, startAnalysis } from "@/lib/api";
import { resetLocalCorrections } from "@/lib/store";
import { downloadText, fmtPct, fmtTime, STATE_VAR, toCsv } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/app/studio")({
  head: () => pageHead("AI Vision Studio", "Importez une vidéo de salle, lancez l'analyse et explorez les états des tables détectés."),
  component: Studio,
});

interface Meta { name: string; width: number; height: number; duration: number }

function Studio() {
  const { zones, statusMap, stateOf, events, video } = useSnapshot();
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [drag, setDrag] = useState(false);
  const [view, setView] = useState<"original" | "annotee">("original");
  const [progress, setProgress] = useState<number | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [time, setTime] = useState(0);
  const [conf, setConf] = useState<number | null>(null);
  const [jobMsg, setJobMsg] = useState<string | null>(null);
  const qc = useQueryClient();
  const { data: settings } = useQuery(settingsQuery);
  const confValue = conf ?? Math.round((settings?.personConfidence ?? 0.2) * 100);
  const annotatedSrc = backendUrl(video?.annotatedUrl);
  const sourceSrc = backendUrl(video?.sourceUrl);
  const originalSrc = url ?? sourceSrc;
  const vid = useRef<HTMLVideoElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const load = (f: File) => {
    if (!f.type.startsWith("video/")) { toast.error("Ce fichier n'est pas une vidéo. Formats acceptés : MP4, WebM, MOV."); return; }
    setFile(f); setUrl(URL.createObjectURL(f)); setMeta(null); setProgress(null); setJobMsg(null); setView("original");
  };

  const run = async () => {
    if (!file) return;
    if (IS_DEMO) { toast.info("Backend Python non connecté : l'analyse réelle n'est pas disponible en mode démonstration."); return; }
    try {
      const job = await startAnalysis(file, { personConfidence: confValue / 100 });
      if (!job) return;
      setProgress(0); setJobMsg("Envoi de la vidéo terminé");
      const tick = async () => {
        try {
          const j = await getJob(job.jobId);
          setProgress(j.progress); setJobMsg(j.message ?? null);
          if (!j.done) { setTimeout(() => void tick(), 1000); return; }
          if (j.error) { toast.error(j.error); setProgress(null); return; }
          resetLocalCorrections();
          await qc.invalidateQueries({ queryKey: snapshotQuery.queryKey });
          setFile(null); setUrl(null); setMeta(null); setView("annotee"); setProgress(null); setJobMsg(null);
          toast.success("Analyse terminée : résultats et vidéo annotée chargés.");
        } catch (e) { toast.error(e instanceof Error ? e.message : "Suivi de l'analyse interrompu."); setProgress(null); }
      };
      void tick();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Échec de l'analyse."); setProgress(null); }
  };

  const duration = meta?.duration ?? video?.durationSec ?? 0;
  const seek = (t: number) => { setTime(t); if (vid.current) vid.current.currentTime = t; };
  const selEvents = events.filter((e) => !sel || e.tableId === sel);

  const exportCsv = () => downloadText("events.csv", toCsv(events.map((e) => ({ table_id: e.tableId, time_sec: e.timeSec, from: e.from, to: e.to, confidence: e.confidence }))));

  return (
    <div className="dark flex min-h-[calc(100vh-2.25rem)] flex-col bg-background text-foreground">
      <div className="flex items-center justify-between border-b px-6 py-4">
        <div className="flex items-center gap-3"><ScanEye className="h-5 w-5 text-primary" /><h1 className="text-xl font-bold">AI Vision Studio</h1><span className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">vidéos préenregistrées</span></div>
        <Button size="sm" variant="outline" onClick={exportCsv}><Download />Exporter les résultats</Button>
      </div>
      <div className="grid flex-1 gap-px bg-border lg:grid-cols-[300px_minmax(0,1fr)_320px]">
        {/* gauche */}
        <aside className="space-y-6 bg-background p-5">
          <div>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">1 · Vidéo</h2>
            <button
              onClick={() => inputRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) load(f); }}
              className={cn("relative flex w-full flex-col items-center justify-center gap-2 rounded-md border border-dashed p-6 text-center text-sm transition-colors", drag ? "border-primary bg-primary/10" : "hover:border-primary/60")}
            >
              {drag && <DetectFrame />}
              <Upload className="h-5 w-5 text-primary" />
              <span>{file ? file.name : "Glissez une vidéo ici"}</span>
              <span className="text-xs text-muted-foreground">ou cliquez pour parcourir</span>
            </button>
            <input ref={inputRef} type="file" accept="video/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) load(f); }} />
            <dl className="mt-3 grid grid-cols-3 gap-2 font-mono text-xs">
              <div className="rounded border p-2"><dt className="text-muted-foreground">FPS</dt><dd>{file ? "via backend" : video?.fps ?? "—"}</dd></div>
              <div className="rounded border p-2"><dt className="text-muted-foreground">Résolution</dt><dd>{meta ? `${meta.width}×${meta.height}` : video && !file ? `${video.width}×${video.height}` : "—"}</dd></div>
              <div className="rounded border p-2"><dt className="text-muted-foreground">Durée</dt><dd>{fmtTime(duration || null)}</dd></div>
            </dl>
          </div>
          <div>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">2 · Zones des tables</h2>
            <div className="flex items-center gap-2 rounded-md border p-3 text-sm"><FileJson className="h-4 w-4 text-primary" />zones.json<span className="ml-auto font-mono text-xs text-muted-foreground">{zones.length} zones</span></div>
            <p className="mt-2 text-xs text-muted-foreground">{settings?.zonesSource === "import" ? `Prochaine analyse : ${settings.importedZones} zones importées (Paramètres).` : "Prochaine analyse : tables détectées automatiquement par YOLO11n, zones élargies (réglable dans Paramètres)."}</p>
          </div>
          <div>
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">3 · Paramètres</h2>
            <label className="flex justify-between text-sm"><span>Confiance personnes (YOLO-Pose)</span><span className="font-mono">{(confValue / 100).toFixed(2)}</span></label>
            <Slider className="mt-2" value={[confValue]} min={10} max={60} step={5} onValueChange={(v) => setConf(v[0] ?? 20)} />
            <p className="mt-2 text-xs text-muted-foreground">{settings ? `${settings.targetFps} images/s · YOLO ${settings.imgsz} px · calcul ${settings.device === "cpu" ? "CPU" : "auto (GPU si disponible)"}` : ""}</p>
          </div>
          <Button className="w-full" disabled={!file || (progress !== null && progress < 1)} onClick={() => void run()}><Play />Lancer l'analyse</Button>
          {progress !== null && <div><Progress value={progress * 100} /><p className="mt-1 font-mono text-xs text-muted-foreground">{Math.round(progress * 100)} % — {jobMsg ?? "traitement serveur"}</p></div>}
        </aside>

        {/* centre */}
        <section className="flex min-w-0 flex-col bg-background p-5">
          <div className="mb-3 flex gap-1 rounded-md border p-1 text-sm">
            {(["original", "annotee"] as const).map((v) => (
              <button key={v} onClick={() => setView(v)} className={cn("flex-1 rounded px-3 py-1.5", view === v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>{v === "original" ? "Vidéo originale" : "Vidéo annotée"}</button>
            ))}
          </div>
          <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-lg border bg-night bg-grid">
            {view === "original" && originalSrc ? (
              <video key={originalSrc} ref={vid} src={originalSrc} controls className="h-full w-full object-contain" onLoadedMetadata={(e) => { if (!file) return; const v = e.currentTarget; setMeta({ name: file.name, width: v.videoWidth, height: v.videoHeight, duration: v.duration }); }} onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)} />
            ) : view === "annotee" && annotatedSrc && !file ? (
              <video key={annotatedSrc} ref={vid} src={annotatedSrc} controls className="h-full w-full object-contain" onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)} />
            ) : (
              <div className="px-6 text-center text-sm text-night-foreground/70">
                <ScanEye className="mx-auto mb-3 h-8 w-8 text-primary" />
                {view === "original" ? "Importez une vidéo pour la prévisualiser." : file ? "Lancez l'analyse : la vidéo annotée par le backend Python apparaîtra ici à la fin du traitement." : "La vidéo annotée apparaîtra ici après une analyse réalisée par le backend Python. Aucune détection n'est simulée."}
              </div>
            )}
          </div>
          <div className="mt-5">
            <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground"><span>Timeline des changements d'état{sel ? ` · ${sel}` : ""}</span><span className="font-mono">{fmtTime(time)} / {fmtTime(duration || null)}</span></div>
            <div className="relative h-14 rounded-md border bg-card">
              {duration > 0 && selEvents.map((e) => (
                <button key={e.id} title={`${e.tableId} → ${e.to} à ${fmtTime(e.timeSec)}`} onClick={() => seek(e.timeSec)} className="absolute top-2 h-10 w-1 -translate-x-1/2 rounded-sm transition-transform hover:scale-x-[2.5]" style={{ left: `${Math.min(100, (e.timeSec / duration) * 100)}%`, background: STATE_VAR[e.to] }} />
              ))}
              {duration > 0 && <div className="pointer-events-none absolute inset-y-0 w-px bg-primary" style={{ left: `${(time / duration) * 100}%` }} />}
            </div>
          </div>
        </section>

        {/* droite */}
        <aside className="bg-background p-5">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Tables détectées</h2>
          <ul className="space-y-1.5">
            {zones.map((z) => {
              const s = statusMap[z.id];
              return (
                <li key={z.id}>
                  <button onClick={() => setSel(sel === z.id ? null : z.id)} className={cn("flex w-full items-center gap-3 rounded-md border px-3 py-2 text-left text-sm transition-colors", sel === z.id ? "border-primary bg-primary/10" : "hover:border-primary/40")}>
                    <span className="w-9 font-display font-bold">{z.id}</span>
                    <StateBadge state={stateOf(z.id)} />
                    <span className="ml-auto font-mono text-xs text-muted-foreground">{fmtPct(s?.confidence ?? null)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {sel && (
            <div className="mt-5 border-t pt-4">
              <h3 className="text-sm font-semibold">Événements · {sel}</h3>
              <ol className="mt-2 space-y-1.5 text-sm">
                {selEvents.map((e) => <li key={e.id}><button onClick={() => seek(e.timeSec)} className="flex w-full items-center gap-2 rounded px-1 py-0.5 hover:bg-muted"><span className="font-mono text-xs text-primary">{fmtTime(e.timeSec)}</span><StateBadge state={e.to} /></button></li>)}
              </ol>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
