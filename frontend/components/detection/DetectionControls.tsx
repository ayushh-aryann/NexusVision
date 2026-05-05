'use client';

import { Play, Pause, Zap } from 'lucide-react';
import { motion } from 'framer-motion';
import {
  GlassPanel,
  GlassButton,
  GlassSlider,
  GlassToggle,
  GlassSelect,
  GlassBadge,
  type SelectOption,
} from '@/components/ui';
import { useSettings, type YoloModel } from '@/store/settingsStore';

interface DetectionControlsProps {
  running: boolean;
  onToggle: () => void;
  cameraDevices: MediaDeviceInfo[];
  cameraDeviceId: string | null;
  onCameraChange: (id: string) => void;
}

export function DetectionControls({
  running,
  onToggle,
  cameraDevices,
  cameraDeviceId,
  onCameraChange,
}: DetectionControlsProps) {
  const s = useSettings();

  const modelOptions: SelectOption<YoloModel>[] = [
    { value: 'yolov10n', label: 'YOLOv10-N', description: 'Nano · fastest' },
    { value: 'yolov10s', label: 'YOLOv10-S', description: 'Small' },
    { value: 'yolov10m', label: 'YOLOv10-M', description: 'Medium' },
    { value: 'yolov10l', label: 'YOLOv10-L', description: 'Large' },
    { value: 'yolov10x', label: 'YOLOv10-X', description: 'XL · highest accuracy' },
  ];

  const cameraOptions: SelectOption<string>[] =
    cameraDevices.length > 0
      ? cameraDevices.map((d, i) => ({
          value: d.deviceId,
          label: d.label || `Camera ${i + 1}`,
        }))
      : [{ value: 'default', label: 'Default camera' }];

  return (
    <GlassPanel variant="elevated" className="p-5 flex flex-col gap-5">
      {/* Start/stop */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Zap size={14} className="text-[#a78bfa]" />
          <span className="font-mono text-[10px] tracking-[0.2em] text-white/50 uppercase">
            Pipeline
          </span>
        </div>
        <GlassBadge tone={running ? 'emerald' : 'neutral'} pulse={running} size="xs">
          {running ? 'RUNNING' : 'IDLE'}
        </GlassBadge>
      </div>

      <GlassButton
        variant={running ? 'danger' : 'primary'}
        size="md"
        fullWidth
        leftIcon={running ? <Pause size={14} /> : <Play size={14} fill="currentColor" />}
        onClick={onToggle}
      >
        {running ? 'Stop stream' : 'Start live detection'}
      </GlassButton>

      <Divider />

      {/* Camera select */}
      <GlassSelect
        label="Camera device"
        value={cameraDeviceId ?? cameraOptions[0]?.value ?? ''}
        onChange={(v) => onCameraChange(v)}
        options={cameraOptions}
      />

      {/* Model + device */}
      <GlassSelect<YoloModel>
        label="Detection model"
        value={s.yoloModel}
        onChange={(v) => s.set('yoloModel', v)}
        options={modelOptions}
      />

      <Divider />

      {/* Inference params */}
      <GlassSlider
        label="Confidence"
        value={s.confidenceThreshold}
        onChange={(v) => s.set('confidenceThreshold', v)}
        min={0.1}
        max={0.95}
        color="violet"
      />
      <GlassSlider
        label="NMS IoU"
        value={s.nmsThreshold}
        onChange={(v) => s.set('nmsThreshold', v)}
        min={0.1}
        max={0.9}
        color="violet"
      />
      <GlassSlider
        label="Max detections"
        value={s.maxDetections}
        onChange={(v) => s.set('maxDetections', v)}
        min={1}
        max={300}
        step={1}
        precision={0}
        color="cyan"
      />

      <Divider />

      {/* Toggles */}
      <GlassToggle
        label="Multi-object tracking"
        description="ByteTrack persistent IDs"
        checked={s.enableTracking}
        onChange={(v) => s.set('enableTracking', v)}
        color="violet"
      />
      <GlassToggle
        label="Bounding boxes"
        checked={s.showBoundingBoxes}
        onChange={(v) => s.set('showBoundingBoxes', v)}
        color="cyan"
      />
    </GlassPanel>
  );
}

function Divider() {
  return (
    <motion.div
      className="h-px w-full"
      style={{
        background:
          'linear-gradient(90deg, transparent, rgba(255,255,255,0.1), transparent)',
      }}
    />
  );
}
