"""Stage: quality control. Real, data-derived metrics only."""

from __future__ import annotations

import logging

import numpy as np

from app.core.config import settings
from app.db.schemas import QCResult
from app.fmri.preprocessing import is_degenerate_volume

logger = logging.getLogger("neurovision.quality_review")


def _temporal_snr(data: np.ndarray) -> float | None:
    mean = data.mean(axis=-1)
    thr = np.percentile(mean, 75)
    mask = mean > thr
    if not mask.any():
        return None
    sd = data[mask].std(axis=-1)
    ok = sd > 1e-6
    if not ok.any():
        return None
    return float(np.median(mean[mask][ok] / sd[ok]))


def run_quality_review(
    data: np.ndarray,
    *,
    nonfinite_fraction: float,
    orientation_ok: bool,
    fd: np.ndarray | None = None,
    registration_cc: float | None = None,
    require_motion: bool = False,
) -> QCResult:
    """Compute QC from the (loaded) 4D data and, when available, motion / registration results.

    ``require_motion`` makes "motion could not be assessed" a failure (full preprocessing mode).
    """
    data = np.nan_to_num(np.asarray(data, dtype=np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    nt = data.shape[-1]

    # Degenerate volumes: exactly the ones the notebook's normalise_volume turns into all zeros.
    check_ids = np.unique(np.linspace(0, nt - 1, num=min(nt, 24)).astype(int))
    degenerate = float(np.mean([is_degenerate_volume(data[..., t]) for t in check_ids]))

    tsnr = _temporal_snr(data)

    motion_assessed = fd is not None and len(fd) > 0
    fd_mean = float(np.mean(fd)) if motion_assessed else None
    fd_max = float(np.max(fd)) if motion_assessed else None
    frac_high = float(np.mean(np.asarray(fd) > 0.5)) if motion_assessed else None

    reasons: list[str] = []
    warnings: list[str] = []
    if nonfinite_fraction > settings.MAX_NONFINITE_FRACTION:
        reasons.append(f"{nonfinite_fraction:.1%} non-finite voxels")
    if not orientation_ok:
        reasons.append("degenerate affine/orientation")
    if degenerate > 0.5:
        reasons.append(f"{degenerate:.0%} of sampled volumes have no usable intensity range")
    elif degenerate > 0:
        warnings.append(f"{degenerate:.0%} of sampled volumes have no usable intensity range")
    if motion_assessed:
        if fd_mean > settings.MOTION_FD_THRESHOLD_MM:
            reasons.append(f"mean FD {fd_mean:.3f} mm exceeds {settings.MOTION_FD_THRESHOLD_MM} mm")
    elif require_motion:
        reasons.append("motion could not be assessed")
    else:
        warnings.append("Head motion was not assessed (motion estimation unavailable or disabled).")
    if registration_cc is not None and registration_cc < settings.REGISTRATION_MIN_CC:
        reasons.append(f"registration similarity {registration_cc:.2f} below {settings.REGISTRATION_MIN_CC}")
    if tsnr is not None and tsnr < 5:
        warnings.append(f"Low median temporal SNR ({tsnr:.1f}).")

    result = QCResult(
        passed=not reasons,
        frame_wise_displacement_mean=fd_mean,
        has_nan=nonfinite_fraction > 0,
        orientation_ok=orientation_ok,
        notes="; ".join(reasons) if reasons else None,
        motion_assessed=bool(motion_assessed),
        frame_wise_displacement_max=fd_max,
        fraction_frames_fd_gt_0p5=frac_high,
        nonfinite_fraction=float(nonfinite_fraction),
        temporal_snr_median=tsnr,
        degenerate_volume_fraction=degenerate,
        registration_cc=registration_cc,
        warnings=warnings,
    )
    logger.info("QC: passed=%s motion=%s", result.passed, motion_assessed)
    return result
