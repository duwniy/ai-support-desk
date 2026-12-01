import { useEffect, useRef } from 'react';
import { Loader2 } from 'lucide-react';
import { ChatMessage } from '../types/chat';
import { MessageBubble } from './MessageBubble';

interface MessageListProps {
  messages: ChatMessage[];
  isLoadingHistory: boolean;
  statusLabel: string | null;
  fetchAuthenticatedBlobUrl: (url: string) => Promise<string>;
  requestTtsAudio: (messageId: string) => Promise<string>;
  onRetryMessage: (clientMessageId: string) => Promise<void>;
}

export function MessageList({
  messages,
  isLoadingHistory,
  statusLabel,
  fetchAuthenticatedBlobUrl,
  requestTtsAudio,
  onRetryMessage,
}: MessageListProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, statusLabel]);

  if (isLoadingHistory) {
    return (
      <div className="flex flex-1 items-center justify-center bg-white text-[13px] text-[#737373]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#6240F5]" />
        Loading conversation...
      </div>
    );
  }

  return (
    <div className="flex-1 space-y-4 overflow-y-auto overflow-x-hidden bg-white px-4 py-5">
      {messages.length === 0 && (
        <div className="rounded-2xl border border-[#EAEAEA] bg-[#FAFAFB] px-4 py-5 text-center text-[13px] leading-relaxed text-[#737373]">
          Ask about shipping, returns, warranty, billing, or check your order status by text or voice.
        </div>
      )}

      {messages.map((msg) => (
        <MessageBubble
          key={msg.id}
          message={msg}
          fetchAuthenticatedBlobUrl={fetchAuthenticatedBlobUrl}
          requestTtsAudio={requestTtsAudio}
          onRetryMessage={onRetryMessage}
        />
      ))}

      {statusLabel && (
        <div className="inline-flex items-center gap-2 rounded-full border border-[#E6E0FF] bg-[#F3F0FF] px-3 py-1 text-[12px] font-medium text-[#5536D9]">
          <Loader2 className="h-3 w-3 animate-spin text-[#6240F5]" />
          <span>{statusLabel}</span>
        </div>
      )}
      <div ref={bottomRef} />
    </div>
  );
}
