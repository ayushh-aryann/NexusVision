# NEXUS VISION

**Real-time AI vision studio** — object detection, hand tracking, air-drawing, and gesture-driven 3D scene manipulation, all in the browser.

Runs end-to-end out of the box, with or without the ML stack installed (a first-class mock backend keeps the UI exercised even on a fresh clone).

---

## Sections

| # | Section              | What you see                                                                                                                            |
|---|----------------------|-----------------------------------------------------------------------------------------------------------------------------------------|
| 1 | **Hero**             | Per-character blur-in headline, holographic display, tilted 21-point hand rig                                                          |
| 2 | **About**            | Pipeline diagram with flowing packets, 4 hover-tilt feature tiles                                                                      |
| 3 | **Detection Lab**    | YOLOv10 + CLIP in-browser feed, bounding boxes with tracking IDs, top-class breakdown, live FPS/latency HUD                             |
| 4 | **Sketch Studio**    | Index-finger air-drawing (stable-pose gated), Catmull-Rom smoothed strokes, velocity-tapered brush — explicit toolbar buttons for clear / save |
| 5 | **Gesture Arena**    | Pinch-to-grab, fist-to-pan, spread-to-scale, palm-swipe-to-delete manipulation of floating glass shapes in an animated SVG scene        |
| 6 | **Settings**         | 8 glass panels wiring 25+ live settings (camera, detection, hand, gesture, drawing, overlay, performance, export)                       |

Throughout: a 6-layer Three.js animated background, section-aware palette transitions, liquid-glass components, and keyboard-less navigation.

---

## Quickstart

```bash
# 1. Backend
cd backend
python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
python main.py                  # → http://localhost:8000

# 2. Frontend (separate terminal)
cd frontend
npm install
npm run dev                     # → http://localhost:3000
```

Open **http://localhost:3000** and scroll. The backend prints a line like `[NEXUS] Starting — detection_mode=auto`; if ML deps are missing it falls back to mock mode automatically.

### Optional — real ML

Uncomment the ML lines in `backend/requirements.txt` and reinstall:

```
ultralytics==8.2.0     # YOLOv10
mediapipe==0.10.14     # hand landmarks
opencv-python
numpy
Pillow
```

Without these, the backend generates synthetic detections and a smoothly-animated synthetic hand — enough to drive every UI animation, gesture, and stroke path end-to-end.

---

## Architecture

```
┌────────────────────────┐  JPEG frames (binary WS)   ┌────────────────────────┐
│ Next.js 14 · React 18  │ ─────────────────────────▶ │ FastAPI · uvicorn      │
│                        │                            │                        │
│ Three.js background    │ ◀───────────────────────── │ YOLO + MediaPipe       │
│ Zustand state          │  JSON payload (detections, │ Kalman smoothing       │
│ Framer Motion          │   hands, gestures, FPS)    │ Gesture state machine  │
└────────────────────────┘                            └────────────────────────┘
```

### Key modules

**Frontend**

- `components/background/` — Three.js layers: nebula cloud (snoise + fbm), aurora ribbons (vertex-wave), particle field (mouse-repulsion shader), light streaks, DOM cursor glow
- `components/ui/` — `GlassPanel`, `GlassButton`, `GlassSlider`, `GlassToggle`, `GlassSelect`, `GlassBadge`, `HoverTiltCard` (cursor-following specular)
- `components/detection/` — video feed, bbox overlay with scan line, stats, controls
- `components/gesture/` — `HandOverlay` (21-point skeleton on HiDPI canvas), `GestureDisplay` panel
- `components/gesture/arena/` — `ArenaScene`, `ArenaObject` (5 shape kinds), `ArenaHUD`
- `components/drawing/` — `StrokeRenderer` (Catmull-Rom densification + velocity-taper), `SketchCanvas`, `BrushSettings`
- `components/sections/` — one per scroll section
- `hooks/` — `useCamera`, `useWebSocket` (exponential backoff), `useDetectionStream` (serialized send/reply), `useGestureActions` (gesture → arena mutations)
- `lib/strokeSmoother.ts` — centripetal Catmull-Rom + Ramer-Douglas-Peucker
- `lib/gestureStateMachine.ts` — canonical gesture registry + rolling history
- `lib/arenaStore.ts` — Zustand store for gesture-arena scene
- `store/appStore.ts` — active section + per-section palette (drives the background)
- `store/settingsStore.ts` — 25 settings, pushed to backend over WS on change

