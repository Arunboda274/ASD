import os
import sys
import tempfile

import pytest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")

_tmp = tempfile.mkdtemp(prefix="neuro_test_")
os.environ["IMAGE_DIR"] = os.path.join(_tmp, "images")
os.environ["UPLOAD_DIR"] = os.path.join(_tmp, "uploads")
os.environ["REPORT_DIR"] = os.path.join(_tmp, "reports")
os.environ["MODEL_PATH"] = os.path.join(ROOT, "app", "models_ml", "triplanar_resnet50_asd.h5")


def make_scan(path, shape=(64, 64, 36), nt=40, tr=2.0, seed=0, voxel=3.0, motion_sd=0.0):
    """Synthetic 4D brain-like NIfTI for tests (never used for patient predictions)."""
    import nibabel as nib
    import numpy as np
    from scipy.ndimage import gaussian_filter, shift

    rng = np.random.default_rng(seed)
    base = gaussian_filter(rng.random(shape), 2.5) * 80 + 60
    yy, xx, zz = np.ogrid[:shape[0], :shape[1], :shape[2]]
    c = [s / 2 for s in shape]
    mask = (((yy - c[0]) / (shape[0] * .4)) ** 2 + ((xx - c[1]) / (shape[1] * .4)) ** 2
            + ((zz - c[2]) / (shape[2] * .4)) ** 2) < 1
    vol = base * mask + 5
    frames = []
    for t in range(nt):
        v = shift(vol, rng.normal(0, motion_sd, 3), order=1) if motion_sd and t else vol
        frames.append(v * (1 + 0.01 * np.sin(t / 5)) + rng.normal(0, 2, shape))
    img = nib.Nifti1Image(np.stack(frames, -1).astype(np.float32), np.diag([voxel, voxel, voxel, 1]))
    img.header.set_zooms((voxel, voxel, voxel, tr))
    nib.save(img, str(path))
    return str(path)


@pytest.fixture(scope="session")
def model_state():
    from app.fmri.model_service import load_model_once
    state = load_model_once()
    assert state.ready, state.error
    return state


@pytest.fixture()
def scan_path(tmp_path):
    return make_scan(tmp_path / "scan.nii.gz")
