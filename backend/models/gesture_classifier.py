"""
Gesture classifier over MediaPipe 21-landmark hand poses.

Design priorities (in order):

  1. **Never lie.** When we're unsure, we say ``idle``. Accidental triggers
     are much more expensive than a missed detection, especially for
     sketch strokes and scene mutations.

  2. **Hysteresis.** Stateful thresholds with an enter/exit gap so a
     gesture stays stable through small tracking jitter.

  3. **Temporal vote.** A rolling window of the last ``VOTE_WINDOW``
     frames. A new gesture only becomes "confirmed" when ``VOTE_COUNT``
     of those frames agree.

  4. **Stability flag.** The classifier reports whether the index
     fingertip is spatially stable (small variance over the last few
     frames). Downstream code uses this to decide whether the pose is
     "settled enough" to act on — especially for sketching.

  5. **Decoupled from action mapping.** The classifier emits *what the
     hand looks like*. The frontend decides what that means for the
     current section (sketch vs. arena).

Emitted gesture names:

    idle          — hand present but no confident pose ("no confident gesture")
    pointing      — ONLY index finger extended                     → cursor / sketch
    pinch_close   — thumb tip touching index tip                   → grab
    pinch_open    — thumb–index fanned wide, multiple fingers out  → spawn
    peace         — index + middle extended, ring + pinky curled   → reset / marker
    drag          — closed fist translating across the frame       → pan camera
    swipe_delete  — open palm moving fast horizontally             → delete
    expand        — sustained thumb–index widening                 → scale up
    compress      — sustained thumb–index narrowing                → scale down
    thumbs_up     — only thumb extended, pointing up               → display only

``drawing`` is *not* emitted by the classifier — it is a UI-layer
concept that the SketchCanvas derives from ``pointing`` + its own
mode. Kept only for backwards-compatible type unions on the frontend.
"""
from __future__ import annotations

import math
import os
from collections import deque
from dataclasses import dataclass, field
from typing import Deque, Optional, Tuple


# --- Landmark indices ------------------------------------------------
WRIST = 0
THUMB_CMC, THUMB_MCP, THUMB_IP, THUMB_TIP = 1, 2, 3, 4
INDEX_MCP, INDEX_PIP, INDEX_DIP, INDEX_TIP = 5, 6, 7, 8
MIDDLE_MCP, MIDDLE_PIP, MIDDLE_DIP, MIDDLE_TIP = 9, 10, 11, 12
RING_MCP, RING_PIP, RING_DIP, RING_TIP = 13, 14, 15, 16
PINKY_MCP, PINKY_PIP, PINKY_DIP, PINKY_TIP = 17, 18, 19, 20


# --- Tunables --------------------------------------------------------
# Per-gesture minimum confidence. Below this we fall back to ``idle``
# regardless of rule matches — "when in doubt, emit nothing."
MIN_CONF: dict[str, float] = {
    "pointing":     0.70,
    "pinch_close":  0.75,
    "pinch_open":   0.75,
    "peace":        0.80,
    "drag":         0.72,
    "swipe_delete": 0.82,
    "expand":       0.75,
    "compress":     0.75,
    "thumbs_up":    0.85,
}

# Rolling vote — require COUNT of last WINDOW frames to agree.
VOTE_WINDOW = 5
VOTE_COUNT = 3

# Pinch hysteresis: ratio of thumb↔index distance to hand reference.
PINCH_ENTER = 0.22   # become "pinched" when below this
PINCH_EXIT  = 0.32   # stay pinched until above this (opens up)

# Stability: index-tip positional std-dev (in normalized frame units)
# over the last few frames. Below threshold = hand is holding still.
STABLE_POS_STD_MAX = 0.014

# Minimum number of points in the tip trail before we even try to judge
# stability — otherwise the first frame always reports unstable.
STABLE_MIN_SAMPLES = 4

DEBUG = os.environ.get("NEXUS_GESTURE_DEBUG", "0") == "1"


Point = Tuple[float, float]


# ----------------------------------------------------------------------


