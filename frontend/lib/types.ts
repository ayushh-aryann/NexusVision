/**
 * Shared types for the WebSocket protocol.
 * Mirrors `backend/utils/result_serializer.py`.
 */

export interface DetectedObject {
  id: number;
  class: string;
  confidence: number;
  bbox: [number, number, number, number]; // normalized [x1, y1, x2, y2]
  color: string;
}

export interface DetectionResult {
  objects: DetectedObject[];
  fps: number;
  frameCount: number;
}

export interface HandLandmark {
  x: number;
  y: number;
  z: number;
}

export type GestureName =
  | 'idle'
  | 'pointing'
  | 'drawing'
  | 'pinch_open'
  | 'pinch_close'
  | 'compress'
  | 'expand'
  | 'drag'
  | 'swipe_delete'
  | 'thumbs_up'
  | 'peace';

export interface GestureState {
  state: GestureName | string;
  confidence: number;
  pinchDistance?: number;
  fingertip?: { x: number; y: number };
  /** Backend reports this when the index fingertip has held roughly still
   *  over the last few frames — used by Sketch to gate drawing. */
  stable?: boolean;
  /** (thumb, index, middle, ring, pinky) extension flags */
  fingers?: [boolean, boolean, boolean, boolean, boolean] | boolean[];
}

export interface HandResult {
  landmarks: HandLandmark[];
  handedness: 'Left' | 'Right';
  gesture: GestureState;
  fingertip: { x: number; y: number };
  isDrawing: boolean;
}

export interface PipelinePayload {
  frameId: number;
  timestamp: number;
  processingMs: number;
  detection: DetectionResult;
  hands: HandResult[];
  stage: number;
}

export interface ClientConfig {
  detectObjects: boolean;
  trackHands: boolean;
  confidenceThreshold: number;
  nmsThreshold?: number;
  selectedClasses: string[];
  landmarkSmoothing?: number;
  maxHands?: number;
}
