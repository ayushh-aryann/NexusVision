'use client';

/**
 * BrushSettings — the vertical toolbar for the sketching studio.
 * Colour swatches, brush size slider, pressure sensitivity toggle,
 * smoothing mode, undo/redo/clear, and export to PNG.
 */

import { motion } from 'framer-motion';
import {
  Brush, Undo2, Redo2, Trash2, Download, Eraser, Droplet,
} from 'lucide-react';
import {
  GlassPanel, GlassBadge, GlassSlider, GlassToggle, GlassSelect,
  type SelectOption,
} from '@/components/ui';
import { useSettings, type SmoothingMode } from '@/store/settingsStore';

export const BRUSH_COLORS = [
  '#a78bfa', // violet (default)
  '#67e8f9', // cyan
  '#6ee7b7', // emerald
  '#fbbf24', // amber
  '#f472b6', // pink
  '#fb7185', // rose
  '#c4b5fd', // lavender
  '#ffffff', // white
];

export type BrushTool = 'draw' | 'erase';

interface BrushSettingsProps {
  color: string;
  onColorChange: (c: string) => void;
  tool: BrushTool;
  onToolChange: (t: BrushTool) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onClear: () => void;
  onExport: () => void;
  strokeCount: number;
}

export function BrushSettings({
  color,
  onColorChange,
  tool,
  onToolChange,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onClear,
  onExport,
  strokeCount,
}: BrushSettingsProps) {
  const s = useSettings();

  const smoothingOptions: SelectOption<SmoothingMode>[] = [
    { value: 'none', label: 'None', description: 'Raw fingertip path' },
    { value: 'low', label: 'Low' },
    { value: 'medium', label: 'Medium' },
    { value: 'high', label: 'High', description: 'Catmull-Rom dense' },
  ];

  return (
    <GlassPanel variant="elevated" className="p-5 flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Brush size={14} className="text-[#a78bfa]" />
          <span className="font-mono text-[10px] tracking-[0.2em] text-white/50 uppercase">
            Brush
          </span>
        </div>
        <GlassBadge tone="violet" size="xs">
          {strokeCount} {strokeCount === 1 ? 'STROKE' : 'STROKES'}
        </GlassBadge>
      </div>

      {/* Tool toggle */}
      <div className="grid grid-cols-2 gap-2">
        <ToolButton
          active={tool === 'draw'}
          onClick={() => onToolChange('draw')}
          icon={<Droplet size={14} />}
          label="Draw"
          color={color}
        />
        <ToolButton
          active={tool === 'erase'}
          onClick={() => onToolChange('erase')}
          icon={<Eraser size={14} />}
          label="Erase"
          color="#fda4af"
        />
      </div>

      {/* Colour swatches */}
      <div>
        <div className="font-mono text-[9px] tracking-[0.2em] text-white/50 uppercase mb-2">
          Colour
        </div>
        <div className="grid grid-cols-4 gap-2">
          {BRUSH_COLORS.map((c) => (
            <Swatch
              key={c}
              color={c}
              active={c === color}
              onClick={() => onColorChange(c)}
            />
          ))}
        </div>
      </div>

      <Divider />

      {/* Brush size */}
      <GlassSlider
        label="Brush size"
        value={s.defaultBrushSize}
        onChange={(v) => s.set('defaultBrushSize', v)}
        min={1}
        max={24}
        step={1}
        precision={0}
        color="violet"
      />

      <GlassSelect<SmoothingMode>
        label="Stroke smoothing"
        value={s.strokeSmoothing}
        onChange={(v) => s.set('strokeSmoothing', v)}
        options={smoothingOptions}
      />

      <GlassToggle
        label="Velocity taper"
        description="Thinner lines at faster speeds"
        checked={s.pressureSensitivity}
        onChange={(v) => s.set('pressureSensitivity', v)}
        color="violet"
      />

      <GlassToggle
        label="Canvas dot grid"
        checked={s.canvasDotGrid}
        onChange={(v) => s.set('canvasDotGrid', v)}
        color="cyan"
      />

      <Divider />

      {/* Action row */}
      <div className="grid grid-cols-4 gap-2">
        <ActionButton
          disabled={!canUndo}
          onClick={onUndo}
          icon={<Undo2 size={13} />}
          label="Undo"
        />
        <ActionButton
          disabled={!canRedo}
          onClick={onRedo}
          icon={<Redo2 size={13} />}
          label="Redo"
        />
        <ActionButton
          disabled={strokeCount === 0}
          onClick={onClear}
          icon={<Trash2 size={13} />}
          label="Clear"
          tone="rose"
        />
        <ActionButton
          // Hard-disable Save on an empty canvas — no empty PNGs, ever.
          disabled={strokeCount === 0}
          onClick={onExport}
          icon={<Download size={13} />}
          label="Save"
          tone="emerald"
        />
      </div>
    </GlassPanel>
  );
}

// ---------------------------------------------------------------------

function ToolButton({
  active, onClick, icon, label, color,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  color: string;
}) {
  return (
    <motion.button
      whileTap={{ scale: 0.96 }}
      onClick={onClick}
      className="relative flex items-center justify-center gap-1.5 py-2 rounded-lg overflow-hidden"
      style={{
        background: active ? `${color}22` : 'rgba(255,255,255,0.02)',
        border: `1px solid ${active ? color + '66' : 'rgba(255,255,255,0.06)'}`,
        color: active ? color : 'rgba(255,255,255,0.7)',
        boxShadow: active ? `0 0 18px ${color}40, inset 0 1px 0 ${color}30` : undefined,
        transition: 'background 0.25s, box-shadow 0.25s',
      }}
    >
      {icon}
      <span className="font-mono text-[10px] tracking-[0.15em] uppercase">{label}</span>
    </motion.button>
  );
}

function Swatch({
  color, active, onClick,
}: {
  color: string; active: boolean; onClick: () => void;
}) {
  return (
    <motion.button
      whileHover={{ scale: 1.08 }}
      whileTap={{ scale: 0.94 }}
      onClick={onClick}
      className="relative aspect-square rounded-lg"
      style={{
        background: color,
        boxShadow: active
          ? `0 0 0 2px rgba(0,0,0,0.8), 0 0 0 4px ${color}, 0 0 18px ${color}90`
          : `0 0 6px ${color}40, inset 0 1px 0 rgba(255,255,255,0.2)`,
        transition: 'box-shadow 0.25s',
      }}
      aria-label={`Brush colour ${color}`}
    />
  );
}

function ActionButton({
  disabled = false, onClick, icon, label, tone,
}: {
  disabled?: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  tone?: 'rose' | 'emerald';
}) {
  const accent =
    tone === 'rose' ? '#fda4af' : tone === 'emerald' ? '#6ee7b7' : '#a78bfa';
  return (
    <motion.button
      whileHover={!disabled ? { y: -1 } : undefined}
      whileTap={!disabled ? { scale: 0.94 } : undefined}
      disabled={disabled}
      onClick={onClick}
      className="flex flex-col items-center justify-center gap-1 py-2 rounded-lg"
      style={{
        background: 'rgba(255,255,255,0.025)',
        border: `1px solid ${disabled ? 'rgba(255,255,255,0.04)' : accent + '30'}`,
        color: disabled ? 'rgba(255,255,255,0.25)' : accent,
        cursor: disabled ? 'not-allowed' : 'pointer',
        transition: 'all 0.2s',
      }}
    >
      {icon}
      <span className="font-mono text-[9px] tracking-[0.15em] uppercase">{label}</span>
    </motion.button>
  );
}

function Divider() {
  return (
    <div
      className="h-px w-full"
      style={{
        background:
          'linear-gradient(90deg, transparent, rgba(255,255,255,0.1), transparent)',
      }}
    />
  );
}
