"""
Shared model registry — loads heavy models ONCE at server startup and
hands references to every WebSocket client that connects afterward.

Why this matters
----------------
Before this change every client that connected caused a fresh YOLO load
(~500 MB on CPU, even more on GPU VRAM) and another CUDA kernel JIT
compile.  With a registry:

  - GPU VRAM: one model copy no matter how many clients connect.
  - CUDA warm-up: ~3 dummy inferences run at startup; first real frame
    has no "cold start" delay.
  - FP16: weights stored as float16 — half the VRAM, ~2× throughput on
    Tensor Core GPUs (Turing / Ampere / Ada).
  - Thread safety: a threading.Lock() serialises concurrent GPU calls
    from the ThreadPoolExecutor in websocket_handler.  For very high
    client counts replace with a model pool.

MediaPipe cannot be shared — each Hands() instance owns an internal
tracking graph (Kalman filter, detector state).  Clients create their
own HandPipeline instances; only the mp.solutions.hands module import
is shared implicitly by Python's module system.
"""
from __future__ import annotations

import os
import threading
from typing import Any, Optional


class YoloModelPool:
    """
    Thread-safe singleton wrapping a single YOLO model on the GPU.

    Usage::

        from utils.model_registry import yolo_pool
        ok = yolo_pool.load()          # call once at startup
        results = yolo_pool.predict(frame_bgr, conf=0.3, ...)
    """

    _instance: Optional["YoloModelPool"] = None
    _class_lock = threading.Lock()

    # ------------------------------------------------------------------
    # Singleton construction
    # ------------------------------------------------------------------

    def __new__(cls) -> "YoloModelPool":
        if cls._instance is None:
            with cls._class_lock:
                if cls._instance is None:
                    obj = super().__new__(cls)
                    obj._model: Any = None
                    obj._real: bool = False
                    obj._device: str = "cpu"
                    obj._fp16: bool = False
                    obj._using_engine: bool = False
                    # Per-inference lock: prevents two threads from calling
                    # model.predict() simultaneously on the same GPU context.
                    obj._inference_lock = threading.Lock()
                    cls._instance = obj
        return cls._instance  # type: ignore[return-value]

    # ------------------------------------------------------------------
    # Loading
    # ------------------------------------------------------------------

    def load(self) -> bool:
        """
        Load YOLO into (GPU) memory.  Idempotent — safe to call multiple
        times; subsequent calls return the cached result immediately.
        """
        if self._model is not None:
            return self._real

        from config.settings import settings

        try:
            import torch
            from ultralytics import YOLO  # type: ignore

            # ── Device selection ──────────────────────────────────────
            device = "cpu"
            if settings.use_gpu:
                if torch.cuda.is_available():
                    device = "cuda:0"
                    props = torch.cuda.get_device_properties(0)
                    vram_mb = props.total_memory // (1024 ** 2)
                    print(
                        f"[registry] GPU detected: {props.name}  "
                        f"VRAM={vram_mb} MB  "
                        f"CUDA={torch.version.cuda}"
                    )
                else:
                    print("[registry] CUDA not available — running YOLO on CPU")

            # ── TensorRT engine fast path ─────────────────────────────
            # If TensorRT is enabled and we're on CUDA, prefer the .engine
            # file.  Build it once (~1-3 min), cache it, then load it
            # forever after.  Engines are GPU-architecture specific.
            engine_path = self._engine_path(settings.yolo_model)
            using_engine = False

            if settings.use_tensorrt and device.startswith("cuda"):
                if not os.path.exists(engine_path):
                    self._build_engine(settings.yolo_model, engine_path, settings)

                if os.path.exists(engine_path):
                    print(f"[registry] Loading TensorRT engine: {engine_path}")
                    model = YOLO(engine_path, task="detect")
                    using_engine = True
                else:
                    print("[registry] TensorRT engine unavailable — using PyTorch")
                    model = YOLO(settings.yolo_model)
            else:
                print(f"[registry] Loading YOLO model: {settings.yolo_model}")
                model = YOLO(settings.yolo_model)

            # TensorRT engines are pre-bound to a device — calling .to() on
            # them errors.  PyTorch checkpoints still need the device move.
            if not using_engine:
                model.to(device)

            # ── FP16 (Tensor Core path) ───────────────────────────────
            # Pass half=True to predict() — ultralytics handles the
            # weight conversion internally on the first call.
            # Do NOT call model.model.half() manually; that causes a
            # dtype mismatch (c10::Half vs float) when predict() then
            # tries to convert inputs on top of already-converted weights.
            fp16 = settings.use_fp16 and device.startswith("cuda")
            # TensorRT engines are already FP16-compiled — don't pass half=True
            # to predict() (it would try to re-convert the input dtype).
            if using_engine:
                fp16 = False
                print("[registry] TensorRT engine in use — FP16 baked into engine")
            elif fp16:
                print("[registry] FP16 enabled (Tensor Core path) — ultralytics will convert on warmup")

            # ── Warmup ────────────────────────────────────────────────
            # Three dummy forwards force CUDA to JIT-compile all kernels
            # now and let ultralytics apply FP16 conversion once.
            # Without this the very first real frame pays a ~200ms
            # compilation penalty.
            import numpy as np  # type: ignore
            dummy = np.zeros(
                (settings.inference_size, settings.inference_size, 3),
                dtype=np.uint8,
            )
            print(f"[registry] Running warmup ({settings.inference_size}px × 3 passes)…")
            for _ in range(3):
                model.predict(
                    dummy,
                    verbose=False,
                    imgsz=settings.inference_size,
                    device=device,
                    half=fp16,
                )
            backend = "tensorrt" if using_engine else "pytorch"
            print(
                f"[registry] YOLO ready on {device}  "
                f"backend={backend}  fp16={fp16}  "
                f"imgsz={settings.inference_size}"
            )

            self._model = model
            self._device = device
            self._fp16 = fp16
            self._using_engine = using_engine
            self._real = True
            return True

        except Exception as exc:
            print(
                f"[registry] YOLO load failed: {exc.__class__.__name__}: {exc}"
            )
            print("[registry] Falling back to mock detection for all clients")
            self._real = False
            return False

    # ------------------------------------------------------------------
    # TensorRT helpers
    # ------------------------------------------------------------------

    @staticmethod
    def _engine_path(pt_path: str) -> str:
        """`yolov10n.pt` → `yolov10n.engine` in the same directory."""
        base, _ = os.path.splitext(pt_path)
        return base + ".engine"

    @staticmethod
    def _build_engine(pt_path: str, engine_path: str, settings) -> None:
        """
        Compile the .pt checkpoint to a TensorRT .engine file.

        Requires the `tensorrt` Python package matching the installed
        CUDA toolkit.  If TRT isn't installed, ultralytics raises an
        informative error which we catch and fall back to PyTorch FP16.
        """
        print("[registry] ─── Building TensorRT engine ─────────────────")
        print(f"[registry]   source     : {pt_path}")
        print(f"[registry]   target     : {engine_path}")
        print(f"[registry]   imgsz      : {settings.inference_size}")
        print(f"[registry]   precision  : {'FP16' if settings.use_fp16 else 'FP32'}")
        print("[registry]   This is a one-time, ~1-3 min compile.")
        print("[registry] ─────────────────────────────────────────────")
        try:
            from ultralytics import YOLO  # type: ignore
            tmp = YOLO(pt_path)
            tmp.export(
                format="engine",
                half=settings.use_fp16,
                imgsz=settings.inference_size,
                device=0,
                workspace=4,    # GB of GPU workspace for the builder
                simplify=True,
                verbose=False,
            )
            # ultralytics writes the engine next to the .pt with the
            # same basename — make sure it ended up where we expect.
            produced = os.path.splitext(pt_path)[0] + ".engine"
            if produced != engine_path and os.path.exists(produced):
                os.replace(produced, engine_path)
            print(f"[registry] Engine built: {engine_path}")
        except Exception as exc:
            print(
                f"[registry] TensorRT export failed: "
                f"{exc.__class__.__name__}: {exc}"
            )
            print(
                "[registry] Install with:  "
                "pip install tensorrt   # matching your CUDA version"
            )
            print("[registry] Continuing with PyTorch FP16 path.")

    # ------------------------------------------------------------------
    # Inference
    # ------------------------------------------------------------------

    def predict(
        self,
        frame_bgr: Any,
        *,
        conf: float,
        iou: float,
        imgsz: int,
        max_det: int,
    ) -> Any:
        """
        Run YOLO inference under the GPU serialisation lock.

        The lock means two concurrent clients take turns on the GPU
        rather than corrupting each other's CUDA context.  For throughput
        > ~10 clients consider a round-robin pool of 2–4 model copies.
        """
        assert self._model is not None, "predict() called before load()"
        with self._inference_lock:
            return self._model.predict(
                frame_bgr,
                conf=conf,
                iou=iou,
                max_det=max_det,
                imgsz=imgsz,
                device=self._device,
                half=self._fp16,
                verbose=False,
            )

    # ------------------------------------------------------------------
    # Properties
    # ------------------------------------------------------------------

    @property
    def is_real(self) -> bool:
        return self._real

    @property
    def device(self) -> str:
        return self._device

    @property
    def fp16(self) -> bool:
        return self._fp16

    @property
    def using_engine(self) -> bool:
        return self._using_engine


