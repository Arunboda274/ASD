"""Raw fMRI preprocessing - kept strictly separate from the training-compatible image
preparation in ``preprocessing.py``.

What the training notebook actually did
---------------------------------------
The notebook (Cell 3) sets ``INPUTS_ARE_PREPROCESSED_AND_REGISTERED = False`` and Cells 4-8 read
``rest.nii.gz`` straight out of the ABIDE-I site archives, with no motion correction, skull
stripping, registration, nuisance regression or filtering anywhere in the code. The header text
of the notebook says the pipeline *assumes* such preprocessing, but the data path does not do it,
and nothing in the notebook proves the Drive files were preprocessed. Therefore:

``RAW_PREPROCESSING_MODE=training_native`` (default)
    Reproduces the notebook's actual data path: no spatial/temporal transform is applied.
    Motion is still *estimated* (ANTsPy) for QC only, and the report states exactly this.

``RAW_PREPROCESSING_MODE=full``
    Real motion correction (ANTsPy rigid realignment) -> skull stripping (external command) ->
    registration to a user-supplied template (ANTsPy) -> nuisance regression (motion params,
    derivatives, polynomial drift) -> Butterworth band-pass. Every stage that cannot run raises
    ``PreprocessingError``; nothing is skipped silently. Output of this mode has NOT been shown to
    match the training distribution; the result metadata says so.
"""

from __future__ import annotations

import logging
import os
import shlex
import subprocess
import tempfile
from dataclasses import dataclass, field
from typing import Callable

import nibabel as nib
import numpy as np

from app.core.config import settings

logger = logging.getLogger("neurovision.raw_preprocessing")

ProgressCb = Callable[[str, str, str], None]  # (stage_key, status, detail)


class PreprocessingError(Exception):
    def __init__(self, stage: str, message: str):
        super().__init__(message)
        self.stage = stage
        self.message = message


@dataclass
class RawPreprocessingResult:
    data: np.ndarray                      # 4D float32 passed on to the training-compatible stage
    mode: str
    stages: dict[str, dict] = field(default_factory=dict)
    fd: np.ndarray | None = None
    registration_cc: float | None = None
    equivalent_to_training_data: bool = False
    notes: list[str] = field(default_factory=list)

    def summary(self) -> dict:
        return {
            "mode": self.mode,
            "stages": self.stages,
            "equivalent_to_training_data": self.equivalent_to_training_data,
            "notes": self.notes,
        }


# ------------------------------------------------------------------ tooling

def _ants():
    try:
        import ants  # type: ignore
        return ants
    except Exception:  # noqa: BLE001
        return None


def tool_status() -> dict:
    return {
        "antspy": _ants() is not None,
        "skullstrip_command": bool(settings.SKULLSTRIP_COMMAND),
        "template": bool(settings.MNI_TEMPLATE_PATH) and os.path.isfile(settings.MNI_TEMPLATE_PATH),
        "mode": settings.RAW_PREPROCESSING_MODE,
    }


# ------------------------------------------------------------------ motion

def _rigid_params(transform_file: str) -> np.ndarray:
    """6 rigid parameters (3 rotations in rad as rotation vector, 3 translations in mm)."""
    from scipy.spatial.transform import Rotation

    ants = _ants()
    tx = ants.read_transform(transform_file)
    p = np.asarray(tx.parameters, dtype=np.float64)
    if p.size < 12:
        raise PreprocessingError("motion", f"Unexpected motion transform with {p.size} parameters")
    matrix = p[:9].reshape(3, 3)
    trans = p[9:12]
    rot = Rotation.from_matrix(matrix).as_rotvec()
    return np.concatenate([rot, trans])


def estimate_motion(data: np.ndarray, voxel_size, tr: float | None):
    """Rigid-body realignment of every volume to a reference (ANTsPy ``motion_correction``).

    Returns ``(corrected_4d, fd_mm, params[nt, 6])``. FD is the value reported by ANTsPy
    (Power-style sum of absolute frame-to-frame parameter changes).
    """
    ants = _ants()
    if ants is None:
        raise PreprocessingError("motion", "ANTsPy is not installed (pip install -r requirements-neuroimaging.txt)")
    spacing = tuple(float(v) for v in voxel_size) + (float(tr) if tr else 1.0,)
    img = ants.from_numpy(np.ascontiguousarray(data, dtype=np.float32), spacing=spacing)
    try:
        res = ants.motion_correction(img, verbose=False)
    except Exception as exc:  # noqa: BLE001
        raise PreprocessingError("motion", f"Motion correction failed: {exc}") from exc
    fd = np.asarray(res["FD"], dtype=np.float64)
    params = []
    for entry in res["motion_parameters"]:
        params.append(_rigid_params(entry[0]))
    params = np.vstack(params)
    corrected = res["motion_corrected"].numpy().astype(np.float32)
    return corrected, fd, params


# ------------------------------------------------------------------ spatial

