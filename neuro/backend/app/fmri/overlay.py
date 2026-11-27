"""Heatmap overlay visualisation: original plane + jet heatmap + blended overlay."""

import cv2
import numpy as np

OVERLAY_ALPHA = 0.45  # notebook Cell 16: imshow(heatmap, cmap="jet", alpha=0.45, vmin=0, vmax=1)


def gray_to_rgb(gray_u8: np.ndarray) -> np.ndarray:
    return cv2.cvtColor(gray_u8, cv2.COLOR_GRAY2RGB)


def heatmap_to_color(heatmap_0_1: np.ndarray) -> np.ndarray:
    heatmap_u8 = np.uint8(255 * np.clip(heatmap_0_1, 0, 1))
    colored = cv2.applyColorMap(heatmap_u8, cv2.COLORMAP_JET)
    return cv2.cvtColor(colored, cv2.COLOR_BGR2RGB)


def make_overlay(original_rgb: np.ndarray, heatmap_0_1: np.ndarray) -> np.ndarray:
    colored = heatmap_to_color(heatmap_0_1)
    return cv2.addWeighted(colored, OVERLAY_ALPHA, original_rgb, 1 - OVERLAY_ALPHA, 0)


def build_all_overlays(explanations: dict[str, dict]) -> dict[str, dict[str, np.ndarray]]:
    """``{plane: {"original": rgb, "heatmap": rgb, "overlay": rgb}}`` from Grad-CAM output."""
    result = {}
    for plane, e in explanations.items():
        original = gray_to_rgb(e["original"])
        result[plane] = {
            "original": original,
            "heatmap": heatmap_to_color(e["heatmap"]),
            "overlay": make_overlay(original, e["heatmap"]),
        }
    return result
