"""Upload -> job -> prediction -> images -> PDF, through the real FastAPI app (MongoDB mocked in-memory)."""
import io
import time

import pytest
from fastapi.testclient import TestClient
from mongomock_motor import AsyncMongoMockClient

from app.core.config import settings
from tests.conftest import make_scan


@pytest.fixture()
def client(model_state, monkeypatch):
    import app.db.mongo as mongo
    monkeypatch.setattr(mongo, "_db", AsyncMongoMockClient()["neuro_test"])
    monkeypatch.setattr(settings, "EVAL_SAMPLES_PER_SUBJECT", 8)       # speed only; default stays 96
    monkeypatch.setattr(settings, "MOTION_QC_IN_NATIVE_MODE", False)
    from app.main import app
    with TestClient(app) as c:
        yield c


def _auth(client, email="t@example.com"):
    client.post("/auth/register", json={"email": email, "password": "Passw0rd!x", "name": "T"})
    tok = client.post("/auth/login", json={"email": email, "password": "Passw0rd!x"}).json()["access_token"]
    return {"Authorization": f"Bearer {tok}"}


def _wait(client, h, job_id, timeout=240):
    t0 = time.time()
    while time.time() - t0 < timeout:
        j = client.get(f"/fmri/jobs/{job_id}", headers=h).json()
        if j["status"] in ("completed", "failed"):
            return j
        time.sleep(1)
    raise TimeoutError


def test_defaults_follow_notebook():
    from app.core.config import Settings
    s = Settings(_env_file=None)
    assert (s.EVAL_SAMPLES_PER_SUBJECT, s.SAMPLING_SEED, s.IMG_SIZE, s.CLASSIFICATION_THRESHOLD) == (96, 42, 128, 0.5)
    assert s.RAW_PREPROCESSING_MODE == "training_native"


def test_health_reports_model(client):
    j = client.get("/health").json()
    assert j["model_ready"] is True and j["status"] == "ok"


def test_endpoints_require_auth(client):
    assert client.post("/fmri/upload?patient_id=P1", files={"file": ("a.nii", b"x")}).status_code in (401, 403)
    assert client.get("/fmri/history").status_code in (401, 403)


def test_full_upload_to_prediction_pipeline(client, tmp_path):
    h = _auth(client)
    scan = make_scan(tmp_path / "scan.nii.gz")
    with open(scan, "rb") as f:
        r = client.post("/fmri/upload?patient_id=P-1001&scan_date=2025-01-31", headers=h,
                        files={"file": ("../../evil name.nii.gz", f, "application/gzip")})
    assert r.status_code == 202, r.text
    body = r.json()
    assert len(body["stages"]) == 15 and body["job_id"]

    job = _wait(client, h, body["job_id"])
    assert job["status"] == "completed", job["error"]
    assert all(s["status"] in ("completed", "skipped") for s in job["stages"])
    skipped = {s["key"] for s in job["stages"] if s["status"] == "skipped"}
    assert {"spatial", "temporal"} <= skipped            # honest: native mode does not fake them

    pred = client.get(f"/fmri/{job['prediction_id']}", headers=h).json()
    assert pred["prediction"] in ("ASD", "TD")
    assert pred["asd_probability"] == pytest.approx(1 - pred["control_probability"])
    assert pred["n_samples"] == 8 and pred["threshold"] == 0.5 and pred["is_mock"] is False
    assert pred["scan_metadata"]["shape"] == [64, 64, 36, 40]
    assert pred["scan_date"] == "2025-01-31"
    assert pred["inference"]["representative_sample"]["timepoint"] >= 0
    assert set(pred["heatmap_refs"]) == set(pred["overlay_refs"]) == set(pred["original_refs"]) == {"sagittal", "coronal", "axial"}

    # three planes, three kinds -> nine distinct real PNGs, served only to the owner
    seen = set()
    for kind in ("original", "heatmap", "overlay"):
        for plane in ("sagittal", "coronal", "axial"):
            img = client.get(f"/fmri/{pred['id']}/images/{kind}/{plane}", headers=h)
            assert img.status_code == 200 and img.content[:8] == b"\x89PNG\r\n\x1a\n"
            seen.add(img.content)
    assert len(seen) == 9
    assert client.get(f"/fmri/{pred['id']}/images/overlay/axial").status_code in (401, 403)
    other = _auth(client, "other@example.com")
    assert client.get(f"/fmri/{pred['id']}", headers=other).status_code == 404
    assert client.get(f"/fmri/{pred['id']}/images/overlay/axial", headers=other).status_code == 404
    assert client.get(f"/fmri/{pred['id']}/images/../../etc/passwd/axial", headers=h).status_code == 404

    # history + PDF
    hist = client.get("/fmri/history", headers=h).json()
    assert [x["id"] for x in hist] == [pred["id"]]
    rep = client.post(f"/reports/generate/{pred['id']}", headers=h)
    assert rep.status_code == 200, rep.text
    pdf = client.get(f"/reports/{pred['id']}/download", headers=h)
    assert pdf.content[:4] == b"%PDF" and len(pdf.content) > 20_000     # contains the nine images

    # raw upload deleted; client filename never used on disk
    import os
    assert not os.path.isdir(settings.UPLOAD_DIR) or os.listdir(settings.UPLOAD_DIR) == []


