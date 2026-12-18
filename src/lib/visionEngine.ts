import {
  evaluateDistanceCalibration,
  normalizeVector,
  type DistanceCalibrationResult,
} from './biometricMath.ts';

export type LivenessStepKey = 'center' | 'left' | 'right' | 'up' | 'down' | 'blink';

export interface FaceAnalysisFrame {
  faceDetected: boolean;
  yaw: number; // -1 (left) to +1 (right)
  pitch: number; // -1 (up) to +1 (down)
  blinkRatio: number; // higher means eyes closed
  sharpness: number;
  embedding: number[];
}

export interface HandAnalysisFrame {
  calibration: DistanceCalibrationResult;
  fingerCountEstimate: number;
  sharpness: number;
  embedding: number[];
}

/**
 * Computes a deterministic 64-dim biometric texture & gradient descriptor
 * from the center ROI of a live video frame, paired with sharpness & motion metrics.
 */
export function extractRegionDescriptor(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  roi: { x: number; y: number; w: number; h: number }
): {
  embedding: number[];
  sharpness: number;
  centroidX: number;
  centroidY: number;
  foregroundRatio: number;
} {
  const rx = Math.max(0, Math.floor(roi.x * width));
  const ry = Math.max(0, Math.floor(roi.y * height));
  const rw = Math.max(16, Math.min(width - rx, Math.floor(roi.w * width)));
  const rh = Math.max(16, Math.min(height - ry, Math.floor(roi.h * height)));

  const img = ctx.getImageData(rx, ry, rw, rh);
  const data = img.data;

  // Compute 8x8 luminance grid (64 dimensions) + edge/Laplacian sharpness + skin/foreground centroid
  const grid = new Array<number>(64).fill(0);
  const counts = new Array<number>(64).fill(0);

  let lapSum = 0;
  let lapCount = 0;
  let skinCount = 0;
  let sumX = 0;
  let sumY = 0;

  const step = 2;
  for (let y = step; y < rh - step; y += step) {
    const gy = Math.min(7, Math.floor((y / rh) * 8));
    for (let x = step; x < rw - step; x += step) {
      const gx = Math.min(7, Math.floor((x / rw) * 8));
      const idx = (y * rw + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;

      const cell = gy * 8 + gx;
      grid[cell] += luma;
      counts[cell] += 1;

      // Neighbor gradient for focus sharpness
      const idxRight = (y * rw + (x + step)) * 4;
      const idxDown = ((y + step) * rw + x) * 4;
      const lumaR = 0.299 * data[idxRight] + 0.587 * data[idxRight + 1] + 0.114 * data[idxRight + 2];
      const lumaD = 0.299 * data[idxDown] + 0.587 * data[idxDown + 1] + 0.114 * data[idxDown + 2];
      lapSum += Math.abs(luma - lumaR) + Math.abs(luma - lumaD);
      lapCount += 1;

      // Broad skin/foreground heuristic across diverse skin tones
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      if (r > 60 && g > 40 && b > 20 && r > b && maxC - minC > 12) {
        skinCount += 1;
        sumX += x / rw;
        sumY += y / rh;
      }
    }
  }

  // Normalize mean-centered 64-dim vector so lighting shifts don't break identity matching
  const means = grid.map((val, i) => (counts[i] > 0 ? val / counts[i] : 0));
  const avg = means.reduce((acc, v) => acc + v, 0) / 64;
  const centered = means.map((v) => v - avg);

  const totalSamples = Math.max(1, lapCount);
  const sharpness = Math.min(1, lapSum / totalSamples / 28);
  const foregroundRatio = skinCount / totalSamples;
  const centroidX = skinCount > 0 ? sumX / skinCount : 0.5;
  const centroidY = skinCount > 0 ? sumY / skinCount : 0.5;

  return {
    embedding: normalizeVector(centered),
    sharpness,
    centroidX,
    centroidY,
    foregroundRatio,
  };
}

/**
 * Analyzes a live webcam frame for Face Liveness (pose shifts + blink/motion)
 */
export function analyzeFaceFrame(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  prevFrameLuma: number | null
): { analysis: FaceAnalysisFrame; nextFrameLuma: number } {
  const w = 160;
  const h = 120;
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return {
      analysis: { faceDetected: false, yaw: 0, pitch: 0, blinkRatio: 0, sharpness: 0, embedding: [] },
      nextFrameLuma: 0,
    };
  }

  ctx.drawImage(video, 0, 0, w, h);
  const faceRoi = extractRegionDescriptor(ctx, w, h, { x: 0.25, y: 0.14, w: 0.5, h: 0.72 });
  const eyeBand = extractRegionDescriptor(ctx, w, h, { x: 0.34, y: 0.32, w: 0.32, h: 0.14 });

  const eyeMeanLuma = eyeBand.sharpness;
  const blinkDelta = prevFrameLuma !== null ? Math.abs(prevFrameLuma - eyeMeanLuma) : 0;

  // Map centroid deviations inside the oval to head yaw/pitch
  const yaw = Math.max(-1, Math.min(1, (faceRoi.centroidX - 0.5) * 6.2));
  const pitch = Math.max(-1, Math.min(1, (faceRoi.centroidY - 0.5) * 6.2));
  const faceDetected = faceRoi.foregroundRatio > 0.16 && faceRoi.sharpness > 0.1;

  return {
    analysis: {
      faceDetected,
      yaw,
      pitch,
      blinkRatio: blinkDelta,
      sharpness: faceRoi.sharpness,
      embedding: faceRoi.embedding,
    },
    nextFrameLuma: eyeMeanLuma,
  };
}

/**
 * Analyzes a live webcam frame for Finger / Hand calibration (- / 0.00 / +)
 */
export function analyzeHandFrame(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  mode: 'four_fingers' | 'thumb' | 'full_hand'
): HandAnalysisFrame {
  const w = 180;
  const h = 135;
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return {
      calibration: evaluateDistanceCalibration(0, 0.4, 0),
      fingerCountEstimate: 0,
      sharpness: 0,
      embedding: [],
    };
  }

  ctx.drawImage(video, 0, 0, w, h);
  const roi =
    mode === 'thumb'
      ? { x: 0.34, y: 0.24, w: 0.32, h: 0.52 }
      : { x: 0.2, y: 0.14, w: 0.6, h: 0.72 };

  const desc = extractRegionDescriptor(ctx, w, h, roi);
  const targetRatio = mode === 'thumb' ? 0.38 : mode === 'four_fingers' ? 0.42 : 0.46;

  const calibration = evaluateDistanceCalibration(desc.foregroundRatio, targetRatio, desc.sharpness);
  const fingerCountEstimate =
    mode === 'thumb'
      ? desc.foregroundRatio > 0.15
        ? 1
        : 0
      : mode === 'four_fingers'
        ? desc.foregroundRatio > 0.22
          ? 4
          : 0
        : desc.foregroundRatio > 0.24
          ? 5
          : 0;

  return {
    calibration,
    fingerCountEstimate,
    sharpness: desc.sharpness,
    embedding: desc.embedding,
  };
}

export function speakGuidance(text: string, lang: 'en' | 'ur', enabled: boolean): void {
  if (!enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang === 'ur' ? 'ur-PK' : 'en-US';
    utter.rate = 1.0;
    utter.pitch = 1.0;
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore speech synthesis errors on restricted platforms
  }
}
