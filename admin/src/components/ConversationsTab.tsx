import { useCallback, useEffect, useState } from 'react';
import { BookOpen, Eye, Loader2, Mic, RefreshCw } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import {
  adminFetch,
  ConversationMessage,
  ConversationSummary,
  UnauthorizedError,
} from '../lib/api';

interface ConversationsTabProps {
  onUnauthorized: () => void;
}

export function ConversationsTab({ onUnauthorized }: ConversationsTabProps) {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const loadConversations = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await adminFetch('/api/admin/conversations', {}, onUnauthorized);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: ConversationSummary[] = await res.json();
      setConversations(data);
      setSelectedId((prev) => {
        if (prev && data.some((c) => c.id === prev)) return prev;
        return data[0]?.id ?? null;
      });
    } catch (err) {
      if (!(err instanceof UnauthorizedError)) {
        console.error('Failed to load conversations', err);
      }
    } finally {
      setLoadingList(false);
    }
  }, [onUnauthorized]);

  const loadMessages = useCallback(
    async (convId: string) => {
      setLoadingMessages(true);
      try {
        const res = await adminFetch(
          `/api/admin/conversations/${convId}/messages`,
          {},
          onUnauthorized
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data: ConversationMessage[] = await res.json();
        setMessages(data);
      } catch (err) {
        if (!(err instanceof UnauthorizedError)) {
          setMessages([]);
        }
      } finally {
        setLoadingMessages(false);
      }
    },
    [onUnauthorized]
  );

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (selectedId) {
      loadMessages(selectedId);
    } else {
      setMessages([]);
    }
  }, [selectedId, loadMessages]);

  const selectedConv = conversations.find((c) => c.id === selectedId) ?? null;

  const formatTime = (iso: string | null) => {
    if (!iso) return '';
    try {
      return new Date(iso).toLocaleString('ru-RU', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <section>
      <h2 className="mb-1 text-2xl font-bold text-slate-900">Чаты клиентов</h2>
      <p className="mb-5 text-sm text-slate-500">История диалогов с AI-ассистентом</p>

      <div className="grid gap-4 lg:h-[640px] lg:grid-cols-[340px_1fr]">
        {/* Left pane: conversations list */}
        <aside className="flex max-h-[420px] min-h-0 flex-col rounded-xl border border-line bg-white lg:max-h-none">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <span className="font-semibold text-slate-900">Диалоги</span>
            <button
              type="button"
              onClick={loadConversations}
              disabled={loadingList}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line px-3 text-sm font-medium text-slate-700 hover:bg-surface disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingList ? 'animate-spin' : ''}`} />
              <span>Обновить</span>
            </button>
          </div>

          <ul className="divide-y divide-line overflow-y-auto">
            {conversations.length === 0 && !loadingList && (
              <li className="px-4 py-8 text-center text-sm text-slate-500">Диалогов пока нет.</li>
            )}
            {conversations.map((c) => {
              const active = c.id === selectedId;
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(c.id)}
                    className={`w-full px-4 py-3 text-left transition-colors hover:bg-surface ${
                      active ? 'bg-brand-soft' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">{c.customer_id}</span>
                      <span className="text-[11px] text-slate-500">{formatTime(c.updated_at)}</span>
                    </div>
                    <div className="mt-0.5 truncate text-sm text-slate-600">
                      {c.last_message_preview || 'Нет сообщений'}
                    </div>
                    <div className="mt-1 text-xs text-slate-400">{c.message_count} сообщ.</div>
                  </button>
                </li>
              );
            })}
          </ul>
        </aside>

        {/* Right pane: read-only transcript */}
        <div className="flex h-[560px] min-h-0 flex-col rounded-xl border border-line bg-white lg:h-auto">
          <div className="flex items-center justify-between border-b border-line px-5 py-3">
            <div>
              <div className="font-semibold text-slate-900">
                {selectedConv ? `Диалог ${selectedConv.customer_id}` : 'Выберите диалог'}
              </div>
              <div className="text-xs text-slate-500">
                {selectedConv ? `${selectedConv.message_count} сообщений` : '—'}
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-slate-600">
              <Eye className="h-3.5 w-3.5" />
              <span>Только просмотр</span>
            </span>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto bg-surface/50 p-5">
            {loadingMessages ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin text-brand" />
                Загрузка сообщений...
              </div>
            ) : messages.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-500">
                {selectedConv ? 'В этом диалоге нет сообщений.' : 'Выберите диалог слева.'}
              </div>
            ) : (
              messages.map((m) => {
                const isUser = m.role === 'user';
                return (
                  <div
                    key={m.id}
                    className={`flex flex-col gap-1 ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                        isUser
                          ? 'rounded-br-sm bg-brand text-white'
                          : 'rounded-bl-sm bg-slate-100 text-slate-800'
                      }`}
                    >
                      {isUser && m.input_mode === 'voice' && (
                        <div className="mb-1.5 inline-flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-medium">
                          <Mic className="h-3 w-3" />
                          <span>Голосовое (voice)</span>
                        </div>
                      )}

                      {!isUser && m.outcome === 'honest_refusal' && (
                        <div className="mb-1.5 inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-medium text-amber-800">
                          Честный отказ (honest_refusal)
                        </div>
                      )}

                      {isUser ? (
                        <div className="whitespace-pre-wrap break-words">{m.content}</div>
                      ) : (
                        <div className="break-words">
                          <ReactMarkdown
                            components={{
                              p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
                              ul: ({ children }) => (
                                <ul className="mb-2 list-disc space-y-0.5 pl-5 last:mb-0">
                                  {children}
                                </ul>
                              ),
                              ol: ({ children }) => (
                                <ol className="mb-2 list-decimal space-y-0.5 pl-5 last:mb-0">
                                  {children}
                                </ol>
                              ),
                              li: ({ children }) => <li>{children}</li>,
                              strong: ({ children }) => (
                                <strong className="font-semibold text-slate-900">{children}</strong>
                              ),
                            }}
                          >
                            {m.content || ''}
                          </ReactMarkdown>
                        </div>
                      )}

                      {!isUser && m.citations && m.citations.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {m.citations.map((c, idx) => (
                            <span
                              key={`${c.doc_slug}-${idx}`}
                              className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-2.5 py-0.5 text-xs text-slate-600"
                            >
                              <BookOpen className="h-3 w-3 text-brand" />
                              <span>
                                {c.title} — {c.section}
                              </span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-400">
                      {isUser ? 'Клиент' : 'Ассистент'} · {formatTime(m.created_at)}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
