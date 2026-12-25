import { useEffect, useRef, useState } from 'react';
import { Mic, Pause, Play, Square } from 'lucide-react';
import { formatBnTime } from '../utils/storyParser';

interface MicRecorderProps {
  accentColor: string;
  scriptLines: string[];
  disabled?: boolean;
  onRecorded: (blob: Blob, fileName: string, autoEnhance: boolean) => void;
  onError: (message: string) => void;
}

const SCROLL_SPEEDS: Array<{ id: 'off' | 'slow' | 'normal' | 'fast'; label: string; pxPerSec: number }> = [
  { id: 'off', label: 'বন্ধ', pxPerSec: 0 },
  { id: 'slow', label: 'ধীর', pxPerSec: 18 },
  { id: 'normal', label: 'স্বাভাবিক', pxPerSec: 32 },
  { id: 'fast', label: 'দ্রুত', pxPerSec: 52 },
];

/**
 * In-app Bengali microphone recorder with an auto-scrolling script teleprompter,
 * hardware noise suppression, and optional 1-click studio mastering.
 * Works 100% in browser without any external API!
 */
export function MicRecorder({
  accentColor,
  scriptLines,
  disabled = false,
  onRecorded,
  onError,
}: MicRecorderProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [autoEnhance, setAutoEnhance] = useState(true);
  const [studioRawMic, setStudioRawMic] = useState(true);
  const [scrollSpeed, setScrollSpeed] = useState<'off' | 'slow' | 'normal' | 'fast'>('normal');
  const [scrollPaused, setScrollPaused] = useState(false);
  const autoEnhanceRef = useRef(true);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const startTimeRef = useRef<number>(0);
  const prompterRef = useRef<HTMLDivElement | null>(null);
  const scrollRafRef = useRef<number | null>(null);

  useEffect(() => {
    autoEnhanceRef.current = autoEnhance;
  }, [autoEnhance]);

  // Smooth auto-scroll teleprompter loop while recording
  useEffect(() => {
    if (!isRecording || scrollPaused || scrollSpeed === 'off') {
      if (scrollRafRef.current !== null) {
        cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = null;
      }
      return;
    }
    const pxPerSec = SCROLL_SPEEDS.find((s) => s.id === scrollSpeed)?.pxPerSec ?? 32;
    let lastTs = performance.now();
    let accum = 0;

    const tick = (now: number) => {
      const el = prompterRef.current;
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      if (el) {
        accum += pxPerSec * dt;
        if (accum >= 0.5) {
          const step = Math.floor(accum);
          if (step > 0) {
            el.scrollTop += step;
            accum -= step;
          }
        }
      }
      scrollRafRef.current = requestAnimationFrame(tick);
    };
    scrollRafRef.current = requestAnimationFrame(tick);

    return () => {
      if (scrollRafRef.current !== null) {
        cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = null;
      }
    };
  }, [isRecording, scrollPaused, scrollSpeed]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (scrollRafRef.current !== null) cancelAnimationFrame(scrollRafRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const startRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      onError('আপনার ব্রাউজারে মাইক্রোফোন রেকর্ডিং সুবিধা নেই।');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: !studioRawMic,
          noiseSuppression: !studioRawMic,
          autoGainControl: !studioRawMic,
          channelCount: 1,
          sampleRate: 48000,
        },
      });
      streamRef.current = stream;

      const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      let chosenMime = '';
      for (const mime of candidates) {
        try {
          if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
            chosenMime = mime;
            break;
          }
        } catch {
          // ignore
        }
      }

      const recorderOpts: MediaRecorderOptions = { audioBitsPerSecond: 192_000 };
      if (chosenMime) recorderOpts.mimeType = chosenMime;
      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(stream, recorderOpts);
      } catch {
        recorder = chosenMime
          ? new MediaRecorder(stream, { mimeType: chosenMime })
          : new MediaRecorder(stream);
      }

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;

        const mime = recorder.mimeType || chosenMime || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mime });
        if (blob.size > 0) {
          const ext = mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm';
          onRecorded(blob, `amar-voice.${ext}`, autoEnhanceRef.current);
        } else {
          onError('কণ্ঠস্বর রেকর্ড হয়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
        }
        setIsRecording(false);
        setScrollPaused(false);
        setElapsed(0);
      };

      recorder.start(500);
      recorderRef.current = recorder;
      startTimeRef.current = performance.now();
      setIsRecording(true);
      setScrollPaused(false);
      setElapsed(0);
      if (prompterRef.current) prompterRef.current.scrollTop = 0;

      timerRef.current = window.setInterval(() => {
        setElapsed((performance.now() - startTimeRef.current) / 1000);
      }, 250);
    } catch {
      onError('মাইক্রোফোনের অনুমতি পাওয়া যায়নি। ব্রাউজার সেটিংস থেকে মাইক অনুমতি দিন।');
    }
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  if (isRecording) {
    return (
      <div className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-rose-800">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-600" />
            <span>কণ্ঠস্বর রেকর্ড হচ্ছে</span>
          </div>
          <span className="text-sm font-semibold text-rose-900 tabular-nums">
            {formatBnTime(elapsed)}
          </span>
        </div>

        {/* Auto-scrolling Bengali script teleprompter */}
        {scriptLines.length > 0 && (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-slate-700">
              <div className="flex items-center gap-1 rounded-md border border-rose-200/80 bg-white p-0.5">
                {SCROLL_SPEEDS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setScrollSpeed(opt.id);
                      setScrollPaused(false);
                    }}
                    className={`rounded px-2 py-0.5 transition-colors ${
                      scrollSpeed === opt.id
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {scrollSpeed !== 'off' && (
                <button
                  type="button"
                  onClick={() => setScrollPaused((p) => !p)}
                  className="flex items-center gap-1 rounded-md border border-rose-200/80 bg-white px-2 py-0.5 text-slate-700 hover:text-slate-900"
                >
                  {scrollPaused ? (
                    <>
                      <Play className="h-3 w-3 fill-current" />
                      <span>স্ক্রোল চালু</span>
                    </>
                  ) : (
                    <>
                      <Pause className="h-3 w-3 fill-current" />
                      <span>স্ক্রোল থামান</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <div
              ref={prompterRef}
              lang="bn"
              className="studio-scroll max-h-44 overflow-y-auto rounded-lg border border-rose-200/80 bg-white px-3.5 py-6 text-[15px] leading-relaxed text-slate-900"
            >
              {scriptLines.map((line, i) => (
                <p key={i} className="mb-3 last:mb-10">
                  {line}
                </p>
              ))}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={stopRecording}
          className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-rose-700 active:scale-[0.99]"
        >
          <Square className="h-4 w-4 fill-current" />
          <span>রেকর্ড থামান ও ব্যবহার করুন</span>
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5">
      <button
        type="button"
        onClick={startRecording}
        disabled={disabled}
        className="flex min-h-[76px] w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-4 text-sm font-semibold text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-100 active:scale-[0.99] disabled:opacity-45"
      >
        <Mic className="h-5 w-5" style={{ color: accentColor }} />
        <span>মাইক্রোফোন দিয়ে নিজের কণ্ঠ রেকর্ড করুন</span>
        <span className="text-[11px] font-normal text-slate-500">
          অটো-স্ক্রোল টেলিপ্রম্পটার চালু থাকে — সহজেই আবেগে পড়ুন
        </span>
      </button>
      <label className="flex cursor-pointer items-center gap-2 px-1 text-xs font-medium text-slate-700">
        <input
          type="checkbox"
          checked={studioRawMic}
          onChange={(e) => setStudioRawMic(e.target.checked)}
          className="h-4 w-4 rounded border-slate-300 accent-slate-900"
        />
        <span>স্টুডিও আসল কণ্ঠ মোড (১৯২kbps, কৃত্রিম অটো-গেইন বন্ধ)</span>
      </label>
      <label className="flex cursor-pointer items-center gap-2 px-1 text-xs font-medium text-slate-700">
        <input
          type="checkbox"
          checked={autoEnhance}
          onChange={(e) => setAutoEnhance(e.target.checked)}
          className="h-4 w-4 rounded border-slate-300 accent-slate-900"
        />
        <span>রেকর্ড শেষে প্রো মাস্টারিং দিন (ডি-এসার, কম্প্রেসর ও পরিষ্কার সাউন্ড)</span>
      </label>
    </div>
  );
}
