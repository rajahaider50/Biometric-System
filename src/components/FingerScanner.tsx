import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Fingerprint,
  Flashlight,
  FlashlightOff,
  RotateCcw,
  Smartphone,
  Sun,
} from 'lucide-react';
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
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchActive, setTorchActive] = useState(false);
  const [screenLightActive, setScreenLightActive] = useState(true);
  const [slotAligned, setSlotAligned] = useState<boolean[]>([false, false, false, false]);
  const [calibration, setCalibration] = useState<DistanceCalibrationResult>({
    offset: 0,
    displayValue: '--',
    status: 'no_hand',
    progressPct: 50,
  });

  const currentSlot = sequence[Math.min(stepIdx, sequence.length - 1)];

  async function applyCameraTorch(stream: MediaStream | null, enable: boolean): Promise<boolean> {
    if (!stream) return false;
    const track = stream.getVideoTracks()[0];
    if (!track) return false;
    try {
      const caps = track.getCapabilities?.() as MediaTrackCapabilities & { torch?: boolean };
      if (caps && caps.torch) {
        setTorchSupported(true);
        await track.applyConstraints({
          advanced: [{ torch: enable } as MediaTrackConstraintSet],
        });
        setTorchActive(enable);
        return true;
      }
    } catch {
      // Torch constraint not supported by this browser/hardware
    }
    return false;
  }

  useEffect(() => {
    let active = true;
    async function initCamera() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Camera API unavailable in this browser.');
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: deviceProfile === 'mobile' ? { ideal: 'environment' } : 'user',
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
          // Automatically enable rear LED flashlight for optical fingerprint verification
          const torchOk = await applyCameraTorch(stream, true);
          if (!torchOk) {
            setScreenLightActive(true);
          }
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
        applyCameraTorch(streamRef.current, false).finally(() => {
          streamRef.current?.getTracks().forEach((tr) => tr.stop());
        });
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
      setSlotAligned(analysis.slotAligned);

      if (analysis.calibration.status === 'locked' && analysis.embedding.length > 0) {
        lockFramesRef.current += 1;
        if (lockFramesRef.current >= 4) {
          lockFramesRef.current = 0;
          collectedRef.current[currentSlot] = analysis.embedding;

          if (stepIdx + 1 >= sequence.length) {
            setCompleted(true);
            applyCameraTorch(streamRef.current, false);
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
    }, 160);

    return () => window.clearInterval(timer);
  }, [cameraReady, completed, currentSlot, stepIdx, sequence.length, onComplete]);

  async function toggleTorch() {
    if (torchSupported) {
      await applyCameraTorch(streamRef.current, !torchActive);
    } else {
      setScreenLightActive((s) => !s);
    }
  }

  function handleReset() {
    collectedRef.current = {};
    lockFramesRef.current = 0;
    setStepIdx(0);
    setCompleted(false);
    applyCameraTorch(streamRef.current, true);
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
  const isLeftHand = currentSlot === 'leftFour' || currentSlot === 'leftThumb';

  return (
    <div
      className={`bv-card p-5 sm:p-6 space-y-5 transition-all ${
        screenLightActive && !torchActive && !cameraError
          ? 'ring-4 ring-white shadow-[0_0_48px_rgba(255,255,255,0.95)]'
          : ''
      }`}
    >
      {/* Header Row with Flashlight Backlight Control */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-[#0B2E3A]">{t.fingerStepTitle}</h3>
          <p className="text-sm text-[#5B7280] mt-0.5">{slotPrompt}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTorch}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap ${
              torchActive || screenLightActive
                ? 'bg-[#FFF7E6] border-[#D98E04]/40 text-[#9B6300]'
                : 'bg-white border-[#DBE4EA] text-[#0B2E3A] hover:bg-[#F2F6F8]'
            }`}
          >
            {torchSupported ? (
              torchActive ? (
                <Flashlight className="w-4 h-4 text-[#D98E04]" />
              ) : (
                <FlashlightOff className="w-4 h-4 text-[#5B7280]" />
              )
            ) : (
              <Sun className="w-4 h-4 text-[#D98E04]" />
            )}
            <span>
              {torchSupported
                ? torchActive
                  ? 'Flashlight On'
                  : 'Flashlight Off'
                : screenLightActive
                  ? 'Fill-Light On'
                  : 'Fill-Light Off'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-[#DBE4EA] bg-white text-[#0B2E3A] hover:bg-[#F2F6F8] transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Viewfinder + Easypaisa-Style Guided Anatomical Hand Overlay + Live 0.00 Meter */}
      <div className="grid grid-cols-1 sm:grid-cols-[1fr_118px] gap-4 items-stretch">
        <div
          className={`relative aspect-[4/3] rounded-2xl overflow-hidden bg-[#061A22] border-2 transition-colors ${
            isGreen
              ? 'border-[#1E9E6A]'
              : screenLightActive && !torchActive
                ? 'border-white'
                : 'border-[#0E5A6E]/35'
          }`}
        >
          <video ref={videoRef} muted playsInline className="w-full h-full object-cover" />
          <canvas ref={canvasRef} className="hidden" />

          {/* Screen Fill-Light optical ring fallback when physical flash unavailable */}
          {screenLightActive && !torchActive && !cameraError && (
            <div
              className="absolute inset-0 pointer-events-none border-[8px] border-white/75 rounded-2xl"
              aria-hidden="true"
            />
          )}

          {!cameraError && (
            <svg
              viewBox="0 0 400 300"
              className="absolute inset-0 w-full h-full pointer-events-none"
              aria-hidden="true"
            >
              {/* Dark tactical vignette outside active stencil */}
              <rect width="400" height="300" fill="rgba(6, 26, 34, 0.44)" />

              {/* Optical Corner Reticle Brackets */}
              <g
                stroke={isGreen ? '#1E9E6A' : '#22B3BF'}
                strokeWidth="3"
                strokeLinecap="round"
                fill="none"
              >
                <path d="M 38 64 L 38 38 L 68 38" />
                <path d="M 332 38 L 362 38 L 362 64" />
                <path d="M 38 236 L 38 262 L 68 262" />
                <path d="M 332 262 L 362 262 L 362 236" />
              </g>

              {currentSlot === 'rightThumb' || currentSlot === 'leftThumb' ? (
                <g transform={isLeftHand ? 'rotate(-14 200 155)' : 'rotate(14 200 155)'}>
                  <rect
                    x="148"
                    y="62"
                    width="104"
                    height="182"
                    rx="52"
                    fill={slotAligned[0] ? 'rgba(30,158,106,0.16)' : 'rgba(255,255,255,0.05)'}
                    stroke={isGreen || slotAligned[0] ? '#1E9E6A' : '#FFFFFF'}
                    strokeWidth="3"
                  />
                  {/* Concentric fingerprint ridge guide in thumb tip */}
                  <path
                    d="M 176 116 C 176 94, 224 94, 224 116 M 184 126 C 184 106, 216 106, 216 126 M 192 135 C 192 120, 208 120, 208 135"
                    fill="none"
                    stroke={isGreen ? '#1E9E6A' : '#22B3BF'}
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <line x1="170" y1="168" x2="230" y2="168" stroke="rgba(255,255,255,0.35)" strokeWidth="1.5" />
                </g>
              ) : currentSlot === 'fullHand' ? (
                <g>
                  {[
                    { x: 78, y: 90, w: 36, h: 102, idx: 0 },
                    { x: 126, y: 46, w: 38, h: 136, idx: 1 },
                    { x: 178, y: 30, w: 40, h: 150, idx: 2 },
                    { x: 230, y: 46, w: 38, h: 136, idx: 3 },
                    { x: 280, y: 74, w: 36, h: 112, idx: 4 },
                  ].map((f) => {
                    const active = isGreen || slotAligned[f.idx];
                    return (
                      <g key={f.idx}>
                        <rect
                          x={f.x}
                          y={f.y}
                          width={f.w}
                          height={f.h}
                          rx={f.w / 2}
                          fill={active ? 'rgba(30,158,106,0.18)' : 'rgba(255,255,255,0.06)'}
                          stroke={active ? '#1E9E6A' : '#FFFFFF'}
                          strokeWidth="2.5"
                        />
                        <path
                          d={`M ${f.x + 8} ${f.y + 24} Q ${f.x + f.w / 2} ${f.y + 10} ${f.x + f.w - 8} ${f.y + 24}`}
                          fill="none"
                          stroke={active ? '#1E9E6A' : '#22B3BF'}
                          strokeWidth="1.8"
                          strokeLinecap="round"
                        />
                      </g>
                    );
                  })}
                  <path
                    d="M 116 196 Q 200 178 284 196 L 268 268 Q 200 280 132 268 Z"
                    fill="rgba(255,255,255,0.04)"
                    stroke={isGreen ? '#1E9E6A' : 'rgba(255,255,255,0.75)'}
                    strokeWidth="2"
                  />
                </g>
              ) : (
                /* Easypaisa-Style Arched 4-Finger Capture Template (Index, Middle, Ring, Little) */
                <g transform={isLeftHand ? 'translate(400, 0) scale(-1, 1)' : undefined}>
                  {[
                    { x: 102, y: 68, w: 40, h: 138, idx: 0 },
                    { x: 154, y: 42, w: 42, h: 164, idx: 1 },
                    { x: 208, y: 50, w: 42, h: 156, idx: 2 },
                    { x: 262, y: 80, w: 38, h: 126, idx: 3 },
                  ].map((f) => {
                    const active = isGreen || slotAligned[f.idx];
                    return (
                      <g key={f.idx}>
                        <rect
                          x={f.x}
                          y={f.y}
                          width={f.w}
                          height={f.h}
                          rx={f.w / 2}
                          fill={active ? 'rgba(30,158,106,0.18)' : 'rgba(255,255,255,0.06)'}
                          stroke={active ? '#1E9E6A' : '#FFFFFF'}
                          strokeWidth="2.6"
                        />
                        {/* Fingertip whorl ridges */}
                        <path
                          d={`M ${f.x + 9} ${f.y + 26} Q ${f.x + f.w / 2} ${f.y + 11} ${f.x + f.w - 9} ${f.y + 26}`}
                          fill="none"
                          stroke={active ? '#1E9E6A' : '#22B3BF'}
                          strokeWidth="2"
                          strokeLinecap="round"
                        />
                        <path
                          d={`M ${f.x + 12} ${f.y + 34} Q ${f.x + f.w / 2} ${f.y + 22} ${f.x + f.w - 12} ${f.y + 34}`}
                          fill="none"
                          stroke={active ? '#1E9E6A' : '#22B3BF'}
                          strokeWidth="1.6"
                          strokeLinecap="round"
                        />
                        {/* Joint crease line */}
                        <line
                          x1={f.x + 9}
                          y1={f.y + f.h * 0.54}
                          x2={f.x + f.w - 9}
                          y2={f.y + f.h * 0.54}
                          stroke="rgba(255,255,255,0.32)"
                          strokeWidth="1.4"
                        />
                      </g>
                    );
                  })}
                  {/* Curved Palm Base Arch */}
                  <path
                    d="M 102 222 Q 200 202 300 226 L 284 268 Q 200 278 116 268 Z"
                    fill="rgba(255,255,255,0.04)"
                    stroke={isGreen ? '#1E9E6A' : 'rgba(255,255,255,0.7)'}
                    strokeWidth="2"
                  />
                </g>
              )}

              {/* Active Laser Scan Line */}
              {!completed && (
                <line
                  x1="60"
                  y1="150"
                  x2="340"
                  y2="150"
                  stroke={isGreen ? '#1E9E6A' : '#22B3BF'}
                  strokeWidth="2"
                  className="animate-scan-sweep"
                />
              )}
            </svg>
          )}

          {/* Top-Left HUD Chip Inside Camera Frame */}
          {!cameraError && (
            <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none">
              <span className="px-2.5 py-1 rounded-lg bg-[#061A22]/80 backdrop-blur-xs text-[11px] font-semibold text-white border border-white/15">
                {torchActive ? 'Backlight Flash: ON' : 'Optical Fill-Light: ON'}
              </span>
              <span
                className={`px-2.5 py-1 rounded-lg font-mono-num text-[11px] font-bold border ${
                  isGreen
                    ? 'bg-[#1E9E6A]/90 text-white border-[#1E9E6A]'
                    : 'bg-[#061A22]/80 text-[#E6F6F8] border-white/15'
                }`}
              >
                {calibration.displayValue}
              </span>
            </div>
          )}

          {cameraError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#F2F6F8]">
              <AlertTriangle className="w-10 h-10 text-[#D98E04] mb-3" />
              <p className="text-sm font-bold text-[#0B2E3A]">Camera Hardware Unavailable</p>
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
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-xl border border-[#DBE4EA] bg-white text-[#0B2E3A] hover:bg-[#E6F6F8] transition-colors"
                >
                  <Fingerprint className="w-4 h-4 text-[#0E5A6E]" />
                  <span>Capture Demo Sample (No Camera)</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Precision Distance Calibration Gauge (+ Close / 0.00 Green / - Far) */}
        <div
          className="flex sm:flex-col items-center justify-between bg-[#F7FAFC] border border-[#DBE4EA] rounded-2xl p-3.5 gap-2"
          data-testid="distance-meter"
        >
          <div className="text-center">
            <span className="block text-[11px] font-bold text-[#D93F3F] font-mono-num">+ CLOSE</span>
          </div>

          <div className="relative w-full sm:w-6 h-6 sm:h-48 bg-[#E2E9ED] rounded-full overflow-hidden flex items-center justify-center">
            {/* Green 0.00 Target Sweet-Spot Band */}
            <div className="absolute sm:w-full sm:h-8 w-8 h-full bg-[#1E9E6A]/25 border-y sm:border-y border-x-0 border-[#1E9E6A]" />
            {/* Live Position Bead */}
            <div
              className={`absolute w-4.5 h-4.5 rounded-full border-2 border-white shadow-md transition-all duration-150 ${
                isGreen ? 'bg-[#1E9E6A] scale-115' : calibration.status === 'too_close' ? 'bg-[#D93F3F]' : 'bg-[#F47B4C]'
              }`}
              style={{
                bottom: `calc(${calibration.progressPct}% - 9px)`,
              }}
            />
          </div>

          <div className="text-center">
            <span className="block text-[11px] font-bold text-[#D98E04] font-mono-num">- FAR</span>
            <span
              className={`mt-1.5 inline-block px-2.5 py-1 rounded-xl font-mono-num text-sm font-bold ${
                isGreen
                  ? 'bg-[#E8F8F0] text-[#1E9E6A] border border-[#1E9E6A]/40'
                  : 'bg-white text-[#0B2E3A] border border-[#DBE4EA]'
              }`}
            >
              {calibration.displayValue}
            </span>
          </div>
        </div>
      </div>

      {/* Stepper & Live Distance Guidance */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-sm">
          <span className={`font-bold flex items-center gap-2 ${isGreen ? 'text-[#1E9E6A]' : 'text-[#0E5A6E]'}`}>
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
                className={`px-3 py-2.5 rounded-xl text-xs font-semibold border transition-colors ${
                  done
                    ? 'bg-[#E8F8F0] border-[#1E9E6A]/35 text-[#1E9E6A]'
                    : active
                      ? 'bg-[#E6F6F8] border-[#22B3BF] text-[#0E5A6E]'
                      : 'bg-[#F7FAFC] border-[#DBE4EA] text-[#8FA1AB]'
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
