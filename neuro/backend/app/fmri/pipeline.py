"""End-to-end analysis pipeline (synchronous, CPU-bound; run in a worker thread).

Raw NIfTI -> validation -> QC -> raw preprocessing -> final QC -> training-compatible
normalisation + tri-planar extraction -> three-input inference -> subject-level aggregation ->
Grad-CAM (representative sample) -> heatmaps/overlays -> saved images.
Persistence to MongoDB is done by the caller (async).
"""

from __future__ import annotations

import logging
from typing import Callable

import numpy as np

from app.core.config import settings
from app.fmri import jobs
from app.fmri.gradcam import generate_plane_explanations
from app.fmri.image_store import save_image
from app.fmri.inference import aggregate_predictions, predict_samples
from app.fmri.model_service import ModelLoadError, require_model
from app.fmri.overlay import build_all_overlays
from app.fmri.preprocessing import (
    PLANE_NAMES, build_sample_indices, extract_planes, planes_to_inputs, to_training_cache_dtype,
)
from app.fmri.quality_review import run_quality_review
from app.fmri.raw_preprocessing import PreprocessingError, run_raw_preprocessing
from app.fmri.validation import InvalidNiftiError, load_volume_data, validate_nifti_file

logger = logging.getLogger("neurovision.pipeline")


class PipelineError(Exception):
    def __init__(self, stage: str, code: str, message: str):
        super().__init__(message)
        self.stage, self.code, self.message = stage, code, message


