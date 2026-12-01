import { Lock, LogIn } from 'lucide-react';
import { ChatHeader } from './components/ChatHeader';
import { ChatInput } from './components/ChatInput';
import { MessageList } from './components/MessageList';
import { useChat } from './hooks/useChat';
import { useHostAuth } from './hooks/useHostAuth';

export function App() {
  const { token, customer, authResolved, authError, requestRefresh } = useHostAuth();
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
      <ChatHeader customer={customer} sseStatus={sseStatus} isAuthLocked={isAuthLocked} />

      {!isAuthLocked && (authError || error) && (
        <div className="border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700">
          {authError || error}
        </div>
      )}

      {isAuthLocked ? (
        <div className="flex flex-1 flex-col items-center justify-center bg-white px-6 text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F3F0FF] text-[#6240F5]">
            <Lock className="h-6 w-6" />
          </div>
          <h2 className="text-[16px] font-semibold text-[#171717]">
            Войдите, чтобы написать в поддержку
          </h2>
          <p className="mt-2 max-w-[280px] text-[13px] leading-relaxed text-[#737373]">
            Чат, заказы и голосовые сообщения доступны только авторизованным клиентам.
          </p>
          <span className="mt-3 rounded-full border border-[#E6E0FF] bg-[#F3F0FF] px-3 py-0.5 font-mono text-[11px] font-medium text-[#5536D9]">
            HTTP 401 Unauthorized
          </span>
          <button
            type="button"
            onClick={handleOpenHostLogin}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#6240F5] px-5 py-2.5 text-[13px] font-semibold text-white shadow-sm transition hover:bg-[#5536D9]"
          >
            <LogIn className="h-4 w-4" />
            <span>Войти в аккаунт</span>
          </button>
        </div>
      ) : (
        <>
          <MessageList
            messages={messages}
            isLoadingHistory={isLoadingHistory}
            statusLabel={statusLabel}
            fetchAuthenticatedBlobUrl={fetchAuthenticatedBlobUrl}
            requestTtsAudio={requestTtsAudio}
            onRetryMessage={retryMessage}
          />

          <ChatInput
            disabled={!token || isStreaming}
            onSendText={sendTextMessage}
            onSendVoice={sendVoiceMessage}
          />
        </>
      )}
    </div>
  );
}

export default App;
