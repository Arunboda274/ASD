import asyncio
import logging
import re

from bson import ObjectId
from bson.errors import InvalidId
from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse

from app.auth.dependencies import get_current_user, get_verified_doctor
from app.core.config import settings
from app.db.mongo import get_db
from app.db.schemas import PredictionDocument, PredictionOut, utcnow
from app.fmri import jobs
from app.fmri.image_store import delete_file, new_upload_path, resolve_image_path
from app.fmri.model_service import get_state, load_model_once
from app.fmri.pipeline import PipelineError, run_pipeline
from app.fmri.raw_preprocessing import tool_status
from app.fmri.validation import InvalidNiftiError, has_allowed_extension, safe_original_name, validate_nifti_file

logger = logging.getLogger("neurovision.fmri_routes")

router = APIRouter(prefix="/fmri", tags=["fmri"])

PATIENT_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9 ._-]{0,63}$")
SCAN_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
IMAGE_KINDS = ("original", "heatmap", "overlay")
PLANES = ("sagittal", "coronal", "axial")

_semaphore: asyncio.Semaphore | None = None


def _get_semaphore() -> asyncio.Semaphore:
    global _semaphore
    if _semaphore is None:
        _semaphore = asyncio.Semaphore(max(1, settings.MAX_CONCURRENT_JOBS))
    return _semaphore


def _object_id(value: str) -> ObjectId:
    try:
        return ObjectId(value)
    except (InvalidId, TypeError):
        raise HTTPException(status_code=404, detail="Not found") from None


def _doc_to_out(doc: dict) -> PredictionOut:
    probs = doc.get("probabilities") or {}
    asd_p = doc.get("asd_probability")
    if asd_p is None:  # records created before the tri-planar model
        asd_p = probs.get("ASD")
    ctl_p = doc.get("control_probability")
    if ctl_p is None and asd_p is not None:
        ctl_p = 1.0 - asd_p
    return PredictionOut(
        id=str(doc["_id"]),
        patient_id=doc["patient_id"],
        timestamp=doc["timestamp"],
        prediction=doc["prediction"],
        confidence=doc["confidence"],
        probabilities=probs,
        heatmap_refs=doc.get("heatmap_refs", {}),
        overlay_refs=doc.get("overlay_refs", {}),
        original_refs=doc.get("original_refs", {}),
        is_mock=doc.get("is_mock", False),
        asd_probability=asd_p,
        control_probability=ctl_p,
        threshold=doc.get("threshold"),
        n_samples=doc.get("n_samples"),
        model_version=doc.get("model_version"),
        scan_metadata=doc.get("scan_metadata", {}),
        preprocessing=doc.get("preprocessing", {}),
        inference=doc.get("inference", {}),
        gradcam=doc.get("gradcam", {}),
        qc_metrics=doc.get("qc_metrics"),
        scan_date=doc.get("scan_date"),
        processing_date=doc.get("processing_date"),
    )


async def _save_upload_stream(file: UploadFile, path: str) -> int:
    limit = settings.MAX_UPLOAD_MB * 1024 * 1024
    size = 0
    try:
        with open(path, "wb") as out:
            while chunk := await file.read(1024 * 1024):
                size += len(chunk)
                if size > limit:
                    raise HTTPException(status_code=413, detail=f"File exceeds the {settings.MAX_UPLOAD_MB} MB limit")
                out.write(chunk)
    except Exception:
        delete_file(path)
        raise
    return size


