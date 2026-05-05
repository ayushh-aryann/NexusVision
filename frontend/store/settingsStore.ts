'use client';

import { create } from 'zustand';

export type CameraResolution = '480p' | '720p' | '1080p';
export type ComputeDevice = 'auto' | 'cpu' | 'gpu';
export type YoloModel = 'yolov10n' | 'yolov10s' | 'yolov10m' | 'yolov10l' | 'yolov10x';
export type SmoothingMode = 'none' | 'low' | 'medium' | 'high';

export interface SettingsState {
  // Camera
  cameraResolution: CameraResolution;
  cameraFps: number;
  cameraMirror: boolean;
  cameraDeviceId: string | null;

  // Detection engine
  yoloModel: YoloModel;
  computeDevice: ComputeDevice;
  batchSize: number;
  confidenceThreshold: number;
  nmsThreshold: number;
  maxDetections: number;
  enableTracking: boolean;

  // Hand tracking
  handTrackingConfidence: number;
  handDetectionConfidence: number;
  maxHands: 1 | 2;
  landmarkSmoothing: SmoothingMode;

  // Gesture
  gestureCooldownMs: number;
  gestureWindowSize: number;
  gestureConfirmThreshold: number;

  // Drawing
  defaultBrushSize: number;
  strokeSmoothing: SmoothingMode;
  pressureSensitivity: boolean;
  canvasDotGrid: boolean;

  // Visual
  showLandmarks: boolean;
  showBoundingBoxes: boolean;
  showGestureState: boolean;
  showFps: boolean;
  showSkeleton: boolean;

  // Performance
  frameSkipRatio: number;
  inferenceResolution: 320 | 480 | 640 | 960;
  jpegQuality: number;
  websocketBufferSize: number;

  set: <K extends keyof SettingsState>(key: K, value: SettingsState[K]) => void;
  reset: () => void;
}

const DEFAULT: Omit<SettingsState, 'set' | 'reset'> = {
  cameraResolution: '720p',
  cameraFps: 30,
  cameraMirror: true,
  cameraDeviceId: null,

  yoloModel: 'yolov10l',
  computeDevice: 'auto',
  batchSize: 1,
  confidenceThreshold: 0.5,
  nmsThreshold: 0.45,
  maxDetections: 100,
  enableTracking: true,

  handTrackingConfidence: 0.5,
  handDetectionConfidence: 0.6,
  maxHands: 2,
  landmarkSmoothing: 'medium',

  gestureCooldownMs: 500,
  gestureWindowSize: 15,
  gestureConfirmThreshold: 0.65,

  defaultBrushSize: 4,
  strokeSmoothing: 'high',
  pressureSensitivity: true,
  canvasDotGrid: true,

  showLandmarks: true,
  showBoundingBoxes: true,
  showGestureState: true,
  showFps: true,
  showSkeleton: true,

  frameSkipRatio: 1,
  inferenceResolution: 640,
  jpegQuality: 85,
  websocketBufferSize: 4,
};

export const useSettings = create<SettingsState>((set) => ({
  ...DEFAULT,
  set: (key, value) => set({ [key]: value } as Partial<SettingsState>),
  reset: () => set(DEFAULT),
}));
