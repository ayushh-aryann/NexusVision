'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Activity, Clock, Layers, Target, Box } from 'lucide-react';
import type { DetectedObject, PipelinePayload } from '@/lib/types';
import { GlassPanel, GlassBadge } from '@/components/ui';

interface DetectionStatsProps {
  payload: PipelinePayload | null;
  clientFps: number;
  roundTripMs: number | null;
}

/**
 * Live stats panel: backend FPS, client FPS, latency, top-5 class breakdown
 * with animated bars, and total unique IDs seen this session.
 */
export function DetectionStats({
  payload,
  clientFps,
  roundTripMs,
}: DetectionStatsProps) {
  const [uniqueIds] = useState(() => new Set<number>());
  const [sessionTotal, setSessionTotal] = useState(0);

  useEffect(() => {
    if (!payload) return;
    for (const obj of payload.detection.objects) uniqueIds.add(obj.id);
    setSessionTotal(uniqueIds.size);
  }, [payload, uniqueIds]);

  const breakdown = useMemo(() => {
    if (!payload) return [];
    const counts = new Map<string, { count: number; conf: number; color: string }>();
    for (const obj of payload.detection.objects) {
      const existing = counts.get(obj.class);
      if (existing) {
        existing.count += 1;
        existing.conf = Math.max(existing.conf, obj.confidence);
      } else {
        counts.set(obj.class, {
          count: 1,
          conf: obj.confidence,
          color: obj.color,
        });
      }
    }
    return [...counts.entries()]
      .map(([cls, v]) => ({ cls, ...v }))
      .sort((a, b) => b.conf - a.conf)
      .slice(0, 5);
  }, [payload]);

  const backendFps = payload?.detection.fps ?? 0;
  const processingMs = payload?.processingMs ?? 0;
  const objectCount = payload?.detection.objects.length ?? 0;

  return (
    <GlassPanel variant="elevated" className="p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Activity size={14} className="text-[#a78bfa]" />
          <span className="font-mono text-[10px] tracking-[0.2em] text-white/50 uppercase">
            Live telemetry
          </span>
        </div>
        <GlassBadge tone="violet" pulse size="xs">
          STREAM
        </GlassBadge>
      </div>

      {/* Big counter */}
      <div className="relative py-3">
        <AnimatedCount value={objectCount} />
        <div className="font-mono text-[10px] tracking-[0.2em] text-white/40 mt-1">
          OBJECTS IN FRAME
        </div>
      </div>

      {/* 4-up stats grid */}
      <div className="grid grid-cols-2 gap-2.5">
        <StatTile
          icon={<Clock size={13} />}
          label="INFERENCE"
          value={processingMs.toFixed(1)}
          unit="ms"
          tone="#67e8f9"
        />
        <StatTile
          icon={<Layers size={13} />}
          label="BACKEND FPS"
          value={backendFps.toFixed(1)}
          unit=""
          tone="#a78bfa"
        />
        <StatTile
          icon={<Target size={13} />}
          label="CLIENT FPS"
          value={clientFps.toString()}
          unit=""
          tone="#6ee7b7"
        />
        <StatTile
          icon={<Box size={13} />}
          label="SESSION IDs"
          value={sessionTotal.toString()}
          unit=""
          tone="#fbbf24"
        />
      </div>

      {/* Top classes */}
      <div>
        <div className="flex items-center justify-between mb-2.5">
          <span className="font-mono text-[10px] tracking-[0.2em] text-white/50 uppercase">
            Top classes
          </span>
          {roundTripMs !== null && (
            <span className="font-mono text-[9px] text-white/40">
              RTT {roundTripMs.toFixed(0)}MS
            </span>
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <AnimatePresence initial={false}>
            {breakdown.length === 0 ? (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="text-white/30 text-[11px] font-mono py-2"
              >
                — awaiting detections —
              </motion.div>
            ) : (
              breakdown.map(({ cls, count, conf, color }) => (
                <ClassRow key={cls} cls={cls} count={count} conf={conf} color={color} />
              ))
            )}
          </AnimatePresence>
        </div>
      </div>
    </GlassPanel>
  );
}

function StatTile({
  icon,
  label,
  value,
  unit,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  unit: string;
  tone: string;
}) {
  return (
    <div
      className="flex flex-col gap-1 p-3 rounded-xl"
      style={{
        background: 'rgba(255,255,255,0.025)',
        border: '1px solid rgba(255,255,255,0.06)',
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.04)',
      }}
    >
      <div className="flex items-center gap-1.5" style={{ color: tone }}>
        {icon}
        <span
          className="font-mono text-[9px] tracking-[0.15em] uppercase"
          style={{ color: 'rgba(255,255,255,0.5)' }}
        >
          {label}
        </span>
      </div>
      <div className="flex items-baseline gap-1 font-mono tabular-nums">
        <span className="text-[18px] font-semibold text-white">{value}</span>
        {unit && <span className="text-[10px] text-white/40">{unit}</span>}
      </div>
    </div>
  );
}

function ClassRow({
  cls,
  count,
  conf,
  color,
}: {
  cls: string;
  count: number;
  conf: number;
  color: string;
}) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 8 }}
      transition={{ duration: 0.25 }}
      className="flex items-center gap-2.5"
    >
      <span
        className="font-mono text-[10px] uppercase tracking-[0.12em] w-24 truncate"
        style={{ color }}
      >
        {cls}
      </span>
      <div className="flex-1 h-1.5 rounded-full overflow-hidden"
        style={{ background: 'rgba(255,255,255,0.05)' }}
      >
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${conf * 100}%` }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className="h-full"
          style={{
            background: `linear-gradient(90deg, ${color}cc, ${color})`,
            boxShadow: `0 0 10px ${color}60`,
          }}
        />
      </div>
      <span className="font-mono text-[10px] text-white/60 tabular-nums w-10 text-right">
        {(conf * 100).toFixed(0)}%
      </span>
      {count > 1 && (
        <span
          className="font-mono text-[9px] px-1 rounded"
          style={{ background: `${color}30`, color }}
        >
          ×{count}
        </span>
      )}
    </motion.div>
  );
}

function AnimatedCount({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const currentRef = useRef(0);

  useEffect(() => {
    let raf = 0;
    const animate = () => {
      const current = currentRef.current;
      const diff = value - current;
      if (Math.abs(diff) < 0.01) {
        currentRef.current = value;
        if (ref.current) ref.current.textContent = value.toString();
        return;
      }
      currentRef.current = current + diff * 0.2;
      if (ref.current) ref.current.textContent = Math.round(currentRef.current).toString();
      raf = requestAnimationFrame(animate);
    };
    raf = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return (
    <span
      ref={ref}
      className="font-display font-extrabold text-[56px] tracking-[-0.04em] leading-none text-gradient tabular-nums"
    >
      0
    </span>
  );
}
