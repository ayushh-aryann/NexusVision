'use client';

/**
 * GestureDisplay — a dashboard tile that spells out the currently-detected
 * gesture with an animated icon and confidence meter, plus a scrolling
 * mini-history of recent state transitions.
 */

import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Hand } from 'lucide-react';
import { GlassPanel, GlassBadge } from '@/components/ui';
import { gestureMeta, type GestureMeta } from '@/lib/gestureStateMachine';
import type { HandResult } from '@/lib/types';

interface GestureDisplayProps {
  hand: HandResult | null;
}

interface Event {
  id: number;
  state: string;
  tMs: number;
}

export function GestureDisplay({ hand }: GestureDisplayProps) {
  const meta = gestureMeta(hand?.gesture.state);
  const confidence = hand?.gesture.confidence ?? 0;

  const [events, setEvents] = useState<Event[]>([]);
  const lastStateRef = useRef<string>('idle');
  const counterRef = useRef(0);

  useEffect(() => {
    const state = hand?.gesture.state ?? 'idle';
    if (state !== lastStateRef.current) {
      lastStateRef.current = state;
      counterRef.current += 1;
      setEvents((prev) => {
        const next: Event = {
          id: counterRef.current,
          state,
          tMs: performance.now(),
        };
        const merged = [next, ...prev].slice(0, 5);
        return merged;
      });
    }
  }, [hand?.gesture.state]);

  return (
    <GlassPanel variant="elevated" className="p-5 flex flex-col gap-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Hand size={14} style={{ color: meta.color }} />
          <span className="font-mono text-[10px] tracking-[0.2em] text-white/50 uppercase">
            Gesture state
          </span>
        </div>
        <GlassBadge tone={hand ? 'violet' : 'neutral'} pulse={!!hand} size="xs">
          {hand ? 'TRACKING' : 'NO HAND'}
        </GlassBadge>
      </div>

      {/* Current gesture — big pill */}
      <CurrentGesture meta={meta} confidence={confidence} active={!!hand} />

      {/* Confidence bar */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <span className="font-mono text-[9px] tracking-[0.2em] text-white/50 uppercase">
            Confidence
          </span>
          <span className="font-mono text-[10px] text-white/70 tabular-nums">
            {(confidence * 100).toFixed(0)}%
          </span>
        </div>
        <div
          className="h-1.5 rounded-full overflow-hidden"
          style={{ background: 'rgba(255,255,255,0.05)' }}
        >
          <motion.div
            className="h-full"
            animate={{ width: `${confidence * 100}%` }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            style={{
              background: `linear-gradient(90deg, ${meta.color}aa, ${meta.color})`,
              boxShadow: `0 0 12px ${meta.color}80`,
            }}
          />
        </div>
      </div>

      {/* Handedness + fingertip */}
      {hand && (
        <div className="grid grid-cols-2 gap-2">
          <MiniStat
            label="HAND"
            value={hand.handedness}
            tone="#a78bfa"
          />
          <MiniStat
            label="FINGERTIP"
            value={`${(hand.fingertip.x * 100).toFixed(0)},${(hand.fingertip.y * 100).toFixed(0)}`}
            tone="#67e8f9"
          />
        </div>
      )}

      {/* Recent history */}
      <div>
        <div className="font-mono text-[9px] tracking-[0.2em] text-white/50 uppercase mb-2">
          History
        </div>
        <div className="flex flex-col gap-1">
          <AnimatePresence initial={false}>
            {events.length === 0 ? (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="font-mono text-[10px] text-white/30 py-1"
              >
                — waiting for gesture changes —
              </motion.div>
            ) : (
              events.map((ev, i) => <HistoryRow key={ev.id} ev={ev} index={i} />)
            )}
          </AnimatePresence>
        </div>
      </div>
    </GlassPanel>
  );
}

// ---------------------------------------------------------------------

function CurrentGesture({
  meta,
  confidence,
  active,
}: {
  meta: GestureMeta;
  confidence: number;
  active: boolean;
}) {
  return (
    <motion.div
      key={meta.name}
      initial={{ opacity: 0, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      className="relative flex items-center gap-4 p-4 rounded-2xl overflow-hidden"
      style={{
        background: active
          ? `linear-gradient(135deg, ${meta.accent}, rgba(255,255,255,0.02))`
          : 'rgba(255,255,255,0.02)',
        border: `1px solid ${active ? meta.color + '40' : 'rgba(255,255,255,0.06)'}`,
        boxShadow: active ? `0 0 24px ${meta.color}25, inset 0 1px 0 ${meta.color}20` : undefined,
      }}
    >
      {/* Animated halo */}
      {active && (
        <motion.div
          className="absolute inset-0 pointer-events-none"
          initial={{ opacity: 0 }}
          animate={{ opacity: [0.15, 0.3, 0.15] }}
          transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
          style={{
            background: `radial-gradient(circle at 20% 50%, ${meta.color}30, transparent 60%)`,
          }}
        />
      )}

      <div
        className="relative z-10 w-14 h-14 rounded-xl flex items-center justify-center text-2xl font-display font-bold"
        style={{
          background: active ? meta.accent : 'rgba(255,255,255,0.04)',
          color: meta.color,
          border: `1px solid ${meta.color}40`,
          boxShadow: active ? `0 0 20px ${meta.color}60` : undefined,
        }}
      >
        {meta.glyph}
      </div>
      <div className="relative z-10 min-w-0">
        <div
          className="font-display font-extrabold text-[22px] tracking-[-0.02em] leading-tight truncate"
          style={{ color: meta.color }}
        >
          {meta.label}
        </div>
        <div className="text-white/55 text-[11px] leading-[1.5] mt-0.5">
          {meta.description}
        </div>
      </div>
      <div className="relative z-10 ml-auto">
        <div
          className="font-mono text-[22px] tabular-nums leading-none"
          style={{ color: meta.color }}
        >
          {(confidence * 100).toFixed(0)}
          <span className="text-[11px] ml-0.5 opacity-70">%</span>
        </div>
      </div>
    </motion.div>
  );
}

function MiniStat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: string;
}) {
  return (
    <div
      className="flex flex-col p-2.5 rounded-lg"
      style={{
        background: 'rgba(255,255,255,0.025)',
        border: '1px solid rgba(255,255,255,0.05)',
      }}
    >
      <span
        className="font-mono text-[9px] tracking-[0.18em] uppercase"
        style={{ color: tone, opacity: 0.9 }}
      >
        {label}
      </span>
      <span className="font-mono text-[13px] text-white/90 tabular-nums mt-0.5">
        {value}
      </span>
    </div>
  );
}

function HistoryRow({ ev, index }: { ev: Event; index: number }) {
  const meta = gestureMeta(ev.state);
  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1 - index * 0.14, x: 0 }}
      exit={{ opacity: 0, x: 8 }}
      transition={{ duration: 0.25 }}
      className="flex items-center gap-2"
    >
      <span
        className="w-1.5 h-1.5 rounded-full shrink-0"
        style={{ background: meta.color, boxShadow: `0 0 6px ${meta.color}` }}
      />
      <span
        className="font-mono text-[10px] tracking-[0.1em] uppercase flex-1 truncate"
        style={{ color: meta.color }}
      >
        {meta.label}
      </span>
      <span className="font-mono text-[9px] text-white/40 tabular-nums">
        {formatAgo(ev.tMs)}
      </span>
    </motion.div>
  );
}

function formatAgo(tMs: number): string {
  const d = Math.max(0, (performance.now() - tMs) / 1000);
  if (d < 1) return 'now';
  if (d < 10) return `${d.toFixed(1)}s`;
  return `${Math.floor(d)}s`;
}
