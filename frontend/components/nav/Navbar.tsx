'use client';

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Settings, Wifi, WifiOff, Camera, CameraOff, Cpu } from 'lucide-react';
import { useAppStore, type SectionId } from '@/store/appStore';

const NAV_ITEMS: { id: SectionId; label: string }[] = [
  { id: 'hero', label: 'Home' },
  { id: 'about', label: 'About' },
  { id: 'detection', label: 'Detection' },
  { id: 'sketch', label: 'Sketch' },
  { id: 'gesture', label: 'Gesture' },
  { id: 'aether', label: 'Aether' },
  { id: 'settings', label: 'Settings' },
];

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [scrollPct, setScrollPct] = useState(0);

  // Field-level selectors so unrelated store updates (palette/mouse/etc.)
  // don't re-render the navbar on every change.
  const activeSection = useAppStore((s) => s.activeSection);
  const setActiveSection = useAppStore((s) => s.setActiveSection);
  const wsConnected = useAppStore((s) => s.wsConnected);
  const cameraActive = useAppStore((s) => s.cameraActive);
  const modelLoaded = useAppStore((s) => s.modelLoaded);

  // ── Scroll progress + scrolled flag — rAF-throttled, no layout reads ──
  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const s = window.scrollY;
        setScrolled(s > 10);
        const h = document.documentElement.scrollHeight - window.innerHeight;
        setScrollPct(h > 0 ? s / h : 0);
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  // ── Active-section detection moves OFF the scroll path entirely.
  // IntersectionObserver fires only when section visibility crosses the
  // configured thresholds — no getBoundingClientRect, no layout thrash.
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const observed: Element[] = [];
    const obs = new IntersectionObserver(
      (entries) => {
        const best = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (best) {
          const id = best.target.id.replace('section-', '') as SectionId;
          setActiveSection(id);
        }
      },
      { threshold: [0.35, 0.6], rootMargin: '-20% 0px -20% 0px' },
    );
    NAV_ITEMS.forEach((item) => {
      const el = document.getElementById(`section-${item.id}`);
      if (el) {
        obs.observe(el);
        observed.push(el);
      }
    });
    return () => obs.disconnect();
  }, [setActiveSection]);

  const scrollTo = (id: SectionId) => {
    const el = document.getElementById(`section-${id}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
      {/* Scroll progress bar */}
      <div
        className="fixed top-0 left-0 right-0 h-[2px] z-[100] pointer-events-none"
        style={{
          background: `linear-gradient(90deg, var(--nexus-violet) 0%, var(--nexus-cyan-bright) 100%)`,
          transform: `scaleX(${scrollPct})`,
          transformOrigin: '0 0',
          transition: 'transform 0.1s linear',
          boxShadow: '0 0 12px rgba(167, 139, 250, 0.6)',
        }}
      />

      <motion.nav
        initial={{ y: -40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1], delay: 0.2 }}
        className="fixed top-0 left-0 right-0 z-50"
        style={{
          background: scrolled ? 'rgba(3, 3, 8, 0.82)' : 'rgba(3, 3, 8, 0.55)',
          backdropFilter: 'blur(24px) saturate(180%)',
          WebkitBackdropFilter: 'blur(24px) saturate(180%)',
          borderBottom: `1px solid ${scrolled ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.04)'}`,
          transition: 'background 0.3s, border-color 0.3s',
        }}
      >
        <div className="max-w-[1600px] mx-auto px-6 md:px-10 h-16 flex items-center justify-between">
          {/* Logo */}
          <button
            onClick={() => scrollTo('hero')}
            className="flex items-center gap-2.5 group"
          >
            <LogoMark />
            <div className="flex flex-col leading-none">
              <span
                className="font-display font-extrabold text-[17px] tracking-[-0.03em] text-white"
                style={{ letterSpacing: '-0.02em' }}
              >
                NEXUS
              </span>
              <span className="font-mono text-[9px] text-white/40 tracking-[0.25em] mt-0.5">
                VISION
              </span>
            </div>
          </button>

          {/* Nav links */}
          <ul className="hidden md:flex items-center gap-1">
            {NAV_ITEMS.map((item) => (
              <li key={item.id}>
                <button
                  onClick={() => scrollTo(item.id)}
                  className="relative px-4 py-2 text-[13px] font-medium text-white/60 hover:text-white transition-colors group"
                >
                  {item.label}
                  {activeSection === item.id && (
                    <motion.div
                      layoutId="nav-active"
                      className="absolute inset-0 rounded-full -z-10"
                      style={{
                        background: 'rgba(124, 58, 237, 0.12)',
                        border: '1px solid rgba(167, 139, 250, 0.25)',
                        boxShadow: '0 0 20px rgba(124, 58, 237, 0.25), inset 0 1px 0 rgba(255,255,255,0.08)',
                      }}
                      transition={{ type: 'spring', stiffness: 400, damping: 35 }}
                    />
                  )}
                </button>
              </li>
            ))}
          </ul>

          {/* Right: status + settings */}
          <div className="flex items-center gap-2">
            <StatusPill
              icon={modelLoaded ? <Cpu size={11} /> : <Cpu size={11} />}
              label={modelLoaded ? 'MODEL' : 'IDLE'}
              active={modelLoaded}
              color="violet"
            />
            <StatusPill
              icon={cameraActive ? <Camera size={11} /> : <CameraOff size={11} />}
              label={cameraActive ? 'CAM' : 'OFF'}
              active={cameraActive}
              color="cyan"
            />
            <StatusPill
              icon={wsConnected ? <Wifi size={11} /> : <WifiOff size={11} />}
              label={wsConnected ? 'LIVE' : 'SYNC'}
              active={wsConnected}
              color="emerald"
            />
            <button
              onClick={() => scrollTo('settings')}
              className="ml-2 w-9 h-9 rounded-full flex items-center justify-center text-white/60 hover:text-white hover:bg-white/5 transition-colors"
              aria-label="Settings"
            >
              <Settings size={15} />
            </button>
          </div>
        </div>
      </motion.nav>
    </>
  );
}

