'use client';

/**
 * GameCanvas — the Aether Touch render+input loop.
 *
 * Architectural rules (do not break)
 * ──────────────────────────────────
 * 1. The game runs ENTIRELY inside one requestAnimationFrame loop.
 *    React never re-renders during gameplay.  HUD state is published
 *    via the `onState` callback at most ~12 times per second.
 *
 * 2. Live hand input arrives via a ref (`handRef`), not props, so a new
 *    backend payload doesn't trigger a render of this component.
 *
 * 3. Gesture-driven actions (smart-bomb on swipe_delete) are queued
 *    onto the GameState by edge-detecting the gesture name in the
 *    same loop that already polls the handRef.
 *
 * 4. The component exposes an imperative handle for the parent to
 *    Start / Reset the run.
 */

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import type { HandResult } from '@/lib/types';
import {
  type Aim,
  type GameState,
  type GameEvent,
  TWO_PI,
  clamp,
  distance,
  rand,
  makeAimFromHand,
  makeInitialState,
  resetGame,
  resize as resizeState,
  tick,
} from '@/lib/aetherGame';

// ────────────────────────────────────────────────────────────────────

export interface GameCanvasHandle {
  start: () => void;
  stop: () => void;
  reset: () => void;
  smartBomb: () => void;
  isRunning: () => boolean;
}

export interface PublishedHudState {
  running: boolean;
  gameOver: boolean;
  score: number;
  highScore: number;
  wave: number;
  lives: number;
  combo: number;
  alienCount: number;
  aimActive: boolean;
}

interface Props {
  /** Live ref to the latest HandResult — mutated each backend payload by parent. */
  handRef: React.MutableRefObject<HandResult | null>;
  /** Mirror video horizontally? (matches Settings camera mirror toggle.) */
  mirror?: boolean;
  /** PiP video element to draw as background — pass the same ref used by VideoFeed. */
  videoRef?: React.RefObject<HTMLVideoElement>;
  /** HUD update callback — fires at ~12 Hz, NOT every frame. */
  onState?: (s: PublishedHudState) => void;
  /** Game event callback — fires on kills, hits, waves, etc. */
  onEvent?: (e: GameEvent) => void;
  /** Tailwind/className passthrough on the wrapper. */
  className?: string;
}

// ────────────────────────────────────────────────────────────────────

