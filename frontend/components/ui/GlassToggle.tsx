'use client';

import { motion } from 'framer-motion';
import clsx from 'clsx';

interface GlassToggleProps {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: string;
  description?: string;
  color?: 'violet' | 'cyan' | 'emerald';
  disabled?: boolean;
  className?: string;
}

const colorMap = {
  violet: { on: '#a78bfa', glow: 'rgba(167,139,250,0.4)' },
  cyan: { on: '#67e8f9', glow: 'rgba(103,232,249,0.4)' },
  emerald: { on: '#6ee7b7', glow: 'rgba(110,231,183,0.4)' },
};

export function GlassToggle({
  checked,
  onChange,
  label,
  description,
  color = 'violet',
  disabled,
  className,
}: GlassToggleProps) {
  const c = colorMap[color];
  return (
    <label
      className={clsx(
        'flex items-center justify-between gap-4 cursor-pointer select-none',
        disabled && 'opacity-50 cursor-not-allowed',
        className,
      )}
    >
      {(label || description) && (
        <div className="flex flex-col gap-0.5 min-w-0">
          {label && (
            <span className="font-mono text-[10px] tracking-[0.15em] text-white/70 uppercase">
              {label}
            </span>
          )}
          {description && (
            <span className="text-[11px] text-white/40 leading-tight">{description}</span>
          )}
        </div>
      )}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => !disabled && onChange(!checked)}
        className="relative shrink-0 w-11 h-6 rounded-full"
        style={{
          background: checked ? c.on : 'rgba(255,255,255,0.06)',
          border: `1px solid ${checked ? c.on : 'rgba(255,255,255,0.12)'}`,
          boxShadow: checked
            ? `0 0 16px ${c.glow}, inset 0 1px 0 rgba(255,255,255,0.3)`
            : 'inset 0 1px 2px rgba(0,0,0,0.4)',
          transition: 'all 0.25s var(--ease-smooth)',
        }}
      >
        <motion.span
          className="absolute top-[2px] w-[18px] h-[18px] rounded-full"
          style={{
            background: 'white',
            boxShadow: '0 2px 6px rgba(0,0,0,0.4)',
          }}
          animate={{ x: checked ? 22 : 2 }}
          transition={{ type: 'spring', stiffness: 500, damping: 30 }}
        />
      </button>
    </label>
  );
}
