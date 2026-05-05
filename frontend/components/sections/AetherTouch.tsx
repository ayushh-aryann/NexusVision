'use client';

/**
 * AetherTouch — STAGE 6 section.
 *
 * Hand-controlled spaceship game ("Alien Interceptor") integrated into
 * Nexus Vision.  Reuses the live MediaPipe stream from the existing
 * detection pipeline — no separate camera or model load.
 *
 * Layout matches Sketch Studio + Gesture Arena:
 *   [ Toolbar  |  Game stage (canvas + PiP cam)  |  HUD + gesture display ]
 *
 * Gesture mapping
 * ───────────────
 *   pointing      → reticle position (drives the aim point)
 *   pinch_close   → boosted fire (2× damage, larger hit radius)
 *   swipe_delete  → smart-bomb (clears all aliens on screen)
 *   peace / drag  → cosmetic-only for now (display in HUD)
 *
 * Performance notes
 * ─────────────────
 * - The game loop runs in <GameCanvas/> on rAF and never re-renders
 *   React. HUD updates are throttled to ~12 Hz from inside the loop.
 * - Live hand data is mirrored into a ref so backend frames never
 *   trigger a re-render of this section.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Radio, WifiOff, Rocket, RotateCw, Bomb, HelpCircle, Sparkles,
} from 'lucide-react';
import { useSettings, type SmoothingMode } from '@/store/settingsStore';
import { useAppStore } from '@/store/appStore';
import { useDetectionStream } from '@/hooks/useDetectionStream';
import { GlassBadge, GlassPanel, GlassButton } from '@/components/ui';
import { VideoFeed } from '@/components/detection/VideoFeed';
import { HandOverlay } from '@/components/gesture/HandOverlay';
import { GestureDisplay } from '@/components/gesture/GestureDisplay';
import { GameCanvas, type GameCanvasHandle, type PublishedHudState } from '@/components/aether/GameCanvas';
import { AetherHUD } from '@/components/aether/AetherHUD';
import type { ClientConfig, HandResult } from '@/lib/types';
import type { GameEvent } from '@/lib/aetherGame';

const DEFAULT_WS_URL = 'ws://localhost:8000/ws/stream';

const SMOOTHING_STRENGTH: Record<SmoothingMode, number> = {
  none: 0.0, low: 0.2, medium: 0.5, high: 0.8,
};

// ────────────────────────────────────────────────────────────────────

export function AetherTouch() {
  const settings = useSettings();
  const setCameraActive = useAppStore((s) => s.setCameraActive);
  const setWsConnected = useAppStore((s) => s.setWsConnected);

  const videoRef = useRef<HTMLVideoElement>(null);
  const cameraBoxRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<GameCanvasHandle>(null);
  const handRef = useRef<HandResult | null>(null);

  const [running, setRunning] = useState(false);
  const [hud, setHud] = useState<PublishedHudState>({
    running: false,
    gameOver: false,
    score: 0,
    highScore: 0,
    wave: 1,
    lives: 3,
    combo: 0,
    alienCount: 0,
    aimActive: false,
  });

  // Detection stream: hand-only — we don't need YOLO running for the game.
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
    [settings.confidenceThreshold, settings.nmsThreshold, settings.landmarkSmoothing],
  );

  const stream = useDetectionStream({
    videoRef,
    enabled: running,
    wsUrl: DEFAULT_WS_URL,
    targetFps: settings.cameraFps,
    jpegQuality: settings.jpegQuality / 100,
    config,
  });

  // Mirror the latest hand into a ref so the rAF loop reads live data
  // without forcing React to re-render every backend frame.
  const liveHand = stream.lastPayload?.hands[0] ?? null;
  handRef.current = liveHand;

  // Feed the global navbar status pills
  useEffect(() => {
    setCameraActive(stream.cameraStatus === 'active');
  }, [stream.cameraStatus, setCameraActive]);
  useEffect(() => {
    setWsConnected(stream.wsStatus === 'open');
  }, [stream.wsStatus, setWsConnected]);

  // Auto-start / auto-reset game state when toolbar toggle changes
  useEffect(() => {
    if (!gameRef.current) return;
    if (running) gameRef.current.start();
    else gameRef.current.stop();
  }, [running]);

  // Lightweight event sink — kept inline so it doesn't reactivate the
  // GameCanvas effect on every render (the callback is set once on mount).
  const onEvent = useCallback((e: GameEvent) => {
    // Sound hook placeholder — drop a Web Audio synth in here later.
    // For now we just keep the channel open for downstream consumers.
    if (e.type === 'gameover') {
      // Auto-stop the camera/WS when the player dies?  No — keep the
      // stream live so they can hit Restart instantly without the
      // ~500 ms WebSocket reconnect.
    }
  }, []);

  return (
    <section
      id="section-aether"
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
            <GlassBadge tone="amber" size="sm" className="mb-5">
              SECTION / 06 · AETHER TOUCH
            </GlassBadge>
            <h2 className="font-display font-extrabold text-4xl md:text-5xl lg:text-6xl tracking-[-0.035em] leading-[1]">
              <span className="text-white/95">Intercept aliens</span>{' '}
              <span
                style={{
                  background: 'linear-gradient(120deg, #ff7a59 0%, #ffd166 60%, #6ee7b7 100%)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                  backgroundClip: 'text',
                }}
              >
                with your hand.
              </span>
            </h2>
            <p className="text-white/50 text-[15px] mt-4 max-w-xl leading-[1.7]">
              Point your index finger to aim. Pinch to fire a focused
              shot. Swipe across the screen with an open palm to detonate
              a smart-bomb. No keyboard, no mouse — only the camera.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <ConnectionIndicator wsStatus={stream.wsStatus} />
          </div>
        </motion.div>

        {/* Main grid — same DNA as Sketch Studio */}
        <div className="grid lg:grid-cols-[280px_1fr_320px] gap-5">
          {/* Left rail: controls + reference */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.6, delay: 0.1 }}
            className="order-2 lg:order-1 flex flex-col gap-4"
          >
            <StartPanel
              running={running}
              gameOver={hud.gameOver}
              score={hud.score}
              onToggle={() => setRunning((r) => !r)}
              onRestart={() => {
                gameRef.current?.reset();
                setRunning(true);
              }}
              onSmartBomb={() => gameRef.current?.smartBomb()}
            />
            <GestureReference />
          </motion.div>

          {/* Center: game stage + PiP camera */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.7, delay: 0.15 }}
            className="order-1 lg:order-2 flex flex-col gap-4"
          >
            <GlassPanel variant="elevated" className="p-3 overflow-hidden">
              <div className="relative rounded-2xl overflow-hidden aspect-[16/10]"
                style={{
                  background: 'linear-gradient(180deg, #04050a 0%, #0a0608 100%)',
                  boxShadow: 'inset 0 0 60px rgba(255, 122, 89, 0.06)',
                }}
              >
                {/* Game canvas (renders camera as background, then game on top) */}
                <GameCanvas
                  ref={gameRef}
                  handRef={handRef}
                  videoRef={videoRef}
                  mirror={settings.cameraMirror}
                  onState={setHud}
                  onEvent={onEvent}
                  className="absolute inset-0"
                />

                {/* Hidden camera feed — its <video> element is what the
                    canvas blits as the dim background.  We render it
                    inside the picture-in-picture box too, but only one
                    instance of the underlying <video> exists. */}
                <div
                  ref={cameraBoxRef}
                  className="absolute top-3 right-3 w-[220px] aspect-[4/3] rounded-xl overflow-hidden z-10"
                  style={{
                    background: 'linear-gradient(180deg, #05050e 0%, #0a0a1a 100%)',
                    border: '1px solid rgba(255, 122, 89, 0.18)',
                    boxShadow: '0 8px 30px rgba(0,0,0,0.6), 0 0 28px rgba(255, 122, 89, 0.12)',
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
                      style={{ background: 'rgba(0,0,0,0.6)', color: 'rgba(255,209,102,0.8)' }}
                    >
                      CAM
                    </span>
                  </div>
                </div>

                {/* Wave banner — appears briefly when state.wave changes */}
                <WaveBanner wave={hud.wave} running={hud.running} />
              </div>
            </GlassPanel>

            {/* Live status strip below the stage */}
            <LiveStatusStrip hud={hud} hand={liveHand} running={running} />
          </motion.div>

          {/* Right: HUD + gesture display */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.6, delay: 0.2 }}
            className="order-3 flex flex-col gap-4"
          >
            <AetherHUD hud={hud} />
            <GestureDisplay hand={liveHand} />
          </motion.div>
        </div>
      </div>
    </section>
  );
}

