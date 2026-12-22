import { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import { formatBnTime } from '../utils/storyParser';

interface MicRecorderProps {
  accentColor: string;
  scriptLines: string[];
  disabled?: boolean;
  onRecorded: (blob: Blob, fileName: string) => void;
  onError: (message: string) => void;
}

/**
 * In-app Bengali microphone recorder with a compact live script teleprompter.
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
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const startTimeRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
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
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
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

      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);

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
          onRecorded(blob, `amar-voice.${ext}`);
        } else {
          onError('কণ্ঠস্বর রেকর্ড হয়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
        }
        setIsRecording(false);
        setElapsed(0);
      };

      recorder.start(500);
      recorderRef.current = recorder;
      startTimeRef.current = performance.now();
      setIsRecording(true);
      setElapsed(0);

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
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-rose-800">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-600" />
            <span>কণ্ঠস্বর রেকর্ড হচ্ছে</span>
          </div>
          <span className="text-sm font-semibold text-rose-900 tabular-nums">
            {formatBnTime(elapsed)}
          </span>
        </div>

        {/* Compact script teleprompter */}
        {scriptLines.length > 0 && (
          <div className="studio-scroll max-h-36 overflow-y-auto rounded-lg border border-rose-200/80 bg-white p-3 text-sm leading-relaxed text-slate-800">
            {scriptLines.map((line, i) => (
              <p key={i} className="mb-1.5 last:mb-0">
                {line}
              </p>
            ))}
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
    <button
      type="button"
      onClick={startRecording}
      disabled={disabled}
      className="flex min-h-[76px] w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-4 text-sm font-semibold text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-100 active:scale-[0.99] disabled:opacity-45"
    >
      <Mic className="h-5 w-5" style={{ color: accentColor }} />
      <span>মাইক্রোফোন দিয়ে নিজের কণ্ঠ রেকর্ড করুন</span>
    </button>
  );
}
