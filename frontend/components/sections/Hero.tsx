'use client';

import { motion, useMotionValue, useTransform, useSpring } from 'framer-motion';
import { useEffect, useState } from 'react';
import { ArrowRight, Sparkles, ChevronDown } from 'lucide-react';

const HEADLINE_LINES = ['VISION', 'WITHOUT', 'LIMITS.'];
const SUBTITLE =
  'An AI vision studio that sees, tracks, draws and responds — powered by YOLOv10, CLIP and MediaPipe in one live interface.';

export function Hero() {
  return (
    <section
      id="section-hero"
      className="relative min-h-[100svh] w-full flex items-center justify-center overflow-hidden pt-20 pb-24"
    >
      {/* Oversized back glow behind headline */}
      <motion.div
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1.6, ease: [0.16, 1, 0.3, 1] }}
        aria-hidden
        className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[900px] h-[900px] rounded-full pointer-events-none"
        style={{
          background:
            'radial-gradient(circle, rgba(124, 58, 237, 0.22) 0%, rgba(6, 182, 212, 0.08) 30%, transparent 65%)',
          filter: 'blur(40px)',
          mixBlendMode: 'screen',
          zIndex: -1,
        }}
      />

      <div className="max-w-[1600px] w-full mx-auto px-6 md:px-10 grid lg:grid-cols-[1.1fr_0.9fr] gap-12 lg:gap-16 items-center">
        <div className="relative z-10">
          <PreHeadlineBadge />

          <h1 className="font-display font-extrabold tracking-[-0.04em] leading-[0.92] mt-7 mb-7">
            {HEADLINE_LINES.map((line, li) => (
              <div key={li} className="overflow-hidden">
                <motion.div
                  className="inline-block text-gradient"
                  initial={{ y: '105%' }}
                  animate={{ y: '0%' }}
                  transition={{
                    duration: 0.9,
                    delay: 0.3 + li * 0.12,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  style={{
                    fontSize: 'clamp(3.2rem, 8.5vw, 7.5rem)',
                  }}
                >
                  {line.split('').map((ch, ci) => (
                    <motion.span
                      key={ci}
                      initial={{ opacity: 0, filter: 'blur(12px)' }}
                      animate={{ opacity: 1, filter: 'blur(0px)' }}
                      transition={{
                        duration: 0.6,
                        delay: 0.5 + li * 0.12 + ci * 0.035,
                        ease: 'easeOut',
                      }}
                      className="inline-block"
                    >
                      {ch === ' ' ? '\u00A0' : ch}
                    </motion.span>
                  ))}
                </motion.div>
              </div>
            ))}
          </h1>

          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 1.0, ease: [0.16, 1, 0.3, 1] }}
            className="max-w-xl text-white/55 text-[15px] md:text-[17px] leading-[1.7]"
          >
            {SUBTITLE}
          </motion.p>

          {/* CTAs */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 1.2, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-wrap items-center gap-3 mt-10"
          >
            <PrimaryCta />
            <SecondaryCta />
          </motion.div>

          {/* Stat row */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 1.4 }}
            className="mt-14 flex flex-wrap gap-x-10 gap-y-4"
          >
            <Stat value="1000+" label="OBJECT CLASSES" />
            <Stat value="21" label="HAND LANDMARKS" />
            <Stat value="11" label="GESTURES" />
            <Stat value="60FPS" label="RENDERING" />
          </motion.div>
        </div>

        {/* Holographic display visual */}
        <motion.div
          initial={{ opacity: 0, x: 40, filter: 'blur(12px)' }}
          animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
          transition={{ duration: 1.2, delay: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full aspect-[4/3] hidden lg:block"
        >
          <HolographicDisplay />
        </motion.div>
      </div>

      {/* Scroll indicator */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 2, duration: 1 }}
        className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 text-white/30"
      >
        <span className="font-mono text-[10px] tracking-[0.3em]">SCROLL</span>
        <motion.div
          animate={{ y: [0, 6, 0] }}
          transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
        >
          <ChevronDown size={14} />
        </motion.div>
      </motion.div>
    </section>
  );
}

