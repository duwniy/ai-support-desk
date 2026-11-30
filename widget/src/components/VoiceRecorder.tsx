import { useEffect, useRef, useState } from 'react';
import { Mic, Send, Square } from 'lucide-react';

interface VoiceRecorderProps {
  disabled: boolean;
  onSendVoice: (blob: Blob) => Promise<void>;
}

export function VoiceRecorder({ disabled, onSendVoice }: VoiceRecorderProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const shouldSendRef = useRef(false);

  useEffect(() => {
    if (!isRecording) return;
    const interval = window.setInterval(() => {
      setSeconds((prev) => {
        if (prev + 1 >= 60) {
          stopAndSend();
          return 60;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isRecording]);

  const cleanupStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    mediaRecorderRef.current = null;
    setIsRecording(false);
    setSeconds(0);
  };

  const startRecording = async () => {
    setMicError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError('Microphone API unavailable');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      shouldSendRef.current = false;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm';
      const recorder = new MediaRecorder(stream, { mimeType });

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        const shouldSend = shouldSendRef.current;
        const blob = new Blob(chunksRef.current, { type: mimeType });
        cleanupStream();
        if (shouldSend && blob.size > 0) {
          await onSendVoice(blob);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setSeconds(0);
    } catch {
      setMicError('Microphone permission denied');
      cleanupStream();
    }
  };

  const stopAndSend = () => {
    if (!mediaRecorderRef.current || mediaRecorderRef.current.state === 'inactive') return;
    shouldSendRef.current = true;
    mediaRecorderRef.current.stop();
  };

  const cancelRecording = () => {
    if (!mediaRecorderRef.current || mediaRecorderRef.current.state === 'inactive') {
      cleanupStream();
      return;
    }
    shouldSendRef.current = false;
    mediaRecorderRef.current.stop();
  };

  const formattedTime = `00:${String(seconds).padStart(2, '0')}`;

  if (isRecording) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-700">
        <span className="h-2 w-2 animate-pulse rounded-full bg-red-600" />
        <span className="font-mono">{formattedTime}</span>
        <button
          type="button"
          onClick={cancelRecording}
          className="rounded px-1.5 py-0.5 text-slate-600 hover:bg-red-100"
          title="Cancel recording"
        >
          <Square className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={stopAndSend}
          className="rounded bg-blue-600 px-2 py-0.5 text-white hover:bg-blue-700"
          title="Send voice note"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="relative flex items-center">
      <button
        type="button"
        onClick={startRecording}
        disabled={disabled}
        title={micError || 'Record voice message'}
        className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-50"
      >
        <Mic className="h-4 w-4" />
      </button>
      {micError && (
        <span className="absolute bottom-10 right-0 whitespace-nowrap rounded bg-slate-800 px-2 py-1 text-[10px] text-white">
          {micError}
        </span>
      )}
    </div>
  );
}
