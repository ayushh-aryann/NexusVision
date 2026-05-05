'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type CameraStatus = 'idle' | 'requesting' | 'active' | 'denied' | 'error' | 'no-device';

interface UseCameraOptions {
  /** Attach the stream to this video element */
  videoRef: React.RefObject<HTMLVideoElement>;
  enabled: boolean;
  width?: number;
  height?: number;
  fps?: number;
  deviceId?: string | null;
  facingMode?: 'user' | 'environment';
}

interface UseCameraResult {
  status: CameraStatus;
  error: string | null;
  devices: MediaDeviceInfo[];
  stream: MediaStream | null;
  stop: () => void;
  /** Capture a JPEG frame at the requested quality — returns ArrayBuffer */
  captureJpeg: (quality?: number) => Promise<ArrayBuffer | null>;
}

/**
 * Manages the webcam lifecycle: enumeration, request, attach, stop.
 * Captures JPEG frames via a hidden <canvas> on demand.
 */
export function useCamera({
  videoRef,
  enabled,
  width = 1280,
  height = 720,
  fps = 30,
  deviceId,
  facingMode = 'user',
}: UseCameraOptions): UseCameraResult {
  const [status, setStatus] = useState<CameraStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [stream, setStream] = useState<MediaStream | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ensureCanvas = () => {
    if (typeof document === 'undefined') return null;
    if (!canvasRef.current) canvasRef.current = document.createElement('canvas');
    return canvasRef.current;
  };

  const stop = useCallback(() => {
    if (stream) stream.getTracks().forEach((t) => t.stop());
    setStream(null);
    setStatus('idle');
  }, [stream]);

  useEffect(() => {
    if (!enabled) {
      stop();
      return;
    }

    let cancelled = false;
    setStatus('requesting');
    setError(null);

    const constraints: MediaStreamConstraints = {
      audio: false,
      video: {
        width: { ideal: width },
        height: { ideal: height },
        frameRate: { ideal: fps, max: fps },
        deviceId: deviceId ? { exact: deviceId } : undefined,
        facingMode: deviceId ? undefined : facingMode,
      },
    };

    navigator.mediaDevices
      .getUserMedia(constraints)
      .then(async (s) => {
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        setStream(s);
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          await videoRef.current.play().catch(() => undefined);
        }
        setStatus('active');

        // Enumerate after permission grant — labels only populate post-grant
        try {
          const all = await navigator.mediaDevices.enumerateDevices();
          setDevices(all.filter((d) => d.kind === 'videoinput'));
        } catch {
          /* ignore */
        }
      })
      .catch((err: DOMException) => {
        if (cancelled) return;
        setError(err.message || String(err));
        if (err.name === 'NotAllowedError' || err.name === 'SecurityError') {
          setStatus('denied');
        } else if (err.name === 'NotFoundError' || err.name === 'OverconstrainedError') {
          setStatus('no-device');
        } else {
          setStatus('error');
        }
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, deviceId, width, height, fps, facingMode]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const captureJpeg = useCallback(
    (quality = 0.85): Promise<ArrayBuffer | null> => {
      const v = videoRef.current;
      if (!v || v.readyState < 2) return Promise.resolve(null);
      const c = ensureCanvas();
      if (!c) return Promise.resolve(null);
      const ctx = c.getContext('2d');
      if (!ctx) return Promise.resolve(null);
      c.width = v.videoWidth;
      c.height = v.videoHeight;
      ctx.drawImage(v, 0, 0, c.width, c.height);
      return new Promise((resolve) => {
        c.toBlob(
          (blob) => {
            if (!blob) return resolve(null);
            blob.arrayBuffer().then(resolve).catch(() => resolve(null));
          },
          'image/jpeg',
          quality,
        );
      });
    },
    [videoRef],
  );

  return { status, error, devices, stream, stop, captureJpeg };
}