function PreHeadlineBadge() {
  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.8, delay: 0.15 }}
      className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full relative"
      style={{
        background: 'rgba(124, 58, 237, 0.08)',
        border: '1px solid rgba(167, 139, 250, 0.25)',
        boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 0 20px rgba(124, 58, 237, 0.15)',
        backdropFilter: 'blur(12px)',
      }}
    >
      <div className="relative flex items-center justify-center w-2 h-2">
        <motion.div
          className="absolute inset-0 rounded-full bg-[#a78bfa]"
          animate={{ scale: [1, 1.8, 1], opacity: [0.8, 0, 0.8] }}
          transition={{ duration: 2, repeat: Infinity, ease: 'easeOut' }}
        />
        <div
          className="w-2 h-2 rounded-full bg-[#a78bfa]"
          style={{ boxShadow: '0 0 8px rgba(167, 139, 250, 0.8)' }}
        />
      </div>
      <span className="font-mono text-[10px] tracking-[0.25em] text-white/70">
        POWERED BY YOLOv10 · CLIP · MEDIAPIPE
      </span>
      <Sparkles size={10} className="text-[#a78bfa]" />
    </motion.div>
  );
}

function PrimaryCta() {
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const sx = useSpring(mouseX, { stiffness: 300, damping: 25 });
  const sy = useSpring(mouseY, { stiffness: 300, damping: 25 });

  return (
    <motion.button
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        mouseX.set(((e.clientX - r.left) / r.width) * 100);
        mouseY.set(((e.clientY - r.top) / r.height) * 100);
      }}
      whileHover={{ scale: 1.03 }}
      whileTap={{ scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 400, damping: 25 }}
      className="group relative overflow-hidden px-6 py-3.5 rounded-full flex items-center gap-2.5 font-medium text-[14px]"
      style={{
        background: 'linear-gradient(180deg, rgba(167,139,250,0.95) 0%, rgba(124,58,237,1) 100%)',
        color: 'white',
        boxShadow:
          'inset 0 1px 0 rgba(255,255,255,0.35), inset 0 -1px 0 rgba(0,0,0,0.2), 0 10px 40px rgba(124,58,237,0.5), 0 0 40px rgba(167,139,250,0.3)',
        border: '1px solid rgba(255,255,255,0.15)',
      }}
    >
      {/* specular light follow */}
      <motion.div
        aria-hidden
        className="absolute inset-0 pointer-events-none"
        style={{
          background: useTransform(
            [sx, sy],
            ([x, y]) =>
              `radial-gradient(180px circle at ${x}% ${y}%, rgba(255,255,255,0.28), transparent 60%)`,
          ),
        }}
      />
      <span className="relative z-10">Launch Studio</span>
      <ArrowRight
        size={15}
        className="relative z-10 transition-transform group-hover:translate-x-0.5"
      />
    </motion.button>
  );
}

function SecondaryCta() {
  return (
    <motion.button
      whileHover={{ scale: 1.03 }}
      whileTap={{ scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 400, damping: 25 }}
      className="group px-6 py-3.5 rounded-full flex items-center gap-2 font-medium text-[14px] text-white/80 hover:text-white"
      style={{
        background: 'rgba(255,255,255,0.03)',
        backdropFilter: 'blur(20px)',
        border: '1px solid rgba(255,255,255,0.1)',
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.08)',
      }}
    >
      View Demo
      <span className="w-4 h-4 rounded-full bg-white/10 flex items-center justify-center text-[9px]">
        ▶
      </span>
    </motion.button>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="font-display font-extrabold text-[26px] leading-none text-white tracking-[-0.02em]">
        {value}
      </span>
      <span className="font-mono text-[9px] tracking-[0.25em] text-white/40">
        {label}
      </span>
    </div>
  );
}

/**
 * Holographic display — floating glass card with a simulated camera feed
 * overlaid by animated bounding boxes and a pulsing hand landmark skeleton.
 * Tilts in response to mouse hover for a 3D spatial feel.
 */
