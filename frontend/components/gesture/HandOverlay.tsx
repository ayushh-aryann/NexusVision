'use client';

/**
 * HandOverlay — renders MediaPipe 21-landmark skeletons on top of the
 * video feed. Bones fade in, fingertip gets a pulsing halo, and the
 * drawing fingertip (index tip during 'drawing' gesture) gets a second
 * ring of animated sparks.
 */

import { useEffect, useRef } from 'react';
import type { HandResult } from '@/lib/types';
import { HAND_CONNECTIONS, gestureMeta } from '@/lib/gestureStateMachine';

interface HandOverlayProps {
  hands: HandResult[];
  /** Reference box to size the overlay (matches the video aspect). */
  containerRef: React.RefObject<HTMLElement>;
  /** Show/hide landmark dots (bones always render). */
  showLandmarks?: boolean;
  /** Show gesture label near the wrist. */
  showGestureLabel?: boolean;
}

export function HandOverlay({
  hands,
  containerRef,
  showLandmarks = true,
  showGestureLabel = true,
}: HandOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sizeRef = useRef({ w: 0, h: 0, dpr: 1 });

  // Resize canvas to match container
  useEffect(() => {
    if (!containerRef.current) return;
    const el = containerRef.current;
    const ro = new ResizeObserver(() => {
      const { width, height } = el.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      sizeRef.current = { w: width, h: height, dpr };
      const c = canvasRef.current;
      if (c) {
        c.width = Math.floor(width * dpr);
        c.height = Math.floor(height * dpr);
        c.style.width = `${width}px`;
        c.style.height = `${height}px`;
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [containerRef]);

  // Draw on every hands change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const { w, h, dpr } = sizeRef.current;
    if (w === 0 || h === 0) return;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const t = performance.now();

    for (const hand of hands) {
      const color = gestureMeta(hand.gesture.state).color;
      drawSkeleton(ctx, hand, w, h, color, t, showLandmarks);
      if (showGestureLabel) drawGestureLabel(ctx, hand, w, h, color);
    }

    ctx.restore();
  }, [hands, showLandmarks, showGestureLabel]);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 pointer-events-none"
      style={{ mixBlendMode: 'screen' }}
    />
  );
}

// ---------------------------------------------------------------------

function drawSkeleton(
  ctx: CanvasRenderingContext2D,
  hand: HandResult,
  w: number,
  h: number,
  color: string,
  t: number,
  showLandmarks: boolean,
) {
  const lm = hand.landmarks;
  if (lm.length < 21) return;

  // Draw glow pass (wider, lower alpha)
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 16;
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = 6;
  ctx.beginPath();
  for (const [a, b] of HAND_CONNECTIONS) {
    ctx.moveTo(lm[a].x * w, lm[a].y * h);
    ctx.lineTo(lm[b].x * w, lm[b].y * h);
  }
  ctx.stroke();

  // Crisp inner pass
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 0.95;
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  for (const [a, b] of HAND_CONNECTIONS) {
    ctx.moveTo(lm[a].x * w, lm[a].y * h);
    ctx.lineTo(lm[b].x * w, lm[b].y * h);
  }
  ctx.stroke();

  // Landmark dots
  if (showLandmarks) {
    for (let i = 0; i < lm.length; i++) {
      const { x, y } = lm[i];
      const px = x * w;
      const py = y * h;
      const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
      const r = isTip ? 4 : 2.5;
      ctx.shadowBlur = isTip ? 12 : 4;
      ctx.shadowColor = color;
      ctx.fillStyle = isTip ? color : 'rgba(255,255,255,0.9)';
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Fingertip (index) pulse halo
  const tip = lm[8];
  if (tip) {
    const tx = tip.x * w;
    const ty = tip.y * h;
    const pulse = 0.5 + 0.5 * Math.sin(t / 280);
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 0.5 * (1 - pulse);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(tx, ty, 10 + pulse * 20, 0, Math.PI * 2);
    ctx.stroke();

    // Drawing state: add an inner bright dot to show "ink is flowing"
    if (hand.isDrawing) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = color;
      ctx.shadowBlur = 20;
      ctx.shadowColor = color;
      ctx.beginPath();
      ctx.arc(tx, ty, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
}

function drawGestureLabel(
  ctx: CanvasRenderingContext2D,
  hand: HandResult,
  w: number,
  h: number,
  color: string,
) {
  const wrist = hand.landmarks[0];
  if (!wrist) return;
  const meta = gestureMeta(hand.gesture.state);
  const x = wrist.x * w;
  const y = wrist.y * h + 26;

  const text = meta.label.toUpperCase();
  ctx.font =
    '600 10px "JetBrains Mono", ui-monospace, "SFMono-Regular", Menlo, monospace';
  const metrics = ctx.measureText(text);
  const padX = 8;
  const padY = 4;
  const bw = metrics.width + padX * 2;
  const bh = 18;
  const bx = x - bw / 2;
  const by = y;

  // Backdrop pill
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = 'rgba(10,10,22,0.75)';
  roundRect(ctx, bx, by, bw, bh, 6);
  ctx.fill();

  ctx.strokeStyle = color + 'cc';
  ctx.lineWidth = 1;
  roundRect(ctx, bx, by, bw, bh, 6);
  ctx.stroke();

  // Text
  ctx.globalAlpha = 1;
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(text, x, by + bh / 2 + 0.5);

  // Confidence bar
  const conf = Math.max(0, Math.min(1, hand.gesture.confidence));
  ctx.fillStyle = color + '88';
  ctx.fillRect(bx + padY, by + bh + 2, bw - padY * 2, 1.5);
  ctx.fillStyle = color;
  ctx.fillRect(bx + padY, by + bh + 2, (bw - padY * 2) * conf, 1.5);
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number, r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
