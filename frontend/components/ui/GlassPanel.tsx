'use client';

import { forwardRef, type HTMLAttributes, type ReactNode } from 'react';
import clsx from 'clsx';

export type GlassVariant = 'default' | 'strong' | 'subtle' | 'elevated';
export type GlassGlow = 'none' | 'violet' | 'cyan' | 'emerald' | 'rose';

interface GlassPanelProps extends HTMLAttributes<HTMLDivElement> {
  variant?: GlassVariant;
  glow?: GlassGlow;
  rim?: boolean;
  interactive?: boolean;
  children?: ReactNode;
}

const variantStyles: Record<GlassVariant, React.CSSProperties> = {
  default: {
    background: 'rgba(15, 15, 34, 0.55)',
    backdropFilter: 'blur(24px) saturate(180%)',
    WebkitBackdropFilter: 'blur(24px) saturate(180%)',
    border: '1px solid rgba(255, 255, 255, 0.08)',
  },
  strong: {
    background: 'rgba(15, 15, 34, 0.82)',
    backdropFilter: 'blur(32px) saturate(200%)',
    WebkitBackdropFilter: 'blur(32px) saturate(200%)',
    border: '1px solid rgba(255, 255, 255, 0.1)',
  },
  subtle: {
    background: 'rgba(255, 255, 255, 0.02)',
    backdropFilter: 'blur(16px)',
    WebkitBackdropFilter: 'blur(16px)',
    border: '1px solid rgba(255, 255, 255, 0.05)',
  },
  elevated: {
    background:
      'linear-gradient(180deg, rgba(25, 25, 50, 0.72) 0%, rgba(15, 15, 34, 0.78) 100%)',
    backdropFilter: 'blur(28px) saturate(180%)',
    WebkitBackdropFilter: 'blur(28px) saturate(180%)',
    border: '1px solid rgba(255, 255, 255, 0.1)',
  },
};

const glowShadows: Record<GlassGlow, string> = {
  none: '',
  violet: '0 0 40px rgba(124, 58, 237, 0.3), 0 0 80px rgba(124, 58, 237, 0.12)',
  cyan: '0 0 40px rgba(6, 182, 212, 0.3), 0 0 80px rgba(6, 182, 212, 0.12)',
  emerald: '0 0 40px rgba(5, 150, 105, 0.25)',
  rose: '0 0 40px rgba(225, 29, 72, 0.3)',
};

export const GlassPanel = forwardRef<HTMLDivElement, GlassPanelProps>(
  (
    {
      variant = 'default',
      glow = 'none',
      rim = true,
      interactive = false,
      className,
      style,
      children,
      ...rest
    },
    ref,
  ) => {
    const base: React.CSSProperties = {
      ...variantStyles[variant],
      borderRadius: '16px',
      boxShadow: [
        'inset 0 1px 0 rgba(255, 255, 255, 0.08)',
        '0 20px 60px -30px rgba(0, 0, 0, 0.7)',
        glowShadows[glow],
      ]
        .filter(Boolean)
        .join(', '),
      position: 'relative',
      transition: interactive
        ? 'transform 220ms var(--ease-spring), border-color 220ms, box-shadow 220ms'
        : undefined,
      ...style,
    };

    return (
      <div
        ref={ref}
        className={clsx(rim && 'rim-highlight', className)}
        style={base}
        {...rest}
      >
        {children}
      </div>
    );
  },
);

GlassPanel.displayName = 'GlassPanel';
