"""
Detection pipeline: YOLO → CLIP expansion → DetectionResult.

Two entry points:

  process(jpeg_bytes)       — original API; decodes then detects.
  process_frame(frame)      — new; accepts a pre-decoded Frame so the
                              caller can share one decode between YOLO
                              and MediaPipe (run them concurrently).

Both are safe to call from a ThreadPoolExecutor thread (the YOLO pool
has its own lock; no shared mutable state here beyond the FPS window).
"""
from __future__ import annotations

import time
from collections import deque
from typing import Optional

from config.settings import settings
from models.clip_expander import ClipExpander
from models.yolo_detector import YoloDetector
from utils.frame_processor import Frame, decode_jpeg
from utils.result_serializer import DetectionResult


class DetectionPipeline:
    def __init__(self) -> None:
        self.detector = YoloDetector(
            model_name=settings.yolo_model,
            use_gpu=settings.use_gpu,
            confidence=settings.confidence_threshold,
            iou=settings.nms_threshold,
            max_det=settings.max_detections,
        )
        self.expander = ClipExpander()
        self._frame_count = 0
        self._fps_window: deque[float] = deque(maxlen=30)
        self._last_tick = time.time()

    # ------------------------------------------------------------------

    def load(self) -> dict[str, bool]:
        """Initialize backing models per detection_mode setting."""
        real = False
        clip = False
        if settings.detection_mode in ("auto", "real"):
            real = self.detector.try_load_real()
            if not real and settings.detection_mode == "real":
                print("[pipeline] WARNING: detection_mode=real but YOLO unavailable — using mock")
            # CLIP is now a real implementation — attach to the shared
            # pool that was already loaded at server startup.  This is
            # essentially free per client (no model loading).
            if settings.enable_clip:
                clip = self.expander.try_load()
        else:
            print("[pipeline] detection_mode=mock — skipping model load")
        return {"yolo": real, "clip": clip}

    # ------------------------------------------------------------------

    def update_settings(
        self,
        *,
        confidence: Optional[float] = None,
        nms: Optional[float] = None,
        clip_query: Optional[str] = None,
        clip_query_set: bool = False,
    ) -> None:
        if confidence is not None or nms is not None:
            self.detector.update_threshold(
                confidence if confidence is not None else self.detector.confidence,
                nms,
            )
        # `clip_query_set` distinguishes "no change" (omit field) from
        # "clear query" (send empty string / null).  Only update when the
        # caller explicitly told us to.
        if clip_query_set:
            self.expander.set_query(clip_query)

    # ------------------------------------------------------------------
    # Core processing — two surfaces
    # ------------------------------------------------------------------

    def process(
        self, jpeg_bytes: bytes, *, confidence_override: Optional[float] = None
    ) -> tuple[DetectionResult, Frame, float]:
        """
        Decode JPEG then run detection.  Original API — preserved for
        any callers that still pass raw bytes.
        """
        start = time.perf_counter()
        frame = decode_jpeg(jpeg_bytes)
        result, elapsed_ms = self.process_frame(
            frame, confidence_override=confidence_override, _start=start
        )
        return result, frame, elapsed_ms

    def process_frame(
        self,
        frame: Frame,
        *,
        confidence_override: Optional[float] = None,
        _start: Optional[float] = None,
    ) -> tuple[DetectionResult, float]:
        """
        Run detection on an already-decoded Frame.

        Use this when the frame is shared with the hand pipeline so you
        decode only once.  Thread-safe — the YOLO pool serialises GPU
        access internally.
        """
        start = _start if _start is not None else time.perf_counter()

        objects = self.detector.detect(frame, confidence=confidence_override)
        # Pass the decoded frame so CLIP can crop bbox patches for
        # open-vocabulary scoring.  No-op when no query is active.
        objects = self.expander.expand(objects, frame=frame)

        self._frame_count += 1
        now = time.time()
        self._fps_window.append(now - self._last_tick)
        self._last_tick = now
        avg_dt = sum(self._fps_window) / len(self._fps_window) if self._fps_window else 1.0
        fps = 1.0 / avg_dt if avg_dt > 0 else 0.0

        elapsed_ms = (time.perf_counter() - start) * 1000.0
        return (
            DetectionResult(
                objects=objects,
                fps=fps,
                frame_count=self._frame_count,
            ),
            elapsed_ms,
        )