export const GameCanvas = forwardRef<GameCanvasHandle, Props>(function GameCanvas(
  { handRef, mirror = true, videoRef, onState, onEvent, className },
  ref,
) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<GameState>(makeInitialState(640, 400));
  const lastFrameRef = useRef<number>(performance.now());
  const dprRef = useRef<number>(1);
  const lastGestureRef = useRef<string>('idle');
  const lastHudPublishRef = useRef<number>(0);
  const lastGestureChangeRef = useRef<number>(0);

  // ── Imperative handle ──────────────────────────────────────────
  useImperativeHandle(
    ref,
    () => ({
      start: () => {
        const s = stateRef.current;
        if (!s.running) resetGame(s, performance.now());
      },
      stop: () => {
        const s = stateRef.current;
        s.running = false;
      },
      reset: () => {
        resetGame(stateRef.current, performance.now());
      },
      smartBomb: () => {
        stateRef.current.smartBombPending += 1;
      },
      isRunning: () => stateRef.current.running,
    }),
    [],
  );

  // ── Resize handling ────────────────────────────────────────────
  useEffect(() => {
    const wrapper = wrapperRef.current;
    const canvas = canvasRef.current;
    if (!wrapper || !canvas) return;

    const onResize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = wrapper.getBoundingClientRect();
      const w = Math.max(1, Math.floor(rect.width));
      const h = Math.max(1, Math.floor(rect.height));
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      dprRef.current = dpr;
      resizeState(stateRef.current, w, h);
    };

    onResize();
    const ro = new ResizeObserver(onResize);
    ro.observe(wrapper);
    window.addEventListener('resize', onResize);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, []);

  // ── Main render loop ───────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let alive = true;
    let frame = 0;

    const loop = (now: number) => {
      if (!alive) return;
      const s = stateRef.current;
      const dt = clamp(now - lastFrameRef.current, 8, 42);
      lastFrameRef.current = now;
      const dpr = dprRef.current;

      // Build aim point from latest hand payload
      const hand = handRef.current;
      const handAim: Aim | null = hand
        ? makeAimFromHand(
            {
              x: hand.fingertip?.x ?? hand.landmarks?.[8]?.x ?? 0,
              y: hand.fingertip?.y ?? hand.landmarks?.[8]?.y ?? 0,
              gesture: hand.gesture?.state ?? 'idle',
              confidence: hand.gesture?.confidence ?? 0,
            },
            s.w,
            s.h,
            mirror,
          )
        : null;

      // Edge-detect gestures: swipe_delete fires a smart-bomb (debounced)
      const currentGesture = hand?.gesture?.state ?? 'idle';
      if (currentGesture !== lastGestureRef.current) {
        lastGestureChangeRef.current = now;
        if (
          currentGesture === 'swipe_delete' &&
          s.running &&
          !s.gameOver
        ) {
          s.smartBombPending += 1;
        }
        lastGestureRef.current = currentGesture;
      }

      const aims = handAim ? [handAim] : [];
      tick(s, dt, now, { aims });

      // Drain events to React layer
      if (onEvent && s.events.length) {
        for (const e of s.events) onEvent(e);
        s.events.length = 0;
      }

      // Publish HUD ~12× per second
      if (onState && now - lastHudPublishRef.current > 80) {
        lastHudPublishRef.current = now;
        onState({
          running: s.running,
          gameOver: s.gameOver,
          score: s.score,
          highScore: s.highScore,
          wave: s.wave,
          lives: s.lives,
          combo: s.combo,
          alienCount: s.aliens.length,
          aimActive: aims.length > 0,
        });
      }

      // ── RENDER ────────────────────────────────────────────────
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, s.w, s.h);

      const hasVideo = drawVideoBackground(ctx, videoRef?.current, s, mirror);
      if (!hasVideo) drawFallbackBackground(ctx, s, now);

      // Screen shake
      const shake = s.screenShake;
      ctx.save();
      if (shake > 0.1) ctx.translate(rand(-shake, shake), rand(-shake, shake));

      drawStars(ctx, s, dt);
      drawSpaceBands(ctx, s, now);
      drawTrails(ctx, s);
      drawAliens(ctx, s, now);
      drawParticles(ctx, s);
      drawReticles(ctx, s, now);
      ctx.restore();

      drawVignette(ctx, s);
      drawCenterText(ctx, s, now);
      drawFlash(ctx, s);

      frame += 1;
      requestAnimationFrame(loop);
    };

    requestAnimationFrame(loop);
    return () => {
      alive = false;
    };
    // We intentionally exclude callbacks/handRef so the loop doesn't
    // restart on every parent render — the refs always read latest.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div ref={wrapperRef} className={`relative w-full h-full ${className ?? ''}`}>
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full"
        aria-label="Aether Touch — alien interceptor stage"
      />
    </div>
  );
});

// ════════════════════════════════════════════════════════════════════
// Drawing helpers
// ════════════════════════════════════════════════════════════════════

function drawVideoBackground(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement | null | undefined,
  s: GameState,
  mirror: boolean,
): boolean {
  if (!video || video.readyState < 2 || !video.videoWidth) return false;

  const videoRatio = video.videoWidth / video.videoHeight || 16 / 9;
  const canvasRatio = s.w / s.h;
  let drawW = s.w;
  let drawH = s.h;
  let dx = 0;
  let dy = 0;

  if (videoRatio > canvasRatio) {
    drawH = s.h;
    drawW = drawH * videoRatio;
    dx = (s.w - drawW) / 2;
  } else {
    drawW = s.w;
    drawH = drawW / videoRatio;
    dy = (s.h - drawH) / 2;
  }

  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.filter = 'contrast(1.08) saturate(0.82) brightness(0.62)';
  if (mirror) {
    ctx.translate(s.w, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, -dx - drawW, dy, drawW, drawH);
  } else {
    ctx.drawImage(video, dx, dy, drawW, drawH);
  }
  ctx.restore();

  ctx.save();
  ctx.fillStyle = 'rgba(2, 5, 8, 0.5)';
  ctx.fillRect(0, 0, s.w, s.h);
  ctx.restore();
  return true;
}