**Backend**

- `pipelines/detection_pipeline.py` — YOLO (with mock fallback) + CLIP + rolling FPS window
- `pipelines/hand_pipeline.py` — MediaPipe Hands + Kalman smoothing + gesture classifier (with synthetic hand mock)
- `models/yolo_detector.py` — `YoloDetector` with real/mock paths
- `models/gesture_classifier.py` — 11-state rule-based gesture machine
- `models/clip_expander.py` — CLIP open-vocabulary stub
- `utils/kalman_filter.py` — constant-velocity 2D Kalman bank
- `utils/frame_processor.py` — JPEG decode w/ OpenCV → PIL → SOF-header fallback chain
- `utils/result_serializer.py` — WS payload dataclasses
- `websocket_handler.py` — per-client pipeline state, config live-push, ping/pong
- `main.py` — app entry, REST status, WS mount

### Gesture vocabulary

Classifier emits one of: `idle`, `pointing`, `pinch_close`, `pinch_open`, `compress`, `expand`, `drag`, `swipe_delete`, `peace`, `thumbs_up`. `drawing` remains in the frontend type union for UI labelling but is never emitted by the backend — sketching is triggered by `pointing`.

`idle` is the explicit "no confident gesture detected" state — classifier returns it any time the rolling vote, hysteresis, or confidence gates aren't satisfied, and the UI surfaces it verbatim rather than triggering anything.

Bindings in the **Gesture Arena**:

| Gesture        | Action                                          |
|----------------|-------------------------------------------------|
| pointing       | move fingertip cursor                            |
| pinch_close    | grab nearest object + move with fingertip       |
| (release pinch)| drop held object                                 |
| pinch_open     | spawn a new object at the fingertip             |
| drag           | pan the camera (closed fist, drifted)           |
| expand         | scale selected up (stable-gated)                 |
| compress       | scale selected down (stable-gated)               |
| swipe_delete   | delete selected (open palm, fast horizontal)    |
| peace          | reset camera                                     |
| thumbs_up      | **no action** (display only)                    |

In the **Sketch Studio**: the index fingertip IS the brush — raise it to draw, lower it to stop. Clear and Save are explicit toolbar buttons; Save is hard-disabled on an empty canvas so empty PNGs can't be produced. No gesture triggers a save, clear, undo, or any other canvas mutation.

---

## Design system

Typography: **Syne** (display), **DM Sans** (body), **JetBrains Mono** (data).

Palette shifts per-section — the shader background and component tones drift from violet (hero) → emerald (about) → blue (detection) → lavender (sketch) → emerald (arena) → slate (settings).

All interactive surfaces use the liquid-glass treatment (backdrop blur + rim highlight + specular gradient), and every state change animates — if something can move, it moves; if something can glow, it glows.

---

## Project status

| Stage | Scope                                                               | Status |
|-------|---------------------------------------------------------------------|--------|
| 1     | Design system, Three.js background, navigation, Hero, About         | ✅     |
| 2     | UI library, Settings with 25 settings                               | ✅     |
| 3     | Detection pipeline (YOLO + mock fallback), WS streaming, DetectionLab | ✅   |
| 4     | MediaPipe hands, Kalman filter, gesture classifier, Sketch Studio   | ✅     |
| 5     | Gesture Arena (manipulation scene), gesture → action bindings       | ✅     |

---

## License

MIT (yours to tune).
