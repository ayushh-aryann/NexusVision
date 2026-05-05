"""Structured output types — mirror the TypeScript WebSocket protocol."""
from __future__ import annotations

import time
from dataclasses import asdict, dataclass, field
from typing import Any


# Stable color assignment by class name — keeps class colors visually consistent
# across frames in the UI. Hash-based so new classes get a colour automatically.
_CLASS_COLORS: dict[str, str] = {
    "person": "#a78bfa",      # violet
    "bicycle": "#67e8f9",      # cyan
    "car": "#67e8f9",
    "motorcycle": "#67e8f9",
    "airplane": "#67e8f9",
    "bus": "#67e8f9",
    "train": "#67e8f9",
    "truck": "#67e8f9",
    "boat": "#67e8f9",
    "bird": "#fbbf24",
    "cat": "#fbbf24",
    "dog": "#fbbf24",
    "horse": "#fbbf24",
    "sheep": "#fbbf24",
    "cow": "#fbbf24",
    "elephant": "#fbbf24",
    "bear": "#fbbf24",
    "zebra": "#fbbf24",
    "giraffe": "#fbbf24",
    "laptop": "#6ee7b7",      # emerald
    "mouse": "#6ee7b7",
    "remote": "#6ee7b7",
    "keyboard": "#6ee7b7",
    "cell phone": "#6ee7b7",
    "tv": "#6ee7b7",
    "book": "#fda4af",
    "cup": "#fda4af",
    "bottle": "#fda4af",
    "wine glass": "#fda4af",
    "fork": "#fda4af",
    "knife": "#fda4af",
    "spoon": "#fda4af",
    "bowl": "#fda4af",
}

_FALLBACK_PALETTE = ["#a78bfa", "#67e8f9", "#6ee7b7", "#fbbf24", "#fda4af", "#c4b5fd"]


def color_for_class(name: str) -> str:
    if name in _CLASS_COLORS:
        return _CLASS_COLORS[name]
    return _FALLBACK_PALETTE[hash(name) % len(_FALLBACK_PALETTE)]


@dataclass
class DetectedObject:
    id: int
    cls: str
    confidence: float
    bbox: list[float]  # normalized [x1, y1, x2, y2]
    color: str
    # CLIP open-vocabulary similarity score against the active query
    # (0.0–1.0; None when CLIP is disabled or no query is set).
    clip_score: float | None = None
    # Best-matching free-text label from the active CLIP vocabulary.
    clip_label: str | None = None

    def to_json(self) -> dict[str, Any]:
        out: dict[str, Any] = {
            "id": self.id,
            "class": self.cls,
            "confidence": round(self.confidence, 3),
            "bbox": [round(x, 4) for x in self.bbox],
            "color": self.color,
        }
        if self.clip_score is not None:
            out["clipScore"] = round(self.clip_score, 4)
        if self.clip_label is not None:
            out["clipLabel"] = self.clip_label
        return out


@dataclass
class DetectionResult:
    objects: list[DetectedObject] = field(default_factory=list)
    fps: float = 0.0
    frame_count: int = 0

    def to_json(self) -> dict[str, Any]:
        return {
            "objects": [o.to_json() for o in self.objects],
            "fps": round(self.fps, 1),
            "frameCount": self.frame_count,
        }


@dataclass
class HandResult:
    """Populated in Stage 4."""

    landmarks: list[dict[str, float]] = field(default_factory=list)
    handedness: str = "Right"
    gesture: dict[str, Any] = field(default_factory=lambda: {"state": "idle", "confidence": 0.0})
    fingertip: dict[str, float] = field(default_factory=lambda: {"x": 0.0, "y": 0.0})
    is_drawing: bool = False

    def to_json(self) -> dict[str, Any]:
        return {
            "landmarks": self.landmarks,
            "handedness": self.handedness,
            "gesture": self.gesture,
            "fingertip": self.fingertip,
            "isDrawing": self.is_drawing,
        }


@dataclass
class PipelinePayload:
    """Top-level response sent back to the client per frame."""

    frame_id: int
    timestamp: float
    processing_ms: float
    detection: DetectionResult
    hands: list[HandResult] = field(default_factory=list)
    stage: int = 3

    def to_json(self) -> dict[str, Any]:
        return {
            "frameId": self.frame_id,
            "timestamp": self.timestamp,
            "processingMs": round(self.processing_ms, 2),
            "detection": self.detection.to_json(),
            "hands": [h.to_json() for h in self.hands],
            "stage": self.stage,
        }


def now_ms() -> float:
    return time.time() * 1000.0
