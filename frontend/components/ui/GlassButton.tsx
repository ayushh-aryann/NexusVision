'use client';

import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { motion, useMotionValue, useTransform, useSpring, type HTMLMotionProps } from 'framer-motion';
import clsx from 'clsx';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface GlassButtonProps
  extends Omit<HTMLMotionProps<'button'>, 'ref' | 'children'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  loading?: boolean;
  fullWidth?: boolean;
  children?: ReactNode;
}

const sizeStyles: Record<ButtonSize, { padding: string; font: string; gap: string; radius: string }> = {
  sm: { padding: '0.5rem 1rem', font: '12px', gap: '0.375rem', radius: '10px' },
  md: { padding: '0.7rem 1.3rem', font: '13px', gap: '0.5rem', radius: '12px' },
  lg: { padding: '0.9rem 1.6rem', font: '14px', gap: '0.625rem', radius: '14px' },
};

const variantStyles: Record<
  ButtonVariant,
  { bg: string; color: string; border: string; shadow: string; specular: string }
> = {
  primary: {
    bg: 'linear-gradient(180deg, rgba(167,139,250,0.95) 0%, rgba(124,58,237,1) 100%)',
    color: 'white',
    border: '1px solid rgba(255,255,255,0.18)',
    shadow:
      'inset 0 1px 0 rgba(255,255,255,0.35), inset 0 -1px 0 rgba(0,0,0,0.2), 0 10px 30px rgba(124,58,237,0.45), 0 0 30px rgba(167,139,250,0.25)',
    specular: 'rgba(255,255,255,0.35)',
  },
  secondary: {
    bg: 'rgba(255,255,255,0.04)',
    color: 'rgba(255,255,255,0.92)',
    border: '1px solid rgba(255,255,255,0.12)',
    shadow: 'inset 0 1px 0 rgba(255,255,255,0.1), 0 8px 24px rgba(0,0,0,0.4)',
    specular: 'rgba(255,255,255,0.15)',
  },
  ghost: {
    bg: 'rgba(255,255,255,0.02)',
    color: 'rgba(255,255,255,0.7)',
    border: '1px solid rgba(255,255,255,0.06)',
    shadow: 'inset 0 1px 0 rgba(255,255,255,0.05)',
    specular: 'rgba(255,255,255,0.08)',
  },
  danger: {
    bg: 'linear-gradient(180deg, rgba(251,113,133,0.95) 0%, rgba(225,29,72,1) 100%)',
    color: 'white',
    border: '1px solid rgba(255,255,255,0.18)',
    shadow:
      'inset 0 1px 0 rgba(255,255,255,0.3), inset 0 -1px 0 rgba(0,0,0,0.2), 0 10px 30px rgba(225,29,72,0.45)',
    specular: 'rgba(255,255,255,0.3)',
  },
  success: {
    bg: 'linear-gradient(180deg, rgba(110,231,183,0.95) 0%, rgba(5,150,105,1) 100%)',
    color: 'white',
    border: '1px solid rgba(255,255,255,0.18)',
    shadow:
      'inset 0 1px 0 rgba(255,255,255,0.3), inset 0 -1px 0 rgba(0,0,0,0.2), 0 10px 30px rgba(5,150,105,0.4)',
    specular: 'rgba(255,255,255,0.28)',
  },
};

export const GlassButton = forwardRef<HTMLButtonElement, GlassButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      leftIcon,
      rightIcon,
      loading,
      fullWidth,
      disabled,
      className,
      style,
      children,
      ...rest
    },
    ref,
  ) => {
    const mouseX = useMotionValue(50);
    const mouseY = useMotionValue(50);
    const sx = useSpring(mouseX, { stiffness: 300, damping: 30 });
    const sy = useSpring(mouseY, { stiffness: 300, damping: 30 });

    const s = sizeStyles[size];
    const v = variantStyles[variant];

    const specularBg = useTransform(
      [sx, sy],
      ([x, y]) =>
        `radial-gradient(180px circle at ${x}% ${y}%, ${v.specular}, transparent 60%)`,
    );

    const isDisabled = disabled || loading;

    return (
      <motion.button
        ref={ref}
        disabled={isDisabled}
        whileHover={isDisabled ? undefined : { scale: 1.03, y: -1 }}
        whileTap={isDisabled ? undefined : { scale: 0.97, y: 0 }}
        transition={{ type: 'spring', stiffness: 400, damping: 28 }}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          mouseX.set(((e.clientX - r.left) / r.width) * 100);
          mouseY.set(((e.clientY - r.top) / r.height) * 100);
        }}
        className={clsx(
          'relative overflow-hidden font-medium inline-flex items-center justify-center select-none',
          fullWidth && 'w-full',
          isDisabled && 'opacity-50 cursor-not-allowed',
          className,
        )}
        style={{
          background: v.bg,
          color: v.color,
          border: v.border,
          boxShadow: v.shadow,
          padding: s.padding,
          fontSize: s.font,
          gap: s.gap,
          borderRadius: s.radius,
          backdropFilter: variant === 'secondary' || variant === 'ghost' ? 'blur(20px)' : undefined,
          WebkitBackdropFilter:
            variant === 'secondary' || variant === 'ghost' ? 'blur(20px)' : undefined,
          ...style,
        }}
        {...rest}
      >
        {/* Specular highlight that follows cursor */}
        {!isDisabled && (
          <motion.span
            aria-hidden
            className="absolute inset-0 pointer-events-none"
            style={{ background: specularBg }}
          />
        )}
        {loading ? (
          <motion.span
            aria-hidden
            className="w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent"
            animate={{ rotate: 360 }}
            transition={{ duration: 0.8, repeat: Infinity, ease: 'linear' }}
          />
        ) : (
          <>
            {leftIcon && <span className="relative z-10 inline-flex shrink-0">{leftIcon}</span>}
            {children && <span className="relative z-10">{children}</span>}
            {rightIcon && <span className="relative z-10 inline-flex shrink-0">{rightIcon}</span>}
          </>
        )}
      </motion.button>
    );
  },
);

GlassButton.displayName = 'GlassButton';
