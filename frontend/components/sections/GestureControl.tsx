'use client';

/**
 * GestureControl — STAGE 5 section.
 *
 * The "arena": a scene of floating glassy shapes manipulated in real
 * time by hand gestures. Same three-column layout as detection/sketch:
 *   [ Gesture legend | Arena (+ PiP camera) | Scene stats ]
 *
 * Notable: this section OWNS its own websocket stream (camera+hands),
 * but pumps the resulting HandResult through `useGestureActions` which
 * mutates the arena store.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Radio, WifiOff } from 'lucide-react';
import { useSettings, type SmoothingMode } from '@/store/settingsStore';
import { useAppStore } from '@/store/appStore';
import { useDetectionStream } from '@/hooks/useDetectionStream';
import { useGestureActions } from '@/hooks/useGestureActions';
import { GlassBadge, GlassPanel, GlassButton } from '@/components/ui';
import { VideoFeed } from '@/components/detection/VideoFeed';
import { HandOverlay } from '@/components/gesture/HandOverlay';
import { ArenaScene } from '@/components/gesture/arena/ArenaScene';
import { GestureLegend, SceneStats } from '@/components/gesture/arena/ArenaHUD';
import { useArena } from '@/lib/arenaStore';
import type { ClientConfig } from '@/lib/types';

const DEFAULT_WS_URL = 'ws://localhost:8000/ws/stream';

const SMOOTHING_STRENGTH: Record<SmoothingMode, number> = {
  none: 0.0,
  low: 0.2,
  medium: 0.5,
  high: 0.8,
};

export function GestureControl() {
  const settings = useSettings();
  const setCameraActive = useAppStore((s) => s.setCameraActive);
  const setWsConnected = useAppStore((s) => s.setWsConnected);

  const videoRef = useRef<HTMLVideoElement>(null);
  const cameraBoxRef = useRef<HTMLDivElement>(null);

  const [running, setRunning] = useState(false);

  const config: ClientConfig = useMemo(
    () => ({
      detectObjects: false,
      trackHands: true,
      confidenceThreshold: settings.confidenceThreshold,
      nmsThreshold: settings.nmsThreshold,
      selectedClasses: [],
      landmarkSmoothing: SMOOTHING_STRENGTH[settings.landmarkSmoothing],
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

  // This is the bit of magic that turns gestures into scene mutations
  useGestureActions({ hand, enabled: running });

  // Manual fallback controls (when camera isn't running)
  const arenaSpawn = useArena((s) => s.spawn);
  const arenaClear = useArena((s) => s.removeAll);
  const arenaResetCam = useArena((s) => s.resetCamera);

  return (
    <section
      id="section-gesture"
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
            <GlassBadge tone="emerald" size="sm" className="mb-5">
              SECTION / 05 · GESTURE ARENA
            </GlassBadge>
            <h2 className="font-display font-extrabold text-4xl md:text-5xl lg:text-6xl tracking-[-0.035em] leading-[1]">
              <span className="text-white/95">Reach in,</span>{' '}
              <span className="text-gradient">rearrange reality.</span>
            </h2>
            <p className="text-white/50 text-[15px] mt-4 max-w-xl leading-[1.7]">
              Pinch to grab, spread to scale, swipe to delete. Every shape in
              the scene is manipulable with your bare hand — no mouse, no
              keyboard, no controller.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <ConnectionIndicator wsStatus={stream.wsStatus} />
          </div>
        </motion.div>

        {/* Main grid */}
        <div className="grid lg:grid-cols-[280px_1fr_320px] gap-5">
          {/* Left: gesture legend + start */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="order-2 lg:order-1 flex flex-col gap-4"
          >
            <GlassPanel variant="elevated" className="p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] tracking-[0.2em] text-white/50 uppercase">
                  Arena control
                </span>
                <GlassBadge
                  tone={running ? 'emerald' : 'neutral'}
                  pulse={running}
                  size="xs"
                >
                  {running ? 'LIVE' : 'STOPPED'}
                </GlassBadge>
              </div>
              <GlassButton
                variant={running ? 'danger' : 'primary'}
                size="md"
                fullWidth
                onClick={() => setRunning((r) => !r)}
              >
                {running ? 'Stop arena' : 'Start arena'}
              </GlassButton>
            </GlassPanel>
            <GestureLegend hand={hand} running={running} />
          </motion.div>

          {/* Center: arena + PiP camera */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.7, delay: 0.15 }}
            className="order-1 lg:order-2"
          >
            <GlassPanel variant="elevated" className="p-3 overflow-hidden">
              <div className="relative rounded-2xl overflow-hidden aspect-[16/10]">
                <ArenaScene hand={hand} />

                {/* PiP camera bottom-right */}
                <div
                  ref={cameraBoxRef}
                  className="absolute bottom-3 right-3 w-[220px] aspect-[4/3] rounded-xl overflow-hidden z-10"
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
                  <div className="absolute top-1.5 left-1.5">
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

                {/* Corner HUD badge — FPS */}
                {stream.lastPayload && (
                  <div className="absolute top-3 left-3 z-10">
                    <span
                      className="font-mono text-[9px] tracking-[0.2em] px-2 py-1 rounded"
                      style={{
                        background: 'rgba(0,0,0,0.55)',
                        color: '#6ee7b7',
                        border: '1px solid rgba(110,231,183,0.3)',
                        backdropFilter: 'blur(8px)',
                      }}
                    >
                      {stream.clientFps} FPS · {stream.lastPayload.processingMs.toFixed(0)}MS
                    </span>
                  </div>
                )}
              </div>
            </GlassPanel>
          </motion.div>

          {/* Right: scene stats */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="order-3"
          >
            <SceneStats
              onSpawn={() =>
                arenaSpawn({
                  x: 0.3 + Math.random() * 0.4,
                  y: 0.3 + Math.random() * 0.4,
                })
              }
              onClear={() => arenaClear()}
              onResetCamera={() => arenaResetCam()}
            />
          </motion.div>
        </div>
      </div>
    </section>
  );
}

function ConnectionIndicator({ wsStatus }: { wsStatus: string }) {
  const online = wsStatus === 'open';
  return (
    <GlassBadge tone={online ? 'emerald' : 'rose'} size="sm" pulse={online}>
      {online ? <Radio size={10} /> : <WifiOff size={10} />}
      {online ? 'BACKEND ONLINE' : 'BACKEND OFFLINE'}
    </GlassBadge>
  );
}
