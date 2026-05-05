'use client';

import { create } from 'zustand';

export type SectionId =
  | 'hero'
  | 'about'
  | 'detection'
  | 'sketch'
  | 'gesture'
  | 'aether'
  | 'settings';

export interface Palette {
  primary: [number, number, number];
  secondary: [number, number, number];
  nebulaA: [number, number, number];
  nebulaB: [number, number, number];
  glow: string;
}

export const SECTION_PALETTES: Record<SectionId, Palette> = {
  hero: {
    primary: [0.486, 0.227, 0.929],
    secondary: [0.024, 0.714, 0.831],
    nebulaA: [0.102, 0.02, 0.2],
    nebulaB: [0.02, 0.047, 0.18],
    glow: 'rgba(124, 58, 237, 0.3)',
  },
  about: {
    primary: [0.02, 0.4, 0.25],
    secondary: [0.02, 0.7, 0.5],
    nebulaA: [0.02, 0.08, 0.09],
    nebulaB: [0.01, 0.05, 0.08],
    glow: 'rgba(5, 150, 105, 0.25)',
  },
  detection: {
    primary: [0.1, 0.3, 0.8],
    secondary: [0.024, 0.714, 0.831],
    nebulaA: [0.04, 0.06, 0.12],
    nebulaB: [0.08, 0.1, 0.18],
    glow: 'rgba(59, 130, 246, 0.3)',
  },
  sketch: {
    primary: [0.6, 0.3, 0.9],
    secondary: [0.486, 0.227, 0.929],
    nebulaA: [0.1, 0.04, 0.18],
    nebulaB: [0.12, 0.08, 0.22],
    glow: 'rgba(167, 139, 250, 0.3)',
  },
  gesture: {
    primary: [0.02, 0.7, 0.6],
    secondary: [0.024, 0.714, 0.831],
    nebulaA: [0.01, 0.08, 0.1],
    nebulaB: [0.01, 0.04, 0.08],
    glow: 'rgba(16, 185, 129, 0.3)',
  },
  // Aether Touch — alien-interceptor warm palette: amber + crimson over deep space.
  aether: {
    primary: [1.0, 0.45, 0.18],
    secondary: [0.95, 0.78, 0.32],
    nebulaA: [0.10, 0.04, 0.06],
    nebulaB: [0.16, 0.06, 0.04],
    glow: 'rgba(255, 122, 89, 0.35)',
  },
  settings: {
    primary: [0.5, 0.5, 0.55],
    secondary: [0.7, 0.7, 0.75],
    nebulaA: [0.06, 0.06, 0.08],
    nebulaB: [0.08, 0.08, 0.1],
    glow: 'rgba(180, 180, 200, 0.2)',
  },
};

interface AppState {
  activeSection: SectionId;
  palette: Palette;
  wsConnected: boolean;
  cameraActive: boolean;
  modelLoaded: boolean;
  mouseX: number;
  mouseY: number;

  setActiveSection: (s: SectionId) => void;
  setWsConnected: (v: boolean) => void;
  setCameraActive: (v: boolean) => void;
  setModelLoaded: (v: boolean) => void;
  setMouse: (x: number, y: number) => void;
}

export const useAppStore = create<AppState>((set) => ({
  activeSection: 'hero',
  palette: SECTION_PALETTES.hero,
  wsConnected: false,
  cameraActive: false,
  modelLoaded: false,
  mouseX: 0.5,
  mouseY: 0.5,

  setActiveSection: (s) => set({ activeSection: s, palette: SECTION_PALETTES[s] }),
  setWsConnected: (v) => set({ wsConnected: v }),
  setCameraActive: (v) => set({ cameraActive: v }),
  setModelLoaded: (v) => set({ modelLoaded: v }),
  setMouse: (x, y) => set({ mouseX: x, mouseY: y }),
}));
