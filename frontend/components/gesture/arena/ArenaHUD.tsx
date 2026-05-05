'use client';

/**
 * ArenaHUD — two small panels that live beside the arena:
 *   - GestureLegend: teaches the user which gesture does what
 *   - SceneStats: object count, current selection, camera zoom/pan
 *
 * Both update live as the user interacts.
 */

import { motion } from 'framer-motion';
import { Sparkles, Box, Trash2, Plus, Hand } from 'lucide-react';
import { GlassPanel, GlassBadge, GlassButton } from '@/components/ui';
import { useArena } from '@/lib/arenaStore';
import { gestureMeta } from '@/lib/gestureStateMachine';
import type { GestureName, HandResult } from '@/lib/types';

interface GestureBinding {
  gesture: GestureName;
  action: string;
  hint: string;
}

// Note: thumbs_up is intentionally not mapped to any action. It is
// still a valid gesture the classifier can emit — we just don't bind
// destructive shortcuts to it.
const BINDINGS: GestureBinding[] = [
  { gesture: 'pointing',     action: 'MOVE CURSOR',   hint: 'index finger up, move the tip' },
  { gesture: 'pinch_close',  action: 'GRAB & MOVE',   hint: 'touch thumb + index over object' },
  { gesture: 'pinch_open',   action: 'SPAWN OBJECT',  hint: 'fan fingers wide apart' },
  { gesture: 'drag',         action: 'PAN CAMERA',    hint: 'closed fist, drift across' },
  { gesture: 'expand',       action: 'SCALE UP',      hint: 'spread thumb + index' },
  { gesture: 'compress',     action: 'SCALE DOWN',    hint: 'close thumb + index' },
  { gesture: 'swipe_delete', action: 'DELETE',        hint: 'open palm, fast horizontal swipe' },
  { gesture: 'peace',        action: 'RESET CAMERA',  hint: 'index + middle fingers up' },
];

