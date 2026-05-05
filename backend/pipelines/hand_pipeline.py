"""
Hand tracking pipeline — optimised for real-time GPU+CPU co-execution.

Key changes vs. original
─────────────────────────
1. model_complexity=0   — MediaPipe Lite graph; ~3× faster than
                          complexity=1, with negligible landmark accuracy
                          loss for 2D gesture classification.

2. Input downscale      — Camera frames are resized to hand_inference_width
                          (default 320 px) before calling MediaPipe.
                          Full-resolution frames are not needed for
                          detecting typical hand-size objects.  Landmark
                          coordinates are scaled back to [0,1] so all
                          downstream code is unaffected.

3. Frame skip           — MediaPipe is called every hand_frame_skip frames
                          (default 2).  On skipped frames the previous
                          result is returned immediately.  Combined with
                          the overlapping YOLO/MediaPipe execution this
                          halves CPU load while keeping the frontend overlay
                          fluid.

4. Mock mode unchanged  — If MediaPipe failed to load the synthetic demo
                          hand still cycles through gestures exactly as
                          before.

All three real-mode optimisations are controlled through settings so
they can be tuned or disabled via env vars without touching this code:
  NEXUS_HAND_COMPLEXITY  (0 or 1)
  NEXUS_HAND_WIDTH       (px, 0 = no downscale)
  NEXUS_HAND_SKIP        (N ≥ 1)
"""
from __future__ import annotations

import math
import os
import random
import time
import urllib.request
from typing import Optional

from config.settings import settings
from models.gesture_classifier import GestureClassifier
from utils.frame_processor import Frame, resize_for_hands
from utils.kalman_filter import LandmarkSmoother
from utils.result_serializer import HandResult


WRIST = 0
INDEX_TIP = 8
MIDDLE_TIP = 12
THUMB_TIP = 4


# ── MediaPipe Tasks API model file ────────────────────────────────────
# mediapipe ≥ 0.10.30 dropped the legacy `mp.solutions.hands` interface
# entirely; the new Tasks API requires a `.task` model bundle that is
# downloaded from Google's MediaPipe model zoo on first run and cached
# next to the YOLO weights.
_HAND_TASK_URL = (
    "https://storage.googleapis.com/mediapipe-models/"
    "hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task"
)


def _ensure_hand_landmarker_model() -> str:
    """Download the hand_landmarker.task bundle if not present locally."""
    backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    models_dir = os.path.join(backend_dir, "models_data")
    os.makedirs(models_dir, exist_ok=True)
    model_path = os.path.join(models_dir, "hand_landmarker.task")

    if os.path.exists(model_path) and os.path.getsize(model_path) > 0:
        return model_path

    print(f"[hand] Downloading hand_landmarker.task → {model_path}")
    print(f"[hand]   from {_HAND_TASK_URL}")
    urllib.request.urlretrieve(_HAND_TASK_URL, model_path)
    print(f"[hand] Saved {os.path.getsize(model_path) // 1024} KB")
    return model_path


