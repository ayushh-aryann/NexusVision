'use client';

import { motion } from 'framer-motion';
import clsx from 'clsx';
import type { ReactNode } from 'react';

export type BadgeTone = 'violet' | 'cyan' | 'emerald' | 'rose' | 'amber' | 'neutral';

interface GlassBadgeProps {
  tone?: BadgeTone;
  pulse?: boolean;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
  size?: 'xs' | 'sm' | 'md';
}

const tones: Record<BadgeTone, { fg: string; bg: string; border: string; glow: string }> = {
  violet: {
    fg: '#c4b5fd',
    bg: 'rgba(124,58,237,0.14)',
    border: 'rgba(167,139,250,0.35)',
    glow: 'rgba(167,139,250,0.25)',
  },
  cyan: {
    fg: '#67e8f9',
    bg: 'rgba(6,182,212,0.14)',
    border: 'rgba(103,232,249,0.35)',
    glow: 'rgba(103,232,249,0.25)',
  },
  emerald: {
    fg: '#6ee7b7',
    bg: 'rgba(5,150,105,0.14)',
    border: 'rgba(110,231,183,0.35)',
    glow: 'rgba(110,231,183,0.22)',
  },
  rose: {
    fg: '#fda4af',
    bg: 'rgba(225,29,72,0.14)',
    border: 'rgba(253,164,175,0.35)',
    glow: 'rgba(253,164,175,0.25)',
  },
  amber: {
    fg: '#fcd34d',
    bg: 'rgba(217,119,6,0.14)',
    border: 'rgba(252,211,77,0.35)',
    glow: 'rgba(252,211,77,0.25)',
  },
  neutral: {
    fg: 'rgba(255,255,255,0.7)',
    bg: 'rgba(255,255,255,0.04)',
    border: 'rgba(255,255,255,0.1)',
    glow: 'transparent',
  },
};

const sizeMap = {
  xs: { padY: '0.125rem', padX: '0.5rem', font: '9px', gap: '0.25rem' },
  sm: { padY: '0.25rem', padX: '0.625rem', font: '10px', gap: '0.375rem' },
  md: { padY: '0.375rem', padX: '0.875rem', font: '11px', gap: '0.5rem' },
};

export function GlassBadge({
  tone = 'violet',
  pulse = false,
  icon,
  children,
  className,
  size = 'sm',
}: GlassBadgeProps) {
  const t = tones[tone];
  const s = sizeMap[size];

  return (
    <span
      className={clsx(
        'inline-flex items-center rounded-full font-mono tracking-[0.15em] uppercase',
        className,
      )}
      style={{
        background: t.bg,
        color: t.fg,
        border: `1px solid ${t.border}`,
        boxShadow: t.glow !== 'transparent' ? `0 0 16px ${t.glow}` : 'none',
        padding: `${s.padY} ${s.padX}`,
        fontSize: s.font,
        gap: s.gap,
        backdropFilter: 'blur(8px)',
      }}
    >
      {pulse && (
        <span className="relative flex items-center justify-center w-1.5 h-1.5">
          <motion.span
            className="absolute inset-0 rounded-full"
            style={{ background: t.fg }}
            animate={{ scale: [1, 2, 1], opacity: [0.7, 0, 0.7] }}
            transition={{ duration: 2, repeat: Infinity }}
          />
          <span
            className="w-1.5 h-1.5 rounded-full"
            style={{ background: t.fg, boxShadow: `0 0 6px ${t.glow}` }}
          />
        </span>
      )}
      {icon && <span className="inline-flex">{icon}</span>}
      {children}
    </span>
  );
}
