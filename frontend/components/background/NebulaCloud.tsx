'use client';

import { useRef, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useAppStore } from '@/store/appStore';

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * Volumetric nebula — simplex noise with domain warping produces
 * organic cloud shapes that slowly drift. Two color stops blend
 * based on noise value; output is alpha-composited over the body bg.
 */
const fragmentShader = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec2 uMouse;
  varying vec2 vUv;

  vec3 permute(vec3 x) { return mod(((x*34.0)+1.0)*x, 289.0); }
  float snoise(vec2 v){
    const vec4 C = vec4(0.211324865405187, 0.366025403784439,
                       -0.577350269189626, 0.024390243902439);
    vec2 i  = floor(v + dot(v, C.yy));
    vec2 x0 = v -   i + dot(i, C.xx);
    vec2 i1 = (x0.x > x0.y) ? vec2(1.0,0.0) : vec2(0.0,1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod(i, 289.0);
    vec3 p = permute(permute(i.y + vec3(0.0,i1.y,1.0)) + i.x + vec3(0.0,i1.x,1.0));
    vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
    m = m*m; m = m*m;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;
    m *= 1.79284291400159 - 0.85373472095314 * (a0*a0 + h*h);
    vec3 g;
    g.x  = a0.x  * x0.x  + h.x  * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
  }

  float fbm(vec2 p) {
    float f = 0.0;
    f += 0.5000 * snoise(p); p *= 2.02;
    f += 0.2500 * snoise(p); p *= 2.03;
    f += 0.1250 * snoise(p); p *= 2.01;
    f += 0.0625 * snoise(p);
    return f;
  }

  void main() {
    vec2 uv = vUv * 2.0;
    float t = uTime * 0.035;

    // Domain warping for organic cloud shapes
    vec2 q = vec2(fbm(uv + t), fbm(uv + vec2(5.2, 1.3) + t));
    vec2 r = vec2(fbm(uv + 4.0*q + vec2(1.7, 9.2) + t*0.6),
                  fbm(uv + 4.0*q + vec2(8.3, 2.8) + t*0.7));
    float n = fbm(uv + 4.0*r);
    n = smoothstep(-0.2, 0.9, n);

    vec3 color = mix(uColorA, uColorB, n * 0.8 + 0.2);

    // Soft radial mask: densest at center, fade at edges
    float d = distance(vUv, vec2(0.5));
    float mask = smoothstep(0.75, 0.2, d);

    // Cursor illumination
    float cursorDist = distance(vUv, uMouse);
    float cursorBoost = smoothstep(0.35, 0.0, cursorDist) * 0.4;

    float alpha = (n * 0.55 + cursorBoost) * mask;
    gl_FragColor = vec4(color, alpha);
  }
`;

export function NebulaCloud() {
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const { viewport } = useThree();
  const palette = useAppStore((s) => s.palette);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color().fromArray(palette.nebulaA) },
      uColorB: { value: new THREE.Color().fromArray(palette.nebulaB) },
      uMouse: { value: new THREE.Vector2(0.5, 0.5) },
    }),
    [] // eslint-disable-line react-hooks/exhaustive-deps
  );

  useFrame((state) => {
    if (!materialRef.current) return;
    const u = materialRef.current.uniforms;
    u.uTime.value = state.clock.elapsedTime;

    // Smoothly interpolate colors toward current palette
    const targetA = new THREE.Color().fromArray(palette.nebulaA);
    const targetB = new THREE.Color().fromArray(palette.nebulaB);
    (u.uColorA.value as THREE.Color).lerp(targetA, 0.02);
    (u.uColorB.value as THREE.Color).lerp(targetB, 0.02);

    // Mouse — smoothed
    const mx = state.mouse.x * 0.5 + 0.5;
    const my = state.mouse.y * 0.5 + 0.5;
    (u.uMouse.value as THREE.Vector2).lerp(new THREE.Vector2(mx, my), 0.08);
  });

  return (
    <mesh position={[0, 0, -8]}>
      <planeGeometry args={[viewport.width * 2.5, viewport.height * 2.5, 1, 1]} />
      <shaderMaterial
        ref={materialRef}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </mesh>
  );
}
