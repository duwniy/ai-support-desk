import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiClient } from '../lib/api';
import { ParsedSSEFrame, startSSEStream } from '../lib/sseClient';
import {
  ChatMessage,
  CitationItem,
  HistoryResponse,
  MessageOutcome,
  SendMessageResponse,
  TtsResponse,
  VoiceMessageResponse,
} from '../types/chat';

interface UseChatOptions {
  token: string | null;
  authResolved: boolean;
  requestRefresh: () => Promise<string | null>;
}

export function useChat({ token, authResolved, requestRefresh }: UseChatOptions) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [isAuthLocked, setIsAuthLocked] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [statusLabel, setStatusLabel] = useState<string | null>(null);
  const [sseStatus, setSseStatus] = useState<'connecting' | 'connected' | 'reconnecting' | 'disconnected'>('disconnected');
  const [error, setError] = useState<string | null>(null);

  const tokenRef = useRef<string | null>(token);
  tokenRef.current = token;

  const messagesRef = useRef<ChatMessage[]>(messages);
  messagesRef.current = messages;

  const sendingRef = useRef(false);

  const api = useMemo(
    () => new ApiClient(() => tokenRef.current, requestRefresh),
    [requestRefresh]
  );

  const handleSSEFrame = useCallback((frame: ParsedSSEFrame) => {
    const payload = (frame.data ?? {}) as Record<string, unknown>;
    const messageId = typeof payload.message_id === 'string' ? payload.message_id : null;

    if (frame.event === 'status') {
      const label = typeof payload.label === 'string' ? payload.label : 'Working...';
      setStatusLabel(label);
      setIsStreaming(true);
      return;
    }

    if (frame.event === 'token' && messageId) {
      const delta = typeof payload.delta === 'string' ? payload.delta : '';
      setMessages((prev) => {
        const exists = prev.some((m) => m.id === messageId);
        if (!exists) {
          return [
            ...prev,
            {
              id: messageId,
              client_message_id: messageId,
              role: 'assistant',
              input_mode: 'text',
              content: delta,
              voice_audio_url: null,
              tts_audio_url: null,
              citations: [],
              outcome: null,
              created_at: new Date().toISOString(),
            },
          ];
        }
        return prev.map((m) => (m.id === messageId ? { ...m, content: m.content + delta } : m));
      });
      return;
    }

    if (frame.event === 'citations' && messageId) {
      const citations = Array.isArray(payload.citations) ? (payload.citations as CitationItem[]) : [];
      setMessages((prev) => {
        if (!prev.some((m) => m.id === messageId)) {
          return [
            ...prev,
            {
              id: messageId,
              client_message_id: messageId,
              role: 'assistant',
              input_mode: 'text',
              content: '',
              voice_audio_url: null,
              tts_audio_url: null,
              citations,
              outcome: null,
              created_at: new Date().toISOString(),
            },
          ];
        }
        return prev.map((m) => (m.id === messageId ? { ...m, citations } : m));
      });
      return;
    }

    if (frame.event === 'message_done' && messageId) {
      const content = typeof payload.content === 'string' ? payload.content : '';
      const outcome = (payload.outcome as MessageOutcome) ?? 'answered';
      setMessages((prev) => {
        if (!prev.some((m) => m.id === messageId)) {
          return [
            ...prev,
            {
              id: messageId,
              client_message_id: messageId,
              role: 'assistant',
              input_mode: 'text',
              content,
              voice_audio_url: null,
              tts_audio_url: null,
              citations: [],
              outcome,
              created_at: new Date().toISOString(),
            },
          ];
        }
        return prev.map((m) => (m.id === messageId ? { ...m, content, outcome } : m));
      });
      setStatusLabel(null);
      setIsStreaming(false);
      return;
    }

    if (frame.event === 'error' && messageId) {
      const detail = typeof payload.detail === 'string' ? payload.detail : 'An error occurred';
      setMessages((prev) => {
        if (!prev.some((m) => m.id === messageId)) {
          return [
            ...prev,
            {
              id: messageId,
              client_message_id: messageId,
              role: 'assistant',
              input_mode: 'text',
              content: detail,
              voice_audio_url: null,
              tts_audio_url: null,
              citations: [],
              outcome: 'error',
              created_at: new Date().toISOString(),
            },
          ];
        }
        return prev.map((m) => (m.id === messageId ? { ...m, content: detail, outcome: 'error' } : m));
      });
      setStatusLabel(null);
      setIsStreaming(false);
    }
  }, []);

  useEffect(() => {
    setMessages([]);
    setStatusLabel(null);
    setIsStreaming(false);
    setError(null);

    if (!authResolved) {
      setSseStatus('disconnected');
      return;
    }

    const abortController = new AbortController();

    async function init() {
      setIsLoadingHistory(true);
      try {
        // Real server-backed auth check: in Guest mode (token === null),
        // GET /api/client/history is called without Bearer token and FastAPI returns 401.
        const res = token
          ? await api.fetchWithAuth('/api/client/history', {
              signal: abortController.signal,
            })
          : await fetch('/api/client/history', {
              signal: abortController.signal,
            });

        if (res.status === 401) {
          if (!abortController.signal.aborted) {
            setIsAuthLocked(true);
            setSseStatus('disconnected');
          }
          return;
        }

        if (!res.ok) {
          throw new Error(`History request failed (${res.status})`);
        }
        const data: HistoryResponse = await res.json();
        if (!abortController.signal.aborted) {
          setIsAuthLocked(false);
          setMessages(data.messages);
        }
      } catch (err) {
        if (!abortController.signal.aborted) {
          setError(err instanceof Error ? err.message : 'Failed to load chat history');
        }
        return;
      } finally {
        if (!abortController.signal.aborted) {
          setIsLoadingHistory(false);
        }
      }

      if (!abortController.signal.aborted && tokenRef.current) {
        startSSEStream({
          url: '/api/client/stream',
          getToken: () => tokenRef.current,
          onFrame: handleSSEFrame,
          onStatusChange: setSseStatus,
          signal: abortController.signal,
        });
      }
    }

    init();
    return () => {
      abortController.abort();
    };
  }, [token, authResolved, api, handleSSEFrame]);

  const dispatchTextMessage = useCallback(
    async (clientMessageId: string, text: string) => {
      if (sendingRef.current || !tokenRef.current) return;
      sendingRef.current = true;
      setError(null);
      setIsStreaming(true);
      setStatusLabel('Sending...');
      setMessages((prev) =>
        prev.map((m) =>
          m.client_message_id === clientMessageId ? { ...m, deliveryStatus: 'sending' } : m
        )
      );

      const timeoutController = new AbortController();
      const timeoutId = window.setTimeout(() => timeoutController.abort(), 12000);

      try {
        const res = await api.fetchWithAuth('/api/client/messages', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ client_message_id: clientMessageId, text }),
          signal: timeoutController.signal,
        });

        if (!res.ok) {
          throw new Error(`Failed to send message (${res.status})`);
        }

        const data: SendMessageResponse = await res.json();
        setMessages((prev) => {
          const updated = prev.map((m) =>
            m.client_message_id === clientMessageId
              ? { ...m, id: data.user_message_id, deliveryStatus: 'sent' as const }
              : m
          );
          if (!updated.some((m) => m.id === data.assistant_message_id)) {
            updated.push({
              id: data.assistant_message_id,
              client_message_id: data.assistant_message_id,
              role: 'assistant',
              input_mode: 'text',
              content: '',
              voice_audio_url: null,
              tts_audio_url: null,
              citations: [],
              outcome: null,
              created_at: new Date().toISOString(),
            });
          }
          return updated;
        });
      } catch {
        setIsStreaming(false);
        setStatusLabel(null);
        setMessages((prev) =>
          prev.map((m) =>
            m.client_message_id === clientMessageId ? { ...m, deliveryStatus: 'failed' } : m
          )
        );
      } finally {
        window.clearTimeout(timeoutId);
        sendingRef.current = false;
      }
    },
    [api]
  );

  const sendTextMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || isStreaming || sendingRef.current || !tokenRef.current) return;

      const clientMessageId = crypto.randomUUID();
      const optimisticUserId = `temp-${clientMessageId}`;

      setMessages((prev) => [
        ...prev,
        {
          id: optimisticUserId,
          client_message_id: clientMessageId,
          role: 'user',
          input_mode: 'text',
          content: trimmed,
          voice_audio_url: null,
          tts_audio_url: null,
          citations: [],
          outcome: null,
          created_at: new Date().toISOString(),
          deliveryStatus: 'sending',
        },
      ]);

      await dispatchTextMessage(clientMessageId, trimmed);
    },
    [dispatchTextMessage, isStreaming]
  );

  const retryMessage = useCallback(
    async (clientMessageId: string) => {
      if (sendingRef.current || !tokenRef.current) return;
      const target = messagesRef.current.find(
        (m) => m.client_message_id === clientMessageId && m.deliveryStatus === 'failed'
      );
      if (!target) return;
      await dispatchTextMessage(target.client_message_id, target.content);
    },
    [dispatchTextMessage]
  );

  useEffect(() => {
    const handleOnline = async () => {
      if (!tokenRef.current) return;
      const failed = messagesRef.current.filter(
        (m) => m.role === 'user' && m.deliveryStatus === 'failed'
      );
      for (const msg of failed) {
        if (!tokenRef.current) break;
        await dispatchTextMessage(msg.client_message_id, msg.content);
      }
    };

    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
    };
  }, [dispatchTextMessage]);

  const sendVoiceMessage = useCallback(
    async (blob: Blob) => {
      if (isStreaming || !tokenRef.current) return;

      const clientMessageId = crypto.randomUUID();
      const optimisticUserId = `temp-${clientMessageId}`;

      setError(null);
      setIsStreaming(true);
      setStatusLabel('Transcribing voice note...');
      setMessages((prev) => [
        ...prev,
        {
          id: optimisticUserId,
          client_message_id: clientMessageId,
          role: 'user',
          input_mode: 'voice',
          content: 'Voice message (transcribing...)',
          voice_audio_url: null,
          tts_audio_url: null,
          citations: [],
          outcome: null,
          created_at: new Date().toISOString(),
        },
      ]);

      try {
        const formData = new FormData();
        formData.append('file', blob, 'voice.webm');
        formData.append('client_message_id', clientMessageId);

        const res = await api.fetchWithAuth('/api/client/voice', {
          method: 'POST',
          body: formData,
        });

        if (!res.ok) {
          const detail = res.status === 422 ? 'Could not recognize speech in audio.' : `Voice upload failed (${res.status})`;
          throw new Error(detail);
        }

        const data: VoiceMessageResponse = await res.json();
        setMessages((prev) => {
          const updated = prev.map((m) =>
            m.id === optimisticUserId
              ? {
                  ...m,
                  id: data.user_message_id,
                  content: data.transcript,
                  voice_audio_url: data.voice_audio_url,
                }
              : m
          );
          if (!updated.some((m) => m.id === data.assistant_message_id)) {
            updated.push({
              id: data.assistant_message_id,
              client_message_id: data.assistant_message_id,
              role: 'assistant',
              input_mode: 'text',
              content: '',
              voice_audio_url: null,
              tts_audio_url: null,
              citations: [],
              outcome: null,
              created_at: new Date().toISOString(),
            });
          }
          return updated;
        });
      } catch (err) {
        setIsStreaming(false);
        setStatusLabel(null);
        setMessages((prev) => prev.filter((m) => m.id !== optimisticUserId));
        setError(err instanceof Error ? err.message : 'Voice message failed');
      }
    },
    [api, isStreaming]
  );

  const fetchAuthenticatedBlobUrl = useCallback(
    async (url: string): Promise<string> => {
      const res = await api.fetchWithAuth(url);
      if (!res.ok) {
        throw new Error(`Audio fetch failed (${res.status})`);
      }
      const blob = await res.blob();
      return URL.createObjectURL(blob);
    },
    [api]
  );

  const requestTtsAudio = useCallback(
    async (messageId: string): Promise<string> => {
      const res = await api.fetchWithAuth(`/api/client/messages/${messageId}/tts`, {
        method: 'POST',
      });
      if (!res.ok) {
        throw new Error(`TTS generation failed (${res.status})`);
      }
      const data: TtsResponse = await res.json();
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, tts_audio_url: data.audio_url } : m))
      );
      return data.audio_url;
    },
    [api]
  );

  return {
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
  };
}
