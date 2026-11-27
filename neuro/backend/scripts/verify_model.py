"""Standalone model verification. Run from backend/:  python scripts/verify_model.py

Uses DUMMY tensors for execution checks only - these outputs are never patient predictions.
Exit code 0 only if every check passes.
"""
import os
import sys

os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "2")
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import numpy as np  # noqa: E402

from app.core.config import settings  # noqa: E402
from app.fmri.gradcam import gradcam_for_plane  # noqa: E402
from app.fmri.model_service import load_model_once, verify_architecture  # noqa: E402
from app.fmri.preprocessing import PLANE_NAMES  # noqa: E402

results = []


def check(name, fn):
    try:
        detail = fn()
        results.append((name, True, detail))
    except Exception as exc:  # noqa: BLE001
        results.append((name, False, f"{type(exc).__name__}: {exc}"))


state = load_model_once()
check("H5 model loads", lambda: (_ for _ in ()).throw(RuntimeError(state.error)) if not state.ready else settings.MODEL_PATH)
if state.ready:
    m = state.model
    info = {}
    check("architecture matches (3 inputs, names, 128x128x3, shared_resnet50, fusion, head_dense, prediction, sigmoid)",
          lambda: info.update(verify_architecture(m)) or info["inputs"])
    check("input graph order (fed by name, not position)", lambda: [t.name.split(":")[0] for t in m.inputs])
    x = {p: np.random.default_rng(i).normal(0, 30, (2, 128, 128, 3)).astype("float32") for i, p in enumerate(PLANE_NAMES)}

    def _pred():
        p = m.predict(x, verbose=0)
        assert p.shape == (2, 1) and np.all((p > 0) & (p < 1)), p
        return p.ravel().tolist()
    check("sigmoid prediction generated, shape (N, 1)", _pred)

    def _gc():
        x1 = {k: v[:1] for k, v in x.items()}
        out = {p: gradcam_for_plane(m, state.conv_model, x1, p) for p in PLANE_NAMES}
        assert all(h.shape == (4, 4) for h in out.values())
        return {p: float(h.max()) for p, h in out.items()}
    check("Grad-CAM runs for all three branches (conv5_block3_out, 4x4)", _gc)

width = max(len(n) for n, _, _ in results)
for name, ok, detail in results:
    print(f"[{'PASS' if ok else 'FAIL'}] {name:<{width}}  {detail}")
sys.exit(0 if all(ok for _, ok, _ in results) else 1)