@dataclass
class GestureState:
    state: str = "idle"
    confidence: float = 0.0
    pinch_distance: float = 0.0
    fingertip: Point = (0.0, 0.0)      # index fingertip — primary cursor anchor
    stable: bool = False               # fingertip spatial stability
    fingers: Tuple[bool, bool, bool, bool, bool] = (False, False, False, False, False)
    # ^ (thumb, index, middle, ring, pinky) extension flags

    def to_json(self) -> dict:
        return {
            "state": self.state,
            "confidence": round(self.confidence, 3),
            "pinchDistance": round(self.pinch_distance, 4),
            "fingertip": {
                "x": round(self.fingertip[0], 4),
                "y": round(self.fingertip[1], 4),
            },
            "stable": bool(self.stable),
            "fingers": list(self.fingers),
        }


@dataclass
class _HandHistory:
    """Per-hand rolling state for hysteresis + voting."""
    wrist_trail: Deque[Tuple[float, float, float]] = field(
        default_factory=lambda: deque(maxlen=12)
    )
    tip_trail: Deque[Tuple[float, float, float]] = field(
        default_factory=lambda: deque(maxlen=8)
    )
    pinch_trail: Deque[float] = field(default_factory=lambda: deque(maxlen=8))
    vote_buffer: Deque[str] = field(default_factory=lambda: deque(maxlen=VOTE_WINDOW))
    conf_buffer: Deque[float] = field(default_factory=lambda: deque(maxlen=VOTE_WINDOW))
    last_state: str = "idle"
    last_conf: float = 0.0
    pinch_latched: bool = False


# ----------------------------------------------------------------------


class GestureClassifier:
    """Stateful classifier: feed it one frame at a time per hand index."""

    def __init__(self) -> None:
        self._histories: dict[int, _HandHistory] = {}

    def reset(self, hand_index: Optional[int] = None) -> None:
        if hand_index is None:
            self._histories.clear()
        else:
            self._histories.pop(hand_index, None)

    # ------------------------------------------------------------------

    def classify(
        self,
        hand_index: int,
        landmarks: list[Point],
        t_seconds: float,
    ) -> GestureState:
        if len(landmarks) < 21:
            return GestureState()

        hist = self._histories.setdefault(hand_index, _HandHistory())

        # --- Features --------------------------------------------------
        hand_size = _hand_span(landmarks) or 1e-3
        pinch_dist = _distance(landmarks[INDEX_TIP], landmarks[THUMB_TIP])
        pinch_ratio = pinch_dist / hand_size

        # Pinch hysteresis — once latched, require a comfortable opening
        if hist.pinch_latched:
            if pinch_ratio > PINCH_EXIT:
                hist.pinch_latched = False
        else:
            if pinch_ratio < PINCH_ENTER:
                hist.pinch_latched = True

        wrist = landmarks[WRIST]
        tip = landmarks[INDEX_TIP]
        hist.wrist_trail.append((wrist[0], wrist[1], t_seconds))
        hist.tip_trail.append((tip[0], tip[1], t_seconds))
        hist.pinch_trail.append(pinch_ratio)

        fingers = _fingers_extended(landmarks)
        stable = _is_stable(hist)

        # --- Rule engine proposes a candidate --------------------------
        candidate, conf = _pick_gesture(
            landmarks, fingers, pinch_ratio, hist, stable
        )

        # Confidence gate — below minimum, downgrade to idle
        if conf < MIN_CONF.get(candidate, 0.60):
            candidate, conf = "idle", 0.0

        hist.vote_buffer.append(candidate)
        hist.conf_buffer.append(conf)

        # --- Temporal vote ---------------------------------------------
        mode_state, mode_count = _mode(hist.vote_buffer)
        if mode_count >= VOTE_COUNT:
            state = mode_state
        else:
            state = hist.last_state  # hold previous confirmed state

        # Report the average confidence of the frames that voted for
        # `state`, so a flicky 60% pointing doesn't inflate to 90%.
        conf_samples = [c for s, c in zip(hist.vote_buffer, hist.conf_buffer) if s == state]
        confidence = sum(conf_samples) / max(1, len(conf_samples))

        if DEBUG and state != hist.last_state:
            print(
                f"[gesture] hand={hand_index} "
                f"{hist.last_state} -> {state}  "
                f"conf={confidence:.2f} stable={stable} "
                f"fingers={fingers} pinch={pinch_ratio:.2f}"
            )

        hist.last_state = state
        hist.last_conf = confidence

        return GestureState(
            state=state,
            confidence=confidence,
            pinch_distance=pinch_ratio,
            fingertip=tip,
            stable=stable,
            fingers=fingers,
        )


