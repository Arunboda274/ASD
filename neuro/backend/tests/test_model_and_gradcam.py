import numpy as np
import pytest

from app.fmri import gradcam
from app.fmri.model_service import verify_architecture
from app.fmri.preprocessing import PLANE_NAMES
from tests.notebook_reference import load_notebook_reference


def _dummy_inputs(n=2, seed=0):
    rng = np.random.default_rng(seed)  # dummy tensors: model execution tests ONLY, never patient predictions
    return {p: rng.normal(0, 30, (n, 128, 128, 3)).astype("float32") for p in PLANE_NAMES}


def test_model_architecture(model_state):
    info = verify_architecture(model_state.model)
    assert set(info["inputs"]) == {"sagittal", "coronal", "axial"}
    assert all(v == [None, 128, 128, 3] for v in info["inputs"].values())
    assert info["output_shape"] == [None, 1]
    names = [l.name for l in model_state.model.layers]
    for n in ("shared_resnet50", "fusion", "head_dense", "prediction"):
        assert n in names
    assert model_state.model.get_layer("shared_resnet50").get_layer("conv5_block3_out")


def test_sigmoid_output_and_named_input_order(model_state):
    x = _dummy_inputs()
    p = model_state.model.predict(x, verbose=0)
    assert p.shape == (2, 1) and np.all((p > 0) & (p < 1))
    # Inputs are bound by NAME: swapping two planes must change the output
    swapped = dict(x, sagittal=x["axial"], axial=x["sagittal"])
    assert not np.allclose(p, model_state.model.predict(swapped, verbose=0))


def test_gradcam_matches_notebook_and_differs_per_plane(model_state):
    nb = load_notebook_reference()
    x = {k: v[:1] for k, v in _dummy_inputs(1, 3).items()}
    maps = {}
    for plane in PLANE_NAMES:
        mine = gradcam.gradcam_for_plane(model_state.model, model_state.conv_model, x, plane)
        ref = nb["gradcam_for_plane"](model_state.model, x, plane)
        np.testing.assert_allclose(mine, ref, rtol=1e-5, atol=1e-6)
        assert mine.shape == (4, 4) and mine.min() >= 0 and mine.max() <= 1.0 + 1e-6
        maps[plane] = mine
    assert not np.allclose(maps["sagittal"], maps["coronal"]) or not np.allclose(maps["coronal"], maps["axial"])
