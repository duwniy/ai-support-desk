import { Lock, LogIn } from 'lucide-react';
import { ChatHeader } from './components/ChatHeader';
import { ChatInput } from './components/ChatInput';
import { MessageList } from './components/MessageList';
import { useChat } from './hooks/useChat';
import { useHostAuth } from './hooks/useHostAuth';

export function App() {
  const { token, customer, tenantConfig, authResolved, authError, requestRefresh } = useHostAuth();
  const {
    messages,
    isLoadingHistory,
    isAuthLocked,
    isStreaming,
    statusLabel,
    sseStatus,
    error,
    sendTextMessage,
    retryMessage,
    sendVoiceMessage,
    fetchAuthenticatedBlobUrl,
    requestTtsAudio,
  } = useChat({ token, authResolved, requestRefresh });

  const handleOpenHostLogin = () => {
    window.parent.postMessage({ type: 'WIDGET_OPEN_LOGIN' }, window.location.origin);
  };

  return (
    <div className="flex h-screen flex-col bg-white">
      <ChatHeader
        customer={customer}
        tenantConfig={tenantConfig}
        sseStatus={sseStatus}
        isAuthLocked={isAuthLocked}
      />

      {!isAuthLocked && (authError || error) && (
        <div className="border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700">
          {authError || error}
        </div>
      )}

      {isAuthLocked ? (
        <div className="flex flex-1 flex-col items-center justify-center bg-white px-6 text-center">
          <div
            style={{
              backgroundColor: `${tenantConfig.brand_color}15`,
              color: tenantConfig.brand_color,
            }}
            className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl"
          >
            <Lock className="h-6 w-6" />
          </div>
          <h2 className="text-[16px] font-semibold text-[#171717]">
            Войдите, чтобы написать в {tenantConfig.name}
          </h2>
          <p className="mt-2 max-w-[280px] text-[13px] leading-relaxed text-[#737373]">
            Чат поддержки, персональные данные и голосовые сообщения доступны только после входа.
          </p>
          <span
            style={{
              backgroundColor: `${tenantConfig.brand_color}12`,
              borderColor: `${tenantConfig.brand_color}30`,
              color: tenantConfig.brand_color,
            }}
            className="mt-3 rounded-full border px-3 py-0.5 font-mono text-[11px] font-medium"
          >
            HTTP 401 Unauthorized
          </span>
          <button
            type="button"
            onClick={handleOpenHostLogin}
            style={{ backgroundColor: tenantConfig.brand_color }}
            className="mt-5 inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-[13px] font-semibold text-white shadow-sm transition hover:opacity-95"
          >
            <LogIn className="h-4 w-4" />
            <span>Войти в аккаунт</span>
          </button>
        </div>
      ) : (
        <>
          <MessageList
            messages={messages}
            tenantConfig={tenantConfig}
            isLoadingHistory={isLoadingHistory}
            statusLabel={statusLabel}
            fetchAuthenticatedBlobUrl={fetchAuthenticatedBlobUrl}
            requestTtsAudio={requestTtsAudio}
            onRetryMessage={retryMessage}
          />

          <ChatInput
            disabled={!token || isStreaming}
            brandColor={tenantConfig.brand_color}
            onSendText={sendTextMessage}
            onSendVoice={sendVoiceMessage}
          />
        </>
      )}
    </div>
  );
}

export default App;
