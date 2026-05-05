"""
CLIP open-vocabulary expander — re-ranks YOLO detections against a
free-text query using the shared ClipModelPool.

Workflow per frame
──────────────────
1. The user sends a query string via the WebSocket config message
   (e.g. ``"red coffee mug"`` or ``"a person wearing glasses"``).
2. The query is tokenised + encoded once and cached.  Subsequent frames
   reuse the embedding until the query string changes.
3. For each YOLO bbox we crop the patch, preprocess it through CLIP's
   transforms, and stack into a single GPU batch.
4. The visual encoder runs once per frame on the whole batch — a single
   forward pass through ViT.
5. Cosine similarity between each crop's image embedding and the cached
   text embedding gives a score in roughly [0.15, 0.35] for natural
   queries.  The score is normalised into [0, 1] for the UI.
6. Optionally re-orders or filters detections by score.

Performance
───────────
A ViT-B-32 forward pass for a batch of 8 crops on an RTX 3060 in FP16
runs in ~5 ms.  The crop+preprocess CPU side is the bottleneck (~3 ms)
so we run the whole pipeline every Nth frame and reuse cached scores
keyed by ByteTrack track ID on intermediate frames.
"""
from __future__ import annotations

import threading
import time
from collections import OrderedDict
from typing import Any, Iterable, Optional

from utils.frame_processor import Frame
from utils.result_serializer import DetectedObject


# How often (in frames) to actually invoke CLIP.  Between rounds we reuse
# scores keyed by tracker ID.  3 = run on every 3rd frame ≈ 10 Hz at 30 FPS.
_CLIP_FRAME_PERIOD = 3

# Maximum simultaneous queries to keep cached text embeddings for.
_TEXT_CACHE_SIZE = 32


