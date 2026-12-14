"""API HTTP de TableVision (v5) pour le frontend RestauAI.

Ce serveur n'ajoute aucun algorithme : il appelle les modules existants de src/
(vision, posture, state_machine_v4, pipeline, management) et traduit leurs sorties
(zones.json, states.csv, events.csv, analysis.db, result.json) au format attendu par
frontend/src/lib/types.ts.

Lancement :  uvicorn api_server:app --host 127.0.0.1 --port 8000
"""
from __future__ import annotations

import hashlib
import json
import math
import shutil
import threading
import traceback
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any, Optional

import pandas as pd
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel

from src.management import correct, logs
from src.pipeline import analyze
from src.vision import detect_tables, propose_zones, rects_to_zones, validate_zones, video_info

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "outputs"
OUT.mkdir(exist_ok=True)
CONFIG = ROOT / "config"
CONFIG.mkdir(exist_ok=True)
SETTINGS_FILE = CONFIG / "api_settings.json"
ZONES_FILE = CONFIG / "zones_actives.json"  # zones importées depuis l'interface (optionnel)
ACTIVE_FILE = OUT / ".active"  # analyse affichée (sinon : la plus récente)

PLAN_W, PLAN_H = 1000.0, 640.0  # repère du plan dans le frontend

# États V4 -> états affichés par le frontend
STATE_MAP = {
    "Occupée": "occupee",
    "Sans client détecté": "libre",
    "À vérifier": "incertaine",
    "Départ à confirmer": "incertaine",
}
# États de correction (management.py / Streamlit) -> frontend
CORRECTION_MAP = {
    **STATE_MAP,
    "Libre / prête": "libre",
    "À débarrasser": "indisponible",
    "Indisponible": "indisponible",
}
# Frontend -> libellé enregistré dans analysis.db (mêmes libellés que la page Streamlit)
FRONT_TO_CORRECTION = {
    "libre": "Libre / prête",
    "occupee": "Occupée",
    "incertaine": "À vérifier",
    "indisponible": "Indisponible",
}

DEFAULT_SETTINGS: dict[str, Any] = {
    "personConfidence": 0.20,  # confiance YOLO11n-Pose (personnes)
    "tableConfidence": 0.20,  # confiance YOLO11n (tables)
    "targetFps": 10,  # images analysées par seconde (5, 10 ou 15)
    "imgsz": 960,  # résolution YOLO (640, 768 ou 960)
    "zonePadding": 0.15,  # élargissement des zones autour des tables détectées
    "device": "auto",  # "auto" (GPU si disponible) ou "cpu"
}