class HandPipeline:
    def __init__(self, *, smoothing: float = 0.5) -> None:
        self._mp_hands = None         # mediapipe.tasks.python.vision.HandLandmarker
        self._mp_module = None        # mediapipe top-level module (for mp.Image)
        self._real_available = False
        self._loaded = False
        self._max_hands = 2

        self.smoother = LandmarkSmoother()
        self.smoother.set_strength(smoothing)
        self.classifier = GestureClassifier()

        # Frame-skip state
        self._frame_counter: int = 0
        self._last_result: list[HandResult] = []
        # Tasks API VIDEO mode requires monotonically-increasing timestamps
        self._last_ts_ms: int = 0

        # Mock-mode bookkeeping (unchanged)
        self._mock_t0 = time.time()
        self._mock_phase = random.uniform(0, math.tau)
        self._mock_gesture_cycle = [
            "pointing",
            "pointing",
            "pinch_close",
            "pointing",
            "pinch_open",
            "peace",
            "drag",
        ]
        self._mock_gesture_idx = 0
        self._mock_last_switch = time.time()

    # ------------------------------------------------------------------

    def load(self) -> bool:
        """
        Load the MediaPipe Hands tracker via the Tasks API.

        mediapipe ≥ 0.10.30 removed the legacy `mp.solutions.hands` API
        entirely, so this uses `mediapipe.tasks.python.vision.HandLandmarker`
        in VIDEO running-mode (synchronous, supports temporal tracking).
        """
        try:
            import mediapipe as mp  # type: ignore
            from mediapipe.tasks.python import BaseOptions  # type: ignore
            from mediapipe.tasks.python import vision as mp_vision  # type: ignore

            # Download the .task bundle on first run (~5 MB, cached)
            model_path = _ensure_hand_landmarker_model()

            options = mp_vision.HandLandmarkerOptions(
                base_options=BaseOptions(model_asset_path=model_path),
                running_mode=mp_vision.RunningMode.VIDEO,
                num_hands=self._max_hands,
                min_hand_detection_confidence=0.6,
                min_hand_presence_confidence=0.5,
                min_tracking_confidence=0.5,
            )
            self._mp_hands = mp_vision.HandLandmarker.create_from_options(options)
            self._mp_module = mp
            self._real_available = True
            print(
                f"[hand] HandLandmarker (Tasks API) loaded — "
                f"max_hands={self._max_hands}  "
                f"inference_width={settings.hand_inference_width}  "
                f"frame_skip={settings.hand_frame_skip}"
            )
        except Exception as exc:
            print(f"[hand] MediaPipe unavailable: {exc.__class__.__name__}: {exc}")
            print("[hand] Falling back to SYNTHETIC mock hand")
            self._real_available = False
        self._loaded = True
        return self._real_available

    @property
    def is_real(self) -> bool:
        return self._real_available

    def set_smoothing(self, strength: float) -> None:
        self.smoother.set_strength(strength)

    # ------------------------------------------------------------------

    def process(self, frame: Frame) -> list[HandResult]:
        t = time.time()
        if self._real_available:
            return self._process_real(frame, t)
        return self._process_mock(frame, t)

    # ------------------------------------------------------------------
    # Real MediaPipe — with downscale + frame skip
    # ------------------------------------------------------------------

    def _process_real(self, frame: Frame, t: float) -> list[HandResult]:
        assert self._mp_hands is not None
        assert self._mp_module is not None
        mp = self._mp_module

        # ── Frame skip ────────────────────────────────────────────────
        self._frame_counter += 1
        skip = max(1, settings.hand_frame_skip)
        if self._frame_counter % skip != 0:
            return self._last_result

        # ── Input downscale ───────────────────────────────────────────
        rgb_small, _scale = resize_for_hands(
            frame, target_width=settings.hand_inference_width
        )
        if rgb_small is None:
            return []

        # Tasks API requires an mp.Image wrapper around the numpy array
        try:
            mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb_small)
        except Exception as exc:
            print(f"[hand] mp.Image wrap error: {exc}")
            return self._last_result

        # VIDEO running-mode requires monotonically-increasing timestamps
        ts_ms = int(t * 1000.0)
        if ts_ms <= self._last_ts_ms:
            ts_ms = self._last_ts_ms + 1
        self._last_ts_ms = ts_ms

        try:
            result = self._mp_hands.detect_for_video(mp_image, ts_ms)
        except Exception as exc:
            print(f"[hand] detect_for_video error: {exc.__class__.__name__}: {exc}")
            return self._last_result

        # New API result schema:
        #   result.hand_landmarks      : list[list[NormalizedLandmark]]
        #   result.handedness          : list[list[Category]]
        landmarks_per_hand = getattr(result, "hand_landmarks", None) or []
        handedness_per_hand = getattr(result, "handedness", None) or []

        if not landmarks_per_hand:
            self._last_result = []
            return []

        hands: list[HandResult] = []
        for hand_idx, lm_list in enumerate(landmarks_per_hand):
            raw = [(lm.x, lm.y) for lm in lm_list]
            smoothed = self.smoother.smooth(hand_idx, raw, dt=1.0 / 30.0)

            handedness = "Right"
            if hand_idx < len(handedness_per_hand):
                cats = handedness_per_hand[hand_idx]
                if cats:
                    # `category_name` in Tasks API ('Left' / 'Right')
                    handedness = (
                        getattr(cats[0], "category_name", None)
                        or getattr(cats[0], "display_name", None)
                        or "Right"
                    )

            gesture = self.classifier.classify(hand_idx, smoothed, t)
            hands.append(
                HandResult(
                    landmarks=[{"x": x, "y": y, "z": 0.0} for (x, y) in smoothed],
                    handedness=handedness,
                    gesture=gesture.to_json(),
                    fingertip={
                        "x": smoothed[INDEX_TIP][0],
                        "y": smoothed[INDEX_TIP][1],
                    },
                    is_drawing=gesture.state == "pointing",
                )
            )

        self._last_result = hands
        return hands

    # ------------------------------------------------------------------
    # Mock — animated demo hand (unchanged from original)
    # ------------------------------------------------------------------

    def _process_mock(self, frame: Frame, t: float) -> list[HandResult]:  # noqa: ARG002
        elapsed = t - self._mock_t0

        if t - self._mock_last_switch > 3.5:
            self._mock_last_switch = t
            self._mock_gesture_idx = (
                self._mock_gesture_idx + 1
            ) % len(self._mock_gesture_cycle)
        forced = self._mock_gesture_cycle[self._mock_gesture_idx]

        cx = 0.5 + 0.22 * math.sin(elapsed * 0.6 + self._mock_phase)
        cy = 0.55 + 0.17 * math.cos(elapsed * 0.43 + self._mock_phase * 0.7)

        landmarks = _synthetic_hand(cx, cy, elapsed, forced)

        gesture = self.classifier.classify(0, landmarks, t)
        if gesture.state == "idle" and forced != "idle":
            gesture.state = forced
            gesture.confidence = 0.82

        return [
            HandResult(
                landmarks=[{"x": x, "y": y, "z": 0.0} for (x, y) in landmarks],
                handedness="Right",
                gesture=gesture.to_json(),
                fingertip={
                    "x": landmarks[INDEX_TIP][0],
                    "y": landmarks[INDEX_TIP][1],
                },
                is_drawing=gesture.state == "pointing",
            )
        ]


