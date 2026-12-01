import { AlertCircle, Mic, RotateCcw } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { ChatMessage } from '../types/chat';
import { AudioPlayerButton } from './AudioPlayerButton';
import { CitationPills } from './CitationPills';

interface MessageBubbleProps {
  message: ChatMessage;
  brandColor?: string;
  fetchAuthenticatedBlobUrl: (url: string) => Promise<string>;
  requestTtsAudio: (messageId: string) => Promise<string>;
  onRetryMessage: (clientMessageId: string) => Promise<void>;
}

export function MessageBubble({
  message,
  brandColor = '#6347F5',
  fetchAuthenticatedBlobUrl,
  requestTtsAudio,
  onRetryMessage,
}: MessageBubbleProps) {
  const isUser = message.role === 'user';
  const isRefusal = message.outcome === 'honest_refusal';
  const isError = message.outcome === 'error';

  return (
    <div className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
      <div
        style={isUser ? { backgroundColor: brandColor } : undefined}
        className={`max-w-[85%] break-words text-[14px] leading-[1.55] ${
          isUser
            ? 'rounded-[16px] rounded-br-[6px] bg-[#6347F5] px-4 py-2.5 text-white'
            : isRefusal
            ? 'rounded-[16px] rounded-bl-[6px] border border-slate-200 bg-slate-50 px-4 py-3 text-[#202124]'
            : isError
            ? 'rounded-[16px] rounded-bl-[6px] border border-red-200 bg-red-50 px-4 py-3 text-red-800'
            : 'rounded-[16px] rounded-bl-[6px] bg-[#F5F5F7] px-4 py-3 text-[#202124]'
        }`}
      >
        {isUser && message.input_mode === 'voice' && (
          <div className="mb-1 flex items-center gap-1 text-[11px] font-medium text-white/80">
            <Mic className="h-3 w-3" />
            <span>Голосовое сообщение</span>
          </div>
        )}
        {isRefusal && (
          <div
            style={{ color: brandColor }}
            className="mb-1.5 flex items-center gap-1.5 text-[12px] font-semibold"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>Перевод на специалиста</span>
          </div>
        )}

        {isUser ? (
          <div className="whitespace-pre-wrap break-words">{message.content}</div>
        ) : !message.content ? (
          <div className="text-[#737373]">...</div>
        ) : (
          <div className="break-words">
            <ReactMarkdown
              components={{
                p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
                ul: ({ children }) => (
                  <ul className="mb-2 list-disc space-y-1 pl-5 last:mb-0">{children}</ul>
                ),
                ol: ({ children }) => (
                  <ol className="mb-2 list-decimal space-y-1 pl-5 last:mb-0">{children}</ol>
                ),
                li: ({ children }) => <li className="leading-[1.5]">{children}</li>,
                strong: ({ children }) => (
                  <strong className="font-semibold text-[#171717]">{children}</strong>
                ),
                code: ({ children }) => (
                  <code className="rounded bg-black/5 px-1 py-0.5 font-mono text-[12.5px]">
                    {children}
                  </code>
                ),
              }}
            >
              {message.content || ''}
            </ReactMarkdown>
          </div>
        )}
      </div>

      {!isUser && message.citations.length > 0 && (
        <div className="max-w-[90%]">
          <CitationPills citations={message.citations} />
        </div>
      )}

      {isUser && message.deliveryStatus === 'failed' && (
        <button
          type="button"
          onClick={() => onRetryMessage(message.client_message_id)}
          className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-red-600 hover:text-red-700 hover:underline"
        >
          <RotateCcw className="h-3 w-3" />
          <span>Не доставлено · Повторить</span>
        </button>
      )}

      {isUser && message.deliveryStatus === 'sending' && (
        <span className="mt-1 text-[11px] text-[#737373]">Отправка...</span>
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
