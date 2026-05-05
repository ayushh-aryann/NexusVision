"""Runtime settings — env-overridable."""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from typing import Literal


@dataclass
class Settings:
    # Pipeline mode — falls back to mock if deps unavailable
    detection_mode: Literal["auto", "real", "mock"] = field(
        default_factory=lambda: os.getenv("NEXUS_DETECTION_MODE", "auto").lower()  # type: ignore
    )

    # Model paths / names
    yolo_model: str = field(
        default_factory=lambda: os.getenv("NEXUS_YOLO_MODEL", "yolov10n.pt")
    )
    use_gpu: bool = field(
        default_factory=lambda: os.getenv("NEXUS_USE_GPU", "1") == "1"
    )
    # FP16 halves GPU memory and ~2× throughput on Tensor Core GPUs (Turing+).
    # Disable if you see NaN results on very old GPUs.
    use_fp16: bool = field(
        default_factory=lambda: os.getenv("NEXUS_USE_FP16", "1") == "1"
    )
    # TensorRT engine — compiled CUDA model, ~2× faster than PyTorch FP16.
    # First run takes 1–3 min to build the .engine file; subsequent runs
    # load the cached engine in seconds.  Engines are GPU-specific:
    # an engine compiled for an RTX 3060 will NOT work on an A100.
    use_tensorrt: bool = field(
        default_factory=lambda: os.getenv("NEXUS_USE_TENSORRT", "1") == "1"
    )

    # ── Tracking ──────────────────────────────────────────────────────
    # ByteTrack gives each detected object a persistent track ID across
    # frames, so the frontend can render smooth bbox motion and identify
    # the same object even through brief occlusions.
    enable_tracking: bool = field(
        default_factory=lambda: os.getenv("NEXUS_ENABLE_TRACKING", "1") == "1"
    )
    # CLIP open-vocabulary expander.  Loaded once at startup as a shared
    # GPU singleton; per-client connect cost is zero.
    enable_clip: bool = field(
        default_factory=lambda: os.getenv("NEXUS_ENABLE_CLIP", "1") == "1"
    )
    # ViT-B-32  — ~150 MB, fast, sufficient for bbox re-ranking
    # ViT-B-16  — ~150 MB, slightly better
    # ViT-L-14  — ~890 MB FP32 / ~445 MB FP16, best zero-shot quality
    clip_model: str = field(
        default_factory=lambda: os.getenv("NEXUS_CLIP_MODEL", "ViT-B-32")
    )

    # YOLO inference resolution.  416 is the sweet spot for YOLOv10n — fast
    # without a noticeable accuracy drop vs 640.
    inference_size: int = field(
        default_factory=lambda: int(os.getenv("NEXUS_INFERENCE_SIZE", "416"))
    )
    confidence_threshold: float = 0.3
    nms_threshold: float = 0.45
    max_detections: int = 100

    # ── Hand tracking performance ─────────────────────────────────────────
    # complexity=0 is the MediaPipe Lite graph — ~3× faster than complexity=1
    # with negligible accuracy loss for 2D gesture recognition.
    hand_model_complexity: int = field(
        default_factory=lambda: int(os.getenv("NEXUS_HAND_COMPLEXITY", "0"))
    )
    # Downscale camera frame to this width before MediaPipe inference.
    # 320 px is sufficient for reliable landmark detection at typical
    # arm-length distances.  Set to 0 to disable downscaling.
    hand_inference_width: int = field(
        default_factory=lambda: int(os.getenv("NEXUS_HAND_WIDTH", "320"))
    )
    # Run hand tracking every Nth frame (1 = every frame, 2 = every other).
    # On skipped frames the last valid result is reused, keeping the
    # frontend overlay smooth while halving MediaPipe CPU load.
    hand_frame_skip: int = field(
        default_factory=lambda: int(os.getenv("NEXUS_HAND_SKIP", "2"))
    )

    # ── Concurrency ───────────────────────────────────────────────────────
    # Thread-pool workers for CPU-bound inference tasks.  Each WebSocket
    # client can occupy one worker; the GPU YOLO model is still serialised
    # through a lock, but MediaPipe runs truly in parallel per-client.
    inference_workers: int = field(
        default_factory=lambda: int(os.getenv("NEXUS_WORKERS", "4"))
    )

    # WebSocket
    ws_max_queue: int = 4
    ws_heartbeat_sec: float = 15.0

    # Server
    host: str = field(default_factory=lambda: os.getenv("NEXUS_HOST", "0.0.0.0"))
    port: int = field(default_factory=lambda: int(os.getenv("NEXUS_PORT", "8000")))
    frontend_origin: str = field(
        default_factory=lambda: os.getenv("NEXUS_FRONTEND_ORIGIN", "http://localhost:3000")
    )


settings = Settings()
