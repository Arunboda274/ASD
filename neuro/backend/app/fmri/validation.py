"""Stage 1: NIfTI validation (extension, integrity, dimensions, spatial metadata, numerics)."""

from __future__ import annotations

import logging
import re
from dataclasses import asdict, dataclass

import nibabel as nib
import numpy as np

from app.core.config import settings

logger = logging.getLogger("neurovision.validation")

ALLOWED_SUFFIXES = (".nii", ".nii.gz")


class InvalidNiftiError(Exception):
    pass


@dataclass
class NiftiMeta:
    shape: tuple
    voxel_size: tuple
    tr: float | None
    is_4d: bool
    orientation: str = ""
    dtype: str = ""
    n_timepoints: int = 0
    nonfinite_fraction: float = 0.0
    warnings: tuple = ()

    def to_dict(self) -> dict:
        d = asdict(self)
        d["shape"] = [int(x) for x in self.shape]
        d["voxel_size"] = [round(float(x), 4) for x in self.voxel_size]
        d["tr"] = None if self.tr is None else round(float(self.tr), 4)
        d["warnings"] = list(self.warnings)
        return d


def has_allowed_extension(filename: str | None) -> bool:
    return bool(filename) and filename.lower().endswith(ALLOWED_SUFFIXES)


def safe_original_name(filename: str | None) -> str:
    """Display-only sanitised name. Never used to build filesystem paths."""
    name = (filename or "scan").replace("\\", "/").split("/")[-1]
    return re.sub(r"[^A-Za-z0-9._-]", "_", name)[:80] or "scan"


def validate_header(file_path: str) -> nib.Nifti1Image:
    """Cheap header-level check (no voxel data read). Raises InvalidNiftiError."""
    try:
        img = nib.load(file_path)
    except Exception as exc:  # noqa: BLE001
        raise InvalidNiftiError(f"Could not read NIfTI file (corrupt or not a NIfTI): {exc}") from exc
    if not isinstance(img, (nib.Nifti1Image, nib.Nifti2Image)):
        raise InvalidNiftiError("File is not a NIfTI-1/2 image")
    return img


def validate_nifti_file(file_path: str) -> tuple[nib.Nifti1Image, NiftiMeta]:
    """Header-level structural validation. Raises ``InvalidNiftiError`` with a clear reason."""
    img = validate_header(file_path)
    shape = tuple(int(s) for s in img.shape)

    if len(shape) != 4:
        raise InvalidNiftiError(
            f"Expected a 4D resting-state fMRI volume (x, y, z, time); got {len(shape)}D with shape {shape}. "
            "The model was trained on 4D scans and samples timepoints from them."
        )
    if min(shape[:3]) < 8:
        raise InvalidNiftiError(f"Spatial dimensions are too small: {shape[:3]}")
    if shape[3] < settings.MIN_TIMEPOINTS:
        raise InvalidNiftiError(
            f"Only {shape[3]} timepoints found; at least {settings.MIN_TIMEPOINTS} are required."
        )

    zooms = img.header.get_zooms()
    voxel_size = tuple(float(z) for z in zooms[:3])
    if not all(np.isfinite(voxel_size)) or any(v <= 0 for v in voxel_size):
        raise InvalidNiftiError(f"Invalid voxel spacing in header: {voxel_size}")
    if max(voxel_size) > 10:
        raise InvalidNiftiError(f"Implausible voxel spacing for fMRI (mm): {voxel_size}")

    affine = np.asarray(img.affine, dtype=np.float64)
    if not np.all(np.isfinite(affine)) or abs(np.linalg.det(affine[:3, :3])) < 1e-12:
        raise InvalidNiftiError("Degenerate or non-finite affine matrix (missing spatial metadata)")

    warnings: list[str] = []
    tr = float(zooms[3]) if len(zooms) > 3 and np.isfinite(zooms[3]) and zooms[3] > 0 else None
    if tr is None:
        warnings.append("TR is missing from the NIfTI header (required only for temporal filtering).")
    elif tr > 10:
        warnings.append(f"TR={tr:.2f}s looks unusual; the header time unit may be milliseconds.")

    meta = NiftiMeta(
        shape=shape, voxel_size=voxel_size, tr=tr, is_4d=True,
        orientation="".join(nib.aff2axcodes(affine)), dtype=str(img.get_data_dtype()),
        n_timepoints=shape[3], warnings=tuple(warnings),
    )
    logger.info("Validated NIfTI header: shape=%s voxel=%s tr=%s", shape, voxel_size, tr)
    return img, meta


def load_volume_data(img: nib.Nifti1Image, meta: NiftiMeta) -> np.ndarray:
    """Read all voxel data (also verifies gzip integrity) and run numerical checks.

    Mirrors the notebook (``get_fdata(dtype=float32)``); NaN/Inf are NOT rejected here
    because the notebook replaces them with 0 - they are measured and bounded instead.
    """
    try:
        data = img.get_fdata(dtype=np.float32)
    except Exception as exc:  # noqa: BLE001
        raise InvalidNiftiError(f"NIfTI data could not be read (truncated or corrupt file): {exc}") from exc
    if data.ndim != 4:
        raise InvalidNiftiError(f"Expected 4D data, got shape {data.shape}")
    nonfinite = float(1.0 - np.isfinite(data).mean())
    meta.nonfinite_fraction = nonfinite
    if nonfinite > settings.MAX_NONFINITE_FRACTION:
        raise InvalidNiftiError(f"{nonfinite:.1%} of voxels are NaN/Inf (limit {settings.MAX_NONFINITE_FRACTION:.0%})")
    finite = data[np.isfinite(data)]
    if finite.size == 0 or float(finite.max()) == float(finite.min()):
        raise InvalidNiftiError("Volume contains no signal (constant or empty image)")
    return data
