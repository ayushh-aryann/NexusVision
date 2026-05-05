'use client';

import { motion } from 'framer-motion';
import {
  Camera,
  Cpu,
  Hand,
  Sparkles,
  Palette,
  Eye,
  Gauge,
  Download,
  RotateCcw,
} from 'lucide-react';
import {
  GlassPanel,
  GlassSlider,
  GlassBadge,
  GlassToggle,
  GlassSelect,
  GlassButton,
  HoverTiltCard,
  type SelectOption,
} from '@/components/ui';
import { useSettings, type YoloModel, type ComputeDevice, type CameraResolution, type SmoothingMode } from '@/store/settingsStore';

export function Settings() {
  const s = useSettings();

  return (
    <section
      id="section-settings"
      className="relative min-h-screen py-32 px-6 md:px-10"
    >
      <div className="max-w-[1600px] mx-auto">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          className="mb-14 flex items-end justify-between flex-wrap gap-6"
        >
          <div>
            <GlassBadge tone="neutral" size="sm" className="mb-5">
              <span>SECTION / 06</span>
            </GlassBadge>
            <h2 className="font-display font-extrabold text-4xl md:text-5xl lg:text-6xl tracking-[-0.035em] leading-[1]">
              <span className="text-white/95">Calibrate.</span>{' '}
              <span className="text-gradient">Every knob.</span>
            </h2>
            <p className="text-white/50 text-[15px] mt-4 max-w-xl leading-[1.7]">
              Tune the full pipeline in real-time. Settings persist in-session and
              push live to the backend over WebSocket.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <GlassButton
              variant="ghost"
              size="sm"
              leftIcon={<RotateCcw size={13} />}
              onClick={() => s.reset()}
            >
              Reset defaults
            </GlassButton>
            <GlassButton
              variant="secondary"
              size="sm"
              leftIcon={<Download size={13} />}
            >
              Export config
            </GlassButton>
          </div>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          <CameraPanel delay={0.05} />
          <DetectionPanel delay={0.1} />
          <HandPanel delay={0.15} />
          <GesturePanel delay={0.2} />
          <DrawingPanel delay={0.25} />
          <VisualPanel delay={0.3} />
          <PerformancePanel delay={0.35} />
          <ExportPanel delay={0.4} />
        </div>
      </div>
    </section>
  );
}

// ---------- Panel shell ----------

interface PanelShellProps {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  tone: 'violet' | 'cyan' | 'emerald' | 'amber' | 'rose';
  delay: number;
  children: React.ReactNode;
}

function PanelShell({ icon, title, subtitle, tone, delay, children }: PanelShellProps) {
  const toneColors = {
    violet: { accent: '#a78bfa', glow: 'rgba(167,139,250,0.25)' },
    cyan: { accent: '#67e8f9', glow: 'rgba(103,232,249,0.25)' },
    emerald: { accent: '#6ee7b7', glow: 'rgba(110,231,183,0.25)' },
    amber: { accent: '#fbbf24', glow: 'rgba(251,191,36,0.25)' },
    rose: { accent: '#fda4af', glow: 'rgba(253,164,175,0.25)' },
  };
  const c = toneColors[tone];

  return (
    <motion.div
      initial={{ opacity: 0, y: 32, filter: 'blur(8px)' }}
      whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: 0.65, delay, ease: [0.16, 1, 0.3, 1] }}
    >
      <HoverTiltCard maxTilt={3} scale={1.01} liftZ={6} specular>
        <GlassPanel variant="elevated" className="h-full p-6">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-3">
              <div
                className="w-9 h-9 rounded-lg flex items-center justify-center"
                style={{
                  background: `linear-gradient(180deg, ${c.accent}28, ${c.accent}10)`,
                  border: `1px solid ${c.accent}40`,
                  color: c.accent,
                  boxShadow: `0 0 16px ${c.glow}, inset 0 1px 0 rgba(255,255,255,0.1)`,
                }}
              >
                {icon}
              </div>
              <div className="flex flex-col">
                <span className="font-display font-bold text-[15px] text-white tracking-[-0.01em]">
                  {title}
                </span>
                <span className="font-mono text-[9px] tracking-[0.2em] text-white/35 uppercase">
                  {subtitle}
                </span>
              </div>
            </div>
          </div>
          <div className="flex flex-col gap-4">{children}</div>
        </GlassPanel>
      </HoverTiltCard>
    </motion.div>
  );
}