async def _run_job(job_id: str, user_id: str, patient_id: str, upload_path: str, scan_date: str | None) -> None:
    db = get_db()
    saved_refs: dict = {}
    try:
        async with _get_semaphore():
            result = await asyncio.to_thread(run_pipeline, upload_path, patient_id, job_id)
        saved_refs = result["refs"]

        jobs.update_stage(job_id, "save", "running", "Writing prediction to the database")
        inf = result["inference"]
        asd_p = inf["asd_probability"]
        predicted = inf["prediction"]
        doc = PredictionDocument(
            user_id=user_id,
            patient_id=patient_id,
            prediction=predicted,
            confidence=asd_p if predicted == "ASD" else 1.0 - asd_p,
            probabilities={"ASD": asd_p, "TD": 1.0 - asd_p},
            qc_metrics=result["qc"],
            mri_ref=None,
            heatmap_refs=result["refs"]["heatmap"],
            overlay_refs=result["refs"]["overlay"],
            original_refs=result["refs"]["original"],
            asd_probability=asd_p,
            control_probability=1.0 - asd_p,
            threshold=inf["threshold"],
            n_samples=inf["n_samples"],
            model_version=settings.MODEL_VERSION,
            scan_metadata=result["meta"],
            preprocessing=result["raw"],
            inference={k: inf[k] for k in ("sample_stats", "sampling", "sample_probabilities", "samples",
                                           "representative_sample", "model_inputs_shapes")},
            gradcam=result["gradcam"],
            scan_date=scan_date,
            processing_date=utcnow(),
        )
        try:
            inserted = await db.predictions.insert_one(doc.model_dump())
        except Exception as exc:  # noqa: BLE001
            raise PipelineError("save", "database_error", f"Could not save the prediction: {exc}") from exc
        jobs.update_stage(job_id, "save", "completed", "Prediction saved")
        final = jobs.finish_job(job_id, prediction_id=str(inserted.inserted_id))
        logger.info("Prediction stored id=%s class=%s samples=%s", inserted.inserted_id, predicted, inf["n_samples"])
    except PipelineError as exc:
        jobs.update_stage(job_id, exc.stage if exc.stage in dict(jobs.STAGES) else "save", "failed", exc.message)
        final = jobs.finish_job(job_id, error={"stage": exc.stage, "code": exc.code, "message": exc.message})
        for kind in saved_refs.values():  # roll back images when saving failed
            for ref in kind.values():
                delete_file(resolve_image_path(ref))
        logger.warning("Job %s failed at %s (%s)", job_id, exc.stage, exc.code)
    except Exception as exc:  # noqa: BLE001
        logger.exception("Unexpected job failure")
        final = jobs.finish_job(job_id, error={"stage": "pipeline", "code": "pipeline_failed",
                                               "message": f"{type(exc).__name__}: {exc}"})
    finally:
        if not settings.KEEP_RAW_UPLOADS:
            delete_file(upload_path)
        jobs.prune()
        if final:
            try:
                await db.jobs.update_one({"id": job_id}, {"$set": final}, upsert=True)
            except Exception:  # noqa: BLE001
                logger.warning("Could not persist job record")


@router.post("/upload", status_code=status.HTTP_202_ACCEPTED)
async def upload_and_predict(
    background_tasks: BackgroundTasks,
    patient_id: str,
    scan_date: str | None = None,
    file: UploadFile = File(...),
    current_user: dict = Depends(get_verified_doctor),
):
    """Accept a raw 4D fMRI NIfTI and start the analysis pipeline in the background.

    Returns ``202`` with a job; poll ``GET /fmri/jobs/{job_id}`` for real stage progress. When the job
    is ``completed`` it contains ``prediction_id`` (``GET /fmri/{prediction_id}``).
    """
    if not PATIENT_ID_RE.match(patient_id or ""):
        raise HTTPException(status_code=422, detail="patient_id must be 1-64 characters (letters, digits, space, . _ -)")
    if scan_date is not None and not SCAN_DATE_RE.match(scan_date):
        raise HTTPException(status_code=422, detail="scan_date must be YYYY-MM-DD")
    if not has_allowed_extension(file.filename):
        raise HTTPException(status_code=400, detail="Only .nii or .nii.gz files are accepted")

    state = get_state()
    if not state.ready:
        await asyncio.to_thread(load_model_once)  # one retry in case the file was added after startup
        state = get_state()
        if not state.ready:
            raise HTTPException(status_code=503, detail=f"The trained model is not available: {state.error}")

    suffix = ".nii.gz" if file.filename.lower().endswith(".nii.gz") else ".nii"
    path = new_upload_path(suffix)
    await _save_upload_stream(file, path)
    try:
        validate_nifti_file(path)  # header-level: 4D, timepoints, voxel size, affine (no voxel data read)
    except InvalidNiftiError as exc:
        delete_file(path)
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    job = jobs.create_job(current_user["id"], patient_id, safe_original_name(file.filename))
    background_tasks.add_task(_run_job, job["id"], current_user["id"], patient_id, path, scan_date)
    return {"job_id": job["id"], "status": job["status"], "stages": job["stages"],
            "patient_id": patient_id, "prediction_id": None, "error": None}


