'use client';

import { AnimatePresence } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import type { DetectedObject } from '@/lib/types';
import { BoundingBox } from './BoundingBox';

interface DetectionOverlayProps {
  objects: DetectedObject[];
  containerRef: React.RefObject<HTMLElement>;
  showScanLine?: boolean;
}

/**
 * SVG overlay that tracks its container's pixel size and draws all
 * bounding boxes relative to that. ResizeObserver keeps dimensions
 * in sync with a responsive video element.
 */
export function DetectionOverlay({
  objects,
  containerRef,
  showScanLine = true,
}: DetectionOverlayProps) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      setSize({ w: r.width, h: r.height });
    });
    ro.observe(el);
    const r = el.getBoundingClientRect();
    setSize({ w: r.width, h: r.height });
    return () => ro.disconnect();
  }, [containerRef]);

  return (
    <svg
      ref={svgRef}
      className="absolute inset-0 w-full h-full pointer-events-none z-10"
      viewBox={`0 0 ${size.w || 1} ${size.h || 1}`}
      preserveAspectRatio="none"
    >
      {showScanLine && size.h > 0 && (
        <line
          x1="0"
          x2={size.w}
          y1="0"
          y2="0"
          stroke="rgba(103,232,249,0.6)"
          strokeWidth="2"
        >
          <animate
            attributeName="y1"
            values={`0;${size.h * 0.95};0`}
            dur="4s"
            repeatCount="indefinite"
          />
          <animate
            attributeName="y2"
            values={`0;${size.h * 0.95};0`}
            dur="4s"
            repeatCount="indefinite"
          />
        </line>
      )}

      <AnimatePresence>
        {objects.map((obj) => (
          <BoundingBox
            key={obj.id}
            obj={obj}
            width={size.w || 1}
            height={size.h || 1}
          />
        ))}
      </AnimatePresence>
    </svg>
  );
}
