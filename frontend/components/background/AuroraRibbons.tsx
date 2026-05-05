'use client';

import { useRef, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useAppStore } from '@/store/appStore';

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uOffset;
  uniform float uAmp;
  varying vec2 vUv;
  varying float vWave;

  void main() {
    vec3 pos = position;
    float w = sin(pos.x * 0.45 + uTime * 0.6 + uOffset) * uAmp;
    w += sin(pos.x * 0.18 + uTime * 0.3 + uOffset * 1.7) * uAmp * 1.4;
    w += cos(pos.x * 0.07 + uTime * 0.12) * uAmp * 0.8;
    pos.y += w;
    vWave = w;
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  precision highp float;
  uniform vec3 uColor;
  uniform float uAlpha;
  varying vec2 vUv;
  varying float vWave;

  void main() {
    // Soft vertical feathering
    float feather = smoothstep(0.0, 0.45, vUv.y) * smoothstep(1.0, 0.55, vUv.y);

    // Glow hotspots along ribbon
    float glow = pow(feather, 2.0);

    // Iridescent brightness from wave height
    float shine = 0.8 + 0.2 * sin(vWave * 0.05);

    gl_FragColor = vec4(uColor * shine, glow * uAlpha);
  }
`;

interface RibbonProps {
  y: number;
  offset: number;
  amplitude: number;
  color: THREE.Color;
  opacity: number;
  width: number;
  height: number;
}

function Ribbon({ y, offset, amplitude, color, opacity, width, height }: RibbonProps) {
  const materialRef = useRef<THREE.ShaderMaterial>(null);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uOffset: { value: offset },
      uAmp: { value: amplitude },
      uColor: { value: color.clone() },
      uAlpha: { value: opacity },
    }),
    [offset, amplitude, opacity], // eslint-disable-line react-hooks/exhaustive-deps
  );

  useFrame((state) => {
    if (!materialRef.current) return;
    materialRef.current.uniforms.uTime.value = state.clock.elapsedTime;
    (materialRef.current.uniforms.uColor.value as THREE.Color).lerp(color, 0.02);
  });

  return (
    <mesh position={[0, y, -5]}>
      <planeGeometry args={[width, height, 128, 1]} />
      <shaderMaterial
        ref={materialRef}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

export function AuroraRibbons() {
  const { viewport } = useThree();
  const palette = useAppStore((s) => s.palette);

  const primary = new THREE.Color().fromArray(palette.primary);
  const secondary = new THREE.Color().fromArray(palette.secondary);

  const W = viewport.width * 2;
  const H = viewport.height;

  return (
    <group>
      <Ribbon y={H * 0.25} offset={0} amplitude={H * 0.12} color={primary} opacity={0.18} width={W} height={H * 0.35} />
      <Ribbon y={-H * 0.05} offset={2.4} amplitude={H * 0.08} color={secondary} opacity={0.14} width={W} height={H * 0.28} />
      <Ribbon y={-H * 0.3} offset={5.1} amplitude={H * 0.1} color={primary} opacity={0.12} width={W} height={H * 0.32} />
    </group>
  );
}