# Module-level singleton — import this everywhere
yolo_pool = YoloModelPool()


# ======================================================================
# CLIP open-vocabulary pool
# ======================================================================


class ClipModelPool:
    """
    Thread-safe singleton CLIP model loaded once into GPU memory.

    Defaults to ViT-B-32 which is small (~150 MB) and fast enough to use
    in real-time bbox re-ranking; bump to ViT-L-14 via NEXUS_CLIP_MODEL
    if you have VRAM budget and want better zero-shot accuracy.
    """

    _instance: Optional["ClipModelPool"] = None
    _class_lock = threading.Lock()

    def __new__(cls) -> "ClipModelPool":
        if cls._instance is None:
            with cls._class_lock:
                if cls._instance is None:
                    obj = super().__new__(cls)
                    obj._model: Any = None
                    obj._preprocess: Any = None
                    obj._tokenizer: Any = None
                    obj._real: bool = False
                    obj._device: str = "cpu"
                    obj._fp16: bool = False
                    obj._inference_lock = threading.Lock()
                    cls._instance = obj
        return cls._instance  # type: ignore[return-value]

    def load(self) -> bool:
        """Load CLIP into GPU memory. Idempotent."""
        if self._model is not None:
            return self._real

        from config.settings import settings

        try:
            import torch  # type: ignore
            import open_clip  # type: ignore

            model_name = settings.clip_model
            print(f"[registry] Loading CLIP {model_name} (pretrained=openai)…")

            model, _, preprocess = open_clip.create_model_and_transforms(
                model_name, pretrained="openai"
            )
            tokenizer = open_clip.get_tokenizer(model_name)

            device = "cpu"
            if settings.use_gpu and torch.cuda.is_available():
                device = "cuda:0"

            model = model.to(device)
            model.eval()

            fp16 = settings.use_fp16 and device.startswith("cuda")
            if fp16:
                model = model.half()
                print(f"[registry] CLIP FP16 enabled on {device}")

            self._model = model
            self._preprocess = preprocess
            self._tokenizer = tokenizer
            self._device = device
            self._fp16 = fp16
            self._real = True
            print(f"[registry] CLIP ready ({model_name} on {device})")
            return True

        except Exception as exc:
            print(f"[registry] CLIP load failed: {exc.__class__.__name__}: {exc}")
            print("[registry] Detection will run without CLIP re-ranking")
            self._real = False
            return False

    @property
    def is_real(self) -> bool:
        return self._real

    @property
    def model(self):
        return self._model

    @property
    def preprocess(self):
        return self._preprocess

    @property
    def tokenizer(self):
        return self._tokenizer

    @property
    def device(self) -> str:
        return self._device

    @property
    def fp16(self) -> bool:
        return self._fp16

    @property
    def lock(self) -> threading.Lock:
        return self._inference_lock


clip_pool = ClipModelPool()
