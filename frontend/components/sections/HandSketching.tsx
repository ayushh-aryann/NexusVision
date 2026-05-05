'use client';

/**
 * HandSketching — STAGE 4 section.
 *
 * Three-column layout, same visual DNA as ObjectDetection:
 *   [ Toolbar  |  Canvas (+ PiP camera + instructions)  |  Gesture state ]
 *
 * The sketch canvas is driven exclusively by the index fingertip
 * position — point your finger, it draws; lower it, it stops. There
 * are NO gesture-triggered side-effects: Clear, Save, Undo and Redo
 * are all explicit toolbar buttons.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Radio, WifiOff, Sparkles, HelpCircle } from 'lucide-react';
import { useSettings, type SmoothingMode } from '@/store/settingsStore';
import { useAppStore } from '@/store/appStore';
import { useDetectionStream } from '@/hooks/useDetectionStream';
import { GlassBadge, GlassPanel, GlassButton } from '@/components/ui';
import { VideoFeed } from '@/components/detection/VideoFeed';
import { HandOverlay } from '@/components/gesture/HandOverlay';
import { GestureDisplay } from '@/components/gesture/GestureDisplay';
import { SketchCanvas, type SketchCanvasHandle } from '@/components/drawing/SketchCanvas';
import {
  BrushSettings, BRUSH_COLORS, type BrushTool,
} from '@/components/drawing/BrushSettings';
import type { ClientConfig, HandResult } from '@/lib/types';
import { gestureMeta } from '@/lib/gestureStateMachine';

const DEFAULT_WS_URL = 'ws://localhost:8000/ws/stream';

const SMOOTHING_STRENGTH: Record<SmoothingMode, number> = {
  none: 0.0,
  low: 0.2,
  medium: 0.5,
  high: 0.8,
};

export function HandSketching() {
  const settings = useSettings();
  const setCameraActive = useAppStore((s) => s.setCameraActive);
  const setWsConnected = useAppStore((s) => s.setWsConnected);

  const videoRef = useRef<HTMLVideoElement>(null);
  const cameraBoxRef = useRef<HTMLDivElement>(null);
  const canvasHandleRef = useRef<SketchCanvasHandle>(null);

  const [running, setRunning] = useState(false);
  const [color, setColor] = useState(BRUSH_COLORS[0]);
  const [tool, setTool] = useState<BrushTool>('draw');
  const [canvasState, setCanvasState] = useState({
    canUndo: false,
    canRedo: false,
    strokeCount: 0,
  });

  const config: ClientConfig = useMemo(
    () => ({
      detectObjects: false,
      trackHands: true,
      confidenceThreshold: settings.confidenceThreshold,
      nmsThreshold: settings.nmsThreshold,
      selectedClasses: [],
      landmarkSmoothing: SMOOTHING_STRENGTH[settings.landmarkSmoothing],
      // One hand is enough for sketching — simpler, faster, less noise.
      maxHands: 1,
    }),
    [
      settings.confidenceThreshold,
      settings.nmsThreshold,
      settings.landmarkSmoothing,
    ],
  );

  const stream = useDetectionStream({
    videoRef,
    enabled: running,
    wsUrl: DEFAULT_WS_URL,
    targetFps: settings.cameraFps,
    jpegQuality: settings.jpegQuality / 100,
    config,
  });

  useEffect(() => {
    setCameraActive(stream.cameraStatus === 'active');
  }, [stream.cameraStatus, setCameraActive]);
  useEffect(() => {
    setWsConnected(stream.wsStatus === 'open');
  }, [stream.wsStatus, setWsConnected]);

  const hand = stream.lastPayload?.hands[0] ?? null;

  return (
    <section
      id="section-sketch"
      className="relative min-h-screen py-28 px-6 md:px-10"
    >
      <div className="max-w-[1600px] mx-auto w-full">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          className="mb-10 flex items-end justify-between flex-wrap gap-6"
        >
          <div>
            <GlassBadge tone="violet" size="sm" className="mb-5">
              SECTION / 04 · SKETCH STUDIO
            </GlassBadge>
            <h2 className="font-display font-extrabold text-4xl md:text-5xl lg:text-6xl tracking-[-0.035em] leading-[1]">
              <span className="text-white/95">Draw with your</span>{' '}
              <span className="text-gradient">fingertip.</span>
            </h2>
            <p className="text-white/50 text-[15px] mt-4 max-w-xl leading-[1.7]">
              Raise your index finger — the tip becomes the brush. Lower
              it to stop. Every action that changes the canvas lives on
              a button, never on a gesture.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <ConnectionIndicator wsStatus={stream.wsStatus} />
          </div>
        </motion.div>

        {/* Main grid */}
        <div className="grid lg:grid-cols-[280px_1fr_320px] gap-5">
          {/* Left: toolbar */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="order-2 lg:order-1 flex flex-col gap-4"
          >
            <StartButton running={running} onToggle={() => setRunning((r) => !r)} />

            <BrushSettings
              color={color}
              onColorChange={setColor}
              tool={tool}
              onToolChange={setTool}
              canUndo={canvasState.canUndo}
              canRedo={canvasState.canRedo}
              onUndo={() => canvasHandleRef.current?.undo()}
              onRedo={() => canvasHandleRef.current?.redo()}
              onClear={() => canvasHandleRef.current?.clear()}
              onExport={() => canvasHandleRef.current?.exportPNG()}
              strokeCount={canvasState.strokeCount}
            />
          </motion.div>

          {/* Center: canvas + PiP camera */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.7, delay: 0.15 }}
            className="order-1 lg:order-2 flex flex-col gap-4"
          >
            <GlassPanel variant="elevated" className="p-3 overflow-hidden">
              <div className="relative rounded-2xl overflow-hidden aspect-[16/10]">
                <SketchCanvas
                  ref={canvasHandleRef}
                  hand={hand}
                  color={color}
                  tool={tool}
                  onStateChange={setCanvasState}
                />

                {/* PiP camera w/ hand overlay, top right */}
                <div
                  ref={cameraBoxRef}
                  className="absolute top-3 right-3 w-[220px] aspect-[4/3] rounded-xl overflow-hidden z-10"
                  style={{
                    background:
                      'linear-gradient(180deg, #05050e 0%, #0a0a1a 100%)',
                    border: '1px solid rgba(255,255,255,0.08)',
                    boxShadow: '0 8px 30px rgba(0,0,0,0.6)',
                  }}
                >
                  <VideoFeed
                    ref={videoRef}
                    cameraStatus={stream.cameraStatus}
                    cameraError={stream.cameraError}
                    mirror={settings.cameraMirror}
                  >
                    <HandOverlay
                      hands={stream.lastPayload?.hands ?? []}
                      containerRef={cameraBoxRef}
                      showLandmarks={settings.showLandmarks}
                      showGestureLabel={false}
                    />
                  </VideoFeed>
                  <div className="absolute top-1.5 left-1.5 flex items-center gap-1">
                    <span
                      className="font-mono text-[8px] tracking-[0.25em] px-1.5 py-0.5 rounded"
                      style={{
                        background: 'rgba(0,0,0,0.6)',
                        color: 'rgba(255,255,255,0.7)',
                      }}
                    >
                      CAM
                    </span>
                  </div>
                </div>
              </div>
            </GlassPanel>

            {/* Sketch controls — clear on-screen instructions */}
            <SketchInstructions hand={hand} running={running} />
          </motion.div>

          {/* Right: gesture state */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="order-3"
          >
            <GestureDisplay hand={hand} />
          </motion.div>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------

interface InstructionRow {
  symbol: string;
  action: string;
  how: string;
  color: string;
}

const SKETCH_INSTRUCTIONS: InstructionRow[] = [
  {
    symbol: '☝',
    action: 'Draw',
    how: 'Raise only your index finger; move the tip',
    color: '#67e8f9',
  },
  {
    symbol: '✋',
    action: 'Stop drawing',
    how: 'Lower your index finger (any other pose)',
    color: '#a78bfa',
  },
  {
    symbol: '↶',
    action: 'Undo / Redo',
    how: 'Use the toolbar buttons — Undo, Redo',
    color: '#fde68a',
  },
  {
    symbol: '🗑',
    action: 'Clear canvas',
    how: 'Click the Clear button on the toolbar',
    color: '#fda4af',
  },
  {
    symbol: '⬇',
    action: 'Save as PNG',
    how: 'Click the Save button — disabled when empty',
    color: '#6ee7b7',
  },
];

function SketchInstructions({
  hand, running,
}: { hand: HandResult | null; running: boolean }) {
  const state = hand?.gesture.state ?? 'idle';
  const conf = hand?.gesture.confidence ?? 0;
  const meta = gestureMeta(state);

  // The live-gesture hint line distinguishes between "we're offline",
  // "no hand", "hand but no confident gesture", and "gesture X".
  let liveLine: { text: string; color: string };
  if (!running) {
    liveLine = { text: 'Studio stopped — click Start sketching', color: '#6b7280' };
  } else if (!hand) {
    liveLine = { text: 'No hand detected — hold it in view of the camera', color: '#fda4af' };
  } else if (state === 'idle' || conf < 0.6) {
    liveLine = { text: 'No confident gesture detected', color: '#9ca3af' };
  } else {
    liveLine = {
      text: `${meta.label} · ${(conf * 100).toFixed(0)}% confidence`,
      color: meta.color,
    };
  }

  return (
    <GlassPanel variant="elevated" className="p-5">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <HelpCircle size={14} className="text-[#a78bfa]" />
          <span className="font-mono text-[10px] tracking-[0.2em] text-white/50 uppercase">
            Sketch controls
          </span>
        </div>
        <GlassBadge tone="violet" size="xs">
          INDEX-FINGER DRAWING
        </GlassBadge>
      </div>

      {/* Live hint */}
      <div
        className="flex items-center gap-2 mb-4 px-3 py-2 rounded-lg"
        style={{
          background: `${liveLine.color}15`,
          border: `1px solid ${liveLine.color}30`,
        }}
      >
        <span
          className="w-1.5 h-1.5 rounded-full shrink-0"
          style={{
            background: liveLine.color,
            boxShadow: `0 0 6px ${liveLine.color}`,
          }}
        />
        <span
          className="font-mono text-[11px] tracking-[0.05em]"
          style={{ color: liveLine.color }}
        >
          {liveLine.text}
        </span>
      </div>

      {/* Instruction rows */}
      <div className="grid md:grid-cols-5 grid-cols-1 gap-2">
        {SKETCH_INSTRUCTIONS.map((r) => (
          <div
            key={r.action}
            className="flex md:flex-col items-center md:items-start gap-2 p-2.5 rounded-lg"
            style={{
              background: 'rgba(255,255,255,0.025)',
              border: '1px solid rgba(255,255,255,0.05)',
            }}
          >
            <div
              className="w-8 h-8 rounded-md flex items-center justify-center text-base shrink-0"
              style={{
                background: `${r.color}22`,
                color: r.color,
                border: `1px solid ${r.color}40`,
              }}
            >
              {r.symbol}
            </div>
            <div className="min-w-0 flex-1">
              <div
                className="font-mono text-[10px] tracking-[0.12em] uppercase"
                style={{ color: r.color }}
              >
                {r.action}
              </div>
              <div className="font-mono text-[9.5px] text-white/45 leading-[1.35] mt-0.5">
                {r.how}
              </div>
            </div>
          </div>
        ))}
      </div>
    </GlassPanel>
  );
}

// ---------------------------------------------------------------------

function ConnectionIndicator({ wsStatus }: { wsStatus: string }) {
  const online = wsStatus === 'open';
  return (
    <GlassBadge tone={online ? 'emerald' : 'rose'} size="sm" pulse={online}>
      {online ? <Radio size={10} /> : <WifiOff size={10} />}
      {online ? 'BACKEND ONLINE' : 'BACKEND OFFLINE'}
    </GlassBadge>
  );
}

function StartButton({
  running, onToggle,
}: {
  running: boolean; onToggle: () => void;
}) {
  return (
    <GlassPanel variant="elevated" className="p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sparkles size={14} className="text-[#a78bfa]" />
          <span className="font-mono text-[10px] tracking-[0.2em] text-white/50 uppercase">
            Studio
          </span>
        </div>
        <GlassBadge tone={running ? 'emerald' : 'neutral'} pulse={running} size="xs">
          {running ? 'LIVE' : 'STOPPED'}
        </GlassBadge>
      </div>
      <GlassButton
        variant={running ? 'danger' : 'primary'}
        size="md"
        fullWidth
        onClick={onToggle}
      >
        {running ? 'Stop studio' : 'Start sketching'}
      </GlassButton>
    </GlassPanel>
  );
}
