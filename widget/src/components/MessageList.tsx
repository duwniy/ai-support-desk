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
}

export function MessageList({
  messages,
  isLoadingHistory,
  statusLabel,
  fetchAuthenticatedBlobUrl,
  requestTtsAudio,
}: MessageListProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, statusLabel]);

  if (isLoadingHistory) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-slate-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading conversation...
      </div>
    );
  }

  return (
    <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
      {messages.length === 0 && (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
          Ask about shipping, returns, warranty, billing, or check your order status by text or voice.
        </div>
      )}

      {messages.map((msg) => (
        <MessageBubble
          key={msg.id}
          message={msg}
          fetchAuthenticatedBlobUrl={fetchAuthenticatedBlobUrl}
          requestTtsAudio={requestTtsAudio}
        />
      ))}

      {statusLabel && (
        <div className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600">
          <Loader2 className="h-3 w-3 animate-spin text-blue-600" />
          <span>{statusLabel}</span>
        </div>
      )}
      <div ref={bottomRef} />
    </div>
  );
}
