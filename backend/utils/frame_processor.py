"""
Frame processing utilities.

Decodes binary JPEG frames from the WebSocket stream into a format
consumable by the detection and hand pipelines.  Works with or without
OpenCV / numpy — falls back to size-only stubs for mock mode.

Added in GPU-optimisation pass
──────────────────────────────
resize_for_hands(frame, target_width)
    Returns a downscaled RGB ndarray suitable for MediaPipe inference,
    plus the (scale_x, scale_y) tuple applied.  MediaPipe normalises
    landmarks to [0,1] relative to the input image so no coordinate
    correction is needed — the scale tuple is informational only.
"""
from __future__ import annotations

import io
from dataclasses import dataclass
from typing import Any, Optional, Tuple

try:
    import numpy as np  # type: ignore
    HAS_NUMPY = True
except ImportError:
    np = None  # type: ignore
    HAS_NUMPY = False

try:
    import cv2  # type: ignore
    HAS_CV2 = True
except ImportError:
    cv2 = None  # type: ignore
    HAS_CV2 = False

try:
    from PIL import Image  # type: ignore
    HAS_PIL = True
except ImportError:
    Image = None  # type: ignore
    HAS_PIL = False


@dataclass
class Frame:
    """Container for a single camera frame."""

    width: int
    height: int
    bgr: Optional[Any] = None   # np.ndarray (H, W, 3) BGR
    rgb: Optional[Any] = None   # np.ndarray (H, W, 3) RGB

    @property
    def is_real(self) -> bool:
        return self.bgr is not None


def decode_jpeg(data: bytes) -> Frame:
    """
    Decode a JPEG byte blob into a Frame.

    Prefers OpenCV (fastest), falls back to PIL, then stubs size only
    (mock mode still needs width/height for coordinate normalisation).
    """
    if HAS_CV2 and HAS_NUMPY:
        arr = np.frombuffer(data, dtype=np.uint8)
        bgr = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if bgr is None:
            raise ValueError("Failed to decode JPEG")
        h, w = bgr.shape[:2]
        rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
        return Frame(width=w, height=h, bgr=bgr, rgb=rgb)

    if HAS_PIL:
        img = Image.open(io.BytesIO(data)).convert("RGB")
        w, h = img.size
        if HAS_NUMPY:
            rgb = np.array(img)
            bgr = rgb[..., ::-1].copy()
            return Frame(width=w, height=h, bgr=bgr, rgb=rgb)
        return Frame(width=w, height=h)

    width, height = _read_jpeg_dimensions(data)
    return Frame(width=width, height=height)


def _read_jpeg_dimensions(data: bytes) -> tuple[int, int]:
    """Minimal JPEG SOF marker parser — no deps required."""
    i = 2
    while i < len(data) - 8:
        if data[i] != 0xFF:
            i += 1
            continue
        marker = data[i + 1]
        if 0xC0 <= marker <= 0xCF and marker not in (0xC4, 0xC8, 0xCC):
            height = (data[i + 5] << 8) | data[i + 6]
            width = (data[i + 7] << 8) | data[i + 8]
            return width, height
        length = (data[i + 2] << 8) | data[i + 3]
        i += 2 + length
    return 640, 480


def resize_for_inference(frame: Frame, target: int = 640) -> Any:
    """Resize frame to square target for YOLO inference. Returns ndarray."""
    if not frame.is_real or not HAS_CV2:
        return frame.bgr
    h, w = frame.bgr.shape[:2]
    scale = target / max(h, w)
    new_w, new_h = int(w * scale), int(h * scale)
    return cv2.resize(frame.bgr, (new_w, new_h), interpolation=cv2.INTER_LINEAR)


def resize_for_hands(
    frame: Frame,
    target_width: int = 320,
) -> Tuple[Optional[Any], Tuple[float, float]]:
    """
    Return a downscaled RGB image for MediaPipe hand tracking.

    Parameters
    ----------
    frame:        decoded camera Frame
    target_width: desired width in pixels (0 or ≥ frame.width → no resize)

    Returns
    -------
    (rgb_image, (scale_x, scale_y))
        rgb_image  — np.ndarray or None if frame is not real
        scale_x/y  — factors applied; always (1.0, 1.0) if no resize

    MediaPipe normalises its landmark output to [0, 1] relative to
    whichever image it receives, so landmark coordinates are already
    correct regardless of the resolution we feed in.  The scale tuple
    is returned for callers that need to project landmarks back onto
    the original frame (e.g. for drawing or crop regions).
    """
    if not frame.is_real or frame.rgb is None:
        # No real frame — return None so the caller can bail out cleanly
        return None, (1.0, 1.0)

    rgb = frame.rgb
    h, w = rgb.shape[:2]

    if not HAS_CV2 or target_width <= 0 or target_width >= w:
        # No downscale — return original RGB directly
        return rgb, (1.0, 1.0)

    scale = target_width / w
    new_w = target_width
    new_h = max(1, int(h * scale))

    # INTER_LINEAR is a good balance of speed and quality for downscaling
    rgb_small = cv2.resize(rgb, (new_w, new_h), interpolation=cv2.INTER_LINEAR)
    return rgb_small, (scale, scale)
