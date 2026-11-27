"""Raw preprocessing stages: real motion estimation, nuisance regression/filtering, explicit failures."""
import numpy as np
import pytest

from app.core.config import settings
from app.fmri import raw_preprocessing as rp
from app.fmri.validation import InvalidNiftiError, load_volume_data, validate_nifti_file
from tests.conftest import make_scan

ants = pytest.importorskip("ants", reason="ANTsPy not installed (requirements-neuroimaging.txt)")


def test_motion_estimation_detects_real_motion(tmp_path):
    still = make_scan(tmp_path / "a.nii.gz", shape=(40, 40, 24), nt=12, motion_sd=0.0)
    moving = make_scan(tmp_path / "b.nii.gz", shape=(40, 40, 24), nt=12, motion_sd=0.6)
    import nibabel as nib
    res = {}
    for name, p in (("still", still), ("moving", moving)):
        img = nib.load(p)
        _, fd, params = rp.estimate_motion(img.get_fdata(dtype=np.float32), img.header.get_zooms()[:3], 2.0)
        res[name] = (fd, params)
        assert fd.shape == (12,) and params.shape == (12, 6)
    assert res["moving"][0].mean() > 5 * max(res["still"][0].mean(), 0.05)   # clearly separates the scans
    assert 2.0 < res["moving"][0].mean() < 12.0                            # plausible mm magnitude (3 mm voxels, sd 0.6 vox)


def test_native_mode_does_not_modify_data_and_reports_skips(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "RAW_PREPROCESSING_MODE", "training_native")
    p = make_scan(tmp_path / "s.nii.gz", shape=(32, 32, 20), nt=12)
    img, meta = validate_nifti_file(p)
    data = load_volume_data(img, meta)
    r = rp.run_raw_preprocessing(data, img.affine, meta.voxel_size, meta.tr)
    assert np.array_equal(r.data, data)
    assert r.stages["motion"]["status"] == "completed" and r.fd is not None
    assert r.stages["spatial"]["status"] == "skipped" and r.stages["temporal"]["status"] == "skipped"
    assert r.equivalent_to_training_data is True


def test_full_mode_fails_explicitly_without_tooling(tmp_path, monkeypatch):
    monkeypatch.setattr(settings, "RAW_PREPROCESSING_MODE", "full")
    monkeypatch.setattr(settings, "SKULLSTRIP_COMMAND", "")
    monkeypatch.setattr(settings, "MNI_TEMPLATE_PATH", "")
    p = make_scan(tmp_path / "s.nii.gz", shape=(32, 32, 20), nt=12)
    img, meta = validate_nifti_file(p)
    data = load_volume_data(img, meta)
    with pytest.raises(rp.PreprocessingError) as e:
        rp.run_raw_preprocessing(data, img.affine, meta.voxel_size, meta.tr)
    assert e.value.stage == "spatial" and "SKULLSTRIP_COMMAND" in e.value.message


def test_nuisance_regression_and_bandpass_remove_drift_and_out_of_band_noise():
    nt, tr = 200, 2.0
    t = np.arange(nt) * tr
    signal = np.sin(2 * np.pi * 0.05 * t)               # in band (0.01-0.1 Hz)
    drift = 0.02 * t                                     # slow drift
    fast = 0.8 * np.sin(2 * np.pi * 0.24 * t)           # above band, below Nyquist (0.25)
    data = np.zeros((4, 4, 4, nt), dtype=np.float32)
    data[1:3, 1:3, 1:3] = (100 + 5 * signal + drift + fast)
    out = rp.nuisance_regress_and_filter(data, np.zeros((nt, 6)), tr)
    ts = out[1, 1, 1]
    assert abs(ts.mean() - data[1, 1, 1].mean()) < 1e-2            # mean restored
    spec = np.abs(np.fft.rfft(ts - ts.mean())); f = np.fft.rfftfreq(nt, tr)
    assert spec[(f > 0.2)].max() < 0.1 * spec[np.argmin(abs(f - 0.05))]   # fast component suppressed
    assert spec[(f < 0.004) & (f > 0)].max() < 0.2 * spec[np.argmin(abs(f - 0.05))]
    assert np.all(out[0] == 0)                                       # empty voxels untouched


def test_temporal_stage_requires_tr_and_valid_band():
    d = np.random.default_rng(0).random((4, 4, 4, 60)).astype(np.float32)
    with pytest.raises(rp.PreprocessingError):
        rp.nuisance_regress_and_filter(d, np.zeros((60, 6)), None)
    with pytest.raises(rp.PreprocessingError):   # TR=5s -> Nyquist 0.1 Hz == band edge
        rp.nuisance_regress_and_filter(d, np.zeros((60, 6)), 5.0)


