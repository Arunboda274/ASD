"""In-memory live progress for analysis jobs (single-process deployment).

Live stage updates are kept in memory (cheap, thread-safe) and the final state is persisted to
MongoDB (``jobs`` collection) so a finished job can still be queried after a restart.
"""

from __future__ import annotations

import threading
import uuid
from datetime import datetime, timezone

STAGES: list[tuple[str, str]] = [
    ("validate", "Validating NIfTI file"),
    ("qc", "Performing quality control"),
    ("motion", "Performing motion correction"),
    ("spatial", "Performing spatial preprocessing"),
    ("temporal", "Performing temporal preprocessing"),
    ("qc_motion", "Evaluating motion & registration QC"),
    ("extract_sagittal", "Extracting Sagittal slices"),
    ("extract_coronal", "Extracting Coronal slices"),
    ("extract_axial", "Extracting Axial slices"),
    ("prepare_inputs", "Preparing model inputs"),
    ("inference", "Running trained ResNet50 model"),
    ("aggregate", "Aggregating predictions"),
    ("gradcam", "Generating Grad-CAM"),
    ("overlay", "Generating heatmap overlays"),
    ("save", "Saving prediction"),
]

_lock = threading.Lock()
_jobs: dict[str, dict] = {}


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def create_job(user_id: str, patient_id: str, original_name: str) -> dict:
    job = {
        "id": uuid.uuid4().hex,
        "user_id": user_id,
        "patient_id": patient_id,
        "file_name": original_name,
        "status": "queued",  # queued | running | completed | failed
        "stages": [{"key": k, "label": l, "status": "pending", "detail": ""} for k, l in STAGES],
        "current_stage": None,
        "error": None,
        "prediction_id": None,
        "created_at": _now(),
        "updated_at": _now(),
    }
    with _lock:
        _jobs[job["id"]] = job
    return job


def update_stage(job_id: str, key: str, status: str, detail: str = "") -> None:
    with _lock:
        job = _jobs.get(job_id)
        if job is None:
            return
        for s in job["stages"]:
            if s["key"] == key:
                s["status"], s["detail"] = status, detail
                break
        if status == "running":
            job["current_stage"] = key
        if job["status"] == "queued":
            job["status"] = "running"
        job["updated_at"] = _now()


def finish_job(job_id: str, *, prediction_id: str | None = None, error: dict | None = None) -> dict | None:
    with _lock:
        job = _jobs.get(job_id)
        if job is None:
            return None
        job["status"] = "failed" if error else "completed"
        job["error"] = error
        job["prediction_id"] = prediction_id
        job["updated_at"] = _now()
        return dict(job)


def get_job(job_id: str) -> dict | None:
    with _lock:
        job = _jobs.get(job_id)
        return None if job is None else {**job, "stages": [dict(s) for s in job["stages"]]}


def prune(max_jobs: int = 200) -> None:
    with _lock:
        if len(_jobs) > max_jobs:
            for jid in sorted(_jobs, key=lambda j: _jobs[j]["created_at"])[: len(_jobs) - max_jobs]:
                if _jobs[jid]["status"] in ("completed", "failed"):
                    _jobs.pop(jid, None)