function drawFallbackBackground(
  ctx: CanvasRenderingContext2D, s: GameState, now: number,
) {
  const grad = ctx.createLinearGradient(0, 0, s.w, s.h);
  grad.addColorStop(0, '#030507');
  grad.addColorStop(0.48, '#091110');
  grad.addColorStop(1, '#150b09');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s.w, s.h);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const pulse = 0.18 + Math.sin(now * 0.0006) * 0.06;
  const glow = ctx.createRadialGradient(s.w * 0.5, s.h * 0.45, 0, s.w * 0.5, s.h * 0.45, s.h * 0.58);
  glow.addColorStop(0, `rgba(53, 224, 202, ${pulse})`);
  glow.addColorStop(0.42, 'rgba(255, 122, 89, 0.07)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, s.w, s.h);
  ctx.restore();
}

function drawStars(ctx: CanvasRenderingContext2D, s: GameState, _dt: number) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const star of s.stars) {
    const alpha = (0.18 + Math.sin(star.twinkle) * 0.08) * star.z;
    ctx.fillStyle = `hsla(${star.hue}, 90%, 72%, ${clamp(alpha, 0.08, 0.48)})`;
    ctx.fillRect(star.x, star.y, star.z * 1.4, star.z * 1.4);
  }
  ctx.restore();
}

function drawSpaceBands(ctx: CanvasRenderingContext2D, s: GameState, now: number) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 4; i++) {
    const hue = [172, 42, 17, 104][i];
    const yBase = s.h * (0.18 + i * 0.2);
    ctx.beginPath();
    for (let x = -40; x <= s.w + 40; x += 36) {
      const y =
        yBase +
        Math.sin(x * 0.008 + now * 0.0007 + i * 1.7) * 18 +
        Math.cos(x * 0.013 - now * 0.00045 + i) * 10;
      if (x === -40) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = `hsla(${hue}, 92%, 64%, 0.045)`;
    ctx.lineWidth = 1 + i * 0.22;
    ctx.stroke();
  }
  ctx.restore();
}

