'use client';

import { motion } from 'framer-motion';
import {
  Eye,
  Hand,
  Palette,
  Zap,
  ArrowRight,
  Camera,
  Cpu,
  Network,
  Layers,
} from 'lucide-react';
import { GlassBadge, HoverTiltCard } from '@/components/ui';

interface Feature {
  icon: React.ReactNode;
  title: string;
  description: string;
  tone: 'violet' | 'cyan' | 'emerald' | 'amber';
}

const FEATURES: Feature[] = [
  {
    icon: <Eye size={20} />,
    title: 'Open-Vocabulary Detection',
    description:
      'YOLOv10 for speed, CLIP for semantic reach — detect beyond 1000+ classes with zero-shot vision.',
    tone: 'violet',
  },
  {
    icon: <Hand size={20} />,
    title: 'Sub-Pixel Hand Tracking',
    description:
      '21-landmark MediaPipe rig, Kalman-smoothed, feeding a custom gesture LSTM classifier at 30+ fps.',
    tone: 'cyan',
  },
  {
    icon: <Palette size={20} />,
    title: 'Air-Drawing Canvas',
    description:
      'Catmull-Rom spline smoothing, velocity-modulated stroke width — draw with your forefinger in mid-air.',
    tone: 'emerald',
  },
  {
    icon: <Zap size={20} />,
    title: 'Sub-50ms End-to-End',
    description:
      'Binary WebSocket transport, parallel inference threads, TensorRT-ready. Built for real-time from frame 0.',
    tone: 'amber',
  },
];

