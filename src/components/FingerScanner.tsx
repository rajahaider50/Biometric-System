import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Fingerprint, RotateCcw, Smartphone } from 'lucide-react';
import { analyzeHandFrame } from '../lib/visionEngine.ts';
import { normalizeVector, type DistanceCalibrationResult } from '../lib/biometricMath.ts';
import type { FingerSlot, FingerTemplates } from '../server/vaultStore.ts';
import type { Lang, Translations } from '../i18n.ts';

interface FingerScannerProps {
  mode: 'enroll' | 'verify';
  deviceProfile: 'mobile' | 'desktop';
  t: Translations;
  lang: Lang;
  onComplete: (result: { templates: FingerTemplates; primaryVector: number[]; isDemoSample?: boolean }) => void;
  onSwitchToRemote?: () => void;
}

const MOBILE_SEQUENCE: FingerSlot[] = ['rightFour', 'leftFour', 'rightThumb', 'leftThumb'];
const DESKTOP_SEQUENCE: FingerSlot[] = ['fullHand'];

export function FingerScanner({
  mode,
  deviceProfile,
  t,
  onComplete,
  onSwitchToRemote,
}: FingerScannerProps) {
  const sequence: FingerSlot[] =
    mode === 'verify'
      ? [deviceProfile === 'desktop' ? 'fullHand' : 'rightFour']
      : deviceProfile === 'desktop'
        ? DESKTOP_SEQUENCE
        : MOBILE_SEQUENCE;

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lockFramesRef = useRef<number>(0);
  const collectedRef = useRef<FingerTemplates>({});

  const [stepIdx, setStepIdx] = useState(0);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  const [calibration, setCalibration] = useState<DistanceCalibrationResult>({
    offset: 0,
    displayValue: '--',
    status: 'no_hand',
    progressPct: 50,
  });

  const currentSlot = sequence[Math.min(stepIdx, sequence.length - 1)];

  useEffect(() => {
    let active = true;
    async function initCamera() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Camera API unavailable in this browser.');
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: deviceProfile === 'mobile' ? 'environment' : 'user',
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setCameraReady(true);
        }
      } catch (err) {
        if (active) {
          setCameraError(
            err instanceof Error ? err.message : 'Camera permission denied or unavailable.'
          );
        }
      }
    }
    initCamera();
    return () => {
      active = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
      }
    };
  }, [deviceProfile]);

  useEffect(() => {
    if (!cameraReady || completed) return;

    const frameMode =
      currentSlot === 'rightThumb' || currentSlot === 'leftThumb'
        ? 'thumb'
        : currentSlot === 'fullHand'
          ? 'full_hand'
          : 'four_fingers';

    const timer = window.setInterval(() => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2) return;

      const analysis = analyzeHandFrame(video, canvas, frameMode);
      setCalibration(analysis.calibration);

      if (analysis.calibration.status === 'locked' && analysis.embedding.length > 0) {
        lockFramesRef.current += 1;
        if (lockFramesRef.current >= 4) {
          lockFramesRef.current = 0;
          collectedRef.current[currentSlot] = analysis.embedding;

          if (stepIdx + 1 >= sequence.length) {
            setCompleted(true);
            onComplete({
              templates: { ...collectedRef.current },
              primaryVector: analysis.embedding,
            });
          } else {
            setStepIdx((prev) => prev + 1);
          }
        }
      } else {
        lockFramesRef.current = Math.max(0, lockFramesRef.current - 1);
      }
    }, 180);

    return () => window.clearInterval(timer);
  }, [cameraReady, completed, currentSlot, stepIdx, sequence.length, onComplete]);

  function handleReset() {
    collectedRef.current = {};
    lockFramesRef.current = 0;
    setStepIdx(0);
    setCompleted(false);
  }

  function handleDemoFallback() {
    const templates: FingerTemplates = {};
    sequence.forEach((slot, idx) => {
      templates[slot] = normalizeVector(
        Array.from({ length: 64 }, (_, i) => Math.cos(i * 0.37 + idx * 0.5) * 0.7 + Math.sin(i * 0.21) * 0.3)
      );
    });
    const first = templates[sequence[0]]!;
    setCompleted(true);
    setCalibration({
      offset: 0,
      displayValue: '0.00',
      status: 'locked',
      progressPct: 50,
    });
    onComplete({ templates, primaryVector: first, isDemoSample: true });
  }

  const slotPrompt = t.fingerPrompts[currentSlot];
  const distanceMessage =
    calibration.status === 'locked'
      ? t.distanceLocked
      : calibration.status === 'too_close'
        ? t.distanceTooClose
        : calibration.status === 'too_far'
          ? t.distanceTooFar
          : calibration.status === 'blurry'
            ? t.distanceBlurry
            : t.distanceNoHand;

  const isGreen = calibration.status === 'locked';

  return (
    <div className="bg-white border border-[#E2E9ED] rounded-2xl p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-[#0B2E3A]">{t.fingerStepTitle}</h3>
          <p className="text-sm text-[#5B7280]">{slotPrompt}</p>
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border border-[#E2E9ED] text-[#0B2E3A] hover:bg-[#F5F8FA] transition-colors whitespace-nowrap"
        >
          <RotateCcw className="w-4 h-4" />
          <span>Reset</span>
        </button>
      </div>

      {/* Camera + Anatomical Hand Guide + Vertical 0.00 Distance Meter */}
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_112px] gap-4 items-stretch">
        <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-[#0B2E3A] border border-[#E2E9ED]">
          <video ref={videoRef} muted playsInline className="w-full h-full object-cover" />
          <canvas ref={canvasRef} className="hidden" />

          {!cameraError && (
            <svg
              viewBox="0 0 400 300"
              className="absolute inset-0 w-full h-full pointer-events-none"
              aria-hidden="true"
            >
              <rect width="400" height="300" fill="rgba(11,46,58,0.34)" />
              {currentSlot === 'rightThumb' || currentSlot === 'leftThumb' ? (
                <rect
                  x="152"
                  y="68"
                  width="96"
                  height="164"
                  rx="48"
                  fill="none"
                  stroke={isGreen ? '#1E9E6A' : '#22B3BF'}
                  strokeWidth="3"
                  strokeDasharray="8 5"
                />
              ) : currentSlot === 'fullHand' ? (
                <g
                  fill="none"
                  stroke={isGreen ? '#1E9E6A' : '#22B3BF'}
                  strokeWidth="2.5"
                  strokeDasharray="6 4"
                >
                  {/* 5-Finger Desktop Full Hand Frame */}
                  <rect x="92" y="96" width="32" height="96" rx="16" />
                  <rect x="134" y="48" width="34" height="132" rx="17" />
                  <rect x="178" y="34" width="36" height="146" rx="18" />
                  <rect x="224" y="48" width="34" height="132" rx="17" />
                  <rect x="268" y="76" width="32" height="106" rx="16" />
                  <rect x="128" y="180" width="144" height="86" rx="28" />
                </g>
              ) : (
                <g
                  fill="none"
                  stroke={isGreen ? '#1E9E6A' : '#22B3BF'}
                  strokeWidth="2.5"
                  strokeDasharray="6 4"
                >
                  {/* 4-Finger Mobile Frame */}
                  <rect x="108" y="64" width="38" height="142" rx="19" />
                  <rect x="156" y="42" width="40" height="164" rx="20" />
                  <rect x="206" y="50" width="40" height="156" rx="20" />
                  <rect x="256" y="78" width="36" height="128" rx="18" />
                </g>
              )}
            </svg>
          )}

          {cameraError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#F5F8FA]">
              <AlertTriangle className="w-10 h-10 text-[#D98E04] mb-3" />
              <p className="text-sm font-semibold text-[#0B2E3A]">Camera Hardware Unavailable</p>
              <p className="text-xs text-[#5B7280] mt-1 max-w-xs">{cameraError}</p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {onSwitchToRemote && (
                  <button
                    type="button"
                    onClick={onSwitchToRemote}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-xl bg-[#0E5A6E] text-white hover:bg-[#0B4757] transition-colors"
                  >
                    <Smartphone className="w-4 h-4" />
                    <span>Use Mobile Remote</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDemoFallback}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-xl border border-[#E2E9ED] bg-white text-[#0B2E3A] hover:bg-[#E6F6F8] transition-colors"
                >
                  <Fingerprint className="w-4 h-4 text-[#0E5A6E]" />
                  <span>Capture Demo Sample (No Camera)</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Live - / 0.00 / + Distance Calibration Gauge */}
        <div
          className="flex sm:flex-col items-center justify-between bg-[#F5F8FA] border border-[#E2E9ED] rounded-2xl p-3 gap-2"
          data-testid="distance-meter"
        >
          <div className="text-center">
            <span className="block text-[11px] font-semibold text-[#D93F3F] font-mono-num">+ CLOSE</span>
          </div>

          <div className="relative w-full sm:w-5 h-5 sm:h-48 bg-[#E2E9ED] rounded-full overflow-hidden flex items-center justify-center">
            {/* Green 0.00 Optimal Center Band */}
            <div className="absolute sm:w-full sm:h-7 w-7 h-full bg-[#1E9E6A]/25 border border-[#1E9E6A]" />
            {/* Live Indicator Needle */}
            <div
              className={`absolute w-4 h-4 rounded-full border-2 border-white shadow-sm transition-all duration-150 ${
                isGreen ? 'bg-[#1E9E6A] scale-110' : 'bg-[#F47B4C]'
              }`}
              style={{
                bottom: `calc(${calibration.progressPct}% - 8px)`,
              }}
            />
          </div>

          <div className="text-center">
            <span className="block text-[11px] font-semibold text-[#D98E04] font-mono-num">- FAR</span>
            <span
              className={`mt-1 inline-block px-2 py-1 rounded-lg font-mono-num text-sm font-bold ${
                isGreen
                  ? 'bg-[#E8F8F0] text-[#1E9E6A]'
                  : 'bg-white text-[#0B2E3A] border border-[#E2E9ED]'
              }`}
            >
              {calibration.displayValue}
            </span>
          </div>
        </div>
      </div>

      {/* Sequence Steps + Live Distance Feedback */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-sm">
          <span className={`font-semibold flex items-center gap-2 ${isGreen ? 'text-[#1E9E6A]' : 'text-[#0E5A6E]'}`}>
            {completed ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-[#1E9E6A]" />
                <span>Finger & Hand Biometrics Enrolled</span>
              </>
            ) : (
              <span>{distanceMessage}</span>
            )}
          </span>
          <span className="font-mono-num text-xs text-[#5B7280]">
            Step {Math.min(stepIdx + 1, sequence.length)} / {sequence.length}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {sequence.map((slot, idx) => {
            const done = completed || idx < stepIdx;
            const active = !completed && idx === stepIdx;
            const labelMap: Record<FingerSlot, string> = {
              rightFour: 'Right 4 Fingers',
              leftFour: 'Left 4 Fingers',
              rightThumb: 'Right Thumb',
              leftThumb: 'Left Thumb',
              fullHand: 'Full 5-Finger Hand',
            };
            return (
              <div
                key={slot}
                className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                  done
                    ? 'bg-[#E8F8F0] border-[#1E9E6A]/30 text-[#1E9E6A]'
                    : active
                      ? 'bg-[#E6F6F8] border-[#22B3BF] text-[#0E5A6E]'
                      : 'bg-[#F5F8FA] border-[#E2E9ED] text-[#8FA1AB]'
                }`}
              >
                {labelMap[slot]}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