def test_validation_rejects_bad_inputs(tmp_path):
    import nibabel as nib
    three_d = tmp_path / "3d.nii.gz"
    nib.save(nib.Nifti1Image(np.random.rand(16, 16, 16).astype("float32"), np.eye(4)), str(three_d))
    with pytest.raises(InvalidNiftiError, match="4D"):
        validate_nifti_file(str(three_d))
    short = tmp_path / "short.nii.gz"
    nib.save(nib.Nifti1Image(np.random.rand(16, 16, 16, 3).astype("float32"), np.eye(4)), str(short))
    with pytest.raises(InvalidNiftiError, match="timepoints"):
        validate_nifti_file(str(short))
    garbage = tmp_path / "bad.nii.gz"; garbage.write_bytes(b"not a nifti at all")
    with pytest.raises(InvalidNiftiError):
        validate_nifti_file(str(garbage))
    const = tmp_path / "const.nii.gz"
    nib.save(nib.Nifti1Image(np.ones((16, 16, 16, 12), "float32"), np.eye(4)), str(const))
    img, meta = validate_nifti_file(str(const))
    with pytest.raises(InvalidNiftiError, match="no signal"):
        load_volume_data(img, meta)
    nanv = np.random.rand(16, 16, 16, 12).astype("float32"); nanv[:, :, :, :6] = np.nan
    p = tmp_path / "nan.nii.gz"; nib.save(nib.Nifti1Image(nanv, np.eye(4)), str(p))
    img, meta = validate_nifti_file(str(p))
    with pytest.raises(InvalidNiftiError, match="NaN/Inf"):
        load_volume_data(img, meta)


def test_full_mode_plumbing_end_to_end(tmp_path, monkeypatch):
    """Runs motion -> skull strip -> registration -> regression -> band-pass with a SYNTHETIC template and a
    threshold 'skull stripper'. This verifies the plumbing and QC wiring, NOT neuroimaging quality."""
    import sys
    import nibabel as nib

    p = make_scan(tmp_path / "s.nii.gz", shape=(32, 32, 20), nt=40, motion_sd=0.3)
    img, meta = validate_nifti_file(p)
    data = load_volume_data(img, meta)

    strip = tmp_path / "strip.py"
    strip.write_text(
        "import sys, nibabel as nib, numpy as np\n"
        "i = nib.load(sys.argv[1]); d = np.asarray(i.dataobj)\n"
        "nib.save(nib.Nifti1Image((d * (d > 30)).astype('float32'), i.affine), sys.argv[2])\n")
    mean = data.mean(axis=-1)
    tmpl = tmp_path / "template.nii.gz"
    nib.save(nib.Nifti1Image((mean * (mean > 30)).astype("float32"), np.diag([3.0, 3.0, 3.0, 1.0])), str(tmpl))

    monkeypatch.setattr(settings, "RAW_PREPROCESSING_MODE", "full")
    monkeypatch.setattr(settings, "SKULLSTRIP_COMMAND", f"{sys.executable} {strip} {{in}} {{out}}")
    monkeypatch.setattr(settings, "MNI_TEMPLATE_PATH", str(tmpl))
    r = rp.run_raw_preprocessing(data, img.affine, meta.voxel_size, meta.tr)
    assert [r.stages[k]["status"] for k in ("motion", "spatial", "temporal")] == ["completed"] * 3
    assert r.data.shape[:3] == mean.shape and r.data.shape[3] == 40
    assert r.registration_cc is not None and r.registration_cc > 0.5      # varies ~0.8-0.98 run to run (ANTs multithreading is non-deterministic)
    assert r.equivalent_to_training_data is False                       # never claimed for full mode
    assert "NOT verified" in " ".join(r.notes)
    assert np.isfinite(r.data).all()

    from app.fmri.quality_review import run_quality_review
    qc = run_quality_review(r.data, nonfinite_fraction=0.0, orientation_ok=True, fd=r.fd,
                            registration_cc=r.registration_cc, require_motion=True)
    assert qc.motion_assessed and qc.registration_cc == r.registration_cc


def test_registration_qc_failure_is_reported():
    from app.fmri.quality_review import run_quality_review
    d = np.random.default_rng(0).random((16, 16, 16, 12)).astype("float32") + 1
    qc = run_quality_review(d, nonfinite_fraction=0.0, orientation_ok=True, fd=np.full(12, 0.1),
                            registration_cc=0.05, require_motion=True)
    assert not qc.passed and "registration" in qc.notes
    qc2 = run_quality_review(d, nonfinite_fraction=0.0, orientation_ok=True, fd=np.full(12, 2.0))
    assert not qc2.passed and "FD" in qc2.notes
    qc3 = run_quality_review(d, nonfinite_fraction=0.0, orientation_ok=True, fd=None, require_motion=True)
    assert not qc3.passed and "motion" in qc3.notes