export function About() {
  return (
    <section
      id="section-about"
      className="relative min-h-screen flex items-center py-32 px-6 md:px-10"
    >
      <div className="max-w-[1600px] mx-auto w-full grid lg:grid-cols-[1fr_1fr] gap-16 items-center">
        {/* Left column: copy */}
        <div>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-80px' }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          >
            <GlassBadge tone="cyan" pulse size="sm">
              What is Nexus
            </GlassBadge>
          </motion.div>

          <motion.h2
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-80px' }}
            transition={{ duration: 0.7, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
            className="font-display font-extrabold text-4xl md:text-5xl lg:text-6xl tracking-[-0.035em] leading-[1] mt-6 mb-7"
          >
            <span className="text-white/95">One studio.</span>
            <br />
            <span className="text-gradient">Four vision primitives.</span>
          </motion.h2>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-80px' }}
            transition={{ duration: 0.7, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="text-white/55 text-[15px] md:text-[16px] leading-[1.75] max-w-xl mb-10"
          >
            Nexus Vision fuses three independent ML pipelines — object detection,
            hand tracking, and gesture classification — into a single, low-latency
            stream. Point a camera, open the app, and everything just works.
          </motion.p>

          <div className="grid sm:grid-cols-2 gap-4">
            {FEATURES.map((f, i) => (
              <FeatureTile key={f.title} feature={f} delay={0.25 + i * 0.08} />
            ))}
          </div>
        </div>

        {/* Right column: animated pipeline diagram */}
        <motion.div
          initial={{ opacity: 0, x: 30, filter: 'blur(8px)' }}
          whileInView={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 1, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="relative"
        >
          <PipelineDiagram />
        </motion.div>
      </div>
    </section>
  );
}

function FeatureTile({ feature, delay }: { feature: Feature; delay: number }) {
  const toneColors = {
    violet: { accent: '#a78bfa', glow: 'rgba(167,139,250,0.3)' },
    cyan: { accent: '#67e8f9', glow: 'rgba(103,232,249,0.3)' },
    emerald: { accent: '#6ee7b7', glow: 'rgba(110,231,183,0.3)' },
    amber: { accent: '#fbbf24', glow: 'rgba(251,191,36,0.3)' },
  };
  const c = toneColors[feature.tone];

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-60px' }}
      transition={{ duration: 0.6, delay, ease: [0.16, 1, 0.3, 1] }}
    >
      <HoverTiltCard maxTilt={6} scale={1.02} liftZ={10}>
        <div
          className="group p-5 rounded-2xl h-full rim-highlight relative overflow-hidden"
          style={{
            background: 'rgba(15,15,34,0.55)',
            backdropFilter: 'blur(24px) saturate(180%)',
            border: '1px solid rgba(255,255,255,0.08)',
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.08), 0 20px 60px -30px rgba(0,0,0,0.7)',
          }}
        >
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center mb-4 relative"
            style={{
              background: `linear-gradient(180deg, ${c.accent}30 0%, ${c.accent}10 100%)`,
              border: `1px solid ${c.accent}40`,
              color: c.accent,
              boxShadow: `0 0 20px ${c.glow}, inset 0 1px 0 rgba(255,255,255,0.1)`,
            }}
          >
            {feature.icon}
            <motion.div
              className="absolute inset-0 rounded-xl"
              style={{ background: c.accent, opacity: 0 }}
              whileHover={{ opacity: 0.1, scale: 1.2 }}
              transition={{ duration: 0.4 }}
            />
          </div>
          <h3 className="font-display font-bold text-[16px] tracking-[-0.02em] text-white mb-1.5">
            {feature.title}
          </h3>
          <p className="text-[12.5px] text-white/50 leading-[1.6]">
            {feature.description}
          </p>
        </div>
      </HoverTiltCard>
    </motion.div>
  );
}

/**
 * Animated pipeline diagram — camera → websocket → parallel inference → merge.
 * Light dots travel along the connection lines to convey real-time flow.
 */
function PipelineDiagram() {
  const nodes = [
    { id: 'camera', icon: <Camera size={16} />, label: 'CAMERA', x: 10, y: 50, tone: '#67e8f9' },
    { id: 'ws', icon: <Network size={16} />, label: 'WEBSOCKET', x: 35, y: 50, tone: '#a78bfa' },
    { id: 'yolo', icon: <Eye size={16} />, label: 'YOLO+CLIP', x: 65, y: 20, tone: '#6ee7b7' },
    { id: 'hand', icon: <Hand size={16} />, label: 'MEDIAPIPE', x: 65, y: 80, tone: '#fbbf24' },
    { id: 'merge', icon: <Layers size={16} />, label: 'MERGE', x: 90, y: 50, tone: '#c4b5fd' },
  ];

  const edges = [
    { from: 'camera', to: 'ws' },
    { from: 'ws', to: 'yolo' },
    { from: 'ws', to: 'hand' },
    { from: 'yolo', to: 'merge' },
    { from: 'hand', to: 'merge' },
  ];

  const findNode = (id: string) => nodes.find((n) => n.id === id)!;

  return (
    <div
      className="relative aspect-[5/4] w-full rim-highlight overflow-hidden rounded-[28px]"
      style={{
        background:
          'linear-gradient(135deg, rgba(15,15,34,0.7) 0%, rgba(10,10,22,0.85) 100%)',
        border: '1px solid rgba(255,255,255,0.08)',
        boxShadow: '0 40px 80px -30px rgba(0,0,0,0.8), inset 0 1px 0 rgba(255,255,255,0.08)',
        backdropFilter: 'blur(24px)',
      }}
    >
      {/* Top label */}
      <div className="absolute top-5 left-5 right-5 flex items-center justify-between z-10">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1">
            <div className="w-2 h-2 rounded-full bg-[#ff5f57]" />
            <div className="w-2 h-2 rounded-full bg-[#febc2e]" />
            <div className="w-2 h-2 rounded-full bg-[#28c840]" />
          </div>
          <span className="font-mono text-[10px] text-white/40 tracking-[0.15em] ml-2">
            pipeline.graph
          </span>
        </div>
        <GlassBadge tone="emerald" pulse size="xs">
          LIVE
        </GlassBadge>
      </div>

      {/* Dot grid background */}
      <div
        className="absolute inset-0 opacity-30"
        style={{
          backgroundImage: 'radial-gradient(circle, rgba(255,255,255,0.1) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      />

      {/* SVG with flowing edges */}
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full"
      >
        <defs>
          <linearGradient id="edge-grad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#a78bfa" stopOpacity="0" />
            <stop offset="0.5" stopColor="#a78bfa" stopOpacity="0.5" />
            <stop offset="1" stopColor="#67e8f9" stopOpacity="0" />
          </linearGradient>
          <radialGradient id="dot-glow">
            <stop offset="0" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="1" stopColor="#a78bfa" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Static edges */}
        {edges.map(({ from, to }, i) => {
          const a = findNode(from);
          const b = findNode(to);
          return (
            <g key={i}>
              <line
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="0.4"
                strokeDasharray="1,1"
              />
              {/* Flowing dot */}
              <motion.circle
                r="1.2"
                fill="url(#dot-glow)"
                initial={{ cx: a.x, cy: a.y, opacity: 0 }}
                animate={{
                  cx: [a.x, b.x],
                  cy: [a.y, b.y],
                  opacity: [0, 1, 1, 0],
                }}
                transition={{
                  duration: 2.2,
                  repeat: Infinity,
                  ease: 'linear',
                  delay: i * 0.4,
                  times: [0, 0.1, 0.9, 1],
                }}
              />
            </g>
          );
        })}
      </svg>

      {/* Nodes */}
      {nodes.map((n) => (
        <div
          key={n.id}
          className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1.5"
          style={{ left: `${n.x}%`, top: `${n.y}%` }}
        >
          <motion.div
            animate={{
              boxShadow: [
                `0 0 20px ${n.tone}40, inset 0 1px 0 rgba(255,255,255,0.15)`,
                `0 0 32px ${n.tone}60, inset 0 1px 0 rgba(255,255,255,0.2)`,
                `0 0 20px ${n.tone}40, inset 0 1px 0 rgba(255,255,255,0.15)`,
              ],
            }}
            transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
            className="w-11 h-11 rounded-xl flex items-center justify-center"
            style={{
              background: `linear-gradient(180deg, ${n.tone}28, ${n.tone}10)`,
              border: `1px solid ${n.tone}50`,
              color: n.tone,
              backdropFilter: 'blur(12px)',
            }}
          >
            {n.icon}
          </motion.div>
          <span
            className="font-mono text-[8.5px] tracking-[0.18em] text-white/60"
            style={{ textShadow: `0 0 8px ${n.tone}40` }}
          >
            {n.label}
          </span>
        </div>
      ))}

      {/* Bottom stats bar */}
      <div className="absolute bottom-5 left-5 right-5 flex items-center justify-between font-mono text-[9px] tracking-[0.15em] text-white/50">
        <span className="flex items-center gap-1.5">
          <span className="w-1 h-1 rounded-full bg-[#6ee7b7]" style={{ boxShadow: '0 0 6px #6ee7b7' }} />
          PARALLEL · 2 WORKERS
        </span>
        <span>LATENCY: 42MS</span>
        <span className="flex items-center gap-1.5">
          <Cpu size={9} />
          GPU · 38%
        </span>
      </div>
    </div>
  );
}
