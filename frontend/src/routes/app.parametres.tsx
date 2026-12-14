import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Info, RotateCcw, ScanEye, Upload } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PageHeader, Panel } from "@/components/app/AppShell";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { useSnapshot } from "@/hooks/use-snapshot";
import { importZones, IS_DEMO, resetZones, saveSettings, settingsQuery } from "@/lib/api";
import { pageHead } from "@/lib/head";
import { cn } from "@/lib/utils";
import { DEFAULT_SETTINGS, type AnalysisSettings, type BackendSettings } from "@/lib/types";

export const Route = createFileRoute("/app/parametres")({
  head: () => pageHead("Paramètres", "Réglez les paramètres d'analyse supportés par le backend et les zones des tables."),
  component: Settings,
});

type SliderKey = "personConfidence" | "tableConfidence" | "zonePadding";
const SLIDERS: Array<{ k: SliderKey; label: string; min: number; max: number; step: number; help: string }> = [
  { k: "personConfidence", label: "Confiance personnes (YOLO11n-Pose)", min: 0.1, max: 0.6, step: 0.05, help: "Score minimal pour qu'une personne détectée soit prise en compte. Plus haut : moins de fausses détections, mais plus d'oublis." },
  { k: "tableConfidence", label: "Confiance tables (YOLO11n)", min: 0.1, max: 0.7, step: 0.05, help: "Score minimal pour proposer une table lors de la détection automatique des tables." },
  { k: "zonePadding", label: "Élargissement des zones", min: 0, max: 0.8, step: 0.05, help: "Agrandit chaque table détectée pour couvrir les chaises. Trop grand : les zones voisines se chevauchent et les personnes deviennent ambiguës." },
];