app = FastAPI(title="TableVision API", version="5.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


# --------------------------------------------------------------------------- utilitaires
def read_json(path: Path, default: Any = None) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


def save_json(path: Path, data: Any) -> None:
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")


def clean(v: Any) -> Any:
    """NaN / numpy -> JSON."""
    if v is None:
        return None
    if hasattr(v, "item"):
        v = v.item()
    if isinstance(v, float) and not math.isfinite(v):
        return None
    return v


def load_settings() -> dict[str, Any]:
    s = dict(DEFAULT_SETTINGS)
    s.update({k: v for k, v in (read_json(SETTINGS_FILE, {}) or {}).items() if k in DEFAULT_SETTINGS})
    return s


def completed_runs() -> list[Path]:
    runs = [p for p in OUT.iterdir() if p.is_dir() and (p / "result.json").is_file() and (p / "states.csv").is_file()]
    runs.sort(key=lambda p: p.stat().st_mtime, reverse=True)
    return runs


def active_run() -> Optional[Path]:
    runs = completed_runs()
    if ACTIVE_FILE.is_file():
        name = ACTIVE_FILE.read_text(encoding="utf-8").strip()
        for r in runs:
            if r.name == name:
                return r
    return runs[0] if runs else None


_cache: dict[str, tuple[float, dict[str, Any]]] = {}
_cache_lock = threading.Lock()


def run_data(run: Path) -> dict[str, Any]:
    """Charge (avec cache) les sorties d'une analyse."""
    key = str(run)
    mtime = max((run / f).stat().st_mtime for f in ("result.json", "states.csv", "events.csv", "zones.json"))
    with _cache_lock:
        hit = _cache.get(key)
        if hit and hit[0] == mtime:
            return hit[1]
    states = pd.read_csv(run / "states.csv")
    for c in ("uncertain", "posture_uncertain", "ambiguous"):
        if c in states:
            states[c] = states[c].astype(str).str.lower().isin(["true", "1", "1.0"])
    data = dict(
        meta=read_json(run / "result.json", {}),
        source=read_json(run / "source.json", {}),
        zones=read_json(run / "zones.json", []),
        states=states,
    )
    with _cache_lock:
        _cache[key] = (mtime, data)
    return data


def require_run() -> Optional[Path]:
    return active_run()


def confidence(state: str, ratio: Any) -> Optional[float]:
    r = clean(ratio)
    if r is None:
        return None
    return round(1 - r, 3) if state == "libre" else round(r, 3)


def mapped_changes(states: pd.DataFrame) -> pd.DataFrame:
    """Changements d'état au sens du frontend (deux états V4 qui donnent le même état
    affiché ne créent pas d'événement)."""
    s = states[["table_id", "time_s", "frame", "state", "person_count", "presence_ratio"]].copy()
    s["front"] = s["state"].map(STATE_MAP).fillna("indisponible")
    s = s.sort_values(["table_id", "time_s"])
    prev = s.groupby("table_id")["front"].shift()
    ch = s[s["front"].ne(prev)].copy()
    ch["from"] = prev[ch.index].fillna("indisponible")
    return ch.sort_values(["time_s", "table_id"])


def analyzed_at(run: Path) -> str:
    try:
        return datetime.strptime(run.name[:15], "%Y%m%d_%H%M%S").isoformat()
    except ValueError:
        return datetime.fromtimestamp((run / "result.json").stat().st_mtime).isoformat(timespec="seconds")


# --------------------------------------------------------------------------- lecture
@app.get("/health")
def health() -> dict[str, Any]:
    run = active_run()
    return {"ok": True, "activeRun": run.name if run else None, "analyses": len(completed_runs())}


@app.get("/analyses")
def list_analyses() -> list[dict[str, Any]]:
    active = active_run()
    out = []
    for r in completed_runs():
        src = read_json(r / "source.json", {})
        out.append({"id": r.name, "name": src.get("name", r.name), "analyzedAt": analyzed_at(r), "active": active is not None and r == active})
    return out


@app.post("/analyses/{run_id}/activate")
def activate(run_id: str) -> dict[str, Any]:
    if not any(r.name == run_id for r in completed_runs()):
        raise HTTPException(404, "Analyse introuvable.")
    ACTIVE_FILE.write_text(run_id, encoding="utf-8")
    return {"active": run_id}


@app.get("/zones")
def get_zones() -> list[dict[str, Any]]:
    run = require_run()
    if run is None:
        return []
    d = run_data(run)
    w, h = d["meta"].get("width") or 1, d["meta"].get("height") or 1
    scale = min(PLAN_W / w, PLAN_H / h)
    ox, oy = (PLAN_W - w * scale) / 2, (PLAN_H - h * scale) / 2
    max_people = d["states"].groupby("table_id")["person_count"].max().to_dict()
    zones = []
    for z in d["zones"]:
        tid = z["table_id"]
        xs = [p[0] for p in z["polygon"]]
        ys = [p[1] for p in z["polygon"]]
        x1, y1, x2, y2 = min(xs), min(ys), max(xs), max(ys)
        label = f"Table {tid[1:]}" if tid[:1] == "T" and tid[1:].isdigit() else tid
        zones.append(
            dict(
                id=tid,
                label=label,
                shape="rect",
                x=round(ox + x1 * scale, 1),
                y=round(oy + y1 * scale, 1),
                w=round((x2 - x1) * scale, 1),
                h=round((y2 - y1) * scale, 1),
                # Nombre de places inconnu dans zones.json : estimé par le maximum de personnes vues (min 2).
                seats=int(min(12, max(2, clean(max_people.get(tid, 0)) or 0))),
                polygon=z["polygon"],
            )
        )
    return zones


@app.get("/states")
def get_states() -> list[dict[str, Any]]:
    run = require_run()
    if run is None:
        return []
    d = run_data(run)
    states = d["states"]
    latest = states.sort_values(["time_s", "table_id"]).groupby("table_id").tail(1)
    ch = mapped_changes(states)
    out = []
    for r in latest.itertuples(index=False):
        front = STATE_MAP.get(r.state, "indisponible")
        mine = ch[ch.table_id.eq(r.table_id)]
        last_change = float(mine.time_s.iloc[-1]) if len(mine) else None
        occ = mine[mine.front.eq("occupee")]
        out.append(
            dict(
                tableId=r.table_id,
                state=front,
                persons=int(r.person_count),
                confidence=confidence(front, getattr(r, "presence_ratio", None)),
                occupiedSinceSec=float(occ.time_s.iloc[-1]) if front == "occupee" and len(occ) else None,
                lastChangeSec=last_change,
                # Champs supplémentaires (non utilisés par l'UI actuelle) : état V4 d'origine.
                rawState=r.state,
                uncertain=bool(r.uncertain),
                seated=int(r.seated_count),
            )
        )
    return sorted(out, key=lambda s: (len(s["tableId"]), s["tableId"]))


@app.get("/events")
def get_events() -> list[dict[str, Any]]:
    run = require_run()
    if run is None:
        return []
    ch = mapped_changes(run_data(run)["states"])
    out = []
    for i, r in enumerate(ch.to_dict("records")):
        out.append(
            {
                "id": f"{r['table_id']}-{i}",
                "tableId": r["table_id"],
                "timeSec": round(float(r["time_s"]), 2),
                "from": r["from"],
                "to": r["front"],
                "confidence": confidence(r["front"], r["presence_ratio"]),
                "videoId": run.name,
                "rawState": r["state"],
            }
        )
    return out


@app.get("/observations")
def get_observations(max_points: int = 300) -> list[dict[str, Any]]:
    run = require_run()
    if run is None:
        return []
    s = run_data(run)["states"]
    s = s.assign(front=s["state"].map(STATE_MAP).fillna("indisponible"))
    g = s.groupby("time_s")["front"]
    series = pd.DataFrame(
        {
            "occupied": g.apply(lambda x: int((x == "occupee").sum())),
            "free": g.apply(lambda x: int((x == "libre").sum())),
            "uncertain": g.apply(lambda x: int((x == "incertaine").sum())),
        }
    ).reset_index()
    step = max(1, math.ceil(len(series) / max(10, max_points)))
    series = pd.concat([series.iloc[::step], series.iloc[[-1]]]).drop_duplicates("time_s")
    return [
        dict(timeSec=round(float(r.time_s), 2), occupied=int(r.occupied), free=int(r.free), uncertain=int(r.uncertain))
        for r in series.itertuples(index=False)
    ]


@app.get("/corrections")
def get_corrections() -> list[dict[str, Any]]:
    run = require_run()
    if run is None:
        return []
    corrections, _ = logs(run / "analysis.db")
    out = []
    for r in corrections.itertuples(index=False):
        at = str(r.created_at).replace(" ", "T")
        out.append(
            dict(
                id=f"c{r.id}",
                tableId=r.table_id,
                timeSec=float(r.video_time),
                predicted=CORRECTION_MAP.get(r.ai_state, "indisponible"),
                corrected=CORRECTION_MAP.get(r.corrected_state, "indisponible"),
                at=at if at.endswith("Z") else at + "Z",  # SQLite CURRENT_TIMESTAMP = UTC
                reason=r.reason,
                count=clean(r.corrected_count),
            )
        )
    return out


class CorrectionIn(BaseModel):
    tableId: str
    timeSec: float
    predicted: Optional[str] = None
    corrected: str
    reason: Optional[str] = None
    count: Optional[int] = None


@app.post("/corrections")
def post_correction(c: CorrectionIn) -> dict[str, Any]:
    run = require_run()
    if run is None:
        raise HTTPException(409, "Aucune analyse terminée : lancez d'abord une analyse.")
    if c.corrected not in FRONT_TO_CORRECTION:
        raise HTTPException(422, f"État corrigé inconnu : {c.corrected}")
    states = run_data(run)["states"]
    g = states[states.table_id.eq(c.tableId)]
    if g.empty:
        raise HTTPException(404, f"Table inconnue : {c.tableId}")
    # Comme dans la page Streamlit : on rattache la correction à l'observation la plus proche.
    r = g.loc[(g.time_s - c.timeSec).abs().idxmin()]
    reason = (c.reason or "").strip() or "Correction depuis l'interface RestauAI"
    try:
        correct(run / "analysis.db", c.tableId, r.time_s, r.state, FRONT_TO_CORRECTION[c.corrected], c.count, reason)
    except ValueError as e:
        raise HTTPException(422, str(e))
    return {"ok": True}


@app.get("/videos/latest")
def latest_video() -> Optional[dict[str, Any]]:
    run = require_run()
    if run is None:
        return None
    d = run_data(run)
    m, src = d["meta"], d["source"]
    has_annot = (run / "annotated.mp4").is_file()
    return dict(
        id=run.name,
        name=src.get("name", run.name),
        fps=round(float(m.get("fps", 0)), 2),
        width=int(m.get("width", 0)),
        height=int(m.get("height", 0)),
        durationSec=round(float(m.get("duration", 0) or m.get("last_time", 0)), 2),
        analyzedAt=analyzed_at(run),
        annotatedUrl=f"/videos/{run.name}/annotated.mp4" if has_annot else None,
        sourceUrl=f"/videos/{run.name}/source" if src.get("file") and (run / src["file"]).is_file() else None,
        codec=m.get("codec"),
        processedFrames=m.get("processed_frames"),
        effectiveFps=clean(m.get("effective_fps")),
    )


def _run_by_id(run_id: str) -> Path:
    for r in completed_runs():
        if r.name == run_id:
            return r
    raise HTTPException(404, "Analyse introuvable.")


@app.get("/videos/{run_id}/annotated.mp4")
def annotated_video(run_id: str) -> FileResponse:
    p = _run_by_id(run_id) / "annotated.mp4"
    if not p.is_file():
        raise HTTPException(404, "Vidéo annotée absente.")
    return FileResponse(p, media_type="video/mp4")


@app.get("/videos/{run_id}/source")
def source_video(run_id: str) -> FileResponse:
    run = _run_by_id(run_id)
    src = read_json(run / "source.json", {})
    p = run / src.get("file", "")
    if not src.get("file") or not p.is_file():
        raise HTTPException(404, "Vidéo source absente.")
    return FileResponse(p)


# --------------------------------------------------------------------------- paramètres et zones
@app.get("/settings")
def get_settings() -> dict[str, Any]:
    return {**load_settings(), "zonesSource": "import" if ZONES_FILE.is_file() else "auto", "importedZones": len(read_json(ZONES_FILE, []) or [])}


class SettingsIn(BaseModel):
    personConfidence: Optional[float] = None
    tableConfidence: Optional[float] = None
    targetFps: Optional[int] = None
    imgsz: Optional[int] = None
    zonePadding: Optional[float] = None
    device: Optional[str] = None


def checked_settings(s: dict[str, Any]) -> dict[str, Any]:
    if not 0.05 <= float(s["personConfidence"]) <= 0.95 or not 0.05 <= float(s["tableConfidence"]) <= 0.95:
        raise HTTPException(422, "Les seuils de confiance doivent être entre 0.05 et 0.95.")
    if int(s["targetFps"]) not in (5, 10, 15):
        raise HTTPException(422, "Images analysées par seconde : 5, 10 ou 15.")
    if int(s["imgsz"]) not in (640, 768, 960):
        raise HTTPException(422, "Résolution YOLO : 640, 768 ou 960.")
    if not 0 <= float(s["zonePadding"]) <= 0.8:
        raise HTTPException(422, "Élargissement des zones : entre 0 et 0.8.")
    if s["device"] not in ("auto", "cpu"):
        raise HTTPException(422, "Calcul : auto ou cpu.")
    return s


@app.put("/settings")
def put_settings(body: SettingsIn) -> dict[str, Any]:
    s = load_settings()
    s.update({k: v for k, v in body.model_dump().items() if v is not None})
    save_json(SETTINGS_FILE, checked_settings(s))
    return get_settings()


@app.post("/zones")
def import_zones(zones: list[dict[str, Any]]) -> dict[str, Any]:
    """Importe un zones.json (liste de {table_id, polygon}). Il sera vérifié contre la
    résolution de la vidéo au moment de l'analyse (validate_zones)."""
    try:
        for z in zones:
            if "table_id" not in z or "polygon" not in z:
                raise ValueError("Chaque zone doit contenir table_id et polygon.")
        # Contrôle de forme sans résolution connue : très grande image fictive.
        validate_zones(zones, 100000, 100000)
    except (ValueError, TypeError, KeyError) as e:
        raise HTTPException(422, f"zones.json invalide : {e}")
    save_json(ZONES_FILE, zones)
    return get_settings()


@app.delete("/zones")
def reset_zones() -> dict[str, Any]:
    ZONES_FILE.unlink(missing_ok=True)
    return get_settings()


# --------------------------------------------------------------------------- analyse
_models: dict[str, Any] = {}
_models_lock = threading.Lock()
_jobs: dict[str, dict[str, Any]] = {}
_analysis_lock = threading.Lock()


def model(name: str):
    with _models_lock:
        if name not in _models:
            from ultralytics import YOLO

            local = ROOT / "models" / name
            existing = ROOT / name
            _models[name] = YOLO(str(local if local.is_file() else existing if existing.is_file() else name))
        return _models[name]


def get_device(choice: str):
    if choice == "cpu":
        return "cpu"
    try:
        import torch

        return 0 if torch.cuda.is_available() else "cpu"
    except Exception:
        return "cpu"


def _job_update(job_id: str, **kw: Any) -> None:
    _jobs[job_id].update(kw)


def _run_job(job_id: str, run: Path, source: Path, settings: dict[str, Any]) -> None:
    try:
        device = get_device(settings["device"])
        info, _ = video_info(source)
        tables: list[dict[str, Any]] = []
        zones = None
        if ZONES_FILE.is_file():
            _job_update(job_id, progress=0.02, message="Vérification des zones importées")
            try:
                zones = validate_zones(read_json(ZONES_FILE, []), info["width"], info["height"])
            except ValueError as e:
                raise ValueError(
                    f"Les zones importées ne correspondent pas à cette vidéo ({info['width']}×{info['height']}) : {e}. "
                    "Importez un autre zones.json ou revenez à la détection automatique dans Paramètres."
                )
        else:
            _job_update(job_id, progress=0.02, message="Détection automatique des tables (YOLO11n)")
            tables, _, _, _ = detect_tables(source, model("yolo11n.pt"), device, int(settings["imgsz"]), float(settings["tableConfidence"]))
            if not tables:
                raise ValueError("Aucune table détectée. Baissez la confiance tables ou importez un zones.json dans Paramètres.")
            zones = rects_to_zones(propose_zones(tables, info["width"], info["height"], float(settings["zonePadding"])), info["width"], info["height"])
        save_json(run / "table_proposals.json", tables)
        _job_update(job_id, progress=0.08, message="Chargement du modèle Pose", tables=len(zones))
        pose = model("yolo11n-pose.pt")

        def progress(p: float, msg: str) -> None:
            _job_update(job_id, progress=round(0.08 + 0.92 * min(1.0, max(0.0, float(p))), 3), message=msg)

        meta = analyze(source, run, zones, pose, device, int(settings["imgsz"]), float(settings["personConfidence"]), int(settings["targetFps"]), progress)
        ACTIVE_FILE.write_text(run.name, encoding="utf-8")
        _job_update(job_id, progress=1.0, done=True, message="Analyse terminée", runId=run.name, processedFrames=meta.get("processed_frames"))
    except Exception as e:  # l'erreur est renvoyée au frontend
        traceback.print_exc()
        shutil.rmtree(run, ignore_errors=True)  # aucun résultat incomplet n'est proposé
        _job_update(job_id, done=True, error=str(e), message="Analyse interrompue")
    finally:
        _analysis_lock.release()


@app.post("/analyze")
async def start_analysis(
    video: UploadFile = File(...),
    personConfidence: Optional[float] = Form(None),
    tableConfidence: Optional[float] = Form(None),
    targetFps: Optional[int] = Form(None),
    imgsz: Optional[int] = Form(None),
    zonePadding: Optional[float] = Form(None),
) -> dict[str, Any]:
    suffix = Path(video.filename or "video.mp4").suffix.lower()
    if suffix not in (".mp4", ".avi", ".mov", ".mkv", ".webm"):
        raise HTTPException(422, "Formats acceptés : MP4, AVI, MOV, MKV, WebM.")
    settings = load_settings()
    overrides = dict(personConfidence=personConfidence, tableConfidence=tableConfidence, targetFps=targetFps, imgsz=imgsz, zonePadding=zonePadding)
    settings.update({k: v for k, v in overrides.items() if v is not None})
    checked_settings(settings)
    if not _analysis_lock.acquire(blocking=False):
        raise HTTPException(409, "Une analyse est déjà en cours. Attendez qu'elle se termine.")
    try:
        run = OUT / (datetime.now().strftime("%Y%m%d_%H%M%S") + "_" + uuid.uuid4().hex[:6])
        run.mkdir()
        source = run / ("source" + suffix)
        digest = hashlib.sha256()
        with source.open("wb") as f:
            while chunk := await video.read(1 << 20):
                digest.update(chunk)
                f.write(chunk)
        try:
            video_info(source)
        except ValueError as e:
            shutil.rmtree(run, ignore_errors=True)
            raise HTTPException(422, str(e))
        save_json(run / "source.json", {"name": video.filename, "file": source.name, "sha256": digest.hexdigest()})
        save_json(run / "settings.json", settings)
        job_id = uuid.uuid4().hex[:12]
        _jobs[job_id] = dict(progress=0.0, done=False, error=None, message="En file d'attente", runId=None)
        threading.Thread(target=_run_job, args=(job_id, run, source, settings), daemon=True).start()
        return {"jobId": job_id}
    except BaseException:
        if _analysis_lock.locked():
            _analysis_lock.release()
        raise


@app.get("/jobs/{job_id}")
def get_job(job_id: str) -> dict[str, Any]:
    job = _jobs.get(job_id)
    if job is None:
        raise HTTPException(404, "Analyse inconnue (le serveur a peut-être redémarré).")
    return job