function drawTrails(ctx: CanvasRenderingContext2D, s: GameState) {
  const groups = new Map<string, typeof s.trails>();
  for (const p of s.trails) {
    if (!groups.has(p.id)) groups.set(p.id, []);
    groups.get(p.id)!.push(p);
  }
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const points of groups.values()) {
    if (points.length < 2) continue;
    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1];
      const cur = points[i];
      const alpha = clamp(cur.life, 0, 1);
      ctx.strokeStyle = `hsla(${cur.hue}, 100%, 68%, ${0.42 * alpha})`;
      ctx.lineWidth = cur.width * alpha;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(prev.x, prev.y);
      ctx.lineTo(cur.x, cur.y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawAliens(ctx: CanvasRenderingContext2D, s: GameState, now: number) {
  for (const alien of s.aliens) {
    const hitFlash = clamp(1 - (now - alien.lastHitAt) / 130, 0, 1);
    const size = alien.size;
    const tilt = Math.sin(alien.phase) * 0.08 + alien.spin;

    ctx.save();
    ctx.translate(alien.x, alien.y);
    ctx.rotate(tilt);
    ctx.globalCompositeOperation = 'lighter';

    const glow = ctx.createRadialGradient(0, 0, size * 0.12, 0, 0, size * 1.6);
    glow.addColorStop(0, `hsla(${alien.hue}, 96%, 68%, ${0.23 + hitFlash * 0.24})`);
    glow.addColorStop(1, `hsla(${alien.hue + 24}, 96%, 58%, 0)`);
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, size * 1.6, 0, TWO_PI);
    ctx.fill();

    ctx.shadowBlur = 18 + hitFlash * 16;
    ctx.shadowColor = `hsla(${alien.hue}, 100%, 66%, 0.6)`;
    ctx.fillStyle = hitFlash
      ? `hsla(${alien.hue + 40}, 100%, 84%, 0.95)`
      : `hsla(${alien.hue}, 82%, 58%, 0.86)`;
    ctx.strokeStyle = `hsla(${alien.hue + 28}, 100%, 78%, 0.86)`;
    ctx.lineWidth = 1.4;

    ctx.beginPath();
    ctx.moveTo(-size * 0.92, size * 0.05);
    ctx.bezierCurveTo(-size * 0.58, -size * 0.36, size * 0.58, -size * 0.36, size * 0.92, size * 0.05);
    ctx.bezierCurveTo(size * 0.48, size * 0.34, -size * 0.48, size * 0.34, -size * 0.92, size * 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.fillStyle = `hsla(${alien.hue + 52}, 90%, 76%, 0.7)`;
    ctx.beginPath();
    ctx.ellipse(0, -size * 0.12, size * 0.34, size * 0.22, 0, Math.PI, TWO_PI);
    ctx.fill();

    ctx.fillStyle = `hsla(${alien.hue + 130}, 100%, 70%, 0.7)`;
    for (const offset of [-0.34, 0, 0.34]) {
      ctx.beginPath();
      ctx.arc(size * offset, size * 0.16, size * 0.055, 0, TWO_PI);
      ctx.fill();
    }

    const beamAlpha = 0.18 + Math.sin(now * 0.006 + alien.phase) * 0.08;
    ctx.fillStyle = `hsla(${alien.hue + 30}, 100%, 62%, ${beamAlpha})`;
    ctx.beginPath();
    ctx.moveTo(-size * 0.2, size * 0.24);
    ctx.lineTo(size * 0.2, size * 0.24);
    ctx.lineTo(0, size * 0.8);
    ctx.closePath();
    ctx.fill();

    if (alien.maxHp > 1) {
      const hpRatio = clamp(alien.hp / alien.maxHp, 0, 1);
      ctx.strokeStyle = `hsla(${alien.hue + 65}, 100%, 78%, 0.68)`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -size * 0.64, size * 0.34, -Math.PI / 2, -Math.PI / 2 + TWO_PI * hpRatio);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawParticles(ctx: CanvasRenderingContext2D, s: GameState) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  for (const ring of s.rings) {
    const alpha = clamp(ring.life, 0, 1);
    const grad = ctx.createRadialGradient(ring.x, ring.y, ring.radius * 0.2, ring.x, ring.y, ring.radius);
    grad.addColorStop(0, `hsla(${ring.hue}, 100%, 76%, ${0.08 * alpha})`);
    grad.addColorStop(0.72, `hsla(${ring.hue + 24}, 100%, 62%, ${0.18 * alpha})`);
    grad.addColorStop(1, `hsla(${ring.hue + 60}, 100%, 62%, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.radius, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = `hsla(${ring.hue + 20}, 100%, 74%, ${0.52 * alpha})`;
    ctx.lineWidth = 1.2 + ring.force;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.radius * 0.62, 0, TWO_PI);
    ctx.stroke();
  }

  for (const p of s.particles) {
    const alpha = clamp(p.life, 0, 1);
    const radius = Math.max(0.7, p.size * alpha);
    ctx.fillStyle = `hsla(${p.hue}, 100%, 68%, ${0.68 * alpha})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius, 0, TWO_PI);
    ctx.fill();
    if (radius > 1.3) {
      ctx.strokeStyle = `hsla(${p.hue + 28}, 100%, 76%, ${0.24 * alpha})`;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(p.x - p.vx * 2.8, p.y - p.vy * 2.8);
      ctx.lineTo(p.x + p.vx * 3.8, p.y + p.vy * 3.8);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawReticles(ctx: CanvasRenderingContext2D, s: GameState, now: number) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const aim of s.aims) {
    const pulse = 1 + Math.sin(now * 0.009 + aim.x * 0.01) * 0.08;
    const radius = aim.radius * pulse * (aim.firing ? 1.35 : 1.0);

    const glow = ctx.createRadialGradient(aim.x, aim.y, 0, aim.x, aim.y, radius * 2.8);
    glow.addColorStop(0, `hsla(${aim.hue}, 100%, 76%, ${aim.firing ? 0.95 : 0.74})`);
    glow.addColorStop(0.28, `hsla(${aim.hue + 30}, 100%, 62%, 0.24)`);
    glow.addColorStop(1, `hsla(${aim.hue + 60}, 100%, 62%, 0)`);
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(aim.x, aim.y, radius * 2.8, 0, TWO_PI);
    ctx.fill();

    ctx.strokeStyle = `hsla(${aim.hue}, 100%, 80%, ${aim.firing ? 1 : 0.88})`;
    ctx.lineWidth = aim.firing ? 2 : 1.35;
    ctx.beginPath();
    ctx.arc(aim.x, aim.y, radius, 0, TWO_PI);
    ctx.stroke();

    ctx.lineWidth = 1.2;
    for (let i = 0; i < 4; i++) {
      const angle = (i / 4) * TWO_PI + now * 0.0018;
      const inner = radius + 5;
      const outer = radius + (aim.firing ? 22 : 15);
      ctx.beginPath();
      ctx.moveTo(aim.x + Math.cos(angle) * inner, aim.y + Math.sin(angle) * inner);
      ctx.lineTo(aim.x + Math.cos(angle) * outer, aim.y + Math.sin(angle) * outer);
      ctx.stroke();
    }

    // Targeting line to nearest alien
    const nearest = s.aliens
      .map((alien) => ({ alien, dist: distance(alien, aim) }))
      .filter((item) => item.dist < 180)
      .sort((a, b) => a.dist - b.dist)[0];
    if (nearest) {
      const alpha = clamp(1 - nearest.dist / 180, 0, 1);
      ctx.strokeStyle = `hsla(${aim.hue + 28}, 100%, 72%, ${0.42 * alpha})`;
      ctx.lineWidth = 1 + alpha * 2;
      ctx.beginPath();
      ctx.moveTo(aim.x, aim.y);
      ctx.lineTo(nearest.alien.x, nearest.alien.y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawVignette(ctx: CanvasRenderingContext2D, s: GameState) {
  const grad = ctx.createRadialGradient(
    s.w * 0.5, s.h * 0.48, s.h * 0.12,
    s.w * 0.5, s.h * 0.5, Math.max(s.w, s.h) * 0.76,
  );
  grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s.w, s.h);
}

function drawCenterText(ctx: CanvasRenderingContext2D, s: GameState, now: number) {
  if (s.running && !s.gameOver) return;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const alpha = s.gameOver ? 0.96 : 0.58 + Math.sin(now * 0.002) * 0.08;
  const title = s.gameOver ? 'MISSION ENDED' : 'ALIEN INTERCEPTOR';
  const subtitle = s.gameOver
    ? `${s.score.toLocaleString()} POINTS`
    : 'PRESS START · POINT TO AIM';

  ctx.fillStyle = `rgba(248, 251, 255, ${alpha})`;
  ctx.font = `800 ${clamp(s.w * 0.052, 28, 56)}px Inter, system-ui, sans-serif`;
  ctx.fillText(title, s.w * 0.5, s.h * 0.46);

  ctx.fillStyle = `rgba(255, 209, 102, ${alpha * 0.9})`;
  ctx.font = `700 ${clamp(s.w * 0.022, 13, 20)}px "JetBrains Mono", monospace`;
  ctx.fillText(subtitle, s.w * 0.5, s.h * 0.46 + clamp(s.h * 0.075, 38, 64));
  ctx.restore();
}

function drawFlash(ctx: CanvasRenderingContext2D, s: GameState) {
  if (s.flash <= 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = `rgba(255, 237, 198, ${clamp(s.flash, 0, 0.32)})`;
  ctx.fillRect(0, 0, s.w, s.h);
  ctx.restore();
}
