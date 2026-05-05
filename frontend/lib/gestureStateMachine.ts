/**
 * Client-side gesture helpers.
 *
 * The authoritative classifier runs on the backend (see
 * `backend/models/gesture_classifier.py`). On the frontend we keep:
 *   - a canonical gesture registry with display metadata (icon, colour,
 *     description) for UI rendering
 *   - `GestureHistory` — a small rolling buffer for UX niceties like
 *     ignoring single-frame flickers before showing a gesture toast
 */

import type { GestureName } from './types';

export interface GestureMeta {
  name: GestureName;
  label: string;
  description: string;
  color: string;        // accent colour
  accent: string;       // soft background
  glyph: string;        // emoji / symbol fallback for compact displays
}

export const GESTURES: Record<GestureName, GestureMeta> = {
  idle: {
    name: 'idle',
    label: 'No gesture',
    description: 'No confident gesture detected',
    color: '#9ca3af',
    accent: 'rgba(156,163,175,0.15)',
    glyph: '·',
  },
  pointing: {
    name: 'pointing',
    label: 'Pointing',
    description: 'Only index finger extended',
    color: '#67e8f9',
    accent: 'rgba(103,232,249,0.15)',
    glyph: '☝',
  },
  drawing: {
    // Not emitted by the backend — kept for type-union compatibility
    // and used locally by the SketchCanvas as a "currently inking" label.
    name: 'drawing',
    label: 'Drawing',
    description: 'Inking with index fingertip',
    color: '#a78bfa',
    accent: 'rgba(167,139,250,0.15)',
    glyph: '✎',
  },
  pinch_open: {
    name: 'pinch_open',
    label: 'Open Hand',
    description: 'Fingers fanned, thumb–index wide apart',
    color: '#6ee7b7',
    accent: 'rgba(110,231,183,0.15)',
    glyph: '◯',
  },
  pinch_close: {
    name: 'pinch_close',
    label: 'Pinch',
    description: 'Thumb tip touching index tip',
    color: '#fbbf24',
    accent: 'rgba(251,191,36,0.15)',
    glyph: '●',
  },
  compress: {
    name: 'compress',
    label: 'Compress',
    description: 'Thumb–index closing',
    color: '#f472b6',
    accent: 'rgba(244,114,182,0.15)',
    glyph: '⊟',
  },
  expand: {
    name: 'expand',
    label: 'Expand',
    description: 'Thumb–index spreading apart',
    color: '#c4b5fd',
    accent: 'rgba(196,181,253,0.15)',
    glyph: '⊞',
  },
  drag: {
    name: 'drag',
    label: 'Fist',
    description: 'Closed fist moving across frame',
    color: '#fb7185',
    accent: 'rgba(251,113,133,0.15)',
    glyph: '✊',
  },
  swipe_delete: {
    name: 'swipe_delete',
    label: 'Swipe',
    description: 'Open palm moving fast horizontally',
    color: '#fda4af',
    accent: 'rgba(253,164,175,0.18)',
    glyph: '⟿',
  },
  thumbs_up: {
    // No longer wired to any action. Left in the vocabulary so the
    // live gesture display can still label it if the classifier fires.
    name: 'thumbs_up',
    label: 'Thumbs Up',
    description: 'Thumb up (no action)',
    color: '#86efac',
    accent: 'rgba(134,239,172,0.18)',
    glyph: '👍',
  },
  peace: {
    name: 'peace',
    label: 'Peace',
    description: 'Index and middle fingers up',
    color: '#fde68a',
    accent: 'rgba(253,230,138,0.18)',
    glyph: '✌',
  },
};

export function gestureMeta(name: string | undefined | null): GestureMeta {
  if (!name) return GESTURES.idle;
  return GESTURES[name as GestureName] ?? GESTURES.idle;
}

// ---------------------------------------------------------------------
// Rolling history — per-client UX smoothing
// ---------------------------------------------------------------------

export class GestureHistory {
  private buf: GestureName[] = [];
  private lastConfirmed: GestureName = 'idle';
  private lastConfirmedAt = 0;
  private readonly capacity: number;
  private readonly confirmCount: number;

  constructor(capacity = 6, confirmCount = 3) {
    this.capacity = capacity;
    this.confirmCount = confirmCount;
  }

  push(name: GestureName, tMs: number): { state: GestureName; justChanged: boolean } {
    this.buf.push(name);
    if (this.buf.length > this.capacity) this.buf.shift();

    const counts = new Map<GestureName, number>();
    for (const n of this.buf) counts.set(n, (counts.get(n) ?? 0) + 1);

    let best: GestureName = this.lastConfirmed;
    let bestCount = 0;
    for (const [n, c] of counts) {
      if (c > bestCount) {
        best = n;
        bestCount = c;
      }
    }

    if (bestCount >= this.confirmCount && best !== this.lastConfirmed) {
      this.lastConfirmed = best;
      this.lastConfirmedAt = tMs;
      return { state: best, justChanged: true };
    }
    return { state: this.lastConfirmed, justChanged: false };
  }

  get state(): GestureName {
    return this.lastConfirmed;
  }

  get lastChangeAt(): number {
    return this.lastConfirmedAt;
  }

  reset() {
    this.buf = [];
    this.lastConfirmed = 'idle';
    this.lastConfirmedAt = 0;
  }
}

// MediaPipe hand connections (pairs of landmark indices forming bones)
// Used by HandOverlay to draw the skeleton
export const HAND_CONNECTIONS: Array<[number, number]> = [
  // Thumb
  [0, 1], [1, 2], [2, 3], [3, 4],
  // Index
  [0, 5], [5, 6], [6, 7], [7, 8],
  // Middle
  [5, 9], [9, 10], [10, 11], [11, 12],
  // Ring
  [9, 13], [13, 14], [14, 15], [15, 16],
  // Pinky
  [13, 17], [17, 18], [18, 19], [19, 20],
  // Palm
  [0, 17],
];

export const LANDMARK_NAMES = [
  'WRIST',
  'THUMB_CMC', 'THUMB_MCP', 'THUMB_IP', 'THUMB_TIP',
  'INDEX_MCP', 'INDEX_PIP', 'INDEX_DIP', 'INDEX_TIP',
  'MIDDLE_MCP', 'MIDDLE_PIP', 'MIDDLE_DIP', 'MIDDLE_TIP',
  'RING_MCP', 'RING_PIP', 'RING_DIP', 'RING_TIP',
  'PINKY_MCP', 'PINKY_PIP', 'PINKY_DIP', 'PINKY_TIP',
];