// ---------- Individual panels ----------

function CameraPanel({ delay }: { delay: number }) {
  const s = useSettings();
  const resOptions: SelectOption<CameraResolution>[] = [
    { value: '480p', label: '480p', description: '640×480 · Lowest latency' },
    { value: '720p', label: '720p', description: '1280×720 · Balanced' },
    { value: '1080p', label: '1080p', description: '1920×1080 · Best quality' },
  ];
  return (
    <PanelShell icon={<Camera size={17} />} title="Camera" subtitle="INPUT / DEVICE" tone="cyan" delay={delay}>
      <GlassSelect<CameraResolution>
        label="Resolution"
        value={s.cameraResolution}
        onChange={(v) => s.set('cameraResolution', v)}
        options={resOptions}
      />
      <GlassSlider
        label="Target FPS"
        value={s.cameraFps}
        onChange={(v) => s.set('cameraFps', v)}
        min={15}
        max={60}
        step={1}
        unit=" fps"
        precision={0}
        color="cyan"
      />
      <GlassToggle
        label="Mirror camera"
        description="Flip horizontally for natural mirror view"
        checked={s.cameraMirror}
        onChange={(v) => s.set('cameraMirror', v)}
        color="cyan"
      />
    </PanelShell>
  );
}

function DetectionPanel({ delay }: { delay: number }) {
  const s = useSettings();
  const modelOptions: SelectOption<YoloModel>[] = [
    { value: 'yolov10n', label: 'YOLOv10-N', description: 'Nano · Fastest, lowest accuracy' },
    { value: 'yolov10s', label: 'YOLOv10-S', description: 'Small · Good balance' },
    { value: 'yolov10m', label: 'YOLOv10-M', description: 'Medium · Recommended' },
    { value: 'yolov10l', label: 'YOLOv10-L', description: 'Large · High accuracy' },
    { value: 'yolov10x', label: 'YOLOv10-X', description: 'Extra Large · Best accuracy' },
  ];
  const deviceOptions: SelectOption<ComputeDevice>[] = [
    { value: 'auto', label: 'Auto-detect', description: 'Use GPU if available' },
    { value: 'gpu', label: 'GPU', description: 'CUDA / Metal' },
    { value: 'cpu', label: 'CPU', description: 'Portable, slower' },
  ];
  return (
    <PanelShell icon={<Cpu size={17} />} title="Detection Engine" subtitle="YOLO / CLIP" tone="violet" delay={delay}>
      <GlassSelect<YoloModel>
        label="Model"
        value={s.yoloModel}
        onChange={(v) => s.set('yoloModel', v)}
        options={modelOptions}
      />
      <GlassSelect<ComputeDevice>
        label="Device"
        value={s.computeDevice}
        onChange={(v) => s.set('computeDevice', v)}
        options={deviceOptions}
      />
      <GlassSlider
        label="Confidence threshold"
        value={s.confidenceThreshold}
        onChange={(v) => s.set('confidenceThreshold', v)}
        min={0.1}
        max={0.95}
        color="violet"
      />
      <GlassSlider
        label="NMS threshold"
        value={s.nmsThreshold}
        onChange={(v) => s.set('nmsThreshold', v)}
        min={0.1}
        max={0.9}
        color="violet"
      />
      <GlassToggle
        label="Multi-object tracking"
        description="ByteTrack persistent IDs"
        checked={s.enableTracking}
        onChange={(v) => s.set('enableTracking', v)}
        color="violet"
      />
    </PanelShell>
  );
}