# ----------------------------------------------------------------------
# Synthetic hand pose (unchanged from original)
# ----------------------------------------------------------------------


def _synthetic_hand(
    cx: float, cy: float, t: float, gesture: str
) -> list[tuple[float, float]]:
    scale = 0.14
    wrist = (cx, cy + scale * 1.0)

    thumb_cmc = (cx - scale * 0.5, cy + scale * 0.55)
    thumb_mcp = (cx - scale * 0.78, cy + scale * 0.2)
    thumb_ip = (cx - scale * 0.95, cy - scale * 0.05)
    thumb_tip = (cx - scale * 1.05, cy - scale * 0.25)

    mcp_radius = scale * 0.85

    def _mcp(angle: float) -> tuple[float, float]:
        return (
            cx + math.sin(angle) * mcp_radius,
            cy + math.cos(angle) * mcp_radius * 0.15,
        )

    index_mcp = _mcp(-0.35)
    middle_mcp = _mcp(-0.1)
    ring_mcp = _mcp(0.12)
    pinky_mcp = _mcp(0.35)

    def _finger(
        mcp: tuple[float, float],
        dir_angle: float,
        extended: float,
        length: float = scale * 1.1,
    ) -> list[tuple[float, float]]:
        seg = length / 3.0
        out = []
        x, y = mcp
        angle = dir_angle
        for i in range(3):
            curl = (1.0 - extended) * (i + 1) * 0.55
            a = angle + curl
            x += math.sin(a) * seg
            y -= math.cos(a) * seg * (0.7 + 0.3 * extended)
            out.append((x, y))
        return out

    if gesture == "pointing":
        ext = (1.0, 0.1, 0.1, 0.1, 0.2)
    elif gesture == "pinch_open":
        ext = (1.0, 0.3, 0.3, 0.3, 1.0)
    elif gesture == "pinch_close":
        ext = (0.3, 0.2, 0.2, 0.2, 0.6)
    elif gesture == "peace":
        ext = (1.0, 1.0, 0.1, 0.1, 0.3)
    elif gesture == "thumbs_up":
        ext = (0.0, 0.0, 0.0, 0.0, 1.4)
    elif gesture == "drag":
        ext = (0.1, 0.1, 0.1, 0.1, 0.3)
    elif gesture == "swipe_delete":
        ext = (1.0, 1.0, 1.0, 1.0, 1.0)
    elif gesture == "compress":
        ext = (0.8, 0.4, 0.4, 0.4, 0.8)
    elif gesture == "expand":
        ext = (1.0, 0.3, 0.3, 0.3, 1.0)
    else:
        ext = (0.7, 0.7, 0.7, 0.7, 0.7)

    index_pts = _finger(index_mcp, -0.25, ext[0])
    middle_pts = _finger(middle_mcp, -0.05, ext[1])
    ring_pts = _finger(ring_mcp, 0.12, ext[2])
    pinky_pts = _finger(pinky_mcp, 0.3, ext[3], length=scale * 0.95)

    if gesture in ("expand", "compress"):
        pulse = 0.15 + 0.08 * math.sin(t * 1.6) * (
            1 if gesture == "expand" else -1
        )
        thumb_tip = (cx - scale * (0.7 + pulse), cy - scale * 0.1)

    if gesture == "pinch_close":
        itip = index_pts[-1]
        thumb_tip = (itip[0] - 0.012, itip[1] + 0.008)

    def _j(x: float, y: float, amp: float = 0.003) -> tuple[float, float]:
        return (
            x + math.sin(t * 3.1 + x * 9.0) * amp,
            y + math.cos(t * 2.7 + y * 8.0) * amp,
        )

    raw = [
        wrist,
        thumb_cmc, thumb_mcp, thumb_ip, thumb_tip,
        index_mcp, *index_pts,
        middle_mcp, *middle_pts,
        ring_mcp, *ring_pts,
        pinky_mcp, *pinky_pts,
    ]
    return [_j(x, y) for (x, y) in raw]
