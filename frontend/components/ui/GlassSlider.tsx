'use client';

import { useRef, useState, useCallback, useEffect } from 'react';
import { motion } from 'framer-motion';
import clsx from 'clsx';

interface GlassSliderProps {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label?: string;
  unit?: string;
  color?: 'violet' | 'cyan' | 'emerald' | 'amber';
  className?: string;
  /** Number of decimal places in the displayed value */
  precision?: number;
}

const colorMap = {
  violet: { on: '#a78bfa', glow: 'rgba(167,139,250,0.45)' },
  cyan: { on: '#67e8f9', glow: 'rgba(103,232,249,0.45)' },
  emerald: { on: '#6ee7b7', glow: 'rgba(110,231,183,0.45)' },
  amber: { on: '#fbbf24', glow: 'rgba(251,191,36,0.45)' },
};

export function GlassSlider({
  value,
  onChange,
  min = 0,
  max = 1,
  step = 0.01,
  label,
  unit,
  color = 'violet',
  className,
  precision = 2,
}: GlassSliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const c = colorMap[color];
  const pct = ((value - min) / (max - min)) * 100;

  const updateFromClient = useCallback(
    (clientX: number) => {
      if (!trackRef.current) return;
      const r = trackRef.current.getBoundingClientRect();
      const raw = (clientX - r.left) / r.width;
      const clamped = Math.max(0, Math.min(1, raw));
      const v = min + clamped * (max - min);
      const stepped = Math.round(v / step) * step;
      onChange(Math.max(min, Math.min(max, stepped)));
    },
    [min, max, step, onChange],
  );

  useEffect(() => {
    if (!dragging) return;
    const move = (e: MouseEvent) => updateFromClient(e.clientX);
    const up = () => setDragging(false);
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
    return () => {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
    };
  }, [dragging, updateFromClient]);

  return (
    <div className={clsx('w-full', className)}>
      {(label || unit) && (
        <div className="flex items-center justify-between mb-2">
          {label && (
            <span className="font-mono text-[10px] tracking-[0.15em] text-white/50 uppercase">
              {label}
            </span>
          )}
          <span className="font-mono text-[11px] text-white/80 tabular-nums">
            {value.toFixed(precision)}
            {unit && <span className="text-white/40 ml-0.5">{unit}</span>}
          </span>
        </div>
      )}
      <div
        ref={trackRef}
        onMouseDown={(e) => {
          setDragging(true);
          updateFromClient(e.clientX);
        }}
        className="relative h-2 rounded-full cursor-pointer group"
        style={{
          background: 'rgba(255,255,255,0.05)',
          border: '1px solid rgba(255,255,255,0.06)',
          boxShadow: 'inset 0 1px 2px rgba(0,0,0,0.4)',
        }}
      >
        {/* Filled track */}
        <motion.div
          className="absolute left-0 top-0 bottom-0 rounded-full"
          style={{
            width: `${pct}%`,
            background: `linear-gradient(90deg, ${c.on}cc, ${c.on})`,
            boxShadow: `0 0 12px ${c.glow}`,
          }}
          transition={{ type: 'spring', stiffness: 300, damping: 30 }}
        />
        {/* Thumb */}
        <motion.div
          className="absolute top-1/2 w-4 h-4 rounded-full -translate-y-1/2 -translate-x-1/2 pointer-events-none"
          style={{
            left: `${pct}%`,
            background: `radial-gradient(circle, white 0%, ${c.on} 80%)`,
            border: `1px solid ${c.on}`,
            boxShadow: `0 0 0 4px ${c.on}20, 0 0 16px ${c.glow}`,
          }}
          animate={{ scale: dragging ? 1.3 : 1 }}
          transition={{ type: 'spring', stiffness: 400, damping: 25 }}
        />
      </div>
    </div>
  );
}