# ----------------------------------------------------------------------
# Decision rules — pure function over the computed features
# ----------------------------------------------------------------------


def _pick_gesture(
    lm: list[Point],
    fingers: Tuple[bool, bool, bool, bool, bool],
    pinch_ratio: float,
    hist: _HandHistory,
    stable: bool,
) -> Tuple[str, float]:
    thumb, index, middle, ring, pinky = fingers
    n_extended = sum(fingers)

    # 1. Peace: index + middle up, ring + pinky curled. Strictly
    #    checked — thumb position is allowed to vary.
    if index and middle and not ring and not pinky:
        conf = 0.92 if not thumb else 0.87
        return ("peace", conf)

    # 2. Thumbs up: only thumb extended AND pointing upward.
    if thumb and not index and not middle and not ring and not pinky:
        if lm[THUMB_TIP][1] < lm[WRIST][1] - 0.08:
            return ("thumbs_up", 0.90)

    # 3. Pinch derivative (expand / compress) — only when thumb & index
    #    are both visible (extended). Require a sustained direction.
    if index and thumb and len(hist.pinch_trail) >= 6:
        d = hist.pinch_trail[-1] - hist.pinch_trail[-6]
        # Also check sign-consistency over recent samples so we don't
        # call "expand" on a pinch that just bounced outward for one frame.
        recent = list(hist.pinch_trail)[-5:]
        monotonic_up = all(b >= a - 0.01 for a, b in zip(recent, recent[1:]))
        monotonic_dn = all(b <= a + 0.01 for a, b in zip(recent, recent[1:]))
        if d > 0.16 and monotonic_up:
            return ("expand", min(0.95, 0.55 + d * 1.8))
        if d < -0.16 and monotonic_dn:
            return ("compress", min(0.95, 0.55 + abs(d) * 1.8))

    # 4. Pinch close — pinch is latched. Primary grab gesture.
    #    Index finger may or may not be "extended" (tip near thumb distorts
    #    the distance test) — we just need the pinch to be closed.
    if hist.pinch_latched:
        return ("pinch_close", 0.90)

    # 5. Pinch open — fingers visibly spread and thumb–index fanned wide.
    if index and thumb and pinch_ratio > 0.65 and n_extended >= 3:
        return ("pinch_open", 0.82)

    # 6. Open palm — all four long fingers extended.
    if index and middle and ring and pinky:
        vx = _wrist_vx(hist)
        if abs(vx) > 1.3:
            return ("swipe_delete", min(0.95, 0.62 + abs(vx) * 0.08))
        # Static open palm: not a triggerable action. Emit idle.
        return ("idle", 0.25)

    # 7. Pointing — ONLY index extended (thumb permitted slightly out).
    #    The "primary" gesture for cursor / sketch.
    if index and not middle and not ring and not pinky:
        conf = 0.90 if stable else 0.78
        return ("pointing", conf)

    # 8. Drag — closed fist with significant wrist translation.
    if n_extended == 0 or (n_extended == 1 and thumb):
        speed = _wrist_speed(hist)
        if speed > 0.6:
            return ("drag", min(0.95, 0.65 + speed * 0.12))
        # A still fist is ambiguous — stay idle.
        return ("idle", 0.30)

    return ("idle", 0.20)