def _skull_strip_mask(mean_img: np.ndarray, affine: np.ndarray) -> np.ndarray:
    cmd = settings.SKULLSTRIP_COMMAND.strip()
    if not cmd:
        raise PreprocessingError(
            "spatial",
            "Skull stripping requires SKULLSTRIP_COMMAND (e.g. 'bet {in} {out} -f 0.3' for FSL or "
            "'3dSkullStrip -input {in} -prefix {out}' for AFNI). No tool is configured.",
        )
    with tempfile.TemporaryDirectory() as tmp:
        fin, fout = os.path.join(tmp, "mean.nii.gz"), os.path.join(tmp, "brain.nii.gz")
        nib.save(nib.Nifti1Image(mean_img.astype(np.float32), affine), fin)
        argv = [a.replace("{in}", fin).replace("{out}", fout) for a in shlex.split(cmd)]
        try:
            subprocess.run(argv, check=True, capture_output=True, timeout=600)
        except FileNotFoundError as exc:
            raise PreprocessingError("spatial", f"Skull-stripping tool not found: {argv[0]}") from exc
        except subprocess.CalledProcessError as exc:
            raise PreprocessingError("spatial", f"Skull stripping failed: {exc.stderr.decode(errors='ignore')[:300]}") from exc
        except subprocess.TimeoutExpired as exc:
            raise PreprocessingError("spatial", "Skull stripping timed out") from exc
        if not os.path.isfile(fout):
            cands = [f for f in os.listdir(tmp) if f.startswith("brain")]
            if not cands:
                raise PreprocessingError("spatial", "Skull-stripping tool produced no output")
            fout = os.path.join(tmp, cands[0])
        brain = np.asarray(nib.load(fout).dataobj, dtype=np.float32)
    mask = brain > 0
    if mask.sum() < 0.02 * mask.size:
        raise PreprocessingError("spatial", "Skull-stripping mask is implausibly small")
    return mask


def _pearson(a: np.ndarray, b: np.ndarray) -> float:
    a, b = a.ravel().astype(np.float64), b.ravel().astype(np.float64)
    a -= a.mean(); b -= b.mean()
    d = np.sqrt((a * a).sum() * (b * b).sum())
    return float((a * b).sum() / d) if d > 0 else 0.0


def register_to_template(data: np.ndarray, affine: np.ndarray, voxel_size, tr, mask: np.ndarray):
    """Affine-register the (brain-extracted) mean image to the template and resample every volume."""
    ants = _ants()
    template_path = settings.MNI_TEMPLATE_PATH
    if not template_path or not os.path.isfile(template_path):
        raise PreprocessingError(
            "spatial",
            "No registration template configured. Set MNI_TEMPLATE_PATH to a brain-extracted template "
            "NIfTI (e.g. an MNI152 EPI/T1 brain). The exact template used for the training data is not "
            "documented in the notebook.",
        )
    if ants is None:
        raise PreprocessingError("spatial", "ANTsPy is not installed (pip install -r requirements-neuroimaging.txt)")
    fixed = ants.image_read(template_path)
    mean = (data.mean(axis=-1) * mask).astype(np.float32)
    moving = ants.from_numpy(mean, spacing=tuple(float(v) for v in voxel_size),
                             origin=tuple(float(v) for v in affine[:3, 3]))
    try:
        reg = ants.registration(fixed=fixed, moving=moving, type_of_transform="Affine", verbose=False)
    except Exception as exc:  # noqa: BLE001
        raise PreprocessingError("spatial", f"Registration failed: {exc}") from exc
    warped_mean = reg["warpedmovout"].numpy()
    tmpl = fixed.numpy()
    cc = _pearson(warped_mean[tmpl > 0], tmpl[tmpl > 0])
    out = np.empty(tmpl.shape + (data.shape[-1],), dtype=np.float32)
    for t in range(data.shape[-1]):
        vol = ants.from_numpy((data[..., t] * mask).astype(np.float32),
                              spacing=moving.spacing, origin=moving.origin)
        out[..., t] = ants.apply_transforms(fixed=fixed, moving=vol,
                                            transformlist=reg["fwdtransforms"]).numpy()
    return out, cc, tmpl.shape


# ------------------------------------------------------------------ temporal

