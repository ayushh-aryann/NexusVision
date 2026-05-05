'use client';

import { useRef, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useAppStore } from '@/store/appStore';

const COUNT = 2000;

const vertexShader = /* glsl */ `
  attribute float aSize;
  attribute float aSeed;
  attribute vec3 aColor;
  uniform float uTime;
  uniform vec2 uMouse;
  uniform float uPixelRatio;
  uniform vec2 uViewport;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec3 pos = position;

    // Slow drift — unique per particle via seed
    pos.x += sin(uTime * 0.12 + aSeed * 6.28) * 0.6;
    pos.y += cos(uTime * 0.09 + aSeed * 4.21) * 0.6;
    pos.z += sin(uTime * 0.15 + aSeed * 2.8) * 0.4;

    // Mouse repulsion — world-space XY
    vec2 mouseWorld = uMouse * uViewport * 0.5;
    vec2 toMouse = pos.xy - mouseWorld;
    float dist = length(toMouse);
    float force = smoothstep(3.5, 0.0, dist) * 1.2;
    pos.xy += normalize(toMouse + vec2(0.0001)) * force;

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = aSize * uPixelRatio * (30.0 / -mv.z);
    gl_Position = projectionMatrix * mv;

    vColor = aColor;
    // Depth-based alpha fade
    vAlpha = smoothstep(-15.0, -2.0, mv.z);
  }
`;

const fragmentShader = /* glsl */ `
  precision highp float;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    // Soft glow falloff
    float core = smoothstep(0.5, 0.0, d);
    float halo = smoothstep(0.5, 0.15, d) * 0.6;
    float alpha = (core + halo * 0.4) * vAlpha;
    gl_FragColor = vec4(vColor, alpha * 0.9);
  }
`;

export function ParticleField() {
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const { viewport, gl } = useThree();
  const palette = useAppStore((s) => s.palette);

  const { positions, sizes, seeds, colors } = useMemo(() => {
    const positions = new Float32Array(COUNT * 3);
    const sizes = new Float32Array(COUNT);
    const seeds = new Float32Array(COUNT);
    const colors = new Float32Array(COUNT * 3);

    const baseA = new THREE.Color().fromArray(palette.primary);
    const baseB = new THREE.Color().fromArray(palette.secondary);
    const white = new THREE.Color('#ffffff');

    for (let i = 0; i < COUNT; i++) {
      // Distribute in a deep volume
      positions[i * 3 + 0] = (Math.random() - 0.5) * 40;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 30;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 12 - 2;

      sizes[i] = Math.random() * 2.4 + 0.6;
      seeds[i] = Math.random();

      // Mix between palette colors + occasional white highlight
      const t = Math.random();
      let c: THREE.Color;
      if (t < 0.15) c = white;
      else if (t < 0.6) c = baseA.clone().lerp(white, 0.35);
      else c = baseB.clone().lerp(white, 0.4);

      colors[i * 3 + 0] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    return { positions, sizes, seeds, colors };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uMouse: { value: new THREE.Vector2(0, 0) },
      uPixelRatio: { value: gl.getPixelRatio() },
      uViewport: { value: new THREE.Vector2(viewport.width, viewport.height) },
    }),
    [gl, viewport.width, viewport.height],
  );

  useFrame((state) => {
    if (!materialRef.current) return;
    const u = materialRef.current.uniforms;
    u.uTime.value = state.clock.elapsedTime;
    (u.uMouse.value as THREE.Vector2).lerp(
      new THREE.Vector2(state.mouse.x, state.mouse.y),
      0.08,
    );
  });

  return (
    <points>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-aSize" args={[sizes, 1]} />
        <bufferAttribute attach="attributes-aSeed" args={[seeds, 1]} />
        <bufferAttribute attach="attributes-aColor" args={[colors, 3]} />
      </bufferGeometry>
      <shaderMaterial
        ref={materialRef}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}