class ClipExpander:
    def __init__(self, enabled: bool = False):
        self.enabled = enabled
        self._pool = None  # set in try_load()
        # Per-instance state — a ClipExpander is owned by one
        # DetectionPipeline (one per client), so the score cache and
        # query state are correctly per-stream.
        self._query: Optional[str] = None
        self._query_embed: Any = None     # cached text embedding tensor
        self._text_cache: OrderedDict[str, Any] = OrderedDict()
        self._frame_counter = 0
        self._score_cache: dict[int, tuple[float, float]] = {}  # track_id -> (score, t)
        self._cache_lock = threading.Lock()

    # ------------------------------------------------------------------

    def try_load(self) -> bool:
        """Attach to the shared CLIP pool (loaded once at startup)."""
        try:
            from utils.model_registry import clip_pool

            if not clip_pool.is_real:
                ok = clip_pool.load()
                if not ok:
                    return False

            self._pool = clip_pool
            self.enabled = True
            print(
                f"[CLIP] Attached to shared pool "
                f"(device={clip_pool.device}, fp16={clip_pool.fp16})"
            )
            return True
        except Exception as exc:
            print(f"[CLIP] Pool attach failed: {exc.__class__.__name__}: {exc}")
            self.enabled = False
            return False

    # ------------------------------------------------------------------

    def set_query(self, query: Optional[str]) -> None:
        """Update the active free-text query."""
        if query is not None:
            query = query.strip()
            if not query:
                query = None
        self._query = query
        # Clear track-id score cache so old scores from a previous query
        # don't leak across.
        with self._cache_lock:
            self._score_cache.clear()

    # ------------------------------------------------------------------

    def _encode_text(self, query: str) -> Any:
        """Tokenise + encode a query, with LRU caching."""
        if query in self._text_cache:
            self._text_cache.move_to_end(query)
            return self._text_cache[query]

        import torch  # type: ignore

        with torch.no_grad():
            tokens = self._pool.tokenizer([query]).to(self._pool.device)
            with self._pool.lock:
                feats = self._pool.model.encode_text(tokens)
            feats = feats / feats.norm(dim=-1, keepdim=True)

        self._text_cache[query] = feats
        # Evict oldest if cache overgrown
        while len(self._text_cache) > _TEXT_CACHE_SIZE:
            self._text_cache.popitem(last=False)
        return feats

    # ------------------------------------------------------------------

    def expand(
        self,
        objects: list[DetectedObject],
        frame: Optional[Frame] = None,
        query: Optional[str] = None,
    ) -> list[DetectedObject]:
        """
        Score `objects` against the current free-text query.

        - When `query` is provided here it overrides any previously
          set query (websocket config takes precedence).
        - Returns the same objects (mutated in-place) with `clip_score`
          and `clip_label` populated.
        - Detections with no valid crop (zero-area bbox, etc.) keep
          `clip_score = None`.
        """
        if query is not None:
            self.set_query(query)

        if (
            not self.enabled
            or self._pool is None
            or self._pool.model is None
            or self._query is None
            or frame is None
            or not frame.is_real
            or not objects
        ):
            return objects

        self._frame_counter += 1
        # Frame-rate throttle: only run CLIP every Nth frame.  Between
        # rounds we apply cached scores by track ID so the UI still has
        # smooth per-object highlighting.
        if self._frame_counter % _CLIP_FRAME_PERIOD != 0:
            self._apply_cached_scores(objects)
            return objects

        try:
            self._score_objects(objects, frame, self._query)
        except Exception as exc:
            print(f"[CLIP] expand() error: {exc.__class__.__name__}: {exc}")
        return objects

    # ------------------------------------------------------------------

    def _score_objects(
        self,
        objects: list[DetectedObject],
        frame: Frame,
        query: str,
    ) -> None:
        import numpy as np  # type: ignore
        import torch  # type: ignore
        from PIL import Image  # type: ignore

        text_embed = self._encode_text(query)

        h, w = frame.height, frame.width
        bgr = frame.bgr

        # Crop + preprocess on CPU; this is the slowest non-GPU step.
        # We collect indices so we know which detections are skipped due
        # to degenerate bboxes.
        valid_idx: list[int] = []
        crops: list[Any] = []
        for i, obj in enumerate(objects):
            x1n, y1n, x2n, y2n = obj.bbox
            x1 = max(0, int(x1n * w))
            y1 = max(0, int(y1n * h))
            x2 = min(w, int(x2n * w))
            y2 = min(h, int(y2n * h))
            if x2 - x1 < 4 or y2 - y1 < 4:
                continue
            crop_bgr = bgr[y1:y2, x1:x2]
            # BGR → RGB → PIL.Image
            crop_rgb = np.ascontiguousarray(crop_bgr[..., ::-1])
            try:
                pil = Image.fromarray(crop_rgb)
                tensor = self._pool.preprocess(pil)
            except Exception:
                continue
            valid_idx.append(i)
            crops.append(tensor)

        if not crops:
            return

        # Batch on GPU and run a single ViT forward pass.
        batch = torch.stack(crops).to(self._pool.device)
        if self._pool.fp16:
            batch = batch.half()

        with torch.no_grad():
            with self._pool.lock:
                img_feats = self._pool.model.encode_image(batch)
            img_feats = img_feats / img_feats.norm(dim=-1, keepdim=True)
            sims = (img_feats @ text_embed.T).squeeze(-1)   # (N,)

        sims_list = sims.float().cpu().tolist()
        now = time.time()

        # Cosine sims for natural language queries fall in roughly
        # [0.15, 0.35].  Stretch into [0, 1] for the UI so users see a
        # meaningful gradient.  Anything ≤ 0.18 we treat as "no match".
        def _normalise(s: float) -> float:
            lo, hi = 0.18, 0.32
            return max(0.0, min(1.0, (s - lo) / (hi - lo)))

        with self._cache_lock:
            for idx, raw in zip(valid_idx, sims_list):
                norm = _normalise(float(raw))
                obj = objects[idx]
                obj.clip_score = norm
                obj.clip_label = query
                self._score_cache[obj.id] = (norm, now)

            # Evict score cache entries older than 2 s
            stale_cutoff = now - 2.0
            stale_ids = [tid for tid, (_, t) in self._score_cache.items() if t < stale_cutoff]
            for tid in stale_ids:
                del self._score_cache[tid]

    # ------------------------------------------------------------------

    def _apply_cached_scores(self, objects: list[DetectedObject]) -> None:
        if not self._score_cache:
            return
        with self._cache_lock:
            for obj in objects:
                cached = self._score_cache.get(obj.id)
                if cached is not None:
                    obj.clip_score = cached[0]
                    obj.clip_label = self._query
