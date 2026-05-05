'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Radio, WifiOff } from 'lucide-react';
import { useSettings } from '@/store/settingsStore';
import { useAppStore } from '@/store/appStore';
import { useDetectionStream } from '@/hooks/useDetectionStream';
import { GlassBadge, GlassPanel } from '@/components/ui';
import { DetectionControls } from '@/components/detection/DetectionControls';
import { DetectionOverlay } from '@/components/detection/DetectionOverlay';
import { DetectionStats } from '@/components/detection/DetectionStats';
import { VideoFeed } from '@/components/detection/VideoFeed';
import type { ClientConfig } from '@/lib/types';

const DEFAULT_WS_URL = 'ws://localhost:8000/ws/stream';

export function ObjectDetection() {
  const settings = useSettings();
  const setCameraActive = useAppStore((s) => s.setCameraActive);
  const setWsConnected = useAppStore((s) => s.setWsConnected);
  const setModelLoaded = useAppStore((s) => s.setModelLoaded);

  const videoRef = useRef<HTMLVideoElement>(null);
  const videoContainerRef = useRef<HTMLDivElement>(null);

  const [running, setRunning] = useState(false);
  const [cameraDeviceId, setCameraDeviceId] = useState<string | null>(null);

  const config: ClientConfig = useMemo(
    () => ({
      detectObjects: true,
      trackHands: false,
      confidenceThreshold: settings.confidenceThreshold,
      nmsThreshold: settings.nmsThreshold,
      selectedClasses: [],
    }),
    [settings.confidenceThreshold, settings.nmsThreshold],
  );

  const stream = useDetectionStream({
    videoRef,
    enabled: running,
    wsUrl: DEFAULT_WS_URL,
    targetFps: settings.cameraFps,
    jpegQuality: settings.jpegQuality / 100,
    cameraDeviceId,
    config,
  });

  // Surface live status into the global store so navbar pills update
  useEffect(() => {
    setCameraActive(stream.cameraStatus === 'active');
  }, [stream.cameraStatus, setCameraActive]);
  useEffect(() => {
    setWsConnected(stream.wsStatus === 'open');
  }, [stream.wsStatus, setWsConnected]);
  useEffect(() => {
    setModelLoaded(stream.lastPayload !== null);
  }, [stream.lastPayload, setModelLoaded]);

  const objects = stream.lastPayload?.detection.objects ?? [];

  return (
    <section
      id="section-detection"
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
              SECTION / 03 · DETECTION LAB
            </GlassBadge>
            <h2 className="font-display font-extrabold text-4xl md:text-5xl lg:text-6xl tracking-[-0.035em] leading-[1]">
              <span className="text-white/95">See everything,</span>{' '}
              <span className="text-gradient">in real time.</span>
            </h2>
            <p className="text-white/50 text-[15px] mt-4 max-w-xl leading-[1.7]">
              Point your camera. Watch YOLOv10 and CLIP detect, classify, and
              track objects with persistent IDs across frames — right in the
              browser.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <ConnectionIndicator wsStatus={stream.wsStatus} />
          </div>
        </motion.div>

        {/* Main grid */}
        <div className="grid lg:grid-cols-[280px_1fr_320px] gap-5">
          {/* Left: controls */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="order-2 lg:order-1"
          >
            <DetectionControls
              running={running}
              onToggle={() => setRunning((r) => !r)}
              cameraDevices={stream.cameraDevices}
              cameraDeviceId={cameraDeviceId}
              onCameraChange={setCameraDeviceId}
            />
          </motion.div>

          {/* Center: video + overlay */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.7, delay: 0.15 }}
            className="order-1 lg:order-2"
          >
            <GlassPanel variant="elevated" className="p-3 overflow-hidden">
              {/* Corner decorations */}
              <div className="relative rounded-2xl overflow-hidden aspect-[16/10]">
                <div
                  ref={videoContainerRef}
                  className="relative w-full h-full rounded-2xl overflow-hidden"
                  style={{
                    background:
                      'linear-gradient(180deg, #05050e 0%, #0a0a1a 100%)',
                    border: '1px solid rgba(255,255,255,0.06)',
                  }}
                >
                  <VideoFeed
                    ref={videoRef}
                    cameraStatus={stream.cameraStatus}
                    cameraError={stream.cameraError}
                    mirror={settings.cameraMirror}
                  >
                    {settings.showBoundingBoxes && (
                      <DetectionOverlay
                        objects={objects}
                        containerRef={videoContainerRef}
                        showScanLine={stream.cameraStatus === 'active' && stream.lastPayload !== null}
                      />
                    )}
                  </VideoFeed>

                  {/* Corner HUD badges */}
                  <div className="absolute top-3 left-3 flex items-center gap-2 z-20">
                    {stream.cameraStatus === 'active' && (
                      <GlassBadge tone="rose" pulse size="xs">
                        REC
                      </GlassBadge>
                    )}
                    <span
                      className="font-mono text-[9px] tracking-[0.2em] px-2 py-1 rounded"
                      style={{
                        background: 'rgba(0,0,0,0.55)',
                        color: 'rgba(255,255,255,0.7)',
                        backdropFilter: 'blur(8px)',
                      }}
                    >
                      {stream.lastPayload?.stage === 3
                        ? 'YOLO · COCO 80'
                        : 'AWAITING FRAMES'}
                    </span>
                  </div>

                  <div className="absolute top-3 right-3 flex items-center gap-2 z-20">
                    {stream.lastPayload && (
                      <span
                        className="font-mono text-[9px] tracking-[0.2em] px-2 py-1 rounded"
                        style={{
                          background: 'rgba(0,0,0,0.55)',
                          color: '#67e8f9',
                          border: '1px solid rgba(103,232,249,0.3)',
                          backdropFilter: 'blur(8px)',
                        }}
                      >
                        {stream.clientFps} FPS · {stream.lastPayload.processingMs.toFixed(0)}MS
                      </span>
                    )}
                  </div>

                  {/* Corner frame decorations — technical hologram feel */}
                  <CornerDecor />
                </div>
              </div>
            </GlassPanel>
          </motion.div>

          {/* Right: stats */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="order-3"
          >
            <DetectionStats
              payload={stream.lastPayload}
              clientFps={stream.clientFps}
              roundTripMs={stream.roundTripMs}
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

function CornerDecor() {
  return (
    <>
      {[
        { top: 8, left: 8, rotate: 0 },
        { top: 8, right: 8, rotate: 90 },
        { bottom: 8, right: 8, rotate: 180 },
        { bottom: 8, left: 8, rotate: 270 },
      ].map((pos, i) => (
        <svg
          key={i}
          className="absolute w-4 h-4 pointer-events-none z-10"
          style={{
            ...pos,
            transform: `rotate(${pos.rotate}deg)`,
          }}
          viewBox="0 0 16 16"
        >
          <path
            d="M1 7 L1 1 L7 1"
            fill="none"
            stroke="rgba(167, 139, 250, 0.5)"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </svg>
      ))}
    </>
  );
}