def run_pipeline(path: str, patient_id: str, job_id: str) -> dict:
    """Returns the data needed to build a ``PredictionDocument``. Raises ``PipelineError``."""
    up: Callable[[str, str, str], None] = lambda k, s, d="": jobs.update_stage(job_id, k, s, d)
    stage = "validate"
    try:
        require_model()  # fail early, never fall back to a mock

        # ---- 1. validation -------------------------------------------------
        up("validate", "running", "Reading NIfTI header and voxel data")
        img, meta = validate_nifti_file(path)
        data = load_volume_data(img, meta)
        orientation_ok = True
        up("validate", "completed",
           f"4D volume {tuple(meta.shape)}, voxel {tuple(round(v, 2) for v in meta.voxel_size)} mm, "
           f"TR {meta.tr if meta.tr else 'n/a'} s")
        affine = np.asarray(img.affine)

        # ---- 2. integrity QC (fail fast) ------------------------------------
        stage = "qc"
        up("qc", "running", "Checking numerical validity and signal quality")
        pre_qc = run_quality_review(data, nonfinite_fraction=meta.nonfinite_fraction,
                                    orientation_ok=orientation_ok, fd=None, require_motion=False)
        if not pre_qc.passed:
            raise PipelineError("qc", "qc_failed", f"Scan failed quality control: {pre_qc.notes}")
        up("qc", "completed", "Integrity checks passed")

        # ---- 3-5. raw preprocessing ------------------------------------------
        stage = "motion"
        def pcb(key, status, detail):
            up(key, status, detail)
        raw = run_raw_preprocessing(data, affine, meta.voxel_size, meta.tr, progress=pcb)
        for key in ("motion", "spatial", "temporal"):
            st = raw.stages.get(key)
            if st is None:
                up(key, "failed", "Stage did not run")

        # ---- 6. QC including motion / registration ---------------------------
        stage = "qc_motion"
        up("qc_motion", "running", "Evaluating head motion and registration")
        qc = run_quality_review(raw.data, nonfinite_fraction=meta.nonfinite_fraction,
                                orientation_ok=orientation_ok, fd=raw.fd,
                                registration_cc=raw.registration_cc,
                                require_motion=(raw.mode == "full"))
        if not qc.passed:
            up("qc_motion", "failed", qc.notes or "")
            raise PipelineError("qc_motion", "qc_failed", f"Scan failed quality control: {qc.notes}")
        up("qc_motion", "completed",
           "Motion assessed" if qc.motion_assessed else "Passed (head motion could not be assessed)")

        # ---- 7. training-compatible volume ------------------------------------
        stage = "extract_sagittal"
        volume = to_training_cache_dtype(raw.data)  # NaN->0 and float16, as cached in the notebook
        samples = build_sample_indices(volume.shape, settings.EVAL_SAMPLES_PER_SUBJECT,
                                       settings.SAMPLING_SEED,
                                       (settings.Z_FRACTION_LOW, settings.Z_FRACTION_HIGH))
        for p in ("sagittal", "coronal", "axial"):
            up(f"extract_{p}", "running", "Percentile-normalising volumes and extracting planes")
        planes = extract_planes(volume, samples)
        for p in PLANE_NAMES:
            up(f"extract_{p}", "completed", f"{len(planes[p])} {p} slices, native size {planes[p][0].shape}")

        # ---- 8. model inputs ---------------------------------------------------
        stage = "prepare_inputs"
        up("prepare_inputs", "running", "Resizing to 128x128, RGB replication, ResNet50 preprocessing")
        inputs = planes_to_inputs(planes, settings.IMG_SIZE)
        del planes
        up("prepare_inputs", "completed", f"3 inputs of shape {tuple(inputs['axial'].shape)}")

        # ---- 9. inference -------------------------------------------------------
        stage = "inference"
        up("inference", "running", f"Running {len(samples)} tri-planar samples through the model")
        probs = predict_samples(inputs)
        if probs.shape[0] != len(samples) or not np.all(np.isfinite(probs)):
            raise PipelineError("inference", "inference_failed", "Model returned invalid predictions")
        up("inference", "completed", f"{len(probs)} sample-level sigmoid outputs")

        # ---- 10. aggregation ----------------------------------------------------
        stage = "aggregate"
        up("aggregate", "running", "Averaging sample probabilities")
        result = aggregate_predictions(probs, samples, seed=settings.SAMPLING_SEED,
                                       threshold=settings.CLASSIFICATION_THRESHOLD,
                                       input_shapes={k: list(v.shape) for k, v in inputs.items()})
        up("aggregate", "completed",
           f"Mean ASD probability {result['asd_probability']:.3f} -> {result['prediction']}")
        del inputs

        # ---- 11. Grad-CAM ---------------------------------------------------------
        stage = "gradcam"
        rep = result["representative_sample"]
        up("gradcam", "running", f"Grad-CAM on representative sample (t={rep['timepoint']}, z={rep['z_index']})")
        explanations = generate_plane_explanations(volume, rep["timepoint"], rep["z_index"])
        up("gradcam", "completed", "Sagittal, coronal and axial heatmaps computed on conv5_block3_out")

        # ---- 12. overlays + save images ----------------------------------------------
        stage = "overlay"
        up("overlay", "running", "Rendering original, heatmap and overlay images")
        visuals = build_all_overlays(explanations)
        refs = {"original": {}, "heatmap": {}, "overlay": {}}
        safe_pid = "".join(c for c in patient_id if c.isalnum() or c in "-_")[:40] or "patient"
        for plane, imgs in visuals.items():
            for kind, subdir in (("original", "originals"), ("heatmap", "heatmaps"), ("overlay", "overlays")):
                refs[kind][plane] = save_image(imgs[kind], subdir, f"{safe_pid}_{plane}")
        up("overlay", "completed", "9 images saved")

        return {
            "meta": meta.to_dict(),
            "qc": qc,
            "raw": raw.summary(),
            "inference": result,
            "refs": refs,
            "gradcam": {
                "layer": "conv5_block3_out",
                "target": "ASD sigmoid output (gradients of P(ASD))",
                "representative_sample": rep,
                "sample_asd_probability": explanations["axial"]["sample_asd_probability"],
                "raw_cam_resolution": explanations["axial"]["raw_cam_shape"],
                "planes": {pl: {"native_shape": explanations[pl]["native_shape"],
                                "heatmap_nonzero": explanations[pl]["cam_max_before_norm_nonzero"]}
                           for pl in PLANE_NAMES},
                "note": ("Heatmaps explain ONE representative sample, not the aggregated subject-level "
                         "prediction. They show regions that increased this model's ASD output; for a TD "
                         "result they are not evidence of absence. Grad-CAM is explanatory, not a validated "
                         "biomarker."),
            },
        }
    except PipelineError as exc:
        up(exc.stage, "failed", exc.message)
        raise
    except InvalidNiftiError as exc:
        up(stage, "failed", str(exc))
        raise PipelineError(stage, "invalid_nifti", str(exc)) from exc
    except PreprocessingError as exc:
        up(exc.stage if exc.stage in dict(jobs.STAGES) else stage, "failed", exc.message)
        raise PipelineError(exc.stage, "preprocessing_failed", exc.message) from exc
    except ModelLoadError as exc:
        raise PipelineError("inference", "model_unavailable", f"Model is not available: {exc}") from exc
    except Exception as exc:  # noqa: BLE001
        logger.exception("Pipeline failed at stage %s", stage)
        code = "gradcam_failed" if stage == "gradcam" else "inference_failed" if stage in (
            "inference", "prepare_inputs", "aggregate") else "pipeline_failed"
        up(stage, "failed", f"{type(exc).__name__}: {exc}")
        raise PipelineError(stage, code, f"{type(exc).__name__}: {exc}") from exc