function Choice<T extends string | number>({ value, options, onChange, label }: { value: T; options: Array<{ v: T; label: string }>; onChange: (v: T) => void; label: string }) {
  return (
    <div>
      <div className="mb-2 text-sm font-medium">{label}</div>
      <div className="flex gap-1 rounded-md border p-1 text-sm">
        {options.map((o) => (
          <button key={String(o.v)} onClick={() => onChange(o.v)} className={cn("flex-1 rounded px-3 py-1.5", value === o.v ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>{o.label}</button>
        ))}
      </div>
    </div>
  );
}

function pick(b: BackendSettings): AnalysisSettings {
  return { personConfidence: b.personConfidence, tableConfidence: b.tableConfidence, targetFps: b.targetFps, imgsz: b.imgsz, zonePadding: b.zonePadding, device: b.device };
}

function Settings() {
  const { zones } = useSnapshot();
  const qc = useQueryClient();
  const { data: backend } = useQuery(settingsQuery);
  const [s, setS] = useState<AnalysisSettings>(DEFAULT_SETTINGS);
  useEffect(() => { if (backend) setS(pick(backend)); }, [backend]);
  const refresh = (b: BackendSettings) => qc.setQueryData(settingsQuery.queryKey, b);

  const save = async () => {
    if (IS_DEMO) { toast.info("Mode démonstration : connectez le backend Python pour enregistrer."); return; }
    try { refresh(await saveSettings(s)); toast.success("Paramètres enregistrés pour la prochaine analyse."); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Enregistrement impossible."); }
  };

  return (
    <TooltipProvider>
      <PageHeader eyebrow="Configuration" title="Paramètres d'analyse" desc="Seuls les paramètres supportés par le pipeline Python v5 sont exposés. Les algorithmes (posture V3, machine à états V4) ne sont pas modifiés." actions={<><Button variant="outline" onClick={() => { setS(DEFAULT_SETTINGS); toast("Valeurs par défaut rétablies (pensez à enregistrer)."); }}><RotateCcw />Par défaut</Button><Button onClick={() => void save()}>Enregistrer</Button></>} />
      <div className="grid gap-6 p-6 lg:grid-cols-[1.4fr_1fr] lg:p-8">
        <Panel title="Détection et décision">
          <div className="space-y-7">
            {SLIDERS.map((f) => (
              <div key={f.k}>
                <div className="flex items-center gap-2 text-sm">
                  <span className="font-medium">{f.label}</span>
                  <Tooltip><TooltipTrigger aria-label={`Aide : ${f.label}`}><Info className="h-3.5 w-3.5 text-muted-foreground" /></TooltipTrigger><TooltipContent className="max-w-xs">{f.help}</TooltipContent></Tooltip>
                  <input type="number" className="ml-auto w-20 rounded-md border bg-background px-2 py-1 text-right font-mono text-sm" min={f.min} max={f.max} step={f.step} value={s[f.k]} onChange={(e) => setS({ ...s, [f.k]: Number(e.target.value) })} />
                </div>
                <Slider className="mt-3" min={f.min} max={f.max} step={f.step} value={[s[f.k]]} onValueChange={(v) => setS({ ...s, [f.k]: v[0] ?? s[f.k] })} />
              </div>
            ))}
            <Choice label="Images analysées par seconde" value={s.targetFps} onChange={(v) => setS({ ...s, targetFps: v })} options={[{ v: 5, label: "5 (rapide)" }, { v: 10, label: "10 (V3/V4 étudiée)" }, { v: 15, label: "15" }]} />
            <Choice label="Résolution YOLO" value={s.imgsz} onChange={(v) => setS({ ...s, imgsz: v })} options={[{ v: 640, label: "640" }, { v: 768, label: "768" }, { v: 960, label: "960" }]} />
            <Choice label="Calcul" value={s.device} onChange={(v) => setS({ ...s, device: v })} options={[{ v: "auto", label: "Auto (GPU si disponible)" }, { v: "cpu", label: "CPU" }]} />
            <p className="border-t pt-5 text-xs text-muted-foreground">Machine à états V4 (fixe) : fenêtre 3 s, 70 % de présence assise, absence 5 s (8 s après une occupation). L'estimation de pose est toujours active : c'est elle qui distingue assis et debout.</p>
          </div>
        </Panel>
        <Panel title="Zones des tables">
          <p className="text-sm text-muted-foreground">Analyse affichée : {zones.length} zones.</p>
          <div className="mt-3 flex items-center gap-2 rounded-md border p-3 text-sm">
            <ScanEye className="h-4 w-4 text-primary" />
            {backend?.zonesSource === "import" ? `Prochaine analyse : ${backend.importedZones} zones importées` : "Prochaine analyse : détection automatique des tables"}
          </div>
          <label className="mt-4 flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed p-6 text-sm hover:border-primary">
            <Upload className="h-4 w-4 text-primary" />Importer zones.json
            <input type="file" accept="application/json,.json" className="hidden" onChange={async (e) => {
              const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
              let j: unknown;
              try { j = JSON.parse(await f.text()); } catch { toast.error("Ce fichier n'est pas un JSON valide."); return; }
              if (IS_DEMO) { toast.info("Mode démonstration : connectez le backend Python pour importer des zones."); return; }
              try { const b = await importZones(j); refresh(b); toast.success(`${b.importedZones} zones importées depuis ${f.name}. Elles seront utilisées pour la prochaine analyse.`); }
              catch (err) { toast.error(err instanceof Error ? err.message : "Import impossible."); }
            }} />
          </label>
          <p className="mt-2 text-xs text-muted-foreground">Format TableVision : liste de {"{ table_id, polygon }"} en pixels de la vidéo (même caméra, même résolution). Exemples dans config/.</p>
          {backend?.zonesSource === "import" && (
            <Button variant="outline" className="mt-4 w-full" onClick={async () => { try { refresh(await resetZones()); toast.success("Retour à la détection automatique des tables."); } catch (e) { toast.error(e instanceof Error ? e.message : "Erreur."); } }}>Revenir à la détection automatique</Button>
          )}
        </Panel>
      </div>
    </TooltipProvider>
  );
}
