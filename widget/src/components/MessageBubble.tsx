import { AlertTriangle, Mic } from 'lucide-react';
import { ChatMessage } from '../types/chat';
import { AudioPlayerButton } from './AudioPlayerButton';
import { CitationPills } from './CitationPills';

interface MessageBubbleProps {
  message: ChatMessage;
  fetchAuthenticatedBlobUrl: (url: string) => Promise<string>;
  requestTtsAudio: (messageId: string) => Promise<string>;
}

export function MessageBubble({
  message,
  fetchAuthenticatedBlobUrl,
  requestTtsAudio,
}: MessageBubbleProps) {
  const isUser = message.role === 'user';
  const isRefusal = message.outcome === 'honest_refusal';
  const isError = message.outcome === 'error';

  return (
    <div className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
      <div
        className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
          isUser
            ? 'bg-blue-600 text-white'
            : isRefusal
            ? 'border border-amber-300 bg-amber-50 text-amber-950'
            : isError
            ? 'border border-red-300 bg-red-50 text-red-900'
            : 'border border-slate-200 bg-slate-100 text-slate-900'
        }`}
      >
        {isUser && message.input_mode === 'voice' && (
          <div className="mb-1 flex items-center gap-1 text-[11px] text-blue-100">
            <Mic className="h-3 w-3" />
            <span>Voice note</span>
          </div>
        )}
        {isRefusal && (
          <div className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-amber-800">
            <AlertTriangle className="h-3.5 w-3.5" />
            <span>Limited Action / Support Referral</span>
          </div>
        )}
        <div className="whitespace-pre-wrap break-words">
          {message.content || (message.role === 'assistant' ? '...' : '')}
        </div>
      </div>

      {!isUser && message.citations.length > 0 && (
        <div className="max-w-[85%]">
          <CitationPills citations={message.citations} />
        </div>
      )}

      {isUser && message.voice_audio_url && (
        <AudioPlayerButton
          label="Play recording"
          audioUrl={message.voice_audio_url}
          fetchAuthenticatedBlobUrl={fetchAuthenticatedBlobUrl}
        />
      )}

      {!isUser && message.content && message.outcome !== 'error' && (
        <AudioPlayerButton
          label={message.tts_audio_url ? 'Play audio' : 'Listen'}
          audioUrl={message.tts_audio_url}
          onEnsureAudioUrl={() => requestTtsAudio(message.id)}
          fetchAuthenticatedBlobUrl={fetchAuthenticatedBlobUrl}
        />
      )}
    </div>
  );
}