function HolographicDisplay() {
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const rotX = useSpring(useTransform(mouseY, [-0.5, 0.5], [8, -8]), {
    stiffness: 120,
    damping: 20,
  });
  const rotY = useSpring(useTransform(mouseX, [-0.5, 0.5], [-8, 8]), {
    stiffness: 120,
    damping: 20,
  });

  const [time, setTime] = useState(0);
  useEffect(() => {
    let raf = 0;
    const loop = (t: number) => {
      setTime(t / 1000);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <motion.div
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        mouseX.set((e.clientX - r.left) / r.width - 0.5);
        mouseY.set((e.clientY - r.top) / r.height - 0.5);
      }}
      onMouseLeave={() => {
        mouseX.set(0);
        mouseY.set(0);
      }}
      animate={{ y: [0, -10, 0] }}
      transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
      className="relative w-full h-full"
      style={{ perspective: 1600 }}
    >
      <motion.div
        style={{
          rotateX: rotX,
          rotateY: rotY,
          transformStyle: 'preserve-3d',
        }}
        className="relative w-full h-full"
      >
        {/* Back glow plate */}
        <div
          aria-hidden
          className="absolute -inset-10 rounded-[40px]"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(124,58,237,0.3), transparent 65%)',
            filter: 'blur(40px)',
            transform: 'translateZ(-40px)',
          }}
        />

        {/* Main glass panel */}
        <div
          className="relative w-full h-full rounded-[28px] overflow-hidden rim-highlight"
          style={{
            background:
              'linear-gradient(135deg, rgba(22,22,41,0.92) 0%, rgba(10,10,22,0.96) 100%)',
            border: '1px solid rgba(255,255,255,0.1)',
            boxShadow:
              '0 40px 80px -20px rgba(0,0,0,0.8), inset 0 1px 0 rgba(255,255,255,0.1)',
            transform: 'translateZ(0px)',
          }}
        >
          {/* Header bar */}
          <div className="absolute top-0 left-0 right-0 h-9 flex items-center justify-between px-4 z-10"
            style={{
              background: 'rgba(0,0,0,0.3)',
              borderBottom: '1px solid rgba(255,255,255,0.06)',
              backdropFilter: 'blur(8px)',
            }}
          >
            <div className="flex items-center gap-1.5">
              <div className="w-2 h-2 rounded-full bg-[#ff5f57]" />
              <div className="w-2 h-2 rounded-full bg-[#febc2e]" />
              <div className="w-2 h-2 rounded-full bg-[#28c840]" />
              <span className="ml-3 font-mono text-[10px] text-white/40 tracking-[0.15em]">
                nexus://live-feed
              </span>
            </div>
            <div className="flex items-center gap-2 text-[9px] font-mono text-white/40">
              <motion.span
                animate={{ opacity: [0.4, 1, 0.4] }}
                transition={{ duration: 1.5, repeat: Infinity }}
                className="w-1.5 h-1.5 rounded-full bg-[#ef4444]"
                style={{ boxShadow: '0 0 6px rgba(239,68,68,0.8)' }}
              />
              REC · 30FPS
            </div>
          </div>

          {/* "Video feed" background — animated gradient mesh */}
          <div
            className="absolute inset-0 pt-9"
            style={{
              background:
                'radial-gradient(ellipse at 30% 40%, rgba(36,36,82,0.9) 0%, transparent 60%), radial-gradient(ellipse at 70% 70%, rgba(20,60,80,0.8) 0%, transparent 55%), linear-gradient(180deg, #0a0a18 0%, #050510 100%)',
            }}
          >
            {/* Faint dot grid overlay to simulate camera noise */}
            <div
              className="absolute inset-0 opacity-20"
              style={{
                backgroundImage:
                  'radial-gradient(circle, rgba(255,255,255,0.15) 1px, transparent 1px)',
                backgroundSize: '12px 12px',
              }}
            />

            {/* Scanning line */}
            <motion.div
              aria-hidden
              className="absolute left-0 right-0 h-[2px]"
              animate={{ top: ['10%', '95%', '10%'] }}
              transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
              style={{
                background:
                  'linear-gradient(90deg, transparent, rgba(103,232,249,0.8), transparent)',
                boxShadow: '0 0 20px rgba(103,232,249,0.6)',
              }}
            />
          </div>

          {/* SVG overlay: bounding boxes + hand landmarks */}
          <svg
            className="absolute inset-0 pt-9 w-full h-full pointer-events-none"
            viewBox="0 0 400 300"
            preserveAspectRatio="xMidYMid slice"
          >
            <defs>
              <linearGradient id="box-violet" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#a78bfa" />
                <stop offset="1" stopColor="#7c3aed" />
              </linearGradient>
              <linearGradient id="box-cyan" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#67e8f9" />
                <stop offset="1" stopColor="#06b6d4" />
              </linearGradient>
              <linearGradient id="box-emerald" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#6ee7b7" />
                <stop offset="1" stopColor="#059669" />
              </linearGradient>
            </defs>

            <AnimatedBox x={35} y={50} w={110} h={130} color="url(#box-violet)" label="PERSON" conf={0.96} delay={1.5} />
            <AnimatedBox x={230} y={80} w={130} h={90} color="url(#box-cyan)" label="LAPTOP" conf={0.89} delay={1.8} />
            <AnimatedBox x={80} y={200} w={60} h={60} color="url(#box-emerald)" label="CUP" conf={0.82} delay={2.1} />

            {/* Hand skeleton */}
            <HandSkeleton cx={280} cy={200} time={time} />
          </svg>

          {/* Floating data pill */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 2.2, duration: 0.8 }}
            className="absolute bottom-4 left-4 flex items-center gap-2 px-3 py-1.5 rounded-full font-mono text-[10px] tracking-[0.1em]"
            style={{
              background: 'rgba(0,0,0,0.5)',
              border: '1px solid rgba(255,255,255,0.1)',
              backdropFilter: 'blur(8px)',
              color: 'rgba(255,255,255,0.8)',
            }}
          >
            <span className="text-[#a78bfa]">●</span>
            3 OBJECTS · 21 LANDMARKS
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 2.4, duration: 0.8 }}
            className="absolute bottom-4 right-4 flex items-center gap-1 px-3 py-1.5 rounded-full font-mono text-[10px] tracking-[0.1em]"
            style={{
              background: 'rgba(0,0,0,0.5)',
              border: '1px solid rgba(103,232,249,0.3)',
              backdropFilter: 'blur(8px)',
              color: '#67e8f9',
              boxShadow: '0 0 16px rgba(103,232,249,0.2)',
            }}
          >
            62 FPS
          </motion.div>
        </div>

        {/* Floating side chips */}
        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 2.0, duration: 0.6 }}
          className="absolute -left-6 top-1/4 px-2.5 py-1 rounded-md font-mono text-[9px] tracking-[0.15em]"
          style={{
            background: 'rgba(124,58,237,0.85)',
            color: 'white',
            border: '1px solid rgba(255,255,255,0.2)',
            boxShadow: '0 10px 30px rgba(124,58,237,0.4)',
            transform: 'translateZ(30px)',
            transformStyle: 'preserve-3d',
          }}
        >
          YOLO · 0.96
        </motion.div>
        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 2.2, duration: 0.6 }}
          className="absolute -right-4 top-2/3 px-2.5 py-1 rounded-md font-mono text-[9px] tracking-[0.15em]"
          style={{
            background: 'rgba(6,182,212,0.85)',
            color: 'white',
            border: '1px solid rgba(255,255,255,0.2)',
            boxShadow: '0 10px 30px rgba(6,182,212,0.4)',
            transform: 'translateZ(30px)',
            transformStyle: 'preserve-3d',
          }}
        >
          POINTING
        </motion.div>
      </motion.div>
    </motion.div>
  );
}

