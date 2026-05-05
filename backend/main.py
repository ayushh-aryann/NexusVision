"""
NEXUS VISION — FastAPI backend entry point.

GPU-optimisation changes
────────────────────────
• lifespan: loads YOLO into GPU memory ONCE at startup (before any
  client connects) so the first WebSocket user has zero cold-start lag.
• /api/status: now reports GPU name, VRAM, driver version and FP16 mode
  alongside the existing model-loaded flags.
• Version bumped to 0.5.0 to signal the GPU-optimised build.
"""
from __future__ import annotations

import time
from contextlib import asynccontextmanager
from typing import Any, Optional

from fastapi import FastAPI, WebSocket
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from config.settings import settings
from models.yolo_detector import COCO_CLASSES
from websocket_handler import manager


# ---------- Response models ----------


class GpuInfo(BaseModel):
    available: bool
    name: Optional[str] = None
    vram_mb: Optional[int] = None
    cuda_version: Optional[str] = None
    fp16: bool = False


class StatusResponse(BaseModel):
    status: str
    version: str
    uptime_seconds: float
    detection_mode: str
    models_loaded: dict[str, bool]
    gpu: GpuInfo
    active_clients: int
    inference_workers: int


START_TIME = time.time()


# ---------- Startup / shutdown ----------


@asynccontextmanager
async def lifespan(app: FastAPI):  # noqa: ARG001
    print(f"[NEXUS] Starting — detection_mode={settings.detection_mode}")

    # ── Torch / CUDA sanity check ────────────────────────────────────
    # If CUDA is NOT available even though the user asked for GPU, print
    # a loud diagnostic so they don't waste time wondering why YOLO is
    # running on CPU.
    try:
        import torch  # type: ignore
        print(
            f"[NEXUS] torch={torch.__version__}  "
            f"cuda_available={torch.cuda.is_available()}  "
            f"built_with_cuda={getattr(torch.version, 'cuda', None)}"
        )
        if settings.use_gpu and not torch.cuda.is_available():
            print(
                "[NEXUS] ⚠  use_gpu=1 but torch.cuda.is_available() is False.\n"
                "[NEXUS]    The installed torch wheel has no CUDA support.\n"
                "[NEXUS]    Reinstall:  pip uninstall -y torch torchvision\n"
                "[NEXUS]                pip install torch torchvision "
                "--index-url https://download.pytorch.org/whl/cu124"
            )
    except ImportError:
        print("[NEXUS] torch not installed — running fully in mock mode")

    # Pre-load YOLO into GPU memory so the first client pays no cold-start
    # penalty.
    if settings.detection_mode in ("auto", "real"):
        from utils.model_registry import yolo_pool
        yolo_pool.load()   # idempotent; prints its own status lines

        # Pre-load CLIP into GPU memory if enabled.  Singleton — every
        # client attaches to this one model.
        if settings.enable_clip:
            from utils.model_registry import clip_pool
            clip_pool.load()

    print("[NEXUS] Ready — accepting connections")
    yield
    print("[NEXUS] Shutting down")


app = FastAPI(
    title="NEXUS VISION API",
    version="0.5.0",
    description=(
        "Real-time vision pipeline: YOLO detection on GPU (FP16), "
        "MediaPipe hand tracking, gesture classification."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        settings.frontend_origin,
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------- REST ----------


@app.get("/")
async def root() -> dict[str, str]:
    return {"name": "NEXUS VISION", "stage": "5-gpu", "docs": "/docs"}


@app.get("/api/status", response_model=StatusResponse)
async def status() -> StatusResponse:
    gpu_info = _probe_gpu()

    any_real = False
    any_hand = False
    for client in manager._clients.values():  # noqa: SLF001
        if client.detection.detector.is_real:
            any_real = True
        if client.hands.is_real:
            any_hand = True

    # If no clients are connected yet, ask the shared pool directly
    if not manager._clients:
        try:
            from utils.model_registry import yolo_pool
            any_real = yolo_pool.is_real
        except Exception:
            pass

    clip_loaded = False
    try:
        from utils.model_registry import clip_pool
        clip_loaded = clip_pool.is_real
    except Exception:
        pass

    return StatusResponse(
        status="ok",
        version="0.5.0",
        uptime_seconds=time.time() - START_TIME,
        detection_mode=settings.detection_mode,
        models_loaded={
            "yolo": any_real,
            "clip": clip_loaded,
            "mediapipe": any_hand,
        },
        gpu=gpu_info,
        active_clients=len(manager._clients),  # noqa: SLF001
        inference_workers=settings.inference_workers,
    )


@app.get("/api/classes")
async def classes() -> dict[str, Any]:
    return {"count": len(COCO_CLASSES), "classes": COCO_CLASSES}


# ---------- WebSocket ----------


@app.websocket("/ws/stream")
async def ws_stream(ws: WebSocket) -> None:
    client = await manager.connect(ws)
    await manager.run(client)


# ---------- Helpers ----------


def _probe_gpu() -> GpuInfo:
    """Collect GPU diagnostics without crashing if torch is absent."""
    try:
        import torch  # type: ignore

        if not torch.cuda.is_available():
            return GpuInfo(available=False)

        props = torch.cuda.get_device_properties(0)
        from utils.model_registry import yolo_pool
        return GpuInfo(
            available=True,
            name=props.name,
            vram_mb=props.total_memory // (1024 ** 2),
            cuda_version=torch.version.cuda,
            fp16=yolo_pool.fp16,
        )
    except Exception:
        return GpuInfo(available=False)


# ---------- Dev entry ----------


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "main:app",
        host=settings.host,
        port=settings.port,
        reload=False,   # reload=True breaks shared model state
    )