# ----------------------------------------------------------------------
# Geometry helpers — small, pure, numpy-free
# ----------------------------------------------------------------------


def _distance(a: Point, b: Point) -> float:
    dx, dy = a[0] - b[0], a[1] - b[1]
    return math.sqrt(dx * dx + dy * dy)


def _hand_span(lm: list[Point]) -> float:
    """Reference scale — wrist to middle-finger MCP, used to make pinch
    distance invariant to how close the hand is to the camera."""
    return _distance(lm[WRIST], lm[MIDDLE_MCP])


def _fingers_extended(
    lm: list[Point],
) -> Tuple[bool, bool, bool, bool, bool]:
    """Classify each finger as extended or curled.

    For the four long fingers we combine two signals:

      (a) tip is farther from wrist than PIP joint — survives rotated
          hand orientations.
      (b) joint angle at PIP is close to straight — catches curled
          fingers where the tip happens to still be far from the wrist.

    A finger is "extended" if (a) AND (b) both vote yes. That's
    stricter than the old either/or check and noticeably reduces
    false-positive "pointing" when a fist is partially open.
    """

    def _long(tip: int, pip: int, mcp: int) -> bool:
        # Distance test
        a = _distance(lm[tip], lm[WRIST]) > _distance(lm[pip], lm[WRIST]) * 1.08
        if not a:
            return False
        # Joint angle test: cos between MCP→PIP and PIP→TIP. Straight ≈ 1.
        v1 = (lm[pip][0] - lm[mcp][0], lm[pip][1] - lm[mcp][1])
        v2 = (lm[tip][0] - lm[pip][0], lm[tip][1] - lm[pip][1])
        n1 = math.hypot(*v1)
        n2 = math.hypot(*v2)
        if n1 * n2 < 1e-6:
            return True
        cos_a = (v1[0] * v2[0] + v1[1] * v2[1]) / (n1 * n2)
        return cos_a > 0.25

    thumb = (
        _distance(lm[THUMB_TIP], lm[INDEX_MCP])
        > _distance(lm[THUMB_IP], lm[INDEX_MCP]) * 1.05
    )
    return (
        thumb,
        _long(INDEX_TIP, INDEX_PIP, INDEX_MCP),
        _long(MIDDLE_TIP, MIDDLE_PIP, MIDDLE_MCP),
        _long(RING_TIP, RING_PIP, RING_MCP),
        _long(PINKY_TIP, PINKY_PIP, PINKY_MCP),
    )


def _wrist_speed(hist: _HandHistory) -> float:
    if len(hist.wrist_trail) < 3:
        return 0.0
    x0, y0, t0 = hist.wrist_trail[0]
    x1, y1, t1 = hist.wrist_trail[-1]
    dt = max(1e-3, t1 - t0)
    return math.sqrt((x1 - x0) ** 2 + (y1 - y0) ** 2) / dt


def _wrist_vx(hist: _HandHistory) -> float:
    if len(hist.wrist_trail) < 3:
        return 0.0
    x0, _, t0 = hist.wrist_trail[0]
    x1, _, t1 = hist.wrist_trail[-1]
    dt = max(1e-3, t1 - t0)
    return (x1 - x0) / dt


def _is_stable(hist: _HandHistory) -> bool:
    """True when the index fingertip has held roughly still recently."""
    if len(hist.tip_trail) < STABLE_MIN_SAMPLES:
        return False
    xs = [p[0] for p in hist.tip_trail]
    ys = [p[1] for p in hist.tip_trail]
    mx = sum(xs) / len(xs)
    my = sum(ys) / len(ys)
    var = sum((x - mx) ** 2 + (y - my) ** 2 for x, y in zip(xs, ys)) / len(xs)
    return math.sqrt(var) < STABLE_POS_STD_MAX


def _mode(seq: Deque[str]) -> Tuple[str, int]:
    if not seq:
        return ("idle", 0)
    counts: dict[str, int] = {}
    for x in seq:
        counts[x] = counts.get(x, 0) + 1
    return max(counts.items(), key=lambda kv: kv[1])
