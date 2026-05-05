'use client';

/**
 * Arena store — state of the Gesture Control scene.
 *
 * Objects float in a normalized [0..1] canvas (so everything is
 * resolution-independent). Selection & camera (pan/zoom) are tracked
 * separately and driven by the gesture→action hook.
 *
 * Deliberately small: the scene is primarily visual; we keep logic
 * minimal so it's easy to reason about during live demos.
 */

import { create } from 'zustand';

export type ShapeKind = 'crystal' | 'orb' | 'cube' | 'ring' | 'shard';

export interface ArenaObject {
  id: string;
  kind: ShapeKind;
  x: number;         // center, normalized [0..1]
  y: number;
  scale: number;     // relative
  rotation: number;  // radians
  color: string;
  bornAt: number;    // ms — used for spawn animation
  hue: number;       // 0..360 (used by shader-ish shape fills)
}

export interface ArenaCamera {
  panX: number;      // normalized offset
  panY: number;
  zoom: number;      // 1 = default
}

interface ArenaState {
  objects: ArenaObject[];
  selectedId: string | null;
  camera: ArenaCamera;
  lastActionLabel: string | null;
  lastActionAt: number;

  // Actions
  spawn: (at: { x: number; y: number }, kind?: ShapeKind, color?: string) => void;
  removeSelected: () => void;
  removeAll: () => void;
  select: (id: string | null) => void;
  moveSelected: (dx: number, dy: number) => void;
  scaleSelected: (factor: number) => void;
  rotateSelected: (delta: number) => void;
  pan: (dx: number, dy: number) => void;
  zoom: (factor: number) => void;
  resetCamera: () => void;
  markAction: (label: string) => void;
  reset: () => void;
}

const DEFAULT_CAMERA: ArenaCamera = { panX: 0, panY: 0, zoom: 1 };

const SHAPE_CYCLE: ShapeKind[] = ['crystal', 'orb', 'cube', 'ring', 'shard'];
const PALETTE = [
  '#a78bfa', '#67e8f9', '#6ee7b7', '#fbbf24',
  '#f472b6', '#c4b5fd', '#fb7185', '#fde68a',
];

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

function seedObjects(): ArenaObject[] {
  // A few starter shapes so the scene doesn't feel empty before a gesture
  const now = performance.now();
  const items: ArenaObject[] = [];
  for (let i = 0; i < 5; i++) {
    const kind = SHAPE_CYCLE[i % SHAPE_CYCLE.length];
    const color = PALETTE[i % PALETTE.length];
    items.push({
      id: uid(),
      kind,
      x: 0.25 + (i / 5) * 0.5,
      y: 0.35 + 0.12 * Math.sin(i * 1.7),
      scale: 0.8 + (i % 3) * 0.15,
      rotation: (i / 5) * Math.PI,
      color,
      bornAt: now - i * 100,
      hue: (i * 73) % 360,
    });
  }
  return items;
}

export const useArena = create<ArenaState>((set, get) => ({
  objects: seedObjects(),
  selectedId: null,
  camera: DEFAULT_CAMERA,
  lastActionLabel: null,
  lastActionAt: 0,

  spawn: (at, kind, color) => {
    const n = get().objects.length;
    const k = kind ?? SHAPE_CYCLE[n % SHAPE_CYCLE.length];
    const c = color ?? PALETTE[Math.floor(Math.random() * PALETTE.length)];
    const o: ArenaObject = {
      id: uid(),
      kind: k,
      x: clamp01(at.x),
      y: clamp01(at.y),
      scale: 0.9 + Math.random() * 0.4,
      rotation: Math.random() * Math.PI * 2,
      color: c,
      bornAt: performance.now(),
      hue: Math.floor(Math.random() * 360),
    };
    set((state) => ({
      objects: [...state.objects, o],
      selectedId: o.id,
      lastActionLabel: 'SPAWN',
      lastActionAt: performance.now(),
    }));
  },

  removeSelected: () => {
    const { selectedId } = get();
    if (!selectedId) return;
    set((state) => ({
      objects: state.objects.filter((o) => o.id !== selectedId),
      selectedId: null,
      lastActionLabel: 'DELETE',
      lastActionAt: performance.now(),
    }));
  },

  removeAll: () =>
    set({
      objects: [],
      selectedId: null,
      lastActionLabel: 'CLEAR ALL',
      lastActionAt: performance.now(),
    }),

  select: (id) => set({ selectedId: id }),

  moveSelected: (dx, dy) => {
    const { selectedId } = get();
    if (!selectedId) return;
    set((state) => ({
      objects: state.objects.map((o) =>
        o.id === selectedId
          ? { ...o, x: clamp01(o.x + dx), y: clamp01(o.y + dy) }
          : o,
      ),
    }));
  },

  scaleSelected: (factor) => {
    const { selectedId } = get();
    if (!selectedId) return;
    set((state) => ({
      objects: state.objects.map((o) =>
        o.id === selectedId
          ? { ...o, scale: Math.max(0.3, Math.min(3.0, o.scale * factor)) }
          : o,
      ),
    }));
  },

  rotateSelected: (delta) => {
    const { selectedId } = get();
    if (!selectedId) return;
    set((state) => ({
      objects: state.objects.map((o) =>
        o.id === selectedId ? { ...o, rotation: o.rotation + delta } : o,
      ),
    }));
  },

  pan: (dx, dy) =>
    set((state) => ({
      camera: {
        ...state.camera,
        panX: clamp(state.camera.panX + dx, -0.5, 0.5),
        panY: clamp(state.camera.panY + dy, -0.5, 0.5),
      },
    })),

  zoom: (factor) =>
    set((state) => ({
      camera: {
        ...state.camera,
        zoom: clamp(state.camera.zoom * factor, 0.4, 2.5),
      },
    })),

  resetCamera: () => set({ camera: DEFAULT_CAMERA }),

  markAction: (label) =>
    set({ lastActionLabel: label, lastActionAt: performance.now() }),

  reset: () =>
    set({
      objects: seedObjects(),
      selectedId: null,
      camera: DEFAULT_CAMERA,
      lastActionLabel: 'RESET',
      lastActionAt: performance.now(),
    }),
}));

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function clamp01(v: number): number {
  return clamp(v, 0.02, 0.98);
}

// Find the object whose body contains (x, y) in normalized space.
// Used for pinch-to-grab — picks the topmost (last in list) hit.
export function hitTest(
  objects: ArenaObject[],
  x: number, y: number,
  radius = 0.08,
): ArenaObject | null {
  for (let i = objects.length - 1; i >= 0; i--) {
    const o = objects[i];
    const r = radius * o.scale;
    const dx = o.x - x;
    const dy = o.y - y;
    if (dx * dx + dy * dy <= r * r) return o;
  }
  return null;
}
