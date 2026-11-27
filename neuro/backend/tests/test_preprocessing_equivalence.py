"""Backend preprocessing vs. the ORIGINAL notebook code on the same preprocessed NIfTI."""
import numpy as np
import pandas as pd
import nibabel as nib
import pytest

from app.fmri import preprocessing as pp
from app.fmri.validation import load_volume_data, validate_nifti_file
from tests.conftest import make_scan
from tests.notebook_reference import load_notebook_reference


@pytest.fixture(scope="module")
def nb():
    return load_notebook_reference()


@pytest.fixture()
def volume_and_npy(tmp_path):
    p = make_scan(tmp_path / "s.nii.gz", nt=30)
    # backend route
    img, meta = validate_nifti_file(p)
    backend_vol = pp.to_training_cache_dtype(load_volume_data(img, meta))
    # notebook Cell 8 route (cache_subject_volumes)
    vol = nib.load(p).get_fdata(dtype=np.float32)
    vol = np.nan_to_num(vol, nan=0.0, posinf=0.0, neginf=0.0)
    npy = tmp_path / "SITE_0000001.npy"
    np.save(npy, vol.astype(np.float16))
    return backend_vol, str(npy)


def test_cache_volume_identical(volume_and_npy):
    backend_vol, npy = volume_and_npy
    assert np.array_equal(backend_vol, np.load(npy))


def test_normalise_volume_matches_notebook(nb, volume_and_npy):
    backend_vol, _ = volume_and_npy
    for t in (0, 7, 29):
        assert np.array_equal(pp.normalise_volume(backend_vol[..., t]), nb["normalise_volume"](backend_vol[..., t]))


@pytest.mark.parametrize("bad", [np.zeros((8, 8, 8)), np.full((8, 8, 8), 5.0), np.full((8, 8, 8), np.nan)])
def test_degenerate_volumes_become_zeros(nb, bad):
    assert np.array_equal(pp.normalise_volume(bad), nb["normalise_volume"](bad))
    assert not pp.normalise_volume(bad).any()


def test_dataset_sampling_and_tensors_match_notebook(nb, volume_and_npy):
    backend_vol, npy = volume_and_npy
    df = pd.DataFrame([{"subject_id": "0000001", "site": "SITE", "label": 1, "npy_path": npy}])
    ds = nb["TriPlanarNiiDataset"](df, samples_per_subject=96, shuffle=False, fixed_index=True, seed=42)
    # 1) deterministic sample indices == notebook's draw for the first subject
    mine = pp.build_sample_indices(backend_vol.shape, 96, 42, (0.25, 0.75))
    assert mine == [(t, z) for _, t, z in ds.samples]
    # 2) reproducible across calls
    assert mine == pp.build_sample_indices(backend_vol.shape, 96, 42, (0.25, 0.75))
    # 3) final model input tensors for a notebook batch (8 samples) are identical
    x_nb, _ = ds[0]
    inputs = pp.prepare_model_inputs(backend_vol, mine[:8], 128)
    for plane in pp.PLANE_NAMES:
        assert inputs[plane].shape == (8, 128, 128, 3) and inputs[plane].dtype == np.float32
        assert np.array_equal(inputs[plane], x_nb[plane]), plane


def test_plane_extraction_conventions_match_notebook(nb, volume_and_npy):
    backend_vol, npy = volume_and_npy
    df = pd.DataFrame([{"subject_id": "1", "site": "S", "label": 0, "npy_path": npy}])
    ds = nb["TriPlanarNiiDataset"](df, samples_per_subject=4, shuffle=False, fixed_index=True)
    for t, z in [(0, 0), (5, 17), (12, 10_000)]:  # includes z clamping
        ref = ds.load_triplet(ds.subject_info[0], t, z)
        got = pp.load_triplet(backend_vol, t, z)
        for plane in pp.PLANE_NAMES:
            assert np.array_equal(ref[plane], got[plane])


def test_resnet_preprocess_applied_once(nb):
    plane = np.random.default_rng(1).random((36, 64)).astype(np.float32) * 255
    a = pp.plane_to_resnet_input(plane)
    assert np.array_equal(a, nb["plane_to_resnet_input"](plane))
    # ImageNet-caffe style: BGR mean-subtracted values are centred, not in [0,1]/[0,255]
    assert a.min() < 0 and a.max() < 255
    assert a.shape == (128, 128, 3)


def test_extract_planes_equals_per_sample_load_triplet(volume_and_npy):
    backend_vol, _ = volume_and_npy
    samples = pp.build_sample_indices(backend_vol.shape, 12, 42)
    planes = pp.extract_planes(backend_vol, samples)
    for i, (t, z) in enumerate(samples):
        ref = pp.load_triplet(backend_vol, t, z)
        for p in pp.PLANE_NAMES:
            assert np.array_equal(planes[p][i], ref[p])