@router.get("/jobs/{job_id}")
async def get_job_status(job_id: str, current_user: dict = Depends(get_current_user)):
    job = jobs.get_job(job_id)
    if job is None:
        job = await get_db().jobs.find_one({"id": job_id}, {"_id": 0})
    if job is None or job.get("user_id") != current_user["id"]:
        raise HTTPException(status_code=404, detail="Job not found")
    return {k: job[k] for k in ("id", "status", "stages", "current_stage", "error",
                                "prediction_id", "created_at", "updated_at", "patient_id") if k in job} | {"job_id": job["id"]}


@router.get("/model-info")
async def model_info(current_user: dict = Depends(get_current_user)):
    state = get_state()
    return {"ready": state.ready, "error": state.error, "model": state.info,
            "classification_threshold": settings.CLASSIFICATION_THRESHOLD,
            "samples_per_subject": settings.EVAL_SAMPLES_PER_SUBJECT,
            "preprocessing_tools": tool_status()}


@router.get("/history", response_model=list[PredictionOut])
async def get_history(
    current_user: dict = Depends(get_current_user),
    limit: int = Query(default=20, le=100),
    skip: int = Query(default=0, ge=0),
):
    db = get_db()
    cursor = (
        db.predictions.find({"user_id": current_user["id"]})
        .sort("timestamp", -1)
        .skip(skip)
        .limit(limit)
    )
    return [_doc_to_out(doc) async for doc in cursor]


@router.get("/{prediction_id}/images/{kind}/{plane}")
async def get_prediction_image(prediction_id: str, kind: str, plane: str,
                               current_user: dict = Depends(get_current_user)):
    """Authenticated access to generated images (owner only)."""
    if kind not in IMAGE_KINDS or plane not in PLANES:
        raise HTTPException(status_code=404, detail="Not found")
    doc = await get_db().predictions.find_one({"_id": _object_id(prediction_id), "user_id": current_user["id"]})
    if doc is None:
        raise HTTPException(status_code=404, detail="Prediction not found")
    ref = (doc.get(f"{kind}_refs") or {}).get(plane)
    path = resolve_image_path(ref) if ref else None
    if path is None:
        raise HTTPException(status_code=404, detail="Image not available for this prediction")
    return FileResponse(path, media_type="image/png", headers={"Cache-Control": "private, max-age=3600"})


@router.get("/{prediction_id}", response_model=PredictionOut)
async def get_prediction(prediction_id: str, current_user: dict = Depends(get_current_user)):
    db = get_db()
    doc = await db.predictions.find_one({"_id": _object_id(prediction_id), "user_id": current_user["id"]})
    if doc is None:
        raise HTTPException(status_code=404, detail="Prediction not found")
    return _doc_to_out(doc)


@router.delete("/{prediction_id}", status_code=status.HTTP_200_OK)
async def delete_prediction(prediction_id: str, current_user: dict = Depends(get_current_user)):
    """Delete a prediction record and all associated image files. Owner only."""
    db = get_db()
    doc = await db.predictions.find_one({"_id": _object_id(prediction_id), "user_id": current_user["id"]})
    if doc is None:
        raise HTTPException(status_code=404, detail="Prediction not found")

    # Delete associated image files
    for kind in ("heatmap_refs", "overlay_refs", "original_refs"):
        for ref in (doc.get(kind) or {}).values():
            try:
                delete_file(resolve_image_path(ref))
            except Exception:  # noqa: BLE001
                logger.warning("Could not delete file ref=%s", ref)

    # Delete associated report
    report = await db.reports.find_one({"prediction_id": prediction_id})
    if report:
        try:
            import os
            if os.path.exists(report.get("file_ref", "")):
                os.remove(report["file_ref"])
        except Exception:  # noqa: BLE001
            pass
        await db.reports.delete_one({"prediction_id": prediction_id})

    # Delete the prediction itself
    await db.predictions.delete_one({"_id": _object_id(prediction_id)})
    logger.info("Prediction %s deleted by user %s", prediction_id, current_user["id"])
    return {"message": "Prediction deleted successfully", "id": prediction_id}

