"""Plane-specific Grad-CAM on the real trained model.

``gradcam_for_plane`` is the notebook's Cell 16 function, unchanged in logic. The only difference
is that the truncated backbone (input -> conv5_block3_out) is built once at model load time.
"""

from __future__ import annotations

import logging

import numpy as np

from app.fmri.model_service import inference_lock, require_model
from app.fmri.preprocessing import PLANE_NAMES, load_triplet, plane_to_resnet_input
from app.core.config import settings

logger = logging.getLogger("neurovision.gradcam")


def gradcam_for_plane(model, conv_model, model_inputs: dict, plane_name: str) -> np.ndarray:
    import tensorflow as tf
    from tensorflow import keras

    backbone = model.get_layer("shared_resnet50")
    with tf.GradientTape() as tape:
        conv_output = conv_model(model_inputs[plane_name], training=False)
        current_embedding = tf.reduce_mean(conv_output, axis=(1, 2))
        embeddings = []
        for name in PLANE_NAMES:
            embeddings.append(current_embedding if name == plane_name
                              else backbone(model_inputs[name], training=False))
        fused = model.get_layer("fusion")(embeddings)
        x = model.get_layer("head_dropout_1")(fused, training=False)
        x = model.get_layer("head_dense")(x, training=False)
        x = model.get_layer("head_dropout_2")(x, training=False)
        prediction = model.get_layer("prediction")(x)[:, 0]
    gradients = tape.gradient(prediction, conv_output)
    weights = tf.reduce_mean(gradients, axis=(1, 2), keepdims=True)
    heatmap = tf.nn.relu(tf.reduce_sum(weights * conv_output, axis=-1))[0]
    heatmap /= tf.reduce_max(heatmap) + keras.backend.epsilon()
    return heatmap.numpy()


def _display_scale(shape: tuple[int, int], target_min_side: int = 256) -> int:
    return max(1, int(np.ceil(target_min_side / min(shape))))


def generate_plane_explanations(volume_4d: np.ndarray, timepoint: int, z_index: int) -> dict:
    """Grad-CAM for the three planes of ONE sample (timepoint, z).

    Returns ``{plane: {"original": uint8 gray HxW, "heatmap": float32 HxW in [0,1],
    "native_shape": (h, w), "raw_cam_shape": (4, 4), "asd_probability": p}}`` with original and
    heatmap resized to the same display size (integer upscaling of the native plane).
    """
    import cv2
    import tensorflow as tf

    state = require_model()
    triplet = load_triplet(volume_4d, timepoint, z_index)
    model_inputs = {n: plane_to_resnet_input(triplet[n], settings.IMG_SIZE)[None, ...] for n in PLANE_NAMES}

    out: dict[str, dict] = {}
    with inference_lock():
        probability = float(state.model.predict(model_inputs, verbose=0)[0, 0])
        for name in PLANE_NAMES:
            cam = gradcam_for_plane(state.model, state.conv_model, model_inputs, name)
            plane = np.asarray(triplet[name], dtype=np.float32)
            # Notebook: resize heatmap to the raw plane's shape (bilinear), then overlay.
            cam_native = tf.image.resize(cam[..., None], plane.shape).numpy().squeeze()
            scale = _display_scale(plane.shape)
            disp = (plane.shape[1] * scale, plane.shape[0] * scale)  # cv2 uses (w, h)
            original = cv2.resize(np.clip(plane, 0, 255).astype(np.uint8), disp, interpolation=cv2.INTER_CUBIC)
            heat = cv2.resize(cam_native.astype(np.float32), disp, interpolation=cv2.INTER_LINEAR)
            out[name] = {
                "original": original,
                "heatmap": np.clip(heat, 0.0, 1.0),
                "native_shape": [int(plane.shape[0]), int(plane.shape[1])],
                "raw_cam_shape": [int(cam.shape[0]), int(cam.shape[1])],
                "cam_max_before_norm_nonzero": bool(np.max(cam) > 0),
            }
    for name in out:
        out[name]["sample_asd_probability"] = probability
    return out
