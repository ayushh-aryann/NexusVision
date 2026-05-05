'use client';

import { useRef, useMemo, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

interface Streak {
  active: boolean;
  startX: number;
  startY: number;
  dirX: number;
  dirY: number;
  speed: number;
  length: number;
  progress: number;
  lifetime: number;
  elapsed: number;
  hue: number;
}

const MAX_STREAKS = 6;

/**
 * Shooting-star light streaks — randomly spawn across the viewport,
 * animate diagonally, fade on exit. Pure GPU-instanced quads would
 * be overkill; 6 concurrent line segments is plenty visual effect.
 */
export function LightStreaks() {
  const groupRef = useRef<THREE.Group>(null);
  const { viewport } = useThree();

  const streaks = useMemo<Streak[]>(
    () =>
      Array.from({ length: MAX_STREAKS }, () => ({
        active: false,
        startX: 0,
        startY: 0,
        dirX: 0,
        dirY: 0,
        speed: 1,
        length: 1,
        progress: 0,
        lifetime: 0.8,
        elapsed: 0,
        hue: 0,
      })),
    [],
  );

  const spawnTimer = useRef(0);
  const spawnInterval = useRef(4 + Math.random() * 4);

  const meshesRef = useRef<THREE.Mesh[]>([]);

  const spawnStreak = (s: Streak) => {
    s.active = true;
    s.progress = 0;
    s.elapsed = 0;
    s.lifetime = 0.5 + Math.random() * 0.4;

    // Start from off-screen edge, travel across
    const edge = Math.floor(Math.random() * 4);
    const W = viewport.width;
    const H = viewport.height;
    const pad = 2;

    if (edge === 0) { // top → bottom-right
      s.startX = -W / 2 + Math.random() * W;
      s.startY = H / 2 + pad;
      s.dirX = 0.4 + Math.random() * 0.3;
      s.dirY = -(0.8 + Math.random() * 0.3);
    } else if (edge === 1) { // left → right
      s.startX = -W / 2 - pad;
      s.startY = -H / 2 + Math.random() * H;
      s.dirX = 1.0;
      s.dirY = -(0.1 + Math.random() * 0.2);
    } else if (edge === 2) { // top-left → bottom-right diag
      s.startX = -W / 2 - pad + Math.random() * W * 0.4;
      s.startY = H / 2 + pad;
      s.dirX = 0.7;
      s.dirY = -0.7;
    } else { // right → left
      s.startX = W / 2 + pad;
      s.startY = -H / 2 + Math.random() * H;
      s.dirX = -1.0;
      s.dirY = -(0.1 + Math.random() * 0.2);
    }

    const mag = Math.hypot(s.dirX, s.dirY);
    s.dirX /= mag;
    s.dirY /= mag;
    s.speed = (W + H) * (0.8 + Math.random() * 0.6) / s.lifetime;
    s.length = 3 + Math.random() * 3;
    s.hue = Math.random();
  };

  useFrame((state, delta) => {
    if (!groupRef.current) return;
    spawnTimer.current += delta;
    if (spawnTimer.current > spawnInterval.current) {
      spawnTimer.current = 0;
      spawnInterval.current = 4 + Math.random() * 5;
      const idle = streaks.find((s) => !s.active);
      if (idle) spawnStreak(idle);
    }

    streaks.forEach((s, i) => {
      const mesh = meshesRef.current[i];
      if (!mesh) return;
      if (!s.active) {
        mesh.visible = false;
        return;
      }
      mesh.visible = true;
      s.elapsed += delta;
      s.progress = s.elapsed / s.lifetime;
      if (s.progress >= 1) {
        s.active = false;
        return;
      }
      const travelled = s.speed * s.elapsed;
      const x = s.startX + s.dirX * travelled;
      const y = s.startY + s.dirY * travelled;
      mesh.position.set(x, y, -3);

      // Orient along direction
      const angle = Math.atan2(s.dirY, s.dirX);
      mesh.rotation.z = angle;

      // Scale length based on speed
      mesh.scale.set(s.length, 0.05, 1);

      // Fade in/out
      const mat = mesh.material as THREE.ShaderMaterial;
      const fadeIn = Math.min(1, s.progress * 4);
      const fadeOut = 1 - Math.max(0, (s.progress - 0.6) / 0.4);
      mat.uniforms.uAlpha.value = fadeIn * fadeOut;
    });
  });

  // Keep mesh references fresh
  useEffect(() => {
    meshesRef.current = meshesRef.current.slice(0, MAX_STREAKS);
  }, []);

  return (
    <group ref={groupRef}>
      {streaks.map((_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            if (el) meshesRef.current[i] = el;
          }}
          visible={false}
        >
          <planeGeometry args={[1, 1]} />
          <shaderMaterial
            transparent
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            uniforms={{ uAlpha: { value: 0 } }}
            vertexShader={/* glsl */ `
              varying vec2 vUv;
              void main() {
                vUv = uv;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
              }
            `}
            fragmentShader={/* glsl */ `
              precision highp float;
              varying vec2 vUv;
              uniform float uAlpha;
              void main() {
                // Tapered streak: bright head, trailing tail
                float head = smoothstep(0.0, 0.1, vUv.x);
                float tail = smoothstep(1.0, 0.3, vUv.x);
                float vertical = smoothstep(0.0, 0.5, vUv.y) * smoothstep(1.0, 0.5, vUv.y);
                float a = head * tail * vertical * uAlpha;
                vec3 col = mix(vec3(0.7, 0.85, 1.0), vec3(1.0, 1.0, 1.0), head);
                gl_FragColor = vec4(col, a);
              }
            `}
          />
        </mesh>
      ))}
    </group>
  );
}
