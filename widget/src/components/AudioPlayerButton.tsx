import { useEffect, useRef, useState } from 'react';
import { Loader2, Pause, Volume2 } from 'lucide-react';

interface AudioPlayerButtonProps {
  label: string;
  audioUrl: string | null;
  onEnsureAudioUrl?: () => Promise<string>;
  fetchAuthenticatedBlobUrl: (url: string) => Promise<string>;
}

export function AudioPlayerButton({
  label,
  audioUrl,
  onEnsureAudioUrl,
  fetchAuthenticatedBlobUrl,
}: AudioPlayerButtonProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const blobUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };
  }, []);

  const handleToggle = async () => {
    if (isPlaying && audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
      return;
    }

    if (audioRef.current && blobUrlRef.current) {
      await audioRef.current.play();
      setIsPlaying(true);
      return;
    }

    setIsLoading(true);
    try {
      const targetUrl = audioUrl || (onEnsureAudioUrl ? await onEnsureAudioUrl() : null);
      if (!targetUrl) return;

      const blobUrl = await fetchAuthenticatedBlobUrl(targetUrl);
      blobUrlRef.current = blobUrl;

      const audio = new Audio(blobUrl);
      audio.onended = () => setIsPlaying(false);
      audio.onerror = () => setIsPlaying(false);
      audioRef.current = audio;
      await audio.play();
      setIsPlaying(true);
    } catch (err) {
      console.error('Audio playback error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={isLoading}
      className="mt-1.5 inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
    >
      {isLoading ? (
        <Loader2 className="h-3 w-3 animate-spin" />
      ) : isPlaying ? (
        <Pause className="h-3 w-3" />
      ) : (
        <Volume2 className="h-3 w-3" />
      )}
      <span>{isPlaying ? 'Pause' : audioUrl ? label : label}</span>
    </button>
  );
}
