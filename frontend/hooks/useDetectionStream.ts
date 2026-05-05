'use client';

import { useEffect, useRef, useState } from 'react';
import type { PipelinePayload, ClientConfig } from '@/lib/types';
import { useCamera } from './useCamera';
import { useWebSocket } from './useWebSocket';

interface UseDetectionStreamOptions {
  videoRef: React.RefObject<HTMLVideoElement>;
  enabled: boolean;
  wsUrl?: string;
  targetFps?: number;
  jpegQuality?: number;
  cameraDeviceId?: string | null;
  config: ClientConfig;
}

export interface DetectionStreamState {
  cameraStatus: ReturnType<typeof useCamera>['status'];
  cameraError: string | null;
  cameraDevices: MediaDeviceInfo[];
  wsStatus: ReturnType<typeof useWebSocket>['status'];
  lastPayload: PipelinePayload | null;
  roundTripMs: number | null;
  clientFps: number;
}

const DEFAULT_WS = 'ws://localhost:8000/ws/stream';

/**
 * Pulls the whole live-detection stack together: camera → WS → payload.
 *
 * Strategy: when a payload comes back, capture the next frame. This
 * naturally rate-limits to the slowest link in the chain (ws / inference)
 * and keeps the frontend responsive even under backend load. A ceiling
 * cadence also prevents melting the backend when inference is fast.
 */
export function useDetectionStream({
  videoRef,
  enabled,
  wsUrl = DEFAULT_WS,
  targetFps = 30,
  jpegQuality = 0.85,
  cameraDeviceId = null,
  config,
}: UseDetectionStreamOptions): DetectionStreamState {
  const [lastPayload, setLastPayload] = useState<PipelinePayload | null>(null);
  const [roundTripMs, setRoundTripMs] = useState<number | null>(null);
  const [clientFps, setClientFps] = useState(0);

  const lastSentAt = useRef<number>(0);
  const waitingForReply = useRef(false);
  const frameTimes = useRef<number[]>([]);

  const camera = useCamera({
    videoRef,
    enabled,
    width: 1280,
    height: 720,
    fps: targetFps,
    deviceId: cameraDeviceId,
  });

  const ws = useWebSocket({
    url: wsUrl,
    enabled,
    onMessage: (data) => {
      if (!data || typeof data !== 'object') return;
      const msg = data as PipelinePayload & { type?: string };
      if (msg.type === 'ack' || msg.type === 'pong') return;
      setLastPayload(msg);
      waitingForReply.current = false;

      const now = performance.now();
      if (lastSentAt.current) setRoundTripMs(now - lastSentAt.current);
      frameTimes.current.push(now);
      // Keep last 1s window
      const cutoff = now - 1000;
      while (frameTimes.current.length && frameTimes.current[0] < cutoff) {
        frameTimes.current.shift();
      }
      setClientFps(frameTimes.current.length);
    },
  });

  // Push config on change
  useEffect(() => {
    if (!enabled || ws.status !== 'open') return;
    ws.sendJson({ type: 'config', config });
  }, [config, ws.status, enabled, ws]);

  // Frame capture loop — serialized on backend reply
  useEffect(() => {
    if (!enabled || camera.status !== 'active' || ws.status !== 'open') return;
    const minInterval = 1000 / targetFps;
    let raf = 0;

    const tick = async () => {
      raf = requestAnimationFrame(tick);
      if (waitingForReply.current) return;
      const now = performance.now();
      if (now - lastSentAt.current < minInterval) return;
      const frame = await camera.captureJpeg(jpegQuality);
      if (!frame) return;
      waitingForReply.current = true;
      lastSentAt.current = performance.now();
      ws.send(frame);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, camera.status, ws.status, targetFps, jpegQuality]);

  return {
    cameraStatus: camera.status,
    cameraError: camera.error,
    cameraDevices: camera.devices,
    wsStatus: ws.status,
    lastPayload,
    roundTripMs,
    clientFps,
  };
}
