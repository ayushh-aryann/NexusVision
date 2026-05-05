'use client';

/**
 * StrokeRenderer — the paint engine.
 *
 * This module is *not* a React component. It's a collection of pure
 * rendering primitives called by `SketchCanvas` when the canvas needs
 * to be redrawn. Kept separate so it can be tested in isolation and
 * so the canvas component can focus on input → state → draw call
 * orchestration.
 *
 * Strokes are stored as a list of `Point`s (normalized [0..1]). On
 * every render we run Catmull-Rom smoothing to get a dense
 * curve and paint it with variable width (velocity taper) and a soft
 * glow.
 */

import type { Point } from '@/lib/strokeSmoother';
import {
  smoothStroke,
  computeVelocity,
  velocityToWidth,
} from '@/lib/strokeSmoother';

export interface Stroke {
  id: number;
  color: string;
  width: number;
  points: Point[];
  tool: 'draw' | 'erase';
  smoothing: 'none' | 'low' | 'medium' | 'high';
  velocityTaper: boolean;
}

export interface RenderOptions {
  dotGrid?: boolean;
  dotGridSize?: number;
  dotGridColor?: string;
  /** If set, draws a subtle live cursor for the fingertip */
  cursor?: { x: number; y: number; color: string; active: boolean } | null;
  /** Stroke currently being drawn (not yet committed) */
  liveStroke?: Stroke | null;
}

const SMOOTHING_SEGMENTS: Record<Stroke['smoothing'], number> = {
  none: 1,
  low: 6,
  medium: 10,
  high: 16,
};

/** Clear + redraw everything. Call after any state change. */
export function renderCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  strokes: Stroke[],
  options: RenderOptions = {},
) {
  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // Background dot grid
  if (options.dotGrid) {
    drawDotGrid(
      ctx, width, height,
      options.dotGridSize ?? 28,
      options.dotGridColor ?? 'rgba(255,255,255,0.05)',
    );
  }

  // Committed strokes
  for (const s of strokes) drawStroke(ctx, s, width, height);

  // Live stroke in progress
  if (options.liveStroke) drawStroke(ctx, options.liveStroke, width, height);

  // Live cursor
  if (options.cursor) drawCursor(ctx, options.cursor, width, height);

  ctx.restore();
}

/** Draw a single stroke. */
export function drawStroke(
  ctx: CanvasRenderingContext2D,
  stroke: Stroke,
  width: number,
  height: number,
) {
  const pts = stroke.points;
  if (pts.length === 0) return;

  const segments = SMOOTHING_SEGMENTS[stroke.smoothing];
  const dense = stroke.smoothing === 'none'
    ? pts
    : smoothStroke(pts, { segments, alpha: 0.5, minPoints: 4 });

  if (dense.length < 2) {
    // Single dot
    ctx.save();
    ctx.fillStyle = stroke.color;
    ctx.shadowColor = stroke.color;
    ctx.shadowBlur = stroke.tool === 'erase' ? 0 : 8;
    ctx.globalCompositeOperation =
      stroke.tool === 'erase' ? 'destination-out' : 'source-over';
    ctx.beginPath();
    ctx.arc(pts[0].x * width, pts[0].y * height, stroke.width / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (stroke.tool === 'erase') {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.strokeStyle = 'rgba(0,0,0,1)';
  } else {
    ctx.strokeStyle = stroke.color;
  }

  if (!stroke.velocityTaper) {
    // Simple single-width path (with glow for draw mode)
    if (stroke.tool !== 'erase') {
      ctx.shadowColor = stroke.color;
      ctx.shadowBlur = stroke.width * 1.8;
    }
    ctx.lineWidth = stroke.width;
    ctx.beginPath();
    ctx.moveTo(dense[0].x * width, dense[0].y * height);
    for (let i = 1; i < dense.length; i++) {
      ctx.lineTo(dense[i].x * width, dense[i].y * height);
    }
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Variable-width path: draw as many small segments, width per segment.
  // Shadow is expensive per-segment, so we draw glow underlay first with
  // a single mid-width pass, then crisp variable-width on top.
  if (stroke.tool !== 'erase') {
    ctx.shadowColor = stroke.color;
    ctx.shadowBlur = stroke.width * 2.2;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = stroke.width * 0.85;
    ctx.beginPath();
    ctx.moveTo(dense[0].x * width, dense[0].y * height);
    for (let i = 1; i < dense.length; i++) {
      ctx.lineTo(dense[i].x * width, dense[i].y * height);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
  }

  // Velocity taper from the *original* points (less noisy than dense)
  const vel = computeVelocity(pts);
  // Project dense points back to original index by chord-length
  // (approximation: linearly distribute).
  const k = dense.length / Math.max(1, pts.length - 1);

  for (let i = 1; i < dense.length; i++) {
    const origIdx = Math.min(pts.length - 1, Math.max(0, Math.round(i / k)));
    const w = velocityToWidth(vel[origIdx] ?? 0, stroke.width, 0.7);
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(dense[i - 1].x * width, dense[i - 1].y * height);
    ctx.lineTo(dense[i].x * width, dense[i].y * height);
    ctx.stroke();
  }

  ctx.restore();
}

/** Dot grid background — subtle guide for drawing. */
function drawDotGrid(
  ctx: CanvasRenderingContext2D,
  w: number, h: number, size: number, color: string,
) {
  ctx.save();
  ctx.fillStyle = color;
  for (let x = size; x < w; x += size) {
    for (let y = size; y < h; y += size) {
      ctx.beginPath();
      ctx.arc(x, y, 1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawCursor(
  ctx: CanvasRenderingContext2D,
  cursor: { x: number; y: number; color: string; active: boolean },
  w: number, h: number,
) {
  const x = cursor.x * w;
  const y = cursor.y * h;
  ctx.save();
  ctx.strokeStyle = cursor.color;
  ctx.shadowColor = cursor.color;
  ctx.shadowBlur = cursor.active ? 16 : 4;
  ctx.globalAlpha = cursor.active ? 0.9 : 0.4;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y, cursor.active ? 14 : 9, 0, Math.PI * 2);
  ctx.stroke();
  // Crosshair
  ctx.beginPath();
  ctx.moveTo(x - 4, y); ctx.lineTo(x + 4, y);
  ctx.moveTo(x, y - 4); ctx.lineTo(x, y + 4);
  ctx.stroke();
  ctx.restore();
}
