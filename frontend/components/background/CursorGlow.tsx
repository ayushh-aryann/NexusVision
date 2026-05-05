'use client';

import { useEffect, useRef } from 'react';
import { useAppStore } from '@/store/appStore';

/**
 * Large radial gradient that follows the cursor and tints based on
 * active section. Rendered as a fixed-position div above the Three.js
 * canvas but below the UI. Updated via requestAnimationFrame to
 * avoid React re-renders on every mousemove.
 */
export function CursorGlow() {
  const ref = useRef<HTMLDivElement>(null);
  const targetX = useRef(0);
  const targetY = useRef(0);
  const currentX = useRef(0);
  const currentY = useRef(0);
  const rafId = useRef<number>();

  const palette = useAppStore((s) => s.palette);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      targetX.current = e.clientX;
      targetY.current = e.clientY;
    };
    window.addEventListener('mousemove', onMove, { passive: true });

    const tick = () => {
      // Smooth chase
      currentX.current += (targetX.current - currentX.current) * 0.1;
      currentY.current += (targetY.current - currentY.current) * 0.1;
      if (ref.current) {
        ref.current.style.transform = `translate3d(${currentX.current - 300}px, ${currentY.current - 300}px, 0)`;
      }
      rafId.current = requestAnimationFrame(tick);
    };
    rafId.current = requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('mousemove', onMove);
      if (rafId.current) cancelAnimationFrame(rafId.current);
    };
  }, []);

  return (
    <div
      ref={ref}
      aria-hidden
      className="pointer-events-none fixed top-0 left-0 w-[600px] h-[600px] z-[1]"
      style={{
        background: `radial-gradient(circle at center, ${palette.glow} 0%, transparent 60%)`,
        mixBlendMode: 'screen',
        opacity: 0.75,
        transition: 'background 1.2s var(--ease-smooth)',
        willChange: 'transform',
      }}
    />
  );
}
