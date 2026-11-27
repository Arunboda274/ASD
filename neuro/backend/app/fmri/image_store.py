"""Local-disk persistence for generated images and (temporary) uploads.

Callers only depend on ``save_image`` returning a *relative* reference string
(``<subdir>/<name>.png``) that ``resolve_image_path`` can turn back into a safe absolute path.
"""

import os
import uuid

import cv2
import numpy as np

from app.core.config import settings


def _ensure_dir(path: str) -> None:
    os.makedirs(path, exist_ok=True)


def save_image(image_rgb: np.ndarray, subdir: str, prefix: str) -> str:
    _ensure_dir(os.path.join(settings.IMAGE_DIR, subdir))
    safe_prefix = "".join(c for c in prefix if c.isalnum() or c in "-_")[:60] or "img"
    filename = f"{safe_prefix}_{uuid.uuid4().hex[:8]}.png"
    path = os.path.join(settings.IMAGE_DIR, subdir, filename)
    bgr = cv2.cvtColor(image_rgb, cv2.COLOR_RGB2BGR)
    if not cv2.imwrite(path, bgr):
        raise OSError(f"Could not write image {path}")
    return f"{subdir}/{filename}"


def resolve_image_path(ref: str) -> str | None:
    """Map a stored reference to an absolute file path, refusing anything outside IMAGE_DIR."""
    if not ref:
        return None
    base = os.path.realpath(settings.IMAGE_DIR)
    ref = ref.replace("\\", "/")
    if ref.startswith("storage/images/"):  # legacy refs stored by earlier versions
        ref = ref[len("storage/images/"):]
    candidate = os.path.realpath(os.path.join(base, ref))
    if os.path.commonpath([base, candidate]) != base or not os.path.isfile(candidate):
        return None
    return candidate


def new_upload_path(suffix: str) -> str:
    """Server-generated path (client filename is never used on disk)."""
    _ensure_dir(settings.UPLOAD_DIR)
    return os.path.join(settings.UPLOAD_DIR, f"{uuid.uuid4().hex}{suffix}")


def delete_file(path: str | None) -> None:
    if path:
        try:
            os.remove(path)
        except OSError:
            pass
