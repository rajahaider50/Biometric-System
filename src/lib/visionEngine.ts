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
  slotAligned: boolean[]; // Per-finger capsule live illumination status
  sharpness: number;
  meanLuma: number;
  embedding: number[];
}

export interface NormalizedBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * YCbCr skin & illuminated foreground pixel classifier.
 * Works reliably both in normal light AND under intense rear LED flashlight glare,
 * preventing closer flash-lit fingers from collapsing to background.
 */
function isSkinOrFlashForeground(r: number, g: number, b: number, borderLuma: number): boolean {
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;

  // Classic YCbCr chrominance skin region (tolerant across fair, olive, South Asian & dark skin tones)
  const ycbcrSkin = luma > 42 && cr >= 131 && cr <= 182 && cb >= 74 && cb <= 132;
  // Bright flash specular foreground near lens when flash bounces off skin
  const flashIlluminated = luma > Math.max(155, borderLuma + 28) && r >= b - 8;

  return ycbcrSkin || flashIlluminated;
}

function estimateBorderLuma(data: Uint8ClampedArray, width: number, height: number): number {
  let sum = 0;
  let cnt = 0;
  for (let x = 0; x < width; x += 6) {
    const topIdx = (2 * width + x) * 4;
    const botIdx = ((height - 3) * width + x) * 4;
    sum += 0.299 * data[topIdx] + 0.587 * data[topIdx + 1] + 0.114 * data[topIdx + 2];
    sum += 0.299 * data[botIdx] + 0.587 * data[botIdx + 1] + 0.114 * data[botIdx + 2];
    cnt += 2;
  }
  return cnt > 0 ? sum / cnt : 90;
}

/**
 * Computes a deterministic 64-dim biometric texture & gradient descriptor
 * from the center ROI of a live video frame, paired with sharpness & YCbCr skin ratio.
 */
export function extractRegionDescriptor(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  roi: NormalizedBox
): {
  embedding: number[];
  sharpness: number;
  centroidX: number;
  centroidY: number;
  foregroundRatio: number;
  meanLuma: number;
} {
  const fullImg = ctx.getImageData(0, 0, width, height);
  const borderLuma = estimateBorderLuma(fullImg.data, width, height);

  const rx = Math.max(0, Math.floor(roi.x * width));
  const ry = Math.max(0, Math.floor(roi.y * height));
  const rw = Math.max(16, Math.min(width - rx, Math.floor(roi.w * width)));
  const rh = Math.max(16, Math.min(height - ry, Math.floor(roi.h * height)));

  const img = ctx.getImageData(rx, ry, rw, rh);
  const data = img.data;

  const grid = new Array<number>(64).fill(0);
  const counts = new Array<number>(64).fill(0);

  let lapSum = 0;
  let lapCount = 0;
  let fgCount = 0;
  let lumaTotal = 0;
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
      lumaTotal += luma;

      const cell = gy * 8 + gx;
      grid[cell] += luma;
      counts[cell] += 1;

      const idxRight = (y * rw + (x + step)) * 4;
      const idxDown = ((y + step) * rw + x) * 4;
      const lumaR = 0.299 * data[idxRight] + 0.587 * data[idxRight + 1] + 0.114 * data[idxRight + 2];
      const lumaD = 0.299 * data[idxDown] + 0.587 * data[idxDown + 1] + 0.114 * data[idxDown + 2];
      lapSum += Math.abs(luma - lumaR) + Math.abs(luma - lumaD);
      lapCount += 1;

      if (isSkinOrFlashForeground(r, g, b, borderLuma)) {
        fgCount += 1;
        sumX += x / rw;
        sumY += y / rh;
      }
    }
  }

  const means = grid.map((val, i) => (counts[i] > 0 ? val / counts[i] : 0));
  const avg = means.reduce((acc, v) => acc + v, 0) / 64;
  const centered = means.map((v) => v - avg);

  const totalSamples = Math.max(1, lapCount);
  const sharpness = Math.min(1, lapSum / totalSamples / 22);
  const foregroundRatio = fgCount / totalSamples;
  const centroidX = fgCount > 0 ? sumX / fgCount : 0.5;
  const centroidY = fgCount > 0 ? sumY / fgCount : 0.5;

  return {
    embedding: normalizeVector(centered),
    sharpness,
    centroidX,
    centroidY,
    foregroundRatio,
    meanLuma: lumaTotal / totalSamples,
  };
}

/**
 * Evaluates foreground coverage inside each visual finger slot capsule.
 */
