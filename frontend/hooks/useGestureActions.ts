'use client';

/**
 * useGestureActions — maps a live ``HandResult`` stream to arena scene
 * mutations.
 *
 * Design (post-refinement):
 *
 *   Pinch (thumb–index touching)
 *     Rising edge:  hit-test under the fingertip, SELECT nearest object
 *                   if any, enter "holding" mode.
 *     While held:   move the selected object by the fingertip delta
 *                   (smoothed). If nothing was grabbed, pinch does
 *                   nothing — it will not grab through empty space.
 *     Falling edge: release (keep selection, but stop moving). This
 *                   is the "open hand to drop" feel users expect.
 *
 *   Fist + motion (``drag``)
 *     Pans the camera. Only active while the gesture is confident
 *     and the hand is actually translating.
 *
 *   Open-palm swipe (``swipe_delete``)
 *     One-shot: delete the currently selected object.
 *
 *   Pinch-open / fingers fanned (``pinch_open``)
 *     One-shot: spawn a new object at the fingertip.
 *
 *   Expand / compress
 *     Scale the selected object. Gated by ``stable`` so we don't
 *     accidentally zoom on a shaky frame.
 *
 *   Peace
 *     One-shot: reset the camera.
 *
 * All one-shots use rising-edge detection plus a per-action cooldown
 * and confidence floor so a gesture held across many frames does not
 * re-fire. Thumbs-up is intentionally NOT mapped to any action.
 *
 * The fingertip is low-pass-smoothed before being used for movement
 * so backend jitter doesn't translate into jumpy objects.
 */

import { useEffect, useRef } from 'react';
import { useArena, hitTest } from '@/lib/arenaStore';
import type { HandResult } from '@/lib/types';

interface Options {
  hand: HandResult | null;
  /** Set to false to suspend all gesture→action mapping. */
  enabled?: boolean;
}

// --- Tunables -----------------------------------------------------------

const ONESHOT_COOLDOWN_MS = 1500;

/** Confidence floors per one-shot action. One-shots are destructive
 *  (spawn/delete/reset) so we err on the cautious side. */
const ONESHOT_CONF: Record<string, number> = {
  pinch_open:   0.75,
  swipe_delete: 0.80,
  peace:        0.75,
};

/** Confidence floor for continuous (frame-by-frame) actions. */
const CONTINUOUS_CONF_MIN = 0.65;

/** Radius (normalized) for pinch-to-grab hit-test — the user doesn't
 *  need to land precisely on the object center. */
const GRAB_RADIUS = 0.14;

/** Smoothing for the fingertip used in drag operations. Higher = more
 *  damping. 0 = raw, 1 = never move. */
const TIP_DAMPING = 0.55;

// -----------------------------------------------------------------------

export function useGestureActions({ hand, enabled = true }: Options) {
  const spawn = useArena((s) => s.spawn);
  const removeSelected = useArena((s) => s.removeSelected);
  const select = useArena((s) => s.select);
  const moveSelected = useArena((s) => s.moveSelected);
  const scaleSelected = useArena((s) => s.scaleSelected);
  const pan = useArena((s) => s.pan);
  const resetCamera = useArena((s) => s.resetCamera);
  const markAction = useArena((s) => s.markAction);

  const smoothedTipRef = useRef<{ x: number; y: number } | null>(null);
  const lastSmoothedRef = useRef<{ x: number; y: number } | null>(null);
  const prevStateRef = useRef<string>('idle');
  const holdingRef = useRef(false);
  const lastOneshotAtRef = useRef<Record<string, number>>({});

  useEffect(() => {
    if (!enabled || !hand) {
      smoothedTipRef.current = null;
      lastSmoothedRef.current = null;
      prevStateRef.current = 'idle';
      holdingRef.current = false;
      return;
    }

    const state = hand.gesture.state;
    const conf = hand.gesture.confidence ?? 0;
    const stable = hand.gesture.stable !== false;
    const now = performance.now();

    // --- Fingertip smoothing -----------------------------------------
    const rawTip = { x: hand.fingertip.x, y: hand.fingertip.y };
    if (!smoothedTipRef.current) smoothedTipRef.current = { ...rawTip };
    const sTip = smoothedTipRef.current;
    sTip.x = sTip.x * TIP_DAMPING + rawTip.x * (1 - TIP_DAMPING);
    sTip.y = sTip.y * TIP_DAMPING + rawTip.y * (1 - TIP_DAMPING);

    const prev = prevStateRef.current;
    const lastSmoothed = lastSmoothedRef.current ?? sTip;
    const dx = sTip.x - lastSmoothed.x;
    const dy = sTip.y - lastSmoothed.y;
    const confident = conf >= CONTINUOUS_CONF_MIN;

    // --- Continuous: pinch = grab & drag -----------------------------
    if (state === 'pinch_close' && confident) {
      if (prev !== 'pinch_close') {
        // Rising edge: attempt grab. If nothing nearby, we stay
        // unselected and do nothing — pinch through empty air is a
        // no-op, which is what most users expect.
        const { objects } = useArena.getState();
        const hit = hitTest(objects, sTip.x, sTip.y, GRAB_RADIUS);
        if (hit) {
          select(hit.id);
          holdingRef.current = true;
          markAction('GRAB');
        } else {
          holdingRef.current = false;
        }
      }
      if (holdingRef.current && (Math.abs(dx) + Math.abs(dy) > 1e-4)) {
        moveSelected(dx, dy);
      }
    }

    // --- Falling edge: release ---------------------------------------
    if (prev === 'pinch_close' && state !== 'pinch_close') {
      if (holdingRef.current) {
        markAction('RELEASE');
        holdingRef.current = false;
      }
    }

    // --- Continuous: fist drag = pan camera --------------------------
    if (state === 'drag' && confident) {
      if (Math.abs(dx) + Math.abs(dy) > 1e-4) {
        pan(dx * 0.5, dy * 0.5);
      }
    }

    // --- Continuous: scale (gated on stable to avoid flicker-scale) --
    if (stable && confident) {
      if (state === 'expand') {
        scaleSelected(1 + 0.025);
      } else if (state === 'compress') {
        scaleSelected(1 - 0.025);
      }
    }

    // --- One-shot transitions (rising edge + cooldown + conf floor) --
    if (state !== prev) {
      const lastAt = lastOneshotAtRef.current[state] ?? 0;
      const cooldownOk = now - lastAt > ONESHOT_COOLDOWN_MS;

      if (state === 'pinch_open' && cooldownOk && conf >= ONESHOT_CONF.pinch_open) {
        spawn({ x: sTip.x, y: sTip.y });
        lastOneshotAtRef.current[state] = now;
      } else if (state === 'swipe_delete' && cooldownOk && conf >= ONESHOT_CONF.swipe_delete) {
        // removeSelected is a no-op when nothing is selected.
        removeSelected();
        lastOneshotAtRef.current[state] = now;
      } else if (state === 'peace' && cooldownOk && conf >= ONESHOT_CONF.peace) {
        resetCamera();
        markAction('RESET CAMERA');
        lastOneshotAtRef.current[state] = now;
      }
      // thumbs_up intentionally does nothing.
    }

    lastSmoothedRef.current = { ...sTip };
    prevStateRef.current = state;
  }, [
    hand,
    enabled,
    spawn, removeSelected, select, moveSelected, scaleSelected,
    pan, resetCamera, markAction,
  ]);
}
