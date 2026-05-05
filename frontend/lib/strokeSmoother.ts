/**
 * Stroke smoothing — Catmull-Rom spline interpolation.
 *
 * Raw fingertip positions coming off MediaPipe are jittery. A Catmull-Rom
 * spline threaded through them produces a smooth, continuous curve that
 * still *passes through* every original point (unlike a Bézier smoothing
 * that biases toward control points).
 *
 * The centripetal variant (tension/alpha = 0.5) avoids cusps and loops
 * that plain uniform Catmull-Rom can produce on sharp turns — important
 * when the user draws a corner.
 *
 * We also provide:
 *   - `velocity`  → instantaneous speed per sampled point (used to
 *                   taper stroke width dynamically)
 *   - `smoothStrokePath2D`  → ready-to-render Path2D
 *   - `simplifyRDP`  → Ramer-Douglas-Peucker to prune redundant points
 *                       before splining (keeps perf predictable on long
 *                       strokes).
 */

export interface Point {
  x: number;
  y: number;
  t?: number; // timestamp in ms, optional
  pressure?: number; // 0..1, optional (for pressure-sensitive brushes)
}

export interface SmoothOptions {
  /** Catmull-Rom variant tension in [0, 1]. 0.5 = centripetal (recommended). */
  alpha?: number;
  /** Segments to sample between each original pair. Higher = smoother, slower. */
  segments?: number;
  /** Skip splining if fewer than this many points. */
  minPoints?: number;
}

/**
 * Returns a densely-sampled sequence of smoothed points.
 * Input order is preserved; output includes the original endpoints.
 */
export function smoothStroke(
  points: Point[],
  options: SmoothOptions = {},
): Point[] {
  const { alpha = 0.5, segments = 12, minPoints = 4 } = options;
  const n = points.length;
  if (n < minPoints) return points.slice();

  const out: Point[] = [];
  // Virtual endpoints — mirror the first/last segments so the curve
  // actually reaches p0 and p_{n-1} (otherwise plain Catmull-Rom drops them).
  const p0Virtual = reflect(points[1], points[0]);
  const pLastVirtual = reflect(points[n - 2], points[n - 1]);

  const padded: Point[] = [p0Virtual, ...points, pLastVirtual];

  for (let i = 1; i < padded.length - 2; i++) {
    const p0 = padded[i - 1];
    const p1 = padded[i];
    const p2 = padded[i + 1];
    const p3 = padded[i + 2];

    // Knot parameterisation: alpha=0 uniform, 0.5 centripetal, 1 chordal
    const t0 = 0;
    const t1 = t0 + Math.pow(distance(p0, p1), alpha);
    const t2 = t1 + Math.pow(distance(p1, p2), alpha);
    const t3 = t2 + Math.pow(distance(p2, p3), alpha);

    // Handle degenerate segments (coincident points)
    if (t2 - t1 < 1e-6) {
      out.push(p1);
      continue;
    }

    for (let s = 0; s < segments; s++) {
      const t = t1 + (s / segments) * (t2 - t1);
      const pt = catmullRomPoint(p0, p1, p2, p3, t0, t1, t2, t3, t);
      out.push(pt);
    }
  }

  // Always include the final point
  out.push(points[n - 1]);
  return out;
}

/**
 * Returns a Path2D ready to stroke on a 2D canvas context.
 * Pass the width/height of the canvas to de-normalise [0..1] inputs, or
 * pass width=1, height=1 to consume pixel-space points directly.
 */
export function smoothStrokePath2D(
  points: Point[],
  width: number,
  height: number,
  options?: SmoothOptions,
): Path2D {
  const path = new Path2D();
  const smoothed = smoothStroke(points, options);
  if (smoothed.length === 0) return path;

  path.moveTo(smoothed[0].x * width, smoothed[0].y * height);
  for (let i = 1; i < smoothed.length; i++) {
    path.lineTo(smoothed[i].x * width, smoothed[i].y * height);
  }
  return path;
}

/**
 * Compute instantaneous speed (px / ms or normalized-units / ms) along
 * a stroke. Useful for velocity-modulated brush width: fast = thin,
 * slow = thick, a standard calligraphic trick.
 *
 * Returns one value per input point. Endpoints copy their neighbour.
 */
