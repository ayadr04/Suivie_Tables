"""Tests de l'API du frontend sur une analyse simulée (sans YOLO)."""
import json
import pandas as pd
import pytest
from fastapi.testclient import TestClient

import api_server
from src.state_machine_v4 import run_fsm_v4


@pytest.fixture
def client(tmp_path, monkeypatch):
    out = tmp_path / "outputs"; out.mkdir()
    cfg = tmp_path / "config"; cfg.mkdir()
    monkeypatch.setattr(api_server, "OUT", out)
    monkeypatch.setattr(api_server, "ACTIVE_FILE", out / ".active")
    monkeypatch.setattr(api_server, "SETTINGS_FILE", cfg / "api_settings.json")
    monkeypatch.setattr(api_server, "ZONES_FILE", cfg / "zones_actives.json")
    run = out / "20261213_120000_abcdef"; run.mkdir()
    rows = []
    for i in range(120):  # 12 s à 10 FPS : T1 occupée à partir de 2 s, T2 vide
        t = i / 10
        rows.append(dict(frame=i, time_s=t, table_id="T1", person_count=int(t >= 2), seated_count=int(t >= 2), standing_count=0, uncertain_count=0, seated_inferred_count=0, ambiguous=False))
        rows.append(dict(frame=i, time_s=t, table_id="T2", person_count=0, seated_count=0, standing_count=0, uncertain_count=0, seated_inferred_count=0, ambiguous=False))
    run_fsm_v4(pd.DataFrame(rows)).to_csv(run / "states.csv", index=False)
    pd.DataFrame().to_csv(run / "events.csv", index=False)
    zones = [dict(table_id="T1", polygon=[[10, 10], [100, 10], [100, 100], [10, 100]]), dict(table_id="T2", polygon=[[200, 10], [300, 10], [300, 100], [200, 100]])]
    (run / "zones.json").write_text(json.dumps(zones))
    (run / "result.json").write_text(json.dumps(dict(fps=10, frames=120, width=640, height=360, duration=12, last_time=11.9, codec="h264")))
    (run / "source.json").write_text(json.dumps(dict(name="test.mp4", file="source.mp4")))
    return TestClient(api_server.app)


def test_snapshot_endpoints(client):
    states = {s["tableId"]: s for s in client.get("/states").json()}
    assert states["T1"]["state"] == "occupee" and states["T2"]["state"] == "libre"
    assert states["T1"]["occupiedSinceSec"] is not None
    zones = client.get("/zones").json()
    assert [z["id"] for z in zones] == ["T1", "T2"] and all(0 <= z["x"] <= 1000 for z in zones)
    events = client.get("/events").json()
    assert any(e["tableId"] == "T1" and e["to"] == "occupee" for e in events)
    occ = client.get("/observations").json()
    assert occ[-1]["occupied"] == 1 and occ[-1]["free"] == 1
    assert client.get("/videos/latest").json()["name"] == "test.mp4"


def test_correction_roundtrip(client):
    r = client.post("/corrections", json={"tableId": "T2", "timeSec": 5, "predicted": "libre", "corrected": "occupee"})
    assert r.status_code == 200
    c = client.get("/corrections").json()
    assert c[0]["tableId"] == "T2" and c[0]["corrected"] == "occupee"
    assert client.post("/corrections", json={"tableId": "T9", "timeSec": 1, "corrected": "libre"}).status_code == 404


def test_settings_and_zones(client):
    assert client.put("/settings", json={"targetFps": 7}).status_code == 422
    assert client.put("/settings", json={"targetFps": 5}).json()["targetFps"] == 5
    assert client.post("/zones", json=[{"table_id": "T1"}]).status_code == 422
    assert client.post("/zones", json=[{"table_id": "T1", "polygon": [[0, 0], [50, 0], [50, 50]]}]).json()["zonesSource"] == "import"
    assert client.delete("/zones").json()["zonesSource"] == "auto"