function LogoMark() {
  return (
    <div className="relative w-9 h-9 flex items-center justify-center">
      {/* Spinning outer ring */}
      <motion.div
        className="absolute inset-0 rounded-full"
        animate={{ rotate: 360 }}
        transition={{ duration: 12, repeat: Infinity, ease: 'linear' }}
        style={{
          background:
            'conic-gradient(from 0deg, transparent 0%, var(--nexus-violet-bright) 30%, transparent 60%, var(--nexus-cyan-bright) 85%, transparent 100%)',
          maskImage: 'radial-gradient(circle, transparent 56%, #000 58%, #000 100%)',
          WebkitMaskImage: 'radial-gradient(circle, transparent 56%, #000 58%, #000 100%)',
        }}
      />
      {/* Inner pulse */}
      <motion.div
        className="w-2 h-2 rounded-full"
        animate={{
          scale: [1, 1.4, 1],
          opacity: [0.7, 1, 0.7],
        }}
        transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
        style={{
          background: 'var(--nexus-violet-bright)',
          boxShadow: '0 0 12px rgba(167, 139, 250, 0.8)',
        }}
      />
    </div>
  );
}

interface StatusPillProps {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  color: 'violet' | 'cyan' | 'emerald';
}

function StatusPill({ icon, label, active, color }: StatusPillProps) {
  const colorMap = {
    violet: { on: '#a78bfa', glow: 'rgba(167, 139, 250, 0.3)' },
    cyan: { on: '#67e8f9', glow: 'rgba(103, 232, 249, 0.3)' },
    emerald: { on: '#6ee7b7', glow: 'rgba(110, 231, 183, 0.3)' },
  };
  const c = colorMap[color];

  return (
    <div
      className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full font-mono text-[9px] tracking-[0.15em]"
      style={{
        background: active ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.02)',
        border: `1px solid ${active ? c.on + '40' : 'rgba(255,255,255,0.06)'}`,
        color: active ? c.on : 'rgba(255,255,255,0.35)',
        boxShadow: active ? `0 0 16px ${c.glow}` : 'none',
        transition: 'all 0.3s',
      }}
    >
      <AnimatePresence mode="wait">
        <motion.span
          key={active ? 'on' : 'off'}
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          exit={{ scale: 0 }}
          className="flex items-center"
        >
          {icon}
        </motion.span>
      </AnimatePresence>
      <span>{label}</span>
      {active && (
        <motion.span
          className="w-1 h-1 rounded-full"
          animate={{ opacity: [0.4, 1, 0.4] }}
          transition={{ duration: 1.5, repeat: Infinity }}
          style={{ background: c.on, boxShadow: `0 0 6px ${c.on}` }}
        />
      )}
    </div>
  );
}