export function computeVelocity(points: Point[]): number[] {
  const n = points.length;
  if (n === 0) return [];
  if (n === 1) return [0];

  const v: number[] = new Array(n);
  for (let i = 1; i < n; i++) {
    const a = points[i - 1];
    const b = points[i];
    const d = distance(a, b);
    const dt = (b.t ?? i) - (a.t ?? i - 1);
    v[i] = d / Math.max(1, dt);
  }
  v[0] = v[1];
  return v;
}

/**
 * Map velocity → stroke width with an inverse relationship.
 * @param velocity current speed
 * @param baseWidth brush nominal width (px)
 * @param sensitivity 0..1 — how strongly speed shrinks the line
 */
export function velocityToWidth(
  velocity: number,
  baseWidth: number,
  sensitivity: number,
): number {
  // Reference speed: anything above `ref` shrinks toward minWidth.
  const ref = 0.002; // normalized units / ms (= ~2 px/ms on a 1000px canvas)
  const ratio = Math.min(1, velocity / ref);
  const minFactor = 1 - 0.85 * sensitivity; // 15% of baseWidth at high speed / max sensitivity
  const factor = 1 - ratio * (1 - minFactor);
  return baseWidth * Math.max(minFactor, factor);
}

/**
 * Ramer-Douglas-Peucker line simplification.
 * Prunes points that lie within `epsilon` of the straight segment
 * between their neighbours. Good preprocessing step before splining
 * extremely long strokes.
 */
export function simplifyRDP(points: Point[], epsilon = 0.002): Point[] {
  const n = points.length;
  if (n < 3) return points.slice();

  const keep = new Uint8Array(n);
  keep[0] = 1;
  keep[n - 1] = 1;

  const stack: Array<[number, number]> = [[0, n - 1]];
  while (stack.length) {
    const [i0, i1] = stack.pop()!;
    let maxDist = 0;
    let maxIdx = -1;
    for (let i = i0 + 1; i < i1; i++) {
      const d = perpDistance(points[i], points[i0], points[i1]);
      if (d > maxDist) {
        maxDist = d;
        maxIdx = i;
      }
    }
    if (maxDist > epsilon && maxIdx !== -1) {
      keep[maxIdx] = 1;
      stack.push([i0, maxIdx]);
      stack.push([maxIdx, i1]);
    }
  }

  const out: Point[] = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(points[i]);
  return out;
}

// ---------------------------------------------------------------------
// Internals
// ---------------------------------------------------------------------

function distance(a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function reflect(inner: Point, edge: Point): Point {
  // Returns the point that is edge mirrored through no-op axis — effectively
  // edge + (edge - inner). Used to create virtual endpoints.
  return {
    x: edge.x + (edge.x - inner.x),
    y: edge.y + (edge.y - inner.y),
    t: edge.t,
    pressure: edge.pressure,
  };
}

function catmullRomPoint(
  p0: Point, p1: Point, p2: Point, p3: Point,
  t0: number, t1: number, t2: number, t3: number,
  t: number,
): Point {
  const a1x = lerpT(p0.x, p1.x, t0, t1, t);
  const a1y = lerpT(p0.y, p1.y, t0, t1, t);
  const a2x = lerpT(p1.x, p2.x, t1, t2, t);
  const a2y = lerpT(p1.y, p2.y, t1, t2, t);
  const a3x = lerpT(p2.x, p3.x, t2, t3, t);
  const a3y = lerpT(p2.y, p3.y, t2, t3, t);

  const b1x = lerpT(a1x, a2x, t0, t2, t);
  const b1y = lerpT(a1y, a2y, t0, t2, t);
  const b2x = lerpT(a2x, a3x, t1, t3, t);
  const b2y = lerpT(a2y, a3y, t1, t3, t);

  const cx = lerpT(b1x, b2x, t1, t2, t);
  const cy = lerpT(b1y, b2y, t1, t2, t);

  // Interpolate pressure linearly along [p1, p2]
  const tt = (t - t1) / Math.max(1e-9, t2 - t1);
  const pressure = lerp(p1.pressure ?? 1, p2.pressure ?? 1, tt);

  return { x: cx, y: cy, pressure };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpT(a: number, b: number, ta: number, tb: number, t: number): number {
  if (Math.abs(tb - ta) < 1e-9) return a;
  return a + ((t - ta) / (tb - ta)) * (b - a);
}

function perpDistance(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const L2 = dx * dx + dy * dy;
  if (L2 < 1e-12) return distance(p, a);
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2;
  const projX = a.x + t * dx;
  const projY = a.y + t * dy;
  return Math.hypot(p.x - projX, p.y - projY);
}