def nuisance_regress_and_filter(data: np.ndarray, motion_params: np.ndarray, tr: float | None):
    """Regress motion (6) + temporal derivatives (6) + linear/quadratic drift, then band-pass.

    The per-voxel temporal mean is restored afterwards (the network consumes intensity images).
    """
    from scipy.signal import butter, sosfiltfilt

    if tr is None or tr <= 0:
        raise PreprocessingError("temporal", "TR is missing from the header; temporal filtering needs it.")
    nt = data.shape[-1]
    nyq = 0.5 / tr
    lo, hi = settings.BANDPASS_LOW_HZ, settings.BANDPASS_HIGH_HZ
    if hi >= nyq:
        raise PreprocessingError(
            "temporal", f"Band-pass upper edge {hi} Hz is not below the Nyquist frequency {nyq:.3f} Hz (TR={tr}s).")
    if nt < 30:
        raise PreprocessingError("temporal", f"{nt} timepoints are too few for band-pass filtering.")

    deriv = np.vstack([np.zeros((1, 6)), np.diff(motion_params, axis=0)])
    t = np.linspace(-1, 1, nt)
    X = np.column_stack([np.ones(nt), t, t ** 2, motion_params, deriv])
    X[:, 1:] -= X[:, 1:].mean(axis=0)
    flat = data.reshape(-1, nt)
    active = flat.std(axis=1) > 1e-6
    Y = flat[active].T.astype(np.float64)
    voxel_mean = Y.mean(axis=0)
    beta, *_ = np.linalg.lstsq(X, Y, rcond=None)
    resid = Y - X @ beta
    sos = butter(2, [lo / nyq, hi / nyq], btype="band", output="sos")
    filt = sosfiltfilt(sos, resid, axis=0)
    filt -= filt.mean(axis=0)  # remove filter edge-transient offset so the restored mean is exact
    out = np.zeros_like(flat)
    # Add the voxel-wise temporal mean back so anatomical (intensity) contrast is retained.
    out[active] = (filt + voxel_mean).T.astype(np.float32)
    return out.reshape(data.shape)


# ------------------------------------------------------------------ driver

def run_raw_preprocessing(
    data: np.ndarray, affine: np.ndarray, voxel_size, tr, progress: ProgressCb | None = None,
) -> RawPreprocessingResult:
    mode = settings.RAW_PREPROCESSING_MODE
    cb = progress or (lambda *a: None)
    res = RawPreprocessingResult(data=data, mode=mode)

    def done(key, status, detail, **metrics):
        res.stages[key] = {"status": status, "detail": detail, **metrics}
        cb(key, status, detail)

    if mode not in ("training_native", "full"):
        raise PreprocessingError("config", f"Unknown RAW_PREPROCESSING_MODE '{mode}'")

    if mode == "training_native":
        res.notes.append(
            "Training notebook data path used rest.nii.gz without motion correction, registration, "
            "nuisance regression or filtering (INPUTS_ARE_PREPROCESSED_AND_REGISTERED=False). "
            "The scan is therefore used in native space, as the model was trained.")
        # Motion: estimate for QC only, never applied.
        cb("motion", "running", "Estimating head motion (QC only)")
        if settings.MOTION_QC_IN_NATIVE_MODE and _ants() is not None:
            try:
                _, fd, _ = estimate_motion(data, voxel_size, tr)
                res.fd = fd
                done("motion", "completed",
                     "Motion estimated by rigid realignment for quality control only; realigned volumes are "
                     "NOT used (training data was not realigned).", mean_fd_mm=float(np.mean(fd)))
            except PreprocessingError as exc:
                raise
        else:
            why = "disabled by configuration" if not settings.MOTION_QC_IN_NATIVE_MODE else "ANTsPy not installed"
            done("motion", "skipped", f"Motion not assessed ({why}).")
        done("spatial", "skipped", "Not applied: training pipeline used native-space volumes "
                                   "(no skull stripping / registration).")
        done("temporal", "skipped", "Not applied: training pipeline used unfiltered time series "
                                    "(no nuisance regression / band-pass).")
        res.equivalent_to_training_data = True  # matches the notebook's actual data path
        return res

    # ------------------------------- full mode
    res.notes.append("FULL raw preprocessing was applied. This pipeline is NOT verified to reproduce the "
                     "(undocumented) preprocessing of the training data; treat predictions with extra caution.")
    cb("motion", "running", "Motion correction (ANTsPy rigid realignment)")
    corrected, fd, params = estimate_motion(data, voxel_size, tr)
    res.fd = fd
    done("motion", "completed", "Rigid-body realignment applied.", mean_fd_mm=float(np.mean(fd)))

    cb("spatial", "running", "Skull stripping and registration")
    mean_img = corrected.mean(axis=-1)
    mask = _skull_strip_mask(mean_img, affine)
    registered, cc, shape = register_to_template(corrected, affine, voxel_size, tr, mask)
    res.registration_cc = cc
    done("spatial", "completed",
         f"Skull-stripped and affine-registered to template (output grid {shape}); similarity r={cc:.2f}.",
         registration_cc=cc)

    cb("temporal", "running", "Nuisance regression and band-pass filtering")
    cleaned = nuisance_regress_and_filter(registered, params, tr)
    done("temporal", "completed",
         "Regressed motion (6) + derivatives + linear/quadratic drift; band-pass "
         f"{settings.BANDPASS_LOW_HZ}-{settings.BANDPASS_HIGH_HZ} Hz. WM/CSF (aCompCor) regression NOT performed.")
    res.data = cleaned
    res.equivalent_to_training_data = False
    return res