function measureSlotFillRatios(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  slots: NormalizedBox[]
): number[] {
  const fullImg = ctx.getImageData(0, 0, width, height);
  const data = fullImg.data;
  const borderLuma = estimateBorderLuma(data, width, height);

  return slots.map((slot) => {
    const sx = Math.max(0, Math.floor(slot.x * width));
    const sy = Math.max(0, Math.floor(slot.y * height));
    const sw = Math.max(4, Math.min(width - sx, Math.floor(slot.w * width)));
    const sh = Math.max(4, Math.min(height - sy, Math.floor(slot.h * height)));

    let hits = 0;
    let total = 0;
    for (let y = sy; y < sy + sh; y += 2) {
      for (let x = sx; x < sx + sw; x += 2) {
        const idx = (y * width + x) * 4;
        if (isSkinOrFlashForeground(data[idx], data[idx + 1], data[idx + 2], borderLuma)) {
          hits += 1;
        }
        total += 1;
      }
    }
    return total > 0 ? hits / total : 0;
  });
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

  const yaw = Math.max(-1, Math.min(1, (faceRoi.centroidX - 0.5) * 6.2));
  const pitch = Math.max(-1, Math.min(1, (faceRoi.centroidY - 0.5) * 6.2));
  const faceDetected = faceRoi.foregroundRatio > 0.16 && faceRoi.sharpness > 0.08;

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
 * aligned directly with the Easypaisa-style anatomical capsule structure.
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
      calibration: evaluateDistanceCalibration(0, 0.56, 0),
      fingerCountEstimate: 0,
      slotAligned: [],
      sharpness: 0,
      meanLuma: 0,
      embedding: [],
    };
  }

  ctx.drawImage(video, 0, 0, w, h);

  // Normalized guide slots matching SVG coordinates (400x300 viewBox)
  const slotBoxes: NormalizedBox[] =
    mode === 'thumb'
      ? [{ x: 0.37, y: 0.2, w: 0.26, h: 0.56 }]
      : mode === 'full_hand'
        ? [
            { x: 0.2, y: 0.3, w: 0.09, h: 0.32 },
            { x: 0.32, y: 0.15, w: 0.09, h: 0.44 },
            { x: 0.44, y: 0.1, w: 0.095, h: 0.48 },
            { x: 0.56, y: 0.15, w: 0.09, h: 0.44 },
            { x: 0.68, y: 0.24, w: 0.09, h: 0.36 },
          ]
        : [
            { x: 0.26, y: 0.22, w: 0.1, h: 0.46 },
            { x: 0.385, y: 0.14, w: 0.1, h: 0.54 },
            { x: 0.51, y: 0.17, w: 0.1, h: 0.51 },
            { x: 0.635, y: 0.26, w: 0.095, h: 0.42 },
          ];

  const roi =
    mode === 'thumb'
      ? { x: 0.3, y: 0.16, w: 0.4, h: 0.68 }
      : { x: 0.16, y: 0.1, w: 0.68, h: 0.78 };

  const desc = extractRegionDescriptor(ctx, w, h, roi);
  // Also measure full-frame foreground coverage to detect "Too Close" when hand overflows ROI!
  const outerDesc = extractRegionDescriptor(ctx, w, h, { x: 0.04, y: 0.04, w: 0.92, h: 0.92 });
  const slotRatios = measureSlotFillRatios(ctx, w, h, slotBoxes);
  const slotAligned = slotRatios.map((r) => r >= 0.34);
  const alignedCount = slotAligned.filter(Boolean).length;
  const avgSlotFill = slotRatios.reduce((a, b) => a + b, 0) / Math.max(1, slotRatios.length);

  // Monotonically increases as hand gets closer: small when far (~0.2), ~0.56 in Easypaisa frame, ~0.88+ when pressed close!
  const combinedSpan =
    alignedCount === 0 && outerDesc.foregroundRatio < 0.14
      ? 0
      : desc.foregroundRatio * 0.45 + avgSlotFill * 0.35 + outerDesc.foregroundRatio * 0.25;

  const targetRatio = mode === 'thumb' ? 0.52 : mode === 'four_fingers' ? 0.55 : 0.58;
  const calibration = evaluateDistanceCalibration(combinedSpan, targetRatio, desc.sharpness);

  return {
    calibration,
    fingerCountEstimate: alignedCount,
    slotAligned,
    sharpness: desc.sharpness,
    meanLuma: desc.meanLuma,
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
