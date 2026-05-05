'use client';

import { forwardRef } from 'react';
import { motion } from 'framer-motion';
import { CameraOff, AlertTriangle, Loader2 } from 'lucide-react';
import type { CameraStatus } from '@/hooks/useCamera';

interface VideoFeedProps {
  cameraStatus: CameraStatus;
  cameraError: string | null;
  mirror?: boolean;
  children?: React.ReactNode;
}

/**
 * Video surface with graceful status overlays. The <video> is always
 * mounted (so the ref exists for useCamera to attach to) but overlays
 * gate visibility and messaging based on permission/device state.
 */
export const VideoFeed = forwardRef<HTMLVideoElement, VideoFeedProps>(
  ({ cameraStatus, cameraError, mirror = true, children }, ref) => {
    const active = cameraStatus === 'active';

    return (
      <div className="relative w-full h-full overflow-hidden">
        <video
          ref={ref}
          autoPlay
          muted
          playsInline
          className="absolute inset-0 w-full h-full object-cover"
          style={{
            transform: mirror ? 'scaleX(-1)' : undefined,
            opacity: active ? 1 : 0.25,
            transition: 'opacity 0.4s',
          }}
        />

        {/* Mirroring flip container for overlay children so coordinates match */}
        <div
          className="absolute inset-0"
          style={{ transform: mirror ? 'scaleX(-1)' : undefined }}
        >
          {children}
        </div>

        {cameraStatus !== 'active' && (
          <div
            className="absolute inset-0 flex items-center justify-center"
            style={{ background: 'radial-gradient(ellipse at center, rgba(10,10,22,0.5), rgba(3,3,8,0.85))' }}
          >
            <StatusCard cameraStatus={cameraStatus} cameraError={cameraError} />
          </div>
        )}
      </div>
    );
  },
);

VideoFeed.displayName = 'VideoFeed';

function StatusCard({
  cameraStatus,
  cameraError,
}: {
  cameraStatus: CameraStatus;
  cameraError: string | null;
}) {
  const icon = () => {
    if (cameraStatus === 'denied') return <CameraOff size={28} />;
    if (cameraStatus === 'error' || cameraStatus === 'no-device')
      return <AlertTriangle size={28} />;
    if (cameraStatus === 'requesting')
      return (
        <motion.div animate={{ rotate: 360 }} transition={{ duration: 1.2, repeat: Infinity, ease: 'linear' }}>
          <Loader2 size={28} />
        </motion.div>
      );
    return <CameraOff size={28} />;
  };

  const title = () => {
    if (cameraStatus === 'denied') return 'Camera access denied';
    if (cameraStatus === 'no-device') return 'No camera found';
    if (cameraStatus === 'error') return 'Camera error';
    if (cameraStatus === 'requesting') return 'Requesting camera…';
    return 'Camera off';
  };

  const hint = () => {
    if (cameraStatus === 'denied')
      return 'Grant camera permission in your browser settings and reload.';
    if (cameraStatus === 'no-device')
      return 'Connect a webcam or try a different device.';
    if (cameraStatus === 'error') return cameraError ?? 'Something went wrong.';
    if (cameraStatus === 'requesting')
      return 'Accept the browser permission prompt to continue.';
    return 'Click "Start camera" to begin live detection.';
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center text-center max-w-[340px] px-6"
    >
      <div
        className="w-14 h-14 rounded-full flex items-center justify-center mb-4"
        style={{
          background: 'rgba(167,139,250,0.12)',
          border: '1px solid rgba(167,139,250,0.3)',
          color: '#a78bfa',
          boxShadow: '0 0 24px rgba(167,139,250,0.25)',
        }}
      >
        {icon()}
      </div>
      <div className="font-display font-bold text-white text-[17px] mb-1.5">
        {title()}
      </div>
      <div className="text-white/50 text-[13px] leading-[1.6]">{hint()}</div>
    </motion.div>
  );
}
