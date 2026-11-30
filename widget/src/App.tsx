import { ChatHeader } from './components/ChatHeader';
import { ChatInput } from './components/ChatInput';
import { MessageList } from './components/MessageList';
import { useChat } from './hooks/useChat';
import { useHostAuth } from './hooks/useHostAuth';

export function App() {
  const { token, customer, authError, requestRefresh } = useHostAuth();
  const {
    messages,
    isLoadingHistory,
    isStreaming,
    statusLabel,
    sseStatus,
    error,
    sendTextMessage,
    sendVoiceMessage,
    fetchAuthenticatedBlobUrl,
    requestTtsAudio,
  } = useChat({ token, requestRefresh });

  return (
    <div className="flex h-screen flex-col bg-white">
      <ChatHeader customer={customer} sseStatus={sseStatus} />

      {(authError || error) && (
        <div className="border-b border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700">
          {authError || error}
        </div>
      )}

      <MessageList
        messages={messages}
        isLoadingHistory={isLoadingHistory}
        statusLabel={statusLabel}
        fetchAuthenticatedBlobUrl={fetchAuthenticatedBlobUrl}
        requestTtsAudio={requestTtsAudio}
      />

      <ChatInput
        disabled={!token || isStreaming}
        onSendText={sendTextMessage}
        onSendVoice={sendVoiceMessage}
      />
    </div>
  );
}

export default App;
