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
      className="mt-1.5 inline-flex items-center gap-1.5 rounded-[10px] border border-[#EAEAEA] bg-white px-2.5 py-1 text-[12px] font-medium text-[#52525B] transition hover:bg-[#F5F5F7] hover:text-[#171717] disabled:opacity-50"
    >
      {isLoading ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#6240F5]" />
      ) : isPlaying ? (
        <Pause className="h-3.5 w-3.5 text-[#6240F5]" />
      ) : (
        <Volume2 className="h-3.5 w-3.5 text-[#737373]" />
      )}
      <span>{isPlaying ? 'Pause' : label}</span>
    </button>
  );
}
