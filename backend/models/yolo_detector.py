"""
YOLO wrapper — delegates GPU inference to the shared YoloModelPool.

Real mode: all clients share ONE model already loaded in GPU memory.
  - No per-client VRAM allocation.
  - FP16 and CUDA warmup handled once at startup by model_registry.
  - Thread-safe via the pool's internal lock.

Mock mode: unchanged from original — smooth synthetic tracks so the
frontend pipeline (overlays, tracking IDs, stats) runs end-to-end
without any ML deps.
"""
from __future__ import annotations

import math
import random
import time
from dataclasses import dataclass
from typing import Optional

from utils.frame_processor import Frame
from utils.result_serializer import DetectedObject, color_for_class


# COCO 80 classes — official order
COCO_CLASSES = [
    "person", "bicycle", "car", "motorcycle", "airplane", "bus", "train", "truck",
    "boat", "traffic light", "fire hydrant", "stop sign", "parking meter", "bench",
    "bird", "cat", "dog", "horse", "sheep", "cow", "elephant", "bear", "zebra",
    "giraffe", "backpack", "umbrella", "handbag", "tie", "suitcase", "frisbee",
    "skis", "snowboard", "sports ball", "kite", "baseball bat", "baseball glove",
    "skateboard", "surfboard", "tennis racket", "bottle", "wine glass", "cup",
    "fork", "knife", "spoon", "bowl", "banana", "apple", "sandwich", "orange",
    "broccoli", "carrot", "hot dog", "pizza", "donut", "cake", "chair", "couch",
    "potted plant", "bed", "dining table", "toilet", "tv", "laptop", "mouse",
    "remote", "keyboard", "cell phone", "microwave", "oven", "toaster", "sink",
    "refrigerator", "book", "clock", "vase", "scissors", "teddy bear", "hair drier",
    "toothbrush",
]


@dataclass
class _MockTrack:
    """Smoothly drifting synthetic detection used in demo mode."""

    track_id: int
    cls: str
    cx: float
    cy: float
    w: float
    h: float
    vx: float
    vy: float
    confidence: float
    phase: float
    age: int = 0
    ttl: int = 0


