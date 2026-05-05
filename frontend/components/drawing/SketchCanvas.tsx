'use client';

/**
 * SketchCanvas — the air-drawing surface.
 *
 * Sketching is *entirely* index-finger-driven. The backend emits
 * ``pointing`` when only the index finger is extended and reports a
 * ``stable`` flag when the fingertip has held roughly still. Those two
 * signals plus a confidence threshold decide whether we draw.
 *
 * There is NO gesture-triggered saving, clearing, or any other side
 * effect. Clear / save / undo / redo all happen through explicit button
 * clicks on the toolbar. Saving an empty canvas is prevented at the
 * imperative-handle layer.
 *
 * Rendering loop:
 *   - Incoming frames from the backend arrive at ~15-30 Hz. We don't
 *     draw straight off them — a RAF loop runs at display rate and
 *     low-pass-filters the latest fingertip position, then samples
 *     that smoothed position into the active stroke. This hides the
 *     inter-frame jitter that otherwise breaks strokes into fragments.
 *
 *   - To start a stroke we require: gesture is ``pointing`` (or a
 *     pointed-pinch), confidence ≥ threshold, and at least N frames
 *     of pointing have arrived. This eliminates one-frame flickers
 *     that would otherwise create tiny dot artefacts.
 */

import {
  forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState,
} from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useSettings, type SmoothingMode } from '@/store/settingsStore';
import type { HandResult } from '@/lib/types';
import { renderCanvas, type Stroke } from './StrokeRenderer';
import type { BrushTool } from './BrushSettings';
import type { Point } from '@/lib/strokeSmoother';

const SMOOTHING_MAP: Record<SmoothingMode, Stroke['smoothing']> = {
  none: 'none',
  low: 'low',
  medium: 'medium',
  high: 'high',
};

// --- Drawing thresholds ------------------------------------------------

/** Minimum gesture confidence before we will ink. */
const DRAW_CONF_MIN = 0.70;

/** Frames of pointing required before we commit to drawing. Keeps
 *  brief flickers from producing stray dots. */
const DRAW_PRIME_FRAMES = 2;

/** If the "drawable" signal drops for less than this, we do NOT commit
 *  the stroke — the user probably just blinked out of frame for a
 *  frame or two and we want the line to stay continuous. */
const COMMIT_GRACE_MS = 180;

/** Low-pass coefficient for the displayed fingertip. 0 = no smoothing
 *  (instant), 1 = no motion. ~0.65 gives a nice stabilised pointer. */
const TIP_SMOOTHING = 0.65;

/** Minimum normalised distance between two consecutive stroke samples
 *  — prevents duplicate dense samples from the RAF loop. */
const SAMPLE_MIN_DELTA = 0.0015;

// -----------------------------------------------------------------------

export interface SketchCanvasHandle {
  undo: () => void;
  redo: () => void;
  clear: () => void;
  exportPNG: () => void;
  canUndo: boolean;
  canRedo: boolean;
  strokeCount: number;
}

interface SketchCanvasProps {
  hand: HandResult | null;
  color: string;
  tool: BrushTool;
  onStateChange?: (state: {
    canUndo: boolean;
    canRedo: boolean;
    strokeCount: number;
  }) => void;
}

