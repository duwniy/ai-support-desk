import { useEffect, useRef } from 'react';
import { Loader2 } from 'lucide-react';
import { TenantThemeConfig } from '../hooks/useHostAuth';
import { ChatMessage } from '../types/chat';
import { MessageBubble } from './MessageBubble';

interface MessageListProps {
  messages: ChatMessage[];
  tenantConfig: TenantThemeConfig;
  isLoadingHistory: boolean;
  statusLabel: string | null;
  fetchAuthenticatedBlobUrl: (url: string) => Promise<string>;
  requestTtsAudio: (messageId: string) => Promise<string>;
  onRetryMessage: (clientMessageId: string) => Promise<void>;
}

const EMPTY_HINTS: Record<string, string> = {
  shop: 'Спросите про доставку, возврат, гарантию или статус ваших заказов — текстом или голосом.',
  bank: 'Спросите про баланс карт, тарифы, переводы P2P, вклады или кэшбэк — текстом или голосом.',
  clinic: 'Спросите про ваши записи к врачам, готовность анализов, подготовку к УЗИ или ДМС — текстом или голосом.',
};

export function MessageList({
  messages,
  tenantConfig,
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
        <Loader2
          style={{ color: tenantConfig.brand_color }}
          className="mr-2 h-4 w-4 animate-spin"
        />
        Загрузка истории...
      </div>
    );
  }

  return (
    <div className="flex-1 space-y-4 overflow-y-auto overflow-x-hidden bg-white px-4 py-5">
      {messages.length === 0 && (
        <div className="rounded-2xl border border-[#EAEAEA] bg-[#FAFAFB] px-4 py-5 text-center text-[13px] leading-relaxed text-[#737373]">
          {EMPTY_HINTS[tenantConfig.slug] || EMPTY_HINTS.shop}
        </div>
      )}

      {messages.map((msg) => (
        <MessageBubble
          key={msg.id}
          message={msg}
          brandColor={tenantConfig.brand_color}
          fetchAuthenticatedBlobUrl={fetchAuthenticatedBlobUrl}
          requestTtsAudio={requestTtsAudio}
          onRetryMessage={onRetryMessage}
        />
      ))}

      {statusLabel && (
        <div
          style={{
            backgroundColor: `${tenantConfig.brand_color}12`,
            borderColor: `${tenantConfig.brand_color}30`,
            color: tenantConfig.brand_color,
          }}
          className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[12px] font-medium"
        >
          <Loader2 className="h-3 w-3 animate-spin" />
          <span>{statusLabel}</span>
        </div>
      )}
      <div ref={bottomRef} />
    </div>
  );
}
