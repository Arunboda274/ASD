"""Loads the trained Tri-Planar ResNet50 (.h5) once and exposes it to the rest of the app."""

from __future__ import annotations

import logging
import os
import threading
from dataclasses import dataclass, field
from typing import Any

from app.core.config import settings

logger = logging.getLogger("neurovision.model_service")

EXPECTED_INPUT_NAMES = ("sagittal", "coronal", "axial")
EXPECTED_BACKBONE = "shared_resnet50"
EXPECTED_FUSION = "fusion"
EXPECTED_HEAD_DENSE = "head_dense"
EXPECTED_OUTPUT = "prediction"
GRADCAM_LAYER = "conv5_block3_out"


class ModelLoadError(RuntimeError):
    pass


@dataclass
class ModelState:
    model: Any = None
    conv_model: Any = None          # backbone input -> conv5_block3_out (for Grad-CAM)
    ready: bool = False
    error: str | None = None
    info: dict = field(default_factory=dict)


_state = ModelState()
_lock = threading.Lock()
_inference_lock = threading.Lock()  # Keras models are not guaranteed thread-safe for concurrent calls


def get_state() -> ModelState:
    return _state


def verify_architecture(model) -> dict:
    """Check the loaded model against the architecture documented from the notebook.

    Raises ``ModelLoadError`` on any mismatch. Returns a description for diagnostics.
    """
    from tensorflow import keras  # noqa: F401  (ensures keras is importable for the layer lookups)

    input_shapes = {t.name.split(":")[0]: tuple(t.shape) for t in model.inputs}
    # Keras 3 orders dict inputs alphabetically (axial, coronal, sagittal); we always feed by NAME.
    if set(input_shapes) != set(EXPECTED_INPUT_NAMES):
        raise ModelLoadError(f"Unexpected model inputs {sorted(input_shapes)}; expected {sorted(EXPECTED_INPUT_NAMES)}")
    img = settings.IMG_SIZE
    for name, shape in input_shapes.items():
        if shape[1:] != (img, img, 3):
            raise ModelLoadError(f"Input '{name}' has shape {shape}; expected (None, {img}, {img}, 3)")
    if len(model.outputs) != 1 or tuple(model.outputs[0].shape)[1:] != (1,):
        raise ModelLoadError(f"Unexpected output shape(s): {[tuple(o.shape) for o in model.outputs]}")

    layer_names = {l.name for l in model.layers}
    for required in (EXPECTED_BACKBONE, EXPECTED_FUSION, EXPECTED_HEAD_DENSE, EXPECTED_OUTPUT):
        if required not in layer_names:
            raise ModelLoadError(f"Layer '{required}' not found in the model")
    backbone = model.get_layer(EXPECTED_BACKBONE)
    try:
        backbone.get_layer(GRADCAM_LAYER)
    except ValueError as exc:
        raise ModelLoadError(f"Grad-CAM layer '{GRADCAM_LAYER}' not found in {EXPECTED_BACKBONE}") from exc

    activation = getattr(model.get_layer(EXPECTED_OUTPUT), "activation", None)
    if getattr(activation, "__name__", "") != "sigmoid":
        raise ModelLoadError("Output layer is not a sigmoid Dense(1)")

    return {
        "inputs": {k: list(v) for k, v in input_shapes.items()},
        "input_order_in_graph": [t.name.split(":")[0] for t in model.inputs],
        "output_shape": list(model.outputs[0].shape),
        "backbone": EXPECTED_BACKBONE,
        "gradcam_layer": GRADCAM_LAYER,
        "n_params": int(model.count_params()),
    }


def load_model_once() -> ModelState:
    """Load + verify the model (idempotent). Never substitutes a fallback model."""
    with _lock:
        if _state.ready:
            return _state
        path = settings.MODEL_PATH
        try:
            if not os.path.isfile(path):
                raise ModelLoadError(f"Model file not found: {path}")
            from tensorflow import keras

            logger.info("Loading Keras model from %s", path)
            model = keras.models.load_model(path, compile=False)
            info = verify_architecture(model)
            backbone = model.get_layer(EXPECTED_BACKBONE)
            conv_model = keras.Model(backbone.input, backbone.get_layer(GRADCAM_LAYER).output)
            info.update({
                "path": path,
                "file_size_mb": round(os.path.getsize(path) / 1e6, 1),
                "model_version": settings.MODEL_VERSION,
            })
            _state.model, _state.conv_model, _state.info = model, conv_model, info
            _state.ready, _state.error = True, None
            logger.info("Model ready: %s", info)
        except Exception as exc:  # noqa: BLE001
            _state.ready, _state.error = False, f"{type(exc).__name__}: {exc}"
            logger.error("Model loading failed: %s", _state.error)
            if settings.MODEL_REQUIRED_AT_STARTUP:
                raise
        return _state


def require_model() -> ModelState:
    """Return the ready model or raise ``ModelLoadError`` (no mock fallback, ever)."""
    if not _state.ready:
        load_model_once()  # lazy retry once, e.g. if the file was added after startup
    if not _state.ready:
        raise ModelLoadError(_state.error or "Model is not loaded")
    return _state


def inference_lock() -> threading.Lock:
    return _inference_lock