export const SketchCanvas = forwardRef<SketchCanvasHandle, SketchCanvasProps>(
  function SketchCanvas({ hand, color, tool, onStateChange }, ref) {
    const containerRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const sizeRef = useRef({ w: 0, h: 0, dpr: 1 });

    const s = useSettings();

    // Committed strokes / redo buffer / in-progress stroke
    const strokesRef = useRef<Stroke[]>([]);
    const redoRef = useRef<Stroke[]>([]);
    const liveRef = useRef<Stroke | null>(null);
    const nextIdRef = useRef(1);

    // Target fingertip (latest from backend) vs. displayed fingertip
    // (RAF-smoothed toward target). We ink from the displayed one.
    const targetTipRef = useRef<{ x: number; y: number } | null>(null);
    const displayTipRef = useRef<{ x: number; y: number } | null>(null);

    // Drawable = gesture + confidence + priming frames pass
    const drawableRef = useRef(false);
    const pointingFramesRef = useRef(0);
    const lastDrawableAtRef = useRef(0);

    const [tick, setTick] = useState(0);
    const rerender = useCallback(() => setTick((t) => t + 1), []);

    // --- Sizing ---
    useEffect(() => {
      const el = containerRef.current;
      const canvas = canvasRef.current;
      if (!el || !canvas) return;
      const ro = new ResizeObserver(() => {
        const { width, height } = el.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        sizeRef.current = { w: width, h: height, dpr };
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        const ctx = canvas.getContext('2d');
        if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        rerender();
      });
      ro.observe(el);
      return () => ro.disconnect();
    }, [rerender]);

    // --- Report state up ---
    useEffect(() => {
      onStateChange?.({
        canUndo: strokesRef.current.length > 0,
        canRedo: redoRef.current.length > 0,
        strokeCount: strokesRef.current.length,
      });
    }, [tick, onStateChange]);

    // --- Ingest hand updates -------------------------------------------
    //
    // This effect runs whenever a new backend payload arrives. We don't
    // append to the stroke here — we just update ``targetTipRef`` and
    // the drawable gate. The RAF loop below is what actually inks.
    useEffect(() => {
      if (!hand) {
        targetTipRef.current = null;
        displayTipRef.current = null;
        drawableRef.current = false;
        pointingFramesRef.current = 0;
        return;
      }

      targetTipRef.current = { x: hand.fingertip.x, y: hand.fingertip.y };
      if (!displayTipRef.current) {
        displayTipRef.current = { ...targetTipRef.current };
      }

      const state = hand.gesture.state;
      const conf = hand.gesture.confidence ?? 0;
      // "Pointing" is the primary sketch gesture. pinch_close also
      // counts (user pinched while pointing — some people draw that way).
      const isSketchPose = state === 'pointing' || state === 'pinch_close';
      const confident = conf >= DRAW_CONF_MIN;
      // Backend reports ``stable`` once the fingertip variance has
      // settled. We prefer stable frames but don't strictly require
      // them — otherwise fast strokes would never ink. We DO require
      // stability to *initiate* a stroke (handled via priming counter).
      const stable = hand.gesture.stable !== false;

      if (isSketchPose && confident) {
        pointingFramesRef.current += 1;
      } else {
        pointingFramesRef.current = 0;
      }

      const primed = pointingFramesRef.current >= DRAW_PRIME_FRAMES;
      const shouldDraw = isSketchPose && confident && (primed || drawableRef.current);
      // Require ``stable`` on the very first transition into drawable,
      // so we don't start a stroke while the hand is still arriving.
      const enteringDrawable = shouldDraw && !drawableRef.current;
      drawableRef.current = enteringDrawable ? stable && shouldDraw : shouldDraw;

      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hand?.gesture.state, hand?.gesture.confidence, hand?.gesture.stable,
        hand?.fingertip.x, hand?.fingertip.y]);

    // --- RAF loop: smooth pointer + ink + repaint ---------------------
    useEffect(() => {
      let raf = 0;
      let last = performance.now();

      const tickLoop = () => {
        const now = performance.now();
        const target = targetTipRef.current;
        const display = displayTipRef.current;

        // Low-pass toward target. Frame-rate independent: treat
        // TIP_SMOOTHING as the per-16.7ms retained weight, scale it
        // for the real dt.
        if (target && display) {
          const dt = now - last;
          const k = Math.pow(TIP_SMOOTHING, dt / 16.7);
          display.x = display.x * k + target.x * (1 - k);
          display.y = display.y * k + target.y * (1 - k);
        }
        last = now;

        const drawable = drawableRef.current;
        if (drawable && display) {
          appendToLive(display);
          lastDrawableAtRef.current = now;
        } else if (liveRef.current) {
          // Keep the stroke alive during short drop-outs. Only commit
          // once we've been *not* drawable for longer than the grace.
          if (now - lastDrawableAtRef.current > COMMIT_GRACE_MS) {
            commitLive();
            rerender();
          }
        }

        paint();
        raf = requestAnimationFrame(tickLoop);
      };

      raf = requestAnimationFrame(tickLoop);
      return () => cancelAnimationFrame(raf);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [color, tool, s.defaultBrushSize, s.strokeSmoothing,
        s.pressureSensitivity, s.canvasDotGrid]);

    // --- Imperative handle for toolbar ---
    useImperativeHandle(ref, () => ({
      undo,
      redo,
      clear,
      exportPNG,
      canUndo: strokesRef.current.length > 0,
      canRedo: redoRef.current.length > 0,
      strokeCount: strokesRef.current.length,
    }), [tick]); // eslint-disable-line react-hooks/exhaustive-deps

    // ------------------------------------------------------------------
    // Stroke ops
    // ------------------------------------------------------------------

    function appendToLive(p: { x: number; y: number }) {
      const point: Point = { x: p.x, y: p.y, t: performance.now() };

      if (!liveRef.current) {
        liveRef.current = {
          id: nextIdRef.current++,
          color,
          width: s.defaultBrushSize,
          points: [point],
          tool,
          smoothing: SMOOTHING_MAP[s.strokeSmoothing],
          velocityTaper: s.pressureSensitivity,
        };
        redoRef.current = []; // any new stroke invalidates redo
        return;
      }

      const pts = liveRef.current.points;
      const lastPt = pts[pts.length - 1];
      if (lastPt && Math.hypot(lastPt.x - point.x, lastPt.y - point.y) < SAMPLE_MIN_DELTA) {
        return;
      }
      pts.push(point);
    }

    function commitLive() {
      const live = liveRef.current;
      if (!live) return;
      // Drop strokes that are too short to be meaningful. The RAF loop
      // plus priming makes stray dots rare, but this is the final guard.
      if (live.points.length < 3) {
        liveRef.current = null;
        return;
      }
      strokesRef.current.push(live);
      liveRef.current = null;
    }

    function undo() {
      if (liveRef.current) {
        liveRef.current = null;
        rerender();
        return;
      }
      const last = strokesRef.current.pop();
      if (last) {
        redoRef.current.push(last);
        rerender();
      }
    }

    function redo() {
      const popped = redoRef.current.pop();
      if (popped) {
        strokesRef.current.push(popped);
        rerender();
      }
    }

    function clear() {
      if (strokesRef.current.length === 0 && !liveRef.current) return;
      redoRef.current = strokesRef.current.concat(redoRef.current);
      strokesRef.current = [];
      liveRef.current = null;
      rerender();
    }

    /** Export PNG — explicit button click only, and refuses to export
     *  an empty canvas (prevents zero-content downloads). */
    function exportPNG() {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const nonEmpty =
        strokesRef.current.length > 0 ||
        (liveRef.current?.points.length ?? 0) >= 3;
      if (!nonEmpty) {
        console.warn('[sketch] refusing to export empty canvas');
        return;
      }
      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `nexus-sketch-${Date.now()}.png`;
      a.click();
    }

    // --- Paint --------------------------------------------------------
    function paint() {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const { w, h } = sizeRef.current;
      if (w === 0) return;

      const cursor = displayTipRef.current;
      renderCanvas(ctx, w, h, strokesRef.current, {
        dotGrid: s.canvasDotGrid,
        dotGridSize: 32,
        dotGridColor: 'rgba(167,139,250,0.08)',
        liveStroke: liveRef.current,
        cursor: cursor
          ? { x: cursor.x, y: cursor.y, color, active: drawableRef.current }
          : null,
      });
    }

    // ------------------------------------------------------------------

    const inking = drawableRef.current && !!liveRef.current;
    const stateLabel = hand
      ? hand.gesture.state === 'idle'
        ? 'NO CONFIDENT GESTURE'
        : hand.gesture.state.replace(/_/g, ' ').toUpperCase()
      : 'NO HAND';

    return (
      <div
        ref={containerRef}
        className="relative w-full h-full rounded-2xl overflow-hidden"
        style={{
          background:
            'radial-gradient(ellipse at 30% 20%, rgba(167,139,250,0.06), transparent 60%), linear-gradient(180deg, #05050e 0%, #08081a 100%)',
          border: '1px solid rgba(255,255,255,0.06)',
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.04)',
        }}
      >
        <canvas ref={canvasRef} className="absolute inset-0" />

        {/* Live state pill — top-left */}
        <div className="absolute top-3 left-3 flex items-center gap-2 z-10">
          <AnimatePresence mode="wait">
            <motion.div
              key={inking ? 'inking' : stateLabel}
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2 }}
              className="flex items-center gap-1.5 font-mono text-[9px] tracking-[0.2em] px-2.5 py-1 rounded"
              style={{
                background: inking
                  ? 'rgba(167,139,250,0.18)'
                  : 'rgba(0,0,0,0.6)',
                color: inking ? '#c4b5fd' : 'rgba(255,255,255,0.65)',
                border: inking
                  ? '1px solid rgba(167,139,250,0.4)'
                  : '1px solid rgba(255,255,255,0.08)',
                backdropFilter: 'blur(8px)',
              }}
            >
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{
                  background: inking ? '#a78bfa' : 'rgba(255,255,255,0.4)',
                  boxShadow: inking ? '0 0 6px #a78bfa' : undefined,
                }}
              />
              {inking ? 'INKING' : stateLabel}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Stroke count — bottom-right */}
        <div className="absolute bottom-3 right-3 flex items-center gap-2 z-10">
          <span
            className="font-mono text-[9px] tracking-[0.2em] px-2 py-1 rounded"
            style={{
              background: 'rgba(0,0,0,0.55)',
              color: 'rgba(255,255,255,0.5)',
              backdropFilter: 'blur(8px)',
            }}
          >
            {strokesRef.current.length + (liveRef.current ? 1 : 0)} STROKES
          </span>
        </div>
      </div>
    );
  },
);