class YoloDetector:
    def __init__(
        self,
        model_name: str = "yolov10n.pt",
        use_gpu: bool = True,
        confidence: float = 0.3,
        iou: float = 0.45,
        max_det: int = 100,
    ):
        self.model_name = model_name
        self.use_gpu = use_gpu
        self.confidence = confidence
        self.iou = iou
        self.max_det = max_det

        self._pool = None           # set to yolo_pool after try_load_real()
        self._real_available = False
        self._next_mock_id = 1
        self._mock_tracks: list[_MockTrack] = []
        self._last_frame_time = time.time()

        # ── ByteTrack: per-client tracker for persistent IDs across
        # frames.  Each YoloDetector instance is owned by one
        # DetectionPipeline which is owned by one Client, so the
        # tracker state is correctly per-stream.
        self._tracker = None
        self._tracker_class_names: dict[int, str] = {}

    # ------------------------------------------------------------------
    # Loading — now delegates to the shared registry
    # ------------------------------------------------------------------

    def try_load_real(self) -> bool:
        """
        Attach to the shared YoloModelPool.  If the pool isn't loaded yet
        this also triggers the one-time load (warmup, FP16 conversion,
        TensorRT engine build, etc.)
        """
        try:
            from utils.model_registry import yolo_pool

            if not yolo_pool.is_real:
                loaded = yolo_pool.load()
                if not loaded:
                    self._real_available = False
                    return False

            self._pool = yolo_pool
            self._real_available = True

            # ── Per-client ByteTrack tracker ──────────────────────────
            from config.settings import settings
            if settings.enable_tracking:
                try:
                    import supervision as sv  # type: ignore
                    self._tracker = sv.ByteTrack(
                        track_activation_threshold=0.25,
                        lost_track_buffer=30,
                        minimum_matching_threshold=0.8,
                        frame_rate=30,
                    )
                    print("[YOLO] ByteTrack tracker initialised (per-client)")
                except ImportError:
                    print(
                        "[YOLO] supervision not installed — install with: "
                        "pip install supervision"
                    )
                    print("[YOLO] Continuing without persistent tracking")
                    self._tracker = None

            print(
                f"[YOLO] Attached to shared pool "
                f"(device={yolo_pool.device}, "
                f"backend={'tensorrt' if yolo_pool.using_engine else 'pytorch'}, "
                f"fp16={yolo_pool.fp16}, "
                f"tracker={'bytetrack' if self._tracker else 'none'})"
            )
            return True
        except Exception as exc:
            print(f"[YOLO] Registry attach failed: {exc.__class__.__name__}: {exc}")
            print("[YOLO] Falling back to mock detection mode")
            self._real_available = False
            return False

    @property
    def is_real(self) -> bool:
        return self._real_available

    # ------------------------------------------------------------------
    # Inference
    # ------------------------------------------------------------------

    def detect(self, frame: Frame, confidence: Optional[float] = None) -> list[DetectedObject]:
        threshold = confidence if confidence is not None else self.confidence
        if self._real_available and frame.is_real and self._pool is not None:
            return self._detect_real(frame, threshold)
        return self._detect_mock(frame, threshold)

    def _detect_real(self, frame: Frame, threshold: float) -> list[DetectedObject]:
        assert self._pool is not None
        try:
            from config.settings import settings
            results = self._pool.predict(
                frame.bgr,
                conf=threshold,
                iou=self.iou,
                imgsz=settings.inference_size,
                max_det=self.max_det,
            )
        except Exception as exc:
            print(f"[YOLO] Inference error, switching to mock: {exc}")
            self._real_available = False
            return self._detect_mock(frame, threshold)

        r = results[0] if results else None
        if r is None or r.boxes is None or len(r.boxes) == 0:
            # Still tick the tracker on empty frames so lost-track buffers
            # decay correctly.
            if self._tracker is not None:
                try:
                    import supervision as sv  # type: ignore
                    self._tracker.update_with_detections(sv.Detections.empty())
                except Exception:
                    pass
            return []

        names = r.names
        h, w = frame.height, frame.width

        # ── ByteTrack pass ────────────────────────────────────────────
        # We wrap the ultralytics Results in a supervision Detections
        # object, run it through ByteTrack, and use the resulting
        # tracker_id as the persistent object ID.  Detections that
        # ByteTrack can't associate to a confirmed track are dropped —
        # this is the desired behaviour (it filters out one-frame
        # flickers automatically).
        if self._tracker is not None:
            try:
                import supervision as sv  # type: ignore
                detections = sv.Detections.from_ultralytics(r)
                tracked = self._tracker.update_with_detections(detections)

                objects: list[DetectedObject] = []
                for i in range(len(tracked)):
                    x1, y1, x2, y2 = tracked.xyxy[i].tolist()
                    cls_idx = int(tracked.class_id[i])
                    conf = float(tracked.confidence[i])
                    track_id = (
                        int(tracked.tracker_id[i])
                        if tracked.tracker_id is not None
                        else i + 1
                    )
                    name = (
                        names.get(cls_idx, f"class_{cls_idx}")
                        if isinstance(names, dict)
                        else COCO_CLASSES[cls_idx]
                    )
                    objects.append(
                        DetectedObject(
                            id=track_id,
                            cls=name,
                            confidence=conf,
                            bbox=[x1 / w, y1 / h, x2 / w, y2 / h],
                            color=color_for_class(name),
                        )
                    )
                return objects
            except Exception as exc:
                print(f"[YOLO] ByteTrack error: {exc} — falling back to raw detections")

        # ── No tracker — raw YOLO output with simple per-frame indices
        boxes = r.boxes
        objects: list[DetectedObject] = []
        for i in range(len(boxes)):
            xyxy = boxes.xyxy[i].cpu().numpy().tolist()
            cls_idx = int(boxes.cls[i].item())
            conf = float(boxes.conf[i].item())
            track_id = int(boxes.id[i].item()) if boxes.id is not None else i + 1
            name = (
                names.get(cls_idx, f"class_{cls_idx}")
                if isinstance(names, dict)
                else COCO_CLASSES[cls_idx]
            )
            x1, y1, x2, y2 = xyxy
            objects.append(
                DetectedObject(
                    id=track_id,
                    cls=name,
                    confidence=conf,
                    bbox=[x1 / w, y1 / h, x2 / w, y2 / h],
                    color=color_for_class(name),
                )
            )
        return objects

    # ------------------------------------------------------------------
    # Mock mode — stable, smooth, believable (unchanged)
    # ------------------------------------------------------------------

    MOCK_CLASSES = [
        "person", "laptop", "cell phone", "cup", "book",
        "chair", "keyboard", "mouse", "bottle", "tv",
    ]

    def _spawn_mock(self, t: float) -> _MockTrack:  # noqa: ARG002
        cls = random.choice(self.MOCK_CLASSES)
        w = random.uniform(0.12, 0.32)
        h = random.uniform(0.18, 0.42)
        return _MockTrack(
            track_id=self._next_id(),
            cls=cls,
            cx=random.uniform(0.2, 0.8),
            cy=random.uniform(0.2, 0.8),
            w=w,
            h=h,
            vx=random.uniform(-0.04, 0.04),
            vy=random.uniform(-0.03, 0.03),
            confidence=random.uniform(0.72, 0.96),
            phase=random.uniform(0, math.tau),
            ttl=random.randint(90, 240),
        )

    def _next_id(self) -> int:
        n = self._next_mock_id
        self._next_mock_id += 1
        return n

    def _detect_mock(self, frame: Frame, threshold: float) -> list[DetectedObject]:
        now = time.time()
        dt = min(0.1, now - self._last_frame_time)
        self._last_frame_time = now

        target_pop = 3
        if len(self._mock_tracks) < target_pop and random.random() < 0.04:
            self._mock_tracks.append(self._spawn_mock(now))

        objects: list[DetectedObject] = []
        kept: list[_MockTrack] = []
        for tr in self._mock_tracks:
            tr.age += 1
            tr.phase += dt * 0.5
            wobble_x = math.sin(tr.phase) * 0.002
            wobble_y = math.cos(tr.phase * 0.73) * 0.002
            tr.cx += tr.vx * dt + wobble_x
            tr.cy += tr.vy * dt + wobble_y

            if tr.cx < tr.w / 2 + 0.02:
                tr.cx = tr.w / 2 + 0.02
                tr.vx = abs(tr.vx)
            elif tr.cx > 1 - tr.w / 2 - 0.02:
                tr.cx = 1 - tr.w / 2 - 0.02
                tr.vx = -abs(tr.vx)
            if tr.cy < tr.h / 2 + 0.02:
                tr.cy = tr.h / 2 + 0.02
                tr.vy = abs(tr.vy)
            elif tr.cy > 1 - tr.h / 2 - 0.02:
                tr.cy = 1 - tr.h / 2 - 0.02
                tr.vy = -abs(tr.vy)

            tr.confidence = max(0.55, min(0.98, tr.confidence + random.uniform(-0.01, 0.01)))

            if tr.age < tr.ttl and tr.confidence >= threshold:
                kept.append(tr)
                x1 = tr.cx - tr.w / 2
                y1 = tr.cy - tr.h / 2
                x2 = tr.cx + tr.w / 2
                y2 = tr.cy + tr.h / 2
                objects.append(
                    DetectedObject(
                        id=tr.track_id,
                        cls=tr.cls,
                        confidence=tr.confidence,
                        bbox=[x1, y1, x2, y2],
                        color=color_for_class(tr.cls),
                    )
                )
        self._mock_tracks = kept
        return objects[: self.max_det]

    def update_threshold(self, confidence: float, iou: Optional[float] = None) -> None:
        self.confidence = confidence
        if iou is not None:
            self.iou = iou
