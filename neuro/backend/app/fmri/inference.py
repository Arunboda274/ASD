"""Three-input, multi-sample, subject-level inference with the trained Keras model."""

from __future__ import annotations

import logging

import numpy as np

from app.core.config import settings
from app.fmri.model_service import inference_lock, require_model
from app.fmri.preprocessing import PLANE_NAMES, build_sample_indices, prepare_model_inputs

logger = logging.getLogger("neurovision.inference")

CLASS_NAMES = ["TD", "ASD"]  # label 0 = TD / Control, label 1 = ASD (notebook)


def predict_samples(inputs: dict[str, np.ndarray], batch_size: int | None = None) -> np.ndarray:
    """Sigmoid outputs for every sample. Inputs are passed BY NAME (Keras orders graph inputs alphabetically)."""
    state = require_model()
    missing = [n for n in PLANE_NAMES if n not in inputs]
    if missing:
        raise ValueError(f"Missing model inputs: {missing}")
    feed = {n: inputs[n] for n in PLANE_NAMES}
    with inference_lock():
        preds = state.model.predict(feed, batch_size=batch_size or settings.INFERENCE_BATCH_SIZE, verbose=0)
    return np.asarray(preds, dtype=np.float64).reshape(-1)


def aggregate_predictions(probs: np.ndarray, samples: list[tuple[int, int]], *, seed: int,
                          threshold: float, input_shapes: dict | None = None) -> dict:
    """Subject-level aggregation exactly as in the notebook: mean of per-sample sigmoid outputs."""
    asd_prob = float(np.mean(probs))
    predicted = "ASD" if asd_prob >= threshold else "TD"
    rep_idx = int(np.argmin(np.abs(probs - asd_prob)))  # sample closest to the subject mean
    n = len(samples)
    return {
        "prediction": predicted,
        "asd_probability": asd_prob,
        "control_probability": 1.0 - asd_prob,
        "threshold": float(threshold),
        "n_samples": int(n),
        "sample_probabilities": [float(p) for p in probs],
        "samples": [{"timepoint": t, "z_index": z} for t, z in samples],
        "sample_stats": {
            "mean": asd_prob, "std": float(np.std(probs)), "min": float(np.min(probs)),
            "max": float(np.max(probs)), "median": float(np.median(probs)),
            "fraction_samples_asd": float(np.mean(probs >= threshold)),
        },
        "sampling": {
            "seed": int(seed), "samples_per_subject": int(n),
            "z_fraction_range": [settings.Z_FRACTION_LOW, settings.Z_FRACTION_HIGH],
            "notebook_eval_samples_per_subject": 96,
            "protocol_matches_notebook": n == 96,
        },
        "representative_sample": {
            "index": rep_idx, "timepoint": samples[rep_idx][0], "z_index": samples[rep_idx][1],
            "asd_probability": float(probs[rep_idx]),
            "selection_rule": "sample whose sigmoid output is closest to the subject-level mean",
        },
        "model_inputs_shapes": input_shapes or {},
    }


def run_subject_inference(
    volume_4d: np.ndarray,
    *,
    n_samples: int | None = None,
    seed: int | None = None,
    threshold: float | None = None,
) -> dict:
    """Deterministic sampling -> tri-planar inputs -> sigmoid per sample -> mean (subject-level).

    ``volume_4d`` must already be in the form the training notebook cached (see
    ``preprocessing.to_training_cache_dtype``).
    """
    n_samples = n_samples or settings.EVAL_SAMPLES_PER_SUBJECT
    seed = settings.SAMPLING_SEED if seed is None else seed
    threshold = settings.CLASSIFICATION_THRESHOLD if threshold is None else threshold
    samples = build_sample_indices(
        volume_4d.shape, n_samples, seed, (settings.Z_FRACTION_LOW, settings.Z_FRACTION_HIGH))
    inputs = prepare_model_inputs(volume_4d, samples, settings.IMG_SIZE)
    probs = predict_samples(inputs)
    if probs.shape[0] != len(samples) or not np.all(np.isfinite(probs)):
        raise RuntimeError("Model returned an invalid number of predictions or non-finite values")
    return aggregate_predictions(probs, samples, seed=seed, threshold=threshold,
                                 input_shapes={k: list(v.shape) for k, v in inputs.items()})