function AnimatedBox({
  x,
  y,
  w,
  h,
  color,
  label,
  conf,
  delay,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  label: string;
  conf: number;
  delay: number;
}) {
  return (
    <motion.g
      initial={{ opacity: 0, scale: 0.3 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ delay, duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
      style={{ transformOrigin: `${x + w / 2}px ${y + h / 2}px` }}
    >
      {/* Corner brackets style — not full rect */}
      {[
        // Top-left
        `M${x},${y + 12} L${x},${y} L${x + 12},${y}`,
        // Top-right
        `M${x + w - 12},${y} L${x + w},${y} L${x + w},${y + 12}`,
        // Bottom-right
        `M${x + w},${y + h - 12} L${x + w},${y + h} L${x + w - 12},${y + h}`,
        // Bottom-left
        `M${x + 12},${y + h} L${x},${y + h} L${x},${y + h - 12}`,
      ].map((d, i) => (
        <path key={i} d={d} stroke={color} strokeWidth="2" fill="none" strokeLinecap="round" />
      ))}
      {/* Subtle fill */}
      <rect x={x} y={y} width={w} height={h} fill={color} opacity="0.04" rx="2" />

      {/* Label pill */}
      <g>
        <rect
          x={x}
          y={y - 18}
          width={label.length * 6 + 36}
          height={14}
          rx="3"
          fill={color}
        />
        <text
          x={x + 5}
          y={y - 8}
          fill="white"
          fontSize="9"
          fontFamily="JetBrains Mono, monospace"
          fontWeight="600"
          letterSpacing="0.05em"
        >
          {label}
          <tspan opacity="0.7"> {(conf * 100).toFixed(0)}%</tspan>
        </text>
      </g>
    </motion.g>
  );
}

function HandSkeleton({ cx, cy, time }: { cx: number; cy: number; time: number }) {
  // Simplified 21-point hand rig — pulses subtly
  const pulse = Math.sin(time * 2) * 0.5 + 0.5;
  const scale = 1 + pulse * 0.03;

  // Base landmark positions (normalized, then transformed)
  const landmarks: [number, number][] = [
    [0, 0], // wrist
    // thumb
    [-12, -6], [-20, -14], [-26, -22], [-30, -30],
    // index
    [-6, -18], [-8, -34], [-10, -48], [-12, -58],
    // middle
    [0, -20], [0, -38], [0, -54], [0, -65],
    // ring
    [6, -18], [8, -34], [10, -48], [12, -58],
    // pinky
    [12, -14], [16, -28], [20, -40], [22, -50],
  ];

  const connections = [
    // thumb
    [0, 1], [1, 2], [2, 3], [3, 4],
    // index
    [0, 5], [5, 6], [6, 7], [7, 8],
    // middle
    [0, 9], [9, 10], [10, 11], [11, 12],
    // ring
    [0, 13], [13, 14], [14, 15], [15, 16],
    // pinky
    [0, 17], [17, 18], [18, 19], [19, 20],
    // palm
    [5, 9], [9, 13], [13, 17],
  ];

  const pts = landmarks.map(([lx, ly]) => [cx + lx * scale, cy + ly * scale] as const);

  return (
    <motion.g
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay: 2.6, duration: 0.8 }}
    >
      {/* Connections */}
      {connections.map(([a, b], i) => (
        <line
          key={i}
          x1={pts[a][0]}
          y1={pts[a][1]}
          x2={pts[b][0]}
          y2={pts[b][1]}
          stroke="rgba(167,139,250,0.7)"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
      ))}
      {/* Points */}
      {pts.map(([px, py], i) => (
        <g key={i}>
          <circle cx={px} cy={py} r={4} fill="rgba(167,139,250,0.25)" />
          <circle cx={px} cy={py} r={1.8} fill="#ffffff" />
        </g>
      ))}
      {/* Highlight on fingertip */}
      <circle
        cx={pts[8][0]}
        cy={pts[8][1]}
        r={6 + pulse * 4}
        fill="none"
        stroke="rgba(103,232,249,0.8)"
        strokeWidth="1.5"
        opacity={1 - pulse * 0.5}
      />
    </motion.g>
  );
}
