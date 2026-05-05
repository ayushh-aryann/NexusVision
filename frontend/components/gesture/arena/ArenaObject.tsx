'use client';

/**
 * ArenaObject — an individual floating shape.
 *
 * Rendered as SVG for crisp scaling + easy gradient/filter effects.
 * Each `ShapeKind` has its own SVG geometry, but they all share a
 * common glassy treatment (radial gradient, subtle specular, outer
 * glow) plus idle motion (slow breathing scale + hover).
 */

import { motion } from 'framer-motion';
import type { ArenaObject as ArenaObj } from '@/lib/arenaStore';

interface Props {
  object: ArenaObj;
  selected: boolean;
  /** Canvas size so we can convert normalized → px */
  width: number;
  height: number;
  onPointerDown?: (id: string) => void;
}

export function ArenaObject({ object, selected, width, height, onPointerDown }: Props) {
  const baseSize = Math.min(width, height) * 0.18 * object.scale;
  const cx = object.x * width;
  const cy = object.y * height;

  return (
    <motion.g
      initial={{ opacity: 0, scale: 0.5 }}
      animate={{
        opacity: 1,
        scale: [1, 1.04, 1],
      }}
      transition={{
        opacity: { duration: 0.45, ease: [0.16, 1, 0.3, 1] },
        scale: { duration: 4 + (object.bornAt % 3), repeat: Infinity, ease: 'easeInOut' },
      }}
      exit={{ opacity: 0, scale: 0.3, transition: { duration: 0.25 } }}
      style={{ transformOrigin: `${cx}px ${cy}px` }}
      onPointerDown={() => onPointerDown?.(object.id)}
    >
      <g
        transform={`translate(${cx} ${cy}) rotate(${(object.rotation * 180) / Math.PI})`}
        style={{ cursor: 'grab' }}
      >
        {/* Outer selection halo */}
        {selected && (
          <motion.circle
            r={baseSize * 0.9}
            fill="none"
            stroke={object.color}
            strokeWidth={1.5}
            strokeDasharray="3 5"
            animate={{ rotate: 360 }}
            transition={{ duration: 12, repeat: Infinity, ease: 'linear' }}
            style={{ filter: `drop-shadow(0 0 6px ${object.color})` }}
          />
        )}

        {/* Outer glow ring */}
        <circle
          r={baseSize * 0.78}
          fill={`url(#arena-glow-${object.id})`}
          opacity={selected ? 0.95 : 0.7}
        />

        {/* Shape */}
        <ShapeBody kind={object.kind} size={baseSize} color={object.color} />

        {/* Specular highlight */}
        <ellipse
          cx={-baseSize * 0.15}
          cy={-baseSize * 0.2}
          rx={baseSize * 0.28}
          ry={baseSize * 0.14}
          fill="white"
          opacity={0.18}
          style={{ filter: 'blur(2px)' }}
        />
      </g>

      {/* Per-object gradient def (unique per id so we can vary intensity) */}
      <defs>
        <radialGradient id={`arena-glow-${object.id}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={object.color} stopOpacity={selected ? 0.7 : 0.55} />
          <stop offset="50%" stopColor={object.color} stopOpacity={0.15} />
          <stop offset="100%" stopColor={object.color} stopOpacity={0} />
        </radialGradient>
        <linearGradient id={`arena-fill-${object.id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={object.color} stopOpacity={0.9} />
          <stop offset="100%" stopColor={object.color} stopOpacity={0.35} />
        </linearGradient>
      </defs>
    </motion.g>
  );
}

// ---------------------------------------------------------------------

function ShapeBody({
  kind, size, color,
}: { kind: ArenaObj['kind']; size: number; color: string }) {
  const glow = { filter: `drop-shadow(0 0 ${size * 0.25}px ${color})` } as const;

  switch (kind) {
    case 'crystal': {
      // Tall diamond
      const w = size * 0.55;
      const h = size * 0.85;
      const pts = `0,-${h} ${w},0 0,${h} -${w},0`;
      return (
        <g style={glow}>
          <polygon
            points={pts}
            fill={color}
            fillOpacity={0.22}
            stroke={color}
            strokeWidth={1.5}
          />
          <line x1="0" y1={-h} x2="0" y2={h} stroke={color} strokeOpacity={0.5} />
          <line x1={-w} y1="0" x2={w} y2="0" stroke={color} strokeOpacity={0.5} />
        </g>
      );
    }
    case 'orb': {
      const r = size * 0.62;
      return (
        <g style={glow}>
          <circle r={r} fill={color} fillOpacity={0.18} stroke={color} strokeWidth={1.5} />
          <circle r={r * 0.6} fill="none" stroke={color} strokeOpacity={0.35} strokeWidth={1} />
          <circle r={r * 0.25} fill={color} fillOpacity={0.55} />
        </g>
      );
    }
    case 'cube': {
      // Isometric-ish cube
      const s = size * 0.55;
      return (
        <g style={glow}>
          <polygon
            points={`${-s},${-s * 0.4} 0,${-s} ${s},${-s * 0.4} ${s},${s * 0.6} 0,${s} ${-s},${s * 0.6}`}
            fill={color}
            fillOpacity={0.2}
            stroke={color}
            strokeWidth={1.5}
          />
          <line x1={-s} y1={-s * 0.4} x2="0" y2={0} stroke={color} strokeOpacity={0.5} />
          <line x1={s} y1={-s * 0.4} x2="0" y2={0} stroke={color} strokeOpacity={0.5} />
          <line x1="0" y1={-s} x2="0" y2={0} stroke={color} strokeOpacity={0.5} />
          <line x1="0" y1={0} x2="0" y2={s} stroke={color} strokeOpacity={0.5} />
        </g>
      );
    }
    case 'ring': {
      const r = size * 0.6;
      return (
        <g style={glow}>
          <circle r={r} fill="none" stroke={color} strokeWidth={size * 0.12} strokeOpacity={0.85} />
          <circle r={r * 0.85} fill="none" stroke={color} strokeOpacity={0.35} strokeWidth={1} />
          <circle r={r * 1.12} fill="none" stroke={color} strokeOpacity={0.2} strokeWidth={1} />
        </g>
      );
    }
    case 'shard': {
      // Jagged angular shard
      const s = size * 0.8;
      const pts = `0,${-s} ${s * 0.35},${-s * 0.2} ${s * 0.15},${s * 0.5} ${-s * 0.45},${s * 0.3} ${-s * 0.2},${-s * 0.3}`;
      return (
        <g style={glow}>
          <polygon
            points={pts}
            fill={color}
            fillOpacity={0.22}
            stroke={color}
            strokeWidth={1.5}
            strokeLinejoin="round"
          />
          <polygon
            points={pts}
            fill="none"
            stroke="white"
            strokeOpacity={0.15}
            strokeWidth={0.5}
          />
        </g>
      );
    }
    default:
      return null;
  }
}