export function GestureLegend({
  hand,
  running,
}: {
  hand: HandResult | null;
  running: boolean;
}) {
  const current = hand?.gesture.state;
  return (
    <GlassPanel variant="elevated" className="p-5 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Hand size={14} className="text-[#6ee7b7]" />
          <span className="font-mono text-[10px] tracking-[0.2em] text-white/50 uppercase">
            Gesture map
          </span>
        </div>
        <GlassBadge tone="emerald" size="xs">
          {BINDINGS.length} MOVES
        </GlassBadge>
      </div>

      {/* Live hint — current recognised gesture, confidence, or a clear
          "not recognised" label when the classifier isn't confident. */}
      <LiveGestureHint hand={hand} running={running} />

      <div className="flex flex-col gap-1.5">
        {BINDINGS.map((b) => (
          <LegendRow
            key={b.gesture}
            binding={b}
            active={b.gesture === current}
          />
        ))}
      </div>
    </GlassPanel>
  );
}

// ---------------------------------------------------------------------

function LiveGestureHint({
  hand,
  running,
}: {
  hand: HandResult | null;
  running: boolean;
}) {
  const state = hand?.gesture.state ?? 'idle';
  const conf = hand?.gesture.confidence ?? 0;
  const meta = gestureMeta(state);

  let color: string;
  let text: string;
  if (!running) {
    color = '#6b7280';
    text = 'Arena stopped — press Start arena';
  } else if (!hand) {
    color = '#fda4af';
    text = 'No hand detected';
  } else if (state === 'idle' || conf < 0.6) {
    color = '#9ca3af';
    text = 'No confident gesture detected';
  } else {
    color = meta.color;
    text = `${meta.label} · ${(conf * 100).toFixed(0)}%`;
  }

  return (
    <div
      className="flex items-center gap-2 px-3 py-2 rounded-lg"
      style={{
        background: `${color}15`,
        border: `1px solid ${color}30`,
      }}
    >
      <motion.span
        className="w-1.5 h-1.5 rounded-full shrink-0"
        animate={{ opacity: hand ? [1, 0.35, 1] : 0.5 }}
        transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
        style={{ background: color, boxShadow: `0 0 6px ${color}` }}
      />
      <span
        className="font-mono text-[11px] tracking-[0.05em] truncate"
        style={{ color }}
      >
        {text}
      </span>
    </div>
  );
}

function LegendRow({
  binding, active,
}: { binding: GestureBinding; active: boolean }) {
  const meta = gestureMeta(binding.gesture);
  return (
    <motion.div
      animate={{
        backgroundColor: active
          ? `${meta.color}20`
          : 'rgba(255,255,255,0.015)',
        borderColor: active
          ? `${meta.color}50`
          : 'rgba(255,255,255,0.05)',
      }}
      transition={{ duration: 0.25 }}
      className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg border"
    >
      <div
        className="w-7 h-7 rounded-md flex items-center justify-center text-[14px] shrink-0"
        style={{
          background: active ? `${meta.color}28` : 'rgba(255,255,255,0.03)',
          color: meta.color,
          border: `1px solid ${active ? meta.color + '50' : 'rgba(255,255,255,0.06)'}`,
          boxShadow: active ? `0 0 12px ${meta.color}60` : undefined,
        }}
      >
        {meta.glyph}
      </div>
      <div className="min-w-0 flex-1">
        <div
          className="font-mono text-[10px] tracking-[0.12em] uppercase truncate"
          style={{ color: active ? meta.color : 'rgba(255,255,255,0.75)' }}
        >
          {binding.action}
        </div>
        <div className="font-mono text-[9px] text-white/35 truncate">
          {binding.hint}
        </div>
      </div>
      {active && (
        <motion.span
          layoutId="legend-active"
          className="w-1 h-5 rounded-full shrink-0"
          style={{
            background: meta.color,
            boxShadow: `0 0 10px ${meta.color}`,
          }}
        />
      )}
    </motion.div>
  );
}

// ---------------------------------------------------------------------

export function SceneStats({
  onSpawn,
  onClear,
  onResetCamera,
}: {
  onSpawn: () => void;
  onClear: () => void;
  onResetCamera: () => void;
}) {
  const objects = useArena((s) => s.objects);
  const selectedId = useArena((s) => s.selectedId);
  const camera = useArena((s) => s.camera);
  const selected = objects.find((o) => o.id === selectedId) ?? null;

  return (
    <GlassPanel variant="elevated" className="p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles size={14} className="text-[#6ee7b7]" />
          <span className="font-mono text-[10px] tracking-[0.2em] text-white/50 uppercase">
            Scene
          </span>
        </div>
        <GlassBadge tone="emerald" pulse size="xs">
          LIVE
        </GlassBadge>
      </div>

      {/* Big counter */}
      <div>
        <div
          className="font-display font-extrabold text-[46px] tracking-[-0.04em] leading-none tabular-nums"
          style={{
            background: 'linear-gradient(90deg, #6ee7b7, #67e8f9)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
          }}
        >
          {String(objects.length).padStart(2, '0')}
        </div>
        <div className="font-mono text-[10px] tracking-[0.2em] text-white/40 mt-1">
          OBJECTS IN SCENE
        </div>
      </div>

      {/* 2x2 mini stats */}
      <div className="grid grid-cols-2 gap-2">
        <MiniStat
          label="ZOOM"
          value={`${(camera.zoom * 100).toFixed(0)}%`}
          tone="#6ee7b7"
        />
        <MiniStat
          label="PAN"
          value={`${(camera.panX * 100).toFixed(0)},${(camera.panY * 100).toFixed(0)}`}
          tone="#67e8f9"
        />
        <MiniStat
          label="SELECTED"
          value={selected ? selected.kind.toUpperCase() : '—'}
          tone={selected?.color ?? '#6b7280'}
        />
        <MiniStat
          label="SCALE"
          value={selected ? `${(selected.scale * 100).toFixed(0)}%` : '—'}
          tone="#a78bfa"
        />
      </div>

      {/* Manual controls (for users without a camera) */}
      <div className="flex flex-col gap-2">
        <GlassButton
          variant="secondary"
          size="sm"
          fullWidth
          leftIcon={<Plus size={12} />}
          onClick={onSpawn}
        >
          Spawn object
        </GlassButton>
        <div className="grid grid-cols-2 gap-2">
          <GlassButton
            variant="ghost"
            size="sm"
            fullWidth
            leftIcon={<Box size={12} />}
            onClick={onResetCamera}
          >
            Reset cam
          </GlassButton>
          <GlassButton
            variant="danger"
            size="sm"
            fullWidth
            leftIcon={<Trash2 size={12} />}
            onClick={onClear}
          >
            Clear
          </GlassButton>
        </div>
      </div>
    </GlassPanel>
  );
}

function MiniStat({
  label, value, tone,
}: { label: string; value: string; tone: string }) {
  return (
    <div
      className="flex flex-col gap-0.5 p-2.5 rounded-lg"
      style={{
        background: 'rgba(255,255,255,0.025)',
        border: '1px solid rgba(255,255,255,0.05)',
      }}
    >
      <span
        className="font-mono text-[9px] tracking-[0.15em] uppercase"
        style={{ color: tone }}
      >
        {label}
      </span>
      <span className="font-mono text-[12px] text-white/90 tabular-nums truncate">
        {value}
      </span>
    </div>
  );
}
