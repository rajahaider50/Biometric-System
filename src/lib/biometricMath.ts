export type CalibrationStatus = 'no_hand' | 'too_close' | 'too_far' | 'blurry' | 'locked';

export interface DistanceCalibrationResult {
  offset: number; // -1.00 to +1.00
  displayValue: string; // e.g. "-0.24", "0.00", "+0.18", "--"
  status: CalibrationStatus;
  progressPct: number; // 0 to 100 along vertical/horizontal meter (50 = center 0.00)
}

export interface BiometricMatchResult {
  matched: boolean;
  score: number;
  threshold: number;
}

export function normalizeCnic(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length !== 13) {
    return null;
  }
  return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
}

export function maskCnic(raw: string): string {
  const normalized = normalizeCnic(raw);
  if (!normalized) {
    return '*****-*******-*';
  }
  return `${normalized.slice(0, 5)}-*******-${normalized.slice(14)}`;
}

export function validatePin(pin: string): boolean {
  return /^\d{6}$/.test(pin);
}

export function normalizePhone(raw: string): string | null {
  const cleaned = raw.replace(/[\s\-()]/g, '');
  if (/^03\d{9}$/.test(cleaned)) {
    return `+92${cleaned.slice(1)}`;
  }
  if (/^\+?923\d{9}$/.test(cleaned)) {
    return cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
  }
  if (/^\+?\d{10,15}$/.test(cleaned)) {
    return cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
  }
  return null;
}

export function validateUsername(username: string): boolean {
  return /^[a-zA-Z0-9_.-]{3,32}$/.test(username.trim());
}

export function normalizeVector(vec: number[]): number[] {
  if (vec.length === 0) return [];
  let sumSq = 0;
  for (let i = 0; i < vec.length; i++) {
    sumSq += vec[i] * vec[i];
  }
  const mag = Math.sqrt(sumSq);
  if (mag === 0 || !Number.isFinite(mag)) {
    return vec.map(() => 0);
  }
  return vec.map((v) => Number((v / mag).toFixed(6)));
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  if (denom === 0 || !Number.isFinite(denom)) return 0;
  return Math.max(-1, Math.min(1, dot / denom));
}

export function matchBiometricVectors(
  stored: number[],
  candidate: number[],
  mode: 'face' | 'finger'
): BiometricMatchResult {
  const threshold = mode === 'face' ? 0.86 : 0.84;
  if (stored.length === 0 || candidate.length === 0 || stored.length !== candidate.length) {
    return { matched: false, score: 0, threshold };
  }
  const score = Number(cosineSimilarity(stored, candidate).toFixed(4));
  return {
    matched: score >= threshold,
    score,
    threshold,
  };
}

/**
 * Computes real-time camera-to-hand distance calibration.
 * Moving closer increases span above target -> positive (+).
 * Moving farther decreases span below target -> negative (-).
 * Optimal focus zone locks to exact 0.00 green.
 */
export function evaluateDistanceCalibration(
  currentSpanRatio: number,
  targetSpanRatio: number,
  sharpnessScore: number
): DistanceCalibrationResult {
  if (!Number.isFinite(currentSpanRatio) || currentSpanRatio <= 0.12 || targetSpanRatio <= 0) {
    return {
      offset: 0,
      displayValue: '--',
      status: 'no_hand',
      progressPct: 50,
    };
  }

  const rawOffset = (currentSpanRatio - targetSpanRatio) / targetSpanRatio;
  const clamped = Math.max(-1, Math.min(1, rawOffset));
  const progressPct = Math.round(((clamped + 1) / 2) * 100);

  if (Math.abs(clamped) <= 0.11) {
    if (sharpnessScore < 0.18) {
      return {
        offset: Number(clamped.toFixed(2)),
        displayValue: clamped >= 0 ? `+${clamped.toFixed(2)}` : clamped.toFixed(2),
        status: 'blurry',
        progressPct,
      };
    }
    return {
      offset: 0,
      displayValue: '0.00',
      status: 'locked',
      progressPct: 50,
    };
  }

  if (clamped > 0.11) {
    return {
      offset: Number(clamped.toFixed(2)),
      displayValue: `+${clamped.toFixed(2)}`,
      status: 'too_close',
      progressPct,
    };
  }

  return {
    offset: Number(clamped.toFixed(2)),
    displayValue: clamped.toFixed(2),
    status: 'too_far',
    progressPct,
  };
}