function HandPanel({ delay }: { delay: number }) {
  const s = useSettings();
  const smoothOpts: SelectOption<SmoothingMode>[] = [
    { value: 'none', label: 'None', description: 'Raw landmarks' },
    { value: 'low', label: 'Low', description: 'Minimal smoothing' },
    { value: 'medium', label: 'Medium', description: 'Balanced' },
    { value: 'high', label: 'High', description: 'Ultra stable, +3 frame lag' },
  ];
  return (
    <PanelShell icon={<Hand size={17} />} title="Hand Tracking" subtitle="MEDIAPIPE · KALMAN" tone="emerald" delay={delay}>
      <GlassSlider
        label="Detection confidence"
        value={s.handDetectionConfidence}
        onChange={(v) => s.set('handDetectionConfidence', v)}
        min={0.3}
        max={0.95}
        color="emerald"
      />
      <GlassSlider
        label="Tracking confidence"
        value={s.handTrackingConfidence}
        onChange={(v) => s.set('handTrackingConfidence', v)}
        min={0.3}
        max={0.95}
        color="emerald"
      />
      <GlassSelect<'1' | '2'>
        label="Max hands"
        value={String(s.maxHands) as '1' | '2'}
        onChange={(v) => s.set('maxHands', Number(v) as 1 | 2)}
        options={[
          { value: '1', label: '1 hand', description: 'Faster, single-hand gestures' },
          { value: '2', label: '2 hands', description: 'Bi-manual gestures' },
        ]}
      />
      <GlassSelect<SmoothingMode>
        label="Landmark smoothing"
        value={s.landmarkSmoothing}
        onChange={(v) => s.set('landmarkSmoothing', v)}
        options={smoothOpts}
      />
    </PanelShell>
  );
}

function GesturePanel({ delay }: { delay: number }) {
  const s = useSettings();
  return (
    <PanelShell icon={<Sparkles size={17} />} title="Gesture" subtitle="CLASSIFIER · STATE" tone="amber" delay={delay}>
      <GlassSlider
        label="Cooldown"
        value={s.gestureCooldownMs}
        onChange={(v) => s.set('gestureCooldownMs', v)}
        min={100}
        max={3000}
        step={50}
        unit=" ms"
        precision={0}
        color="amber"
      />
      <GlassSlider
        label="Temporal window"
        value={s.gestureWindowSize}
        onChange={(v) => s.set('gestureWindowSize', v)}
        min={5}
        max={30}
        step={1}
        unit=" frames"
        precision={0}
        color="amber"
      />
      <GlassSlider
        label="Confirm threshold"
        value={s.gestureConfirmThreshold}
        onChange={(v) => s.set('gestureConfirmThreshold', v)}
        min={0.4}
        max={0.95}
        color="amber"
      />
    </PanelShell>
  );
}

function DrawingPanel({ delay }: { delay: number }) {
  const s = useSettings();
  const smoothOpts: SelectOption<SmoothingMode>[] = [
    { value: 'none', label: 'None', description: 'Raw polyline' },
    { value: 'low', label: 'Low', description: 'Linear interp' },
    { value: 'medium', label: 'Medium', description: 'Quadratic' },
    { value: 'high', label: 'High', description: 'Catmull-Rom spline' },
  ];
  return (
    <PanelShell icon={<Palette size={17} />} title="Drawing" subtitle="STROKE / CANVAS" tone="violet" delay={delay}>
      <GlassSlider
        label="Default brush size"
        value={s.defaultBrushSize}
        onChange={(v) => s.set('defaultBrushSize', v)}
        min={1}
        max={32}
        step={0.5}
        unit=" px"
        precision={1}
        color="violet"
      />
      <GlassSelect<SmoothingMode>
        label="Stroke smoothing"
        value={s.strokeSmoothing}
        onChange={(v) => s.set('strokeSmoothing', v)}
        options={smoothOpts}
      />
      <GlassToggle
        label="Velocity-modulated width"
        description="Slower hand = thicker line"
        checked={s.pressureSensitivity}
        onChange={(v) => s.set('pressureSensitivity', v)}
        color="violet"
      />
      <GlassToggle
        label="Canvas dot grid"
        description="Subtle background for drawing"
        checked={s.canvasDotGrid}
        onChange={(v) => s.set('canvasDotGrid', v)}
        color="violet"
      />
    </PanelShell>
  );
}

