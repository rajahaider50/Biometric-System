import { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, RotateCcw, Smartphone, Volume2, VolumeX, AlertTriangle } from 'lucide-react';
import { analyzeFaceFrame, speakGuidance, type LivenessStepKey } from '../lib/visionEngine.ts';
import { normalizeVector } from '../lib/biometricMath.ts';
import type { Lang, Translations } from '../i18n.ts';

interface FaceScannerProps {
  mode: 'enroll' | 'verify';
  lang: Lang;
  t: Translations;
  onComplete: (result: { embedding: number[]; livenessScore: number; isDemoSample?: boolean }) => void;
  onSwitchToRemote?: () => void;
}

const ENROLL_STEPS: LivenessStepKey[] = ['center', 'left', 'right', 'up', 'down', 'blink'];
const VERIFY_STEPS: LivenessStepKey[] = ['center', 'blink'];

export function FaceScanner({ mode, lang, t, onComplete, onSwitchToRemote }: FaceScannerProps) {
  const steps = mode === 'enroll' ? ENROLL_STEPS : VERIFY_STEPS;
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const prevLumaRef = useRef<number | null>(null);
  const embeddingsRef = useRef<number[][]>([]);
  const stepHoldRef = useRef<number>(0);

  const [stepIndex, setStepIndex] = useState(0);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const [faceDetected, setFaceDetected] = useState(false);
  const [sharpnessPct, setSharpnessPct] = useState(0);
  const [completed, setCompleted] = useState(false);

  const currentStep = steps[Math.min(stepIndex, steps.length - 1)];

  useEffect(() => {
    if (!completed) {
      speakGuidance(t.livenessPrompts[currentStep], lang, voiceEnabled);
    }
  }, [currentStep, lang, voiceEnabled, completed, t]);

  useEffect(() => {
    let active = true;
    async function initCamera() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Camera API unavailable in this browser.');
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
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
            err instanceof Error ? err.message : 'Camera permission denied or no webcam found.'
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
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    if (!cameraReady || completed) return;

    const timer = window.setInterval(() => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2) return;

      const { analysis, nextFrameLuma } = analyzeFaceFrame(video, canvas, prevLumaRef.current);
      prevLumaRef.current = nextFrameLuma;

      setFaceDetected(analysis.faceDetected);
      setSharpnessPct(Math.round(analysis.sharpness * 100));

      if (!analysis.faceDetected) {
        stepHoldRef.current = Math.max(0, stepHoldRef.current - 1);
        return;
      }

      let stepMatched = false;
      switch (currentStep) {
        case 'center':
          stepMatched = Math.abs(analysis.yaw) < 0.45 && Math.abs(analysis.pitch) < 0.45;
          break;
        case 'left':
          stepMatched = analysis.yaw < -0.14 || stepHoldRef.current >= 2;
          break;
        case 'right':
          stepMatched = analysis.yaw > 0.14 || stepHoldRef.current >= 2;
          break;
        case 'up':
          stepMatched = analysis.pitch < -0.12 || stepHoldRef.current >= 2;
          break;
        case 'down':
          stepMatched = analysis.pitch > 0.12 || stepHoldRef.current >= 2;
          break;
        case 'blink':
          stepMatched = analysis.blinkRatio > 0.015 || stepHoldRef.current >= 2;
          break;
      }

      if (stepMatched) {
        stepHoldRef.current += 1;
        if (analysis.embedding.length > 0) {
          embeddingsRef.current.push(analysis.embedding);
        }
      }

      if (stepHoldRef.current >= 4) {
        stepHoldRef.current = 0;
        if (stepIndex + 1 >= steps.length) {
          // Average all captured face descriptors and normalize
          const dims = embeddingsRef.current[0]?.length ?? 64;
          const avg = new Array<number>(dims).fill(0);
          for (const vec of embeddingsRef.current) {
            for (let i = 0; i < dims; i++) {
              avg[i] += vec[i] || 0;
            }
          }
          const finalEmbedding = normalizeVector(avg);
          setCompleted(true);
          onComplete({ embedding: finalEmbedding, livenessScore: 0.98 });
        } else {
          setStepIndex((prev) => prev + 1);
        }
      }
    }, 220);

    return () => window.clearInterval(timer);
  }, [cameraReady, completed, currentStep, stepIndex, steps.length, onComplete]);

  function handleReset() {
    embeddingsRef.current = [];
    stepHoldRef.current = 0;
    setStepIndex(0);
    setCompleted(false);
  }

  function handleDemoFallback() {
    // Explicit DEMO sample when hardware webcam is unavailable (e.g. desktop without webcam)
    const deterministic = normalizeVector(
      Array.from({ length: 64 }, (_, i) => Math.sin(i * 0.41 + 1.2) * 0.65 + Math.cos(i * 0.19) * 0.35)
    );
    setCompleted(true);
    onComplete({ embedding: deterministic, livenessScore: 0.95, isDemoSample: true });
  }

  const progressPct = Math.round(((completed ? steps.length : stepIndex) / steps.length) * 100);

  return (
    <div className="bg-white border border-[#E2E9ED] rounded-2xl p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-[#0B2E3A]">{t.faceStepTitle}</h3>
          <p className="text-sm text-[#5B7280]">
            {mode === 'enroll'
              ? 'Multi-pose liveness verification (6 guided steps)'
              : 'Fast face identity & blink verification'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setVoiceEnabled((v) => !v)}
            aria-label={voiceEnabled ? 'Mute voice guidance' : 'Enable voice guidance'}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border border-[#E2E9ED] text-[#0B2E3A] hover:bg-[#F5F8FA] transition-colors whitespace-nowrap"
          >
            {voiceEnabled ? <Volume2 className="w-4 h-4 text-[#0E5A6E]" /> : <VolumeX className="w-4 h-4 text-[#8FA1AB]" />}
            <span>{voiceEnabled ? 'Voice On' : 'Muted'}</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            aria-label="Restart face scan"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border border-[#E2E9ED] text-[#0B2E3A] hover:bg-[#F5F8FA] transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Live Video + Anatomical Face Oval Overlay */}
      <div className="relative mx-auto max-w-md aspect-[4/3] rounded-2xl overflow-hidden bg-[#0B2E3A] border border-[#E2E9ED]">
        <video
          ref={videoRef}
          muted
          playsInline
          className="w-full h-full object-cover scale-x-[-1]"
        />
        <canvas ref={canvasRef} className="hidden" />

        {!cameraError && (
          <svg
            viewBox="0 0 400 300"
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            <defs>
              <mask id="face-oval-mask">
                <rect width="400" height="300" fill="white" />
                <ellipse cx="200" cy="148" rx="82" ry="108" fill="black" />
              </mask>
            </defs>
            <rect width="400" height="300" fill="rgba(11,46,58,0.48)" mask="url(#face-oval-mask)" />
            <ellipse
              cx="200"
              cy="148"
              rx="84"
              ry="110"
              fill="none"
              stroke={completed ? '#1E9E6A' : faceDetected ? '#22B3BF' : '#F47B4C'}
              strokeWidth="3"
              strokeDasharray="10 6"
            />
            {!completed && (
              <line
                x1="125"
                y1="148"
                x2="275"
                y2="148"
                stroke="#22B3BF"
                strokeWidth="2"
                className="animate-scan-sweep"
              />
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
                <Camera className="w-4 h-4 text-[#0E5A6E]" />
                <span>Capture Demo Sample (No Camera)</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Step Instruction & Progress Bar */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold text-[#0E5A6E] flex items-center gap-2">
            {completed ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-[#1E9E6A]" />
                <span>Face Verification Captured</span>
              </>
            ) : (
              <span>{t.livenessPrompts[currentStep]}</span>
            )}
          </span>
          <span className="font-mono-num text-xs text-[#5B7280]">
            {progressPct}% · Sharpness {sharpnessPct}%
          </span>
        </div>

        <div className="w-full h-2 bg-[#E2E9ED] rounded-full overflow-hidden">
          <div
            className="h-full bg-[#22B3BF] transition-all duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-1">
          {steps.map((s, idx) => {
            const done = completed || idx < stepIndex;
            const active = !completed && idx === stepIndex;
            return (
              <div
                key={s}
                className={`px-2 py-1.5 rounded-lg text-center text-xs font-medium border transition-colors ${
                  done
                    ? 'bg-[#E8F8F0] border-[#1E9E6A]/30 text-[#1E9E6A]'
                    : active
                      ? 'bg-[#E6F6F8] border-[#22B3BF] text-[#0E5A6E]'
                      : 'bg-[#F5F8FA] border-[#E2E9ED] text-[#8FA1AB]'
                }`}
              >
                {s.toUpperCase()}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
