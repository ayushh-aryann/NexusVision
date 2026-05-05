'use client';

import { Canvas } from '@react-three/fiber';
import { Suspense } from 'react';
import { NebulaCloud } from './NebulaCloud';
import { AuroraRibbons } from './AuroraRibbons';
import { ParticleField } from './ParticleField';
import { LightStreaks } from './LightStreaks';
import { CursorGlow } from './CursorGlow';

/**
 * Orchestrates the animated background — all layers rendered into
 * a single fixed-position WebGL canvas, then a DOM cursor glow on top.
 *
 * Layer order (back → front):
 *   - Nebula cloud (z = -8)
 *   - Aurora ribbons (z = -5)
 *   - Light streaks (z = -3)
 *   - Particle field (z mixed -14 to 10)
 *
 * Layers 0 (deep-space gradient), 5 (scanlines), 6 (grid mesh) are
 * handled in globals.css via body + body::before/::after for perf.
 */
export function ThreeBackground() {
  return (
    <>
      <div className="bg-canvas">
        <Canvas
          gl={{
            antialias: true,
            alpha: true,
            powerPreference: 'high-performance',
          }}
          camera={{ position: [0, 0, 10], fov: 60 }}
          dpr={[1, 2]}
          style={{ pointerEvents: 'none' }}
        >
          <Suspense fallback={null}>
            <NebulaCloud />
            <AuroraRibbons />
            <LightStreaks />
            <ParticleField />
          </Suspense>
        </Canvas>
      </div>
      <CursorGlow />
    </>
  );
}
