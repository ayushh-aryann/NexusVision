'use client';

import { type ReactNode } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import clsx from 'clsx';

interface HoverTiltCardProps {
  children: ReactNode;
  maxTilt?: number;
  scale?: number;
  className?: string;
  style?: React.CSSProperties;
  /** Enable the cursor-following specular highlight overlay */
  specular?: boolean;
  /** Translate card forward on hover (z in px) */
  liftZ?: number;
}

/**
 * 3D perspective tilt card — responds to mouse position with
 * rotateX/rotateY + translateZ. Inner .tilt-content lifts forward
 * to enhance parallax. Optional specular highlight simulates
 * a light reflection moving across the surface.
 */
export function HoverTiltCard({
  children,
  maxTilt = 10,
  scale = 1.02,
  className,
  style,
  specular = true,
  liftZ = 20,
}: HoverTiltCardProps) {
  const mx = useMotionValue(0);
  const my = useMotionValue(0);

  const rotX = useSpring(useTransform(my, [-0.5, 0.5], [maxTilt, -maxTilt]), {
    stiffness: 200,
    damping: 22,
  });
  const rotY = useSpring(useTransform(mx, [-0.5, 0.5], [-maxTilt, maxTilt]), {
    stiffness: 200,
    damping: 22,
  });

  const specularX = useTransform(mx, [-0.5, 0.5], ['0%', '100%']);
  const specularY = useTransform(my, [-0.5, 0.5], ['0%', '100%']);
  const specularBg = useTransform(
    [specularX, specularY],
    ([x, y]) =>
      `radial-gradient(600px circle at ${x} ${y}, rgba(255,255,255,0.1), transparent 45%)`,
  );

  return (
    <motion.div
      className={clsx('relative', className)}
      style={{ perspective: 1400, transformStyle: 'preserve-3d', ...style }}
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        mx.set((e.clientX - r.left) / r.width - 0.5);
        my.set((e.clientY - r.top) / r.height - 0.5);
      }}
      onMouseLeave={() => {
        mx.set(0);
        my.set(0);
      }}
      whileHover={{ scale }}
      transition={{ type: 'spring', stiffness: 300, damping: 28 }}
    >
      <motion.div
        className="relative w-full h-full"
        style={{
          rotateX: rotX,
          rotateY: rotY,
          transformStyle: 'preserve-3d',
          transform: `translateZ(${liftZ}px)`,
        }}
      >
        {children}
        {specular && (
          <motion.div
            aria-hidden
            className="absolute inset-0 pointer-events-none rounded-[inherit] overflow-hidden"
            style={{ background: specularBg, mixBlendMode: 'overlay' }}
          />
        )}
      </motion.div>
    </motion.div>
  );
}