// ════════════════════════════════════════════════════════════════════
// Sub-components
// ════════════════════════════════════════════════════════════════════

function ConnectionIndicator({ wsStatus }: { wsStatus: string }) {
  const online = wsStatus === 'open';
  return (
    <GlassBadge tone={online ? 'emerald' : 'rose'} size="sm" pulse={online}>
      {online ? <Radio size={10} /> : <WifiOff size={10} />}
      {online ? 'BACKEND ONLINE' : 'BACKEND OFFLINE'}
    </GlassBadge>
  );
}

function StartPanel({
  running, gameOver, score, onToggle, onRestart, onSmartBomb,
}: {
  running: boolean;
  gameOver: boolean;
  score: number;
  onToggle: () => void;
  onRestart: () => void;
  onSmartBomb: () => void;
}) {
  return (
    <GlassPanel variant="elevated" className="p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Rocket size={14} className="text-[#ff7a59]" />
          <span className="font-mono text-[10px] tracking-[0.2em] text-white/50 uppercase">
            Interceptor
          </span>
        </div>
        <GlassBadge
          tone={running ? 'amber' : gameOver ? 'rose' : 'neutral'}
          pulse={running}
          size="xs"
        >
          {running ? 'LIVE' : gameOver ? 'ENDED' : 'STANDBY'}
        </GlassBadge>
      </div>

      {gameOver ? (
        <>
          <div className="text-center py-1">
            <div className="font-mono text-[9px] tracking-[0.2em] text-white/40 uppercase">
              Final score
            </div>
            <div
              className="font-display font-extrabold text-[28px] tracking-[-0.04em] mt-1"
              style={{ color: '#ffd166', textShadow: '0 0 18px rgba(255, 209, 102, 0.4)' }}
            >
              {score.toLocaleString()}
            </div>
          </div>
          <GlassButton
            variant="primary"
            size="md"
            fullWidth
            onClick={onRestart}
          >
            <RotateCw size={13} />
            Restart mission
          </GlassButton>
        </>
      ) : (
        <GlassButton
          variant={running ? 'danger' : 'primary'}
          size="md"
          fullWidth
          onClick={onToggle}
        >
          {running ? 'Stop interceptor' : 'Launch interceptor'}
        </GlassButton>
      )}

      {/* Manual smart-bomb button (mirrors swipe gesture) */}
      <GlassButton
        variant="secondary"
        size="sm"
        fullWidth
        disabled={!running || gameOver}
        onClick={onSmartBomb}
      >
        <Bomb size={12} />
        Smart-bomb
      </GlassButton>
    </GlassPanel>
  );
}

interface RefRow {
  symbol: string;
  action: string;
  how: string;
  color: string;
}

const GESTURE_REF: RefRow[] = [
  { symbol: '☝',  action: 'Aim',       how: 'Index finger → reticle',         color: '#67e8f9' },
  { symbol: '🤏', action: 'Fire',      how: 'Pinch (thumb + index) — boosted', color: '#ffd166' },
  { symbol: '✋', action: 'Smart-bomb', how: 'Open palm sweep across screen',   color: '#ff7a59' },
  { symbol: '✌',  action: 'Status',    how: 'Peace — cosmetic display',       color: '#a78bfa' },
];

function GestureReference() {
  return (
    <GlassPanel variant="elevated" className="p-4">
      <div className="flex items-center gap-2 mb-3">
        <HelpCircle size={13} className="text-[#ff7a59]" />
        <span className="font-mono text-[10px] tracking-[0.2em] text-white/50 uppercase">
          Controls
        </span>
      </div>
      <div className="flex flex-col gap-1.5">
        {GESTURE_REF.map((r) => (
          <div
            key={r.action}
            className="flex items-center gap-2 p-2 rounded-lg"
            style={{
              background: 'rgba(255,255,255,0.025)',
              border: '1px solid rgba(255,255,255,0.05)',
            }}
          >
            <div
              className="w-7 h-7 rounded-md flex items-center justify-center text-[14px] shrink-0"
              style={{
                background: `${r.color}1f`,
                color: r.color,
                border: `1px solid ${r.color}3a`,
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

function LiveStatusStrip({
  hud, hand, running,
}: {
  hud: PublishedHudState;
  hand: HandResult | null;
  running: boolean;
}) {
  let line: { text: string; color: string };
  if (!running) {
    line = { text: 'Interceptor offline — press Launch', color: '#6b7280' };
  } else if (hud.gameOver) {
    line = { text: 'Mission ended — press Restart', color: '#fda4af' };
  } else if (!hand) {
    line = { text: 'Awaiting hand — hold it in view', color: '#fda4af' };
  } else if (!hud.aimActive) {
    line = { text: 'Reticle stabilising…', color: '#fde68a' };
  } else if (hand.gesture?.state === 'pinch_close') {
    line = { text: 'WEAPONS HOT — boosted fire', color: '#ffd166' };
  } else if (hand.gesture?.state === 'swipe_delete') {
    line = { text: 'SMART-BOMB ARMED', color: '#ff7a59' };
  } else {
    line = { text: 'Lock-on active', color: '#67e8f9' };
  }

  return (
    <GlassPanel variant="elevated" className="p-3 flex items-center justify-between">
      <div
        className="flex items-center gap-2 px-3 py-1.5 rounded-lg"
        style={{
          background: `${line.color}15`,
          border: `1px solid ${line.color}30`,
        }}
      >
        <span
          className="w-1.5 h-1.5 rounded-full shrink-0"
          style={{ background: line.color, boxShadow: `0 0 6px ${line.color}` }}
        />
        <span
          className="font-mono text-[11px] tracking-[0.05em]"
          style={{ color: line.color }}
        >
          {line.text}
        </span>
      </div>
      <div className="flex items-center gap-3 font-mono text-[10px] text-white/45 tracking-[0.1em]">
        <span>WAVE · {hud.wave}</span>
        <span>·</span>
        <span>SHIELDS · {hud.lives}</span>
        <span>·</span>
        <span>TARGETS · {hud.alienCount}</span>
      </div>
    </GlassPanel>
  );
}

function WaveBanner({ wave, running }: { wave: number; running: boolean }) {
  // Mount-only: re-key to retrigger animation when `wave` changes.
  if (!running || wave < 2) return null;
  return (
    <motion.div
      key={wave}
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: [0, 1, 0], scale: [0.8, 1.05, 1.1] }}
      transition={{ duration: 1.6, ease: [0.16, 1, 0.3, 1] }}
      className="absolute top-1/3 left-1/2 -translate-x-1/2 z-20 pointer-events-none"
    >
      <div
        className="px-6 py-3 rounded-xl flex items-center gap-3"
        style={{
          background: 'rgba(2, 4, 10, 0.6)',
          backdropFilter: 'blur(14px)',
          border: '1px solid rgba(255, 209, 102, 0.4)',
          boxShadow: '0 0 60px rgba(255, 209, 102, 0.35)',
        }}
      >
        <Sparkles size={16} className="text-[#fde68a]" />
        <span
          className="font-display font-extrabold text-[20px] tracking-[-0.03em]"
          style={{ color: '#ffd166', textShadow: '0 0 18px rgba(255, 209, 102, 0.6)' }}
        >
          WAVE {wave}
        </span>
      </div>
    </motion.div>
  );
}
