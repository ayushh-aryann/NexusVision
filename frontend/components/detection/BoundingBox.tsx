'use client';

import { motion } from 'framer-motion';
import type { DetectedObject } from '@/lib/types';

interface BoundingBoxProps {
  obj: DetectedObject;
  /** Viewport dimensions in pixels (the overlay's size) */
  width: number;
  height: number;
}

/**
 * Single detection rendered as corner-bracket brackets + label pill.
 * SVG is used so strokes stay crisp at any DPI. Smooth position updates
 * via motion.g — bbox coords change every frame but visually lerp.
 */
export function BoundingBox({ obj, width, height }: BoundingBoxProps) {
  const [x1, y1, x2, y2] = obj.bbox;
  const px1 = x1 * width;
  const py1 = y1 * height;
  const px2 = x2 * width;
  const py2 = y2 * height;
  const w = Math.max(0, px2 - px1);
  const h = Math.max(0, py2 - py1);
  const bracket = Math.min(20, w * 0.18, h * 0.18);

  const labelText = `${obj.class.toUpperCase()} ${(obj.confidence * 100).toFixed(0)}%`;
  const labelWidth = labelText.length * 6.2 + 14;

  return (
    <motion.g
      initial={{ opacity: 0, scale: 0.6 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.6 }}
      transition={{ type: 'spring', stiffness: 240, damping: 26 }}
      style={{ transformOrigin: `${px1 + w / 2}px ${py1 + h / 2}px` }}
    >
      {/* Subtle internal fill */}
      <rect
        x={px1}
        y={py1}
        width={w}
        height={h}
        rx={4}
        fill={obj.color}
        opacity={0.06}
      />

      {/* Corner brackets */}
      <path
        d={`M${px1},${py1 + bracket} L${px1},${py1} L${px1 + bracket},${py1}`}
        stroke={obj.color}
        strokeWidth="2.2"
        fill="none"
        strokeLinecap="round"
      />
      <path
        d={`M${px2 - bracket},${py1} L${px2},${py1} L${px2},${py1 + bracket}`}
        stroke={obj.color}
        strokeWidth="2.2"
        fill="none"
        strokeLinecap="round"
      />
      <path
        d={`M${px2},${py2 - bracket} L${px2},${py2} L${px2 - bracket},${py2}`}
        stroke={obj.color}
        strokeWidth="2.2"
        fill="none"
        strokeLinecap="round"
      />
      <path
        d={`M${px1 + bracket},${py2} L${px1},${py2} L${px1},${py2 - bracket}`}
        stroke={obj.color}
        strokeWidth="2.2"
        fill="none"
        strokeLinecap="round"
      />

      {/* Label pill */}
      <g>
        <rect
          x={px1}
          y={Math.max(0, py1 - 20)}
          width={labelWidth}
          height={17}
          rx="3"
          fill={obj.color}
          filter="drop-shadow(0 4px 12px rgba(0,0,0,0.4))"
        />
        <text
          x={px1 + 6}
          y={Math.max(0, py1 - 20) + 12}
          fill="white"
          fontSize="10"
          fontFamily="var(--font-jetbrains-mono), monospace"
          fontWeight="600"
          letterSpacing="0.04em"
        >
          {labelText}
        </text>
      </g>

      {/* Tracking ID badge (top-right) */}
      <g>
        <rect
          x={px2 - 26}
          y={py1 + 4}
          width={22}
          height={14}
          rx="3"
          fill="rgba(0,0,0,0.55)"
          stroke={obj.color}
          strokeOpacity={0.5}
          strokeWidth={0.8}
        />
        <text
          x={px2 - 15}
          y={py1 + 14}
          fill={obj.color}
          fontSize="9"
          fontFamily="var(--font-jetbrains-mono), monospace"
          fontWeight="600"
          textAnchor="middle"
        >
          #{obj.id}
        </text>
      </g>
    </motion.g>
  );
}