def test_invalid_uploads_are_rejected(client, tmp_path):
    h = _auth(client)
    r = client.post("/fmri/upload?patient_id=P1", headers=h, files={"file": ("a.txt", b"hello")})
    assert r.status_code == 400
    r = client.post("/fmri/upload?patient_id=P1", headers=h, files={"file": ("a.nii.gz", b"garbage")})
    assert r.status_code == 422
    r = client.post("/fmri/upload?patient_id=../x", headers=h, files={"file": ("a.nii", b"x")})
    assert r.status_code == 422
    import nibabel as nib, numpy as np
    p = tmp_path / "3d.nii.gz"
    nib.save(nib.Nifti1Image(np.random.rand(16, 16, 16).astype("float32"), np.eye(4)), str(p))
    r = client.post("/fmri/upload?patient_id=P1", headers=h, files={"file": ("a.nii.gz", open(p, "rb"))})
    assert r.status_code == 422 and "4D" in r.json()["detail"]


def test_size_limit(client, monkeypatch):
    h = _auth(client)
    monkeypatch.setattr(settings, "MAX_UPLOAD_MB", 0)
    r = client.post("/fmri/upload?patient_id=P1", headers=h, files={"file": ("a.nii", b"x" * 10)})
    assert r.status_code == 413


def test_model_failure_is_explicit_not_mocked(client, monkeypatch):
    from app.fmri import model_service as ms
    h = _auth(client)
    monkeypatch.setattr(ms._state, "ready", False)
    monkeypatch.setattr(ms._state, "error", "boom")
    monkeypatch.setattr(settings, "MODEL_PATH", "/nonexistent.h5")
    r = client.post("/fmri/upload?patient_id=P1", headers=h, files={"file": ("a.nii", b"x")})
    assert r.status_code == 503 and "model" in r.json()["detail"].lower()
    ms._state.ready = False  # fixture teardown restores via monkeypatch


def test_qc_failure_surfaces_in_job(client, tmp_path, monkeypatch):
    import nibabel as nib, numpy as np
    h = _auth(client)
    d = np.random.default_rng(0).random((16, 16, 16, 12)).astype("float32")
    d[..., :] = np.where(np.random.default_rng(1).random(d.shape) < 0.2, np.nan, d)   # 20% NaN
    p = tmp_path / "nan.nii.gz"; nib.save(nib.Nifti1Image(d, np.eye(4)), str(p))
    r = client.post("/fmri/upload?patient_id=P1", headers=h, files={"file": ("n.nii.gz", open(p, "rb"))})
    assert r.status_code == 202
    job = _wait(client, h, r.json()["job_id"])
    assert job["status"] == "failed" and job["error"]["code"] == "invalid_nifti"
    assert any(s["status"] == "failed" for s in job["stages"])
    assert client.get("/fmri/history", headers=h).json() == []     # nothing stored for a failed scan