function VisualPanel({ delay }: { delay: number }) {
  const s = useSettings();
  return (
    <PanelShell icon={<Eye size={17} />} title="Overlay" subtitle="VISIBLE / HIDDEN" tone="cyan" delay={delay}>
      <GlassToggle
        label="Bounding boxes"
        checked={s.showBoundingBoxes}
        onChange={(v) => s.set('showBoundingBoxes', v)}
        color="cyan"
      />
      <GlassToggle
        label="Hand landmarks"
        checked={s.showLandmarks}
        onChange={(v) => s.set('showLandmarks', v)}
        color="cyan"
      />
      <GlassToggle
        label="Hand skeleton lines"
        checked={s.showSkeleton}
        onChange={(v) => s.set('showSkeleton', v)}
        color="cyan"
      />
      <GlassToggle
        label="Gesture state badge"
        checked={s.showGestureState}
        onChange={(v) => s.set('showGestureState', v)}
        color="cyan"
      />
      <GlassToggle
        label="FPS counter"
        checked={s.showFps}
        onChange={(v) => s.set('showFps', v)}
        color="cyan"
      />
    </PanelShell>
  );
}

function PerformancePanel({ delay }: { delay: number }) {
  const s = useSettings();
  return (
    <PanelShell icon={<Gauge size={17} />} title="Performance" subtitle="LATENCY / THROUGHPUT" tone="rose" delay={delay}>
      <GlassSlider
        label="Frame skip ratio"
        value={s.frameSkipRatio}
        onChange={(v) => s.set('frameSkipRatio', v)}
        min={1}
        max={6}
        step={1}
        unit=":1"
        precision={0}
        color="amber"
      />
      <GlassSelect<string>
        label="Inference resolution"
        value={String(s.inferenceResolution)}
        onChange={(v) => s.set('inferenceResolution', Number(v) as 320 | 480 | 640 | 960)}
        options={[
          { value: '320', label: '320 px', description: 'Fastest inference' },
          { value: '480', label: '480 px', description: 'Low-latency' },
          { value: '640', label: '640 px', description: 'Standard YOLO input' },
          { value: '960', label: '960 px', description: 'High accuracy' },
        ]}
      />
      <GlassSlider
        label="JPEG quality"
        value={s.jpegQuality}
        onChange={(v) => s.set('jpegQuality', v)}
        min={40}
        max={100}
        step={1}
        unit="%"
        precision={0}
        color="amber"
      />
      <GlassSlider
        label="WS buffer depth"
        value={s.websocketBufferSize}
        onChange={(v) => s.set('websocketBufferSize', v)}
        min={1}
        max={16}
        step={1}
        unit=" frames"
        precision={0}
        color="amber"
      />
    </PanelShell>
  );
}

function ExportPanel({ delay }: { delay: number }) {
  return (
    <PanelShell icon={<Download size={17} />} title="Session Data" subtitle="EXPORT / RECORD" tone="emerald" delay={delay}>
      <p className="text-[12.5px] text-white/50 leading-[1.65]">
        Record the current session. Export detections, gesture transitions, and
        drawings in structured formats for downstream analysis.
      </p>
      <div className="grid grid-cols-2 gap-2">
        <GlassButton variant="secondary" size="sm" fullWidth>
          Detections · JSON
        </GlassButton>
        <GlassButton variant="secondary" size="sm" fullWidth>
          Gestures · CSV
        </GlassButton>
        <GlassButton variant="secondary" size="sm" fullWidth>
          Drawing · SVG
        </GlassButton>
        <GlassButton variant="secondary" size="sm" fullWidth>
          Annotated · MP4
        </GlassButton>
      </div>
      <GlassButton variant="success" size="md" fullWidth leftIcon={<Download size={14} />}>
        Begin recording
      </GlassButton>
    </PanelShell>
  );
}
