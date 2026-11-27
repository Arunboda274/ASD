"""Training-compatible image preparation.

Everything in this module reproduces, line for line in behaviour, what the training
notebook (ABIDE_ResNet50_ASD_Classification_v11, Cells 8-9) did to a 4D volume before it
reached the network. It deliberately knows nothing about *raw* scan preprocessing
(motion correction, registration, ...): that lives in ``raw_preprocessing.py``.

Notebook references
-------------------
* Cell 8  - volumes are cached as ``float16`` (NaN/Inf -> 0 first).  ``to_training_cache_dtype``
* Cell 9  - ``normalise_volume`` / ``plane_to_resnet_input`` / ``load_triplet`` /
            ``TriPlanarNiiDataset._build_index``
"""

from __future__ import annotations

import numpy as np

PLANE_NAMES = ("sagittal", "coronal", "axial")  # notebook PLANE_NAMES


def to_training_cache_dtype(volume_4d: np.ndarray) -> np.ndarray:
    """Notebook Cell 8: NaN/Inf -> 0, then stored as float16 on disk.

    The training generator read those float16 arrays, so the float16 rounding is part of
    the training-time input and is reproduced here.
    """
    volume = np.nan_to_num(np.asarray(volume_4d, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    return volume.astype(np.float16)


def normalise_volume(volume: np.ndarray) -> np.ndarray:
    """Notebook ``normalise_volume`` (percentile 1-99 normalisation of ONE 3D volume)."""
    volume = np.nan_to_num(np.asarray(volume, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    lo, hi = np.percentile(volume, (1, 99))
    if not np.isfinite(lo) or not np.isfinite(hi) or hi <= lo:
        return np.zeros_like(volume, dtype=np.float32)
    return np.clip((volume - lo) / (hi - lo), 0.0, 1.0) * 255.0


def is_degenerate_volume(volume: np.ndarray) -> bool:
    """True when ``normalise_volume`` would fall back to an all-zero volume."""
    volume = np.nan_to_num(np.asarray(volume, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    lo, hi = np.percentile(volume, (1, 99))
    return (not np.isfinite(lo)) or (not np.isfinite(hi)) or hi <= lo


def clamp_z_index(z_index: int, nz: int) -> int:
    return min(max(0, int(z_index)), nz - 1)


def load_triplet(volume_4d: np.ndarray, timepoint: int, z_index: int) -> dict[str, np.ndarray]:
    """Notebook ``TriPlanarNiiDataset.load_triplet`` on an in-memory 4D array.

    ``volume_4d`` is indexed ``[:, :, :, t]`` exactly like the notebook's memory-mapped array.
    The returned planes are the *normalised* (0-255) rotated 2D arrays, before resizing.
    """
    volume = normalise_volume(volume_4d[:, :, :, timepoint])
    x_index = volume.shape[0] // 2
    y_index = volume.shape[1] // 2
    z_index = clamp_z_index(z_index, volume.shape[2])
    return {
        "sagittal": np.rot90(volume[x_index, :, :]),
        "coronal": np.rot90(volume[:, y_index, :]),
        "axial": np.rot90(volume[:, :, z_index]),
    }


def plane_to_resnet_input(plane: np.ndarray, img_size: int = 128) -> np.ndarray:
    """Notebook ``plane_to_resnet_input`` (resize -> replicate RGB -> ResNet50 preprocess).

    Uses TensorFlow's ``tf.image.resize`` (default bilinear, no antialias) exactly like the
    notebook so results are bit-identical, and applies ``resnet50.preprocess_input`` once.
    """
    import tensorflow as tf
    from tensorflow import keras

    resized = tf.image.resize(np.asarray(plane)[..., None], (img_size, img_size)).numpy()
    rgb = np.repeat(resized, 3, axis=-1).astype(np.float32)
    return keras.applications.resnet50.preprocess_input(rgb)


def build_sample_indices(
    shape_4d: tuple[int, ...],
    n_samples: int,
    seed: int,
    z_fraction_range: tuple[float, float] = (0.25, 0.75),
) -> list[tuple[int, int]]:
    """Deterministic ``(timepoint, z_index)`` pairs; mirrors ``TriPlanarNiiDataset._build_index``.

    The notebook drew ``timepoints = rng.integers(0, nt, n)`` then
    ``z_indices = rng.integers(z_lo, z_hi, n)`` from a ``default_rng(seed)`` that was shared by
    every subject of the split. For a single uploaded scan we start a fresh ``default_rng(seed)``,
    so the draw equals the notebook's draw for the *first* subject of an evaluation set, and is
    identical on every request for the same scan shape. (Evaluation sets are not shuffled.)
    """
    nx, ny, nz, nt = shape_4d
    z_lo = int(max(0, np.floor(nz * z_fraction_range[0])))
    z_hi = int(min(nz, np.ceil(nz * z_fraction_range[1])))
    z_hi = max(z_lo + 1, z_hi)
    rng = np.random.default_rng(seed)
    timepoints = rng.integers(0, nt, size=n_samples)
    z_indices = rng.integers(z_lo, z_hi, size=n_samples)
    return [(int(t), int(z)) for t, z in zip(timepoints, z_indices)]


def extract_planes(volume_4d: np.ndarray, samples: list[tuple[int, int]]) -> dict[str, list[np.ndarray]]:
    """Extract the three (rotated, normalised, not yet resized) planes for every sample.

    Identical to calling ``load_triplet`` per sample; the normalised volume is reused for samples
    that share a timepoint (a pure speed optimisation - ``normalise_volume`` is deterministic).
    """
    planes: dict[str, list] = {name: [None] * len(samples) for name in PLANE_NAMES}
    order = sorted(range(len(samples)), key=lambda i: samples[i][0])
    cached_t, cached_vol = None, None
    for i in order:
        t, z = samples[i]
        if t != cached_t:
            cached_vol, cached_t = normalise_volume(volume_4d[:, :, :, t]), t
        x_index, y_index = cached_vol.shape[0] // 2, cached_vol.shape[1] // 2
        z_index = clamp_z_index(z, cached_vol.shape[2])
        planes["sagittal"][i] = np.rot90(cached_vol[x_index, :, :])
        planes["coronal"][i] = np.rot90(cached_vol[:, y_index, :])
        planes["axial"][i] = np.rot90(cached_vol[:, :, z_index])
    return planes


def planes_to_inputs(planes: dict[str, list[np.ndarray]], img_size: int = 128) -> dict[str, np.ndarray]:
    """``{plane: (N, S, S, 3)}`` float32 arrays ready for the model (ResNet50-preprocessed once)."""
    n = len(planes[PLANE_NAMES[0]])
    inputs = {name: np.empty((n, img_size, img_size, 3), dtype=np.float32) for name in PLANE_NAMES}
    for name in PLANE_NAMES:
        for i, plane in enumerate(planes[name]):
            inputs[name][i] = plane_to_resnet_input(plane, img_size)
    return inputs


def prepare_model_inputs(volume_4d: np.ndarray, samples: list[tuple[int, int]], img_size: int = 128):
    """Convenience wrapper: ``extract_planes`` + ``planes_to_inputs``."""
    return planes_to_inputs(extract_planes(volume_4d, samples), img_size)
