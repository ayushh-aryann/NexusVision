'use client';

/**
 * ArenaScene — the SVG stage where objects live.
 *
 * Handles:
 *   - sizing (ResizeObserver → width/height state)
 *   - the camera transform (pan + zoom)
 *   - background FX: slow nebula, perspective horizon line, animated grid
 *   - rendering every `ArenaObject` via AnimatePresence so spawns/deletes
 *     animate
 *   - overlaying the fingertip cursor driven by the current hand
 */

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useArena } from '@/lib/arenaStore';
import { ArenaObject } from './ArenaObject';
import type { HandResult } from '@/lib/types';
import { gestureMeta } from '@/lib/gestureStateMachine';

interface ArenaSceneProps {
  hand: HandResult | null;
}

export function ArenaScene({ hand }: ArenaSceneProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  const objects = useArena((s) => s.objects);
  const selectedId = useArena((s) => s.selectedId);
  const camera = useArena((s) => s.camera);
  const select = useArena((s) => s.select);
  const lastActionLabel = useArena((s) => s.lastActionLabel);
  const lastActionAt = useArena((s) => s.lastActionAt);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      setSize({ w: r.width, h: r.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const cursor = hand?.fingertip;
  const gesture = hand?.gesture.state ?? 'idle';
  const cursorColor = gestureMeta(gesture).color;

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full rounded-2xl overflow-hidden"
      style={{
        background:
          'radial-gradient(ellipse at 30% 20%, rgba(110,231,183,0.08), transparent 55%), radial-gradient(ellipse at 70% 80%, rgba(103,232,249,0.08), transparent 60%), linear-gradient(180deg, #03050a 0%, #060d0f 100%)',
        border: '1px solid rgba(255,255,255,0.06)',
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.04)',
      }}
    >
      {/* Background perspective grid */}
      <BackgroundGrid />

      {/* SVG stage */}
      <svg
        className="absolute inset-0"
        width="100%"
        height="100%"
        viewBox={`0 0 ${Math.max(1, size.w)} ${Math.max(1, size.h)}`}
        preserveAspectRatio="none"
      >
        <g
          transform={`translate(${size.w * camera.panX} ${size.h * camera.panY}) scale(${camera.zoom})`}
          style={{ transformOrigin: `${size.w / 2}px ${size.h / 2}px`, transition: 'transform 0.2s ease-out' }}
        >
          <AnimatePresence>
            {objects.map((o) => (
              <ArenaObject
                key={o.id}
                object={o}
                selected={o.id === selectedId}
                width={size.w}
                height={size.h}
                onPointerDown={(id) => select(id)}
              />
            ))}
          </AnimatePresence>
        </g>

        {/* Fingertip cursor */}
        {cursor && size.w > 0 && (
          <FingertipCursor
            x={cursor.x * size.w}
            y={cursor.y * size.h}
            color={cursorColor}
            active={gesture !== 'idle'}
          />
        )}
      </svg>

      {/* Last-action flash */}
      <ActionFlash label={lastActionLabel} at={lastActionAt} />

      {/* Empty state hint */}
      {objects.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="font-mono text-[11px] tracking-[0.25em] text-white/30 uppercase">
            scene empty — pinch-open to spawn
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------

function FingertipCursor({
  x, y, color, active,
}: {
  x: number; y: number; color: string; active: boolean;
}) {
  return (
    <g
      style={{ transition: 'opacity 0.2s' }}
      opacity={active ? 1 : 0.5}
    >
      {/* Outer pulse ring */}
      <motion.circle
        cx={x} cy={y}
        r={active ? 18 : 12}
        fill="none"
        stroke={color}
        strokeWidth={1.2}
        animate={{
          opacity: [0.6, 0.15, 0.6],
          scale: [1, 1.6, 1],
        }}
        transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
        style={{ transformOrigin: `${x}px ${y}px`, filter: `drop-shadow(0 0 8px ${color})` }}
      />
      {/* Core dot */}
      <circle
        cx={x} cy={y} r={active ? 4 : 2.5}
        fill={color}
        style={{ filter: `drop-shadow(0 0 8px ${color})` }}
      />
      {/* Crosshair ticks */}
      <line x1={x - 8} y1={y} x2={x - 3} y2={y} stroke={color} strokeWidth={1.2} />
      <line x1={x + 3} y1={y} x2={x + 8} y2={y} stroke={color} strokeWidth={1.2} />
      <line x1={x} y1={y - 8} x2={x} y2={y - 3} stroke={color} strokeWidth={1.2} />
      <line x1={x} y1={y + 3} x2={x} y2={y + 8} stroke={color} strokeWidth={1.2} />
    </g>
  );
}

function BackgroundGrid() {
  // Perspective grid via SVG — subtle, animated horizon glow
  return (
    <svg
      className="absolute inset-0 w-full h-full pointer-events-none"
      preserveAspectRatio="none"
      viewBox="0 0 100 100"
    >
      <defs>
        <linearGradient id="arena-horizon" x1="0" y1="0" x2="0" y2="1">
          <stop offset="40%" stopColor="transparent" />
          <stop offset="60%" stopColor="rgba(110,231,183,0.18)" />
          <stop offset="100%" stopColor="transparent" />
        </linearGradient>
        <pattern id="arena-grid" x="0" y="50" width="10" height="10" patternUnits="userSpaceOnUse">
          <path d="M 10 0 L 0 0 0 10" fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth="0.15" />
        </pattern>
      </defs>
      <rect x="0" y="50" width="100" height="50" fill="url(#arena-grid)" />
      <rect x="0" y="48" width="100" height="6" fill="url(#arena-horizon)" />
    </svg>
  );
}

function ActionFlash({
  label, at,
}: { label: string | null; at: number }) {
  // Key off `at` so the same label re-animates on repeat
  if (!label) return null;
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={`${label}-${at}`}
        initial={{ opacity: 0, scale: 0.9, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: -8 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        className="absolute top-3 left-1/2 -translate-x-1/2 font-mono text-[9px] tracking-[0.3em] px-3 py-1.5 rounded-full"
        style={{
          background: 'rgba(6, 14, 12, 0.7)',
          color: '#6ee7b7',
          border: '1px solid rgba(110,231,183,0.3)',
          backdropFilter: 'blur(10px)',
          boxShadow: '0 0 18px rgba(110,231,183,0.15)',
        }}
      >
        {label}
      </motion.div>
    </AnimatePresence>
  );
}
