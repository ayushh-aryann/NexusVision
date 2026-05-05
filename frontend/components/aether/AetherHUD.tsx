'use client';

/**
 * AetherHUD — the right-rail glass HUD for Aether Touch.
 *
 * Shows score, high score, wave, shields, combo, alien count, and a
 * live "lock-on" pill that lights up when the player's reticle is
 * tracking on canvas.  Numbers are animated with framer-motion when
 * they tick up, so kills feel snappy without being noisy.
 */

import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Crosshair, Flame, Heart, Trophy, Zap } from 'lucide-react';
import { GlassPanel, GlassBadge } from '@/components/ui';
import type { PublishedHudState } from './GameCanvas';

interface Props {
  hud: PublishedHudState;
}

export function AetherHUD({ hud }: Props) {
  const prevScore = useRef(hud.score);
  const prevWave = useRef(hud.wave);
  const [scorePulse, setScorePulse] = useState(0);
  const [wavePulse, setWavePulse] = useState(0);

  useEffect(() => {
    if (hud.score > prevScore.current) {
      setScorePulse((p) => p + 1);
      prevScore.current = hud.score;
    }
  }, [hud.score]);

  useEffect(() => {
    if (hud.wave > prevWave.current) {
      setWavePulse((p) => p + 1);
      prevWave.current = hud.wave;
    }
  }, [hud.wave]);

  return (
    <GlassPanel variant="elevated" className="p-5 flex flex-col gap-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Crosshair size={14} className="text-[#ff7a59]" />
          <span className="font-mono text-[10px] tracking-[0.2em] text-white/50 uppercase">
            Combat HUD
          </span>
        </div>
        <GlassBadge
          tone={hud.aimActive ? 'amber' : 'neutral'}
          pulse={hud.aimActive}
          size="xs"
        >
          {hud.aimActive ? 'LOCK-ON' : 'NO LOCK'}
        </GlassBadge>
      </div>

      {/* Score — primary stat */}
      <motion.div
        key={`score-${scorePulse}`}
        initial={{ scale: 1 }}
        animate={{ scale: [1, 1.04, 1] }}
        transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
        className="rounded-xl px-4 py-3"
        style={{
          background:
            'linear-gradient(135deg, rgba(255, 122, 89, 0.08) 0%, rgba(255, 209, 102, 0.04) 100%)',
          border: '1px solid rgba(255, 122, 89, 0.18)',
          boxShadow: '0 0 24px rgba(255, 122, 89, 0.08)',
        }}
      >
        <div className="flex items-center justify-between mb-1.5">
          <span className="font-mono text-[9px] tracking-[0.2em] text-white/50 uppercase">
            Score
          </span>
          {hud.combo > 1 && (
            <motion.div
              key={`combo-${hud.combo}`}
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="flex items-center gap-1 px-1.5 py-0.5 rounded"
              style={{
                background: 'rgba(255, 209, 102, 0.14)',
                border: '1px solid rgba(255, 209, 102, 0.32)',
              }}
            >
              <Flame size={9} className="text-[#fde68a]" />
              <span className="font-mono text-[10px] text-[#fde68a] tracking-[0.05em]">
                ×{hud.combo}
              </span>
            </motion.div>
          )}
        </div>
        <div
          className="font-display font-extrabold tracking-[-0.04em] text-[34px] leading-none"
          style={{
            color: '#ffd166',
            textShadow: '0 0 24px rgba(255, 209, 102, 0.45)',
          }}
        >
          {hud.score.toLocaleString()}
        </div>
        {hud.highScore > 0 && (
          <div className="flex items-center gap-1.5 mt-2 text-white/40 font-mono text-[10px]">
            <Trophy size={10} />
            <span>BEST · {hud.highScore.toLocaleString()}</span>
          </div>
        )}
      </motion.div>

      {/* Secondary stats grid */}
      <div className="grid grid-cols-3 gap-2">
        <StatTile
          label="Wave"
          value={hud.wave}
          color="#fde68a"
          accent={wavePulse}
        />
        <StatTile
          label="Shields"
          value={hud.lives}
          color={hud.lives <= 1 ? '#fda4af' : '#67e8f9'}
          icon={<Heart size={9} />}
        />
        <StatTile
          label="Targets"
          value={hud.alienCount}
          color="#a78bfa"
        />
      </div>

      {/* Shields visualisation — three icons that fade as lives drop */}
      <div>
        <div className="font-mono text-[9px] tracking-[0.2em] text-white/40 uppercase mb-2">
          Shield array
        </div>
        <div className="flex items-center gap-1.5">
          {[0, 1, 2].map((i) => {
            const alive = i < hud.lives;
            return (
              <motion.div
                key={i}
                animate={{
                  scale: alive ? 1 : 0.85,
                  opacity: alive ? 1 : 0.25,
                }}
                transition={{ duration: 0.3 }}
                className="flex-1 h-2 rounded-full"
                style={{
                  background: alive
                    ? 'linear-gradient(90deg, #67e8f9 0%, #6ee7b7 100%)'
                    : 'rgba(255,255,255,0.08)',
                  boxShadow: alive ? '0 0 10px rgba(103, 232, 249, 0.45)' : 'none',
                }}
              />
            );
          })}
        </div>
      </div>

      {/* Game-over banner */}
      <AnimatePresence>
        {hud.gameOver && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="rounded-xl px-3 py-2 mt-1"
            style={{
              background: 'rgba(253, 164, 175, 0.08)',
              border: '1px solid rgba(253, 164, 175, 0.28)',
            }}
          >
            <div className="flex items-center gap-2">
              <Zap size={12} className="text-[#fda4af]" />
              <span className="font-mono text-[11px] text-[#fda4af] tracking-[0.05em]">
                Mission ended — restart below
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </GlassPanel>
  );
}

// ────────────────────────────────────────────────────────────────────

function StatTile({
  label, value, color, icon, accent,
}: {
  label: string;
  value: number;
  color: string;
  icon?: React.ReactNode;
  accent?: number;
}) {
  return (
    <motion.div
      key={accent !== undefined ? `${label}-${accent}` : label}
      animate={accent !== undefined ? { scale: [1, 1.06, 1] } : undefined}
      transition={{ duration: 0.3 }}
      className="rounded-lg px-2.5 py-2 flex flex-col gap-0.5"
      style={{
        background: 'rgba(255,255,255,0.025)',
        border: '1px solid rgba(255,255,255,0.06)',
      }}
    >
      <div className="flex items-center gap-1 font-mono text-[8.5px] tracking-[0.2em] text-white/40 uppercase">
        {icon}
        <span>{label}</span>
      </div>
      <div
        className="font-display font-extrabold text-[20px] leading-none tracking-[-0.03em]"
        style={{ color, textShadow: `0 0 12px ${color}40` }}
      >
        {value}
      </div>
    </motion.div>
  );
}
