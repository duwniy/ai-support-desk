import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { adminFetch, AdminMetrics, UnauthorizedError } from '../lib/api';

interface OverviewTabProps {
  onUnauthorized: () => void;
}

export function OverviewTab({ onUnauthorized }: OverviewTabProps) {
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadMetrics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminFetch('/api/admin/metrics', {}, onUnauthorized);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: AdminMetrics = await res.json();
      setMetrics(data);
    } catch (err) {
      if (!(err instanceof UnauthorizedError)) {
        setError('Не удалось загрузить метрики.');
      }
    } finally {
      setLoading(false);
    }
  }, [onUnauthorized]);

  useEffect(() => {
    loadMetrics();
  }, [loadMetrics]);

  const totalMsgs = metrics?.total_messages ?? 0;
  const voiceMsgs = metrics?.voice_messages ?? 0;
  const textMsgs = Math.max(totalMsgs - voiceMsgs, 0);
  const voicePct = totalMsgs > 0 ? Math.round((voiceMsgs / totalMsgs) * 100) : 0;
  const textPct = totalMsgs > 0 ? 100 - voicePct : 0;

  const assistantMsgs = metrics?.assistant_messages ?? 0;
  const refusalPct =
    assistantMsgs > 0
      ? (((metrics?.honest_refusals ?? 0) / assistantMsgs) * 100).toFixed(1)
      : '0.0';

  const kpiCards = [
    {
      label: 'Всего диалогов',
      value: metrics ? String(metrics.total_conversations) : '—',
      sub: 'за всё время',
    },
    {
      label: 'Всего сообщений',
      value: metrics ? String(metrics.total_messages) : '—',
      sub: metrics
        ? `${metrics.user_messages} от клиентов · ${metrics.assistant_messages} от ИИ`
        : 'текст и голос',
    },
    {
      label: 'Честных отказов',
      value: metrics ? String(metrics.honest_refusals) : '—',
      sub: `${refusalPct}% ответов ассистента`,
    },
    {
      label: 'Документов / чанков в БЗ',
      value: metrics ? `${metrics.kb_documents} / ${metrics.kb_chunks}` : '—',
      sub: 'обновляется при загрузке',
    },
  ];

  return (
    <section>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Обзор</h2>
          <p className="text-sm text-slate-500">Сводка по диалогам и базе знаний</p>
        </div>
        <button
          type="button"
          onClick={loadMetrics}
          disabled={loading}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-white px-3 text-sm font-medium text-slate-700 hover:bg-surface disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Обновить</span>
        </button>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpiCards.map((card) => (
          <div key={card.label} className="rounded-xl border border-line bg-white p-5">
            <div className="text-sm text-slate-500">{card.label}</div>
            <div className="mt-2 text-3xl font-bold text-slate-900">{card.value}</div>
            <div className="mt-1 text-xs text-slate-400">{card.sub}</div>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-line bg-white p-5">
          <h3 className="mb-4 font-semibold text-slate-900">Текст и голос</h3>
          <div className="space-y-4 text-sm">
            <div>
              <div className="mb-1 flex justify-between">
                <span className="text-slate-700">Текстовые сообщения</span>
                <span className="font-medium text-slate-900">
                  {textMsgs} · {textPct}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-surface">
                <div
                  className="h-2 rounded-full bg-brand transition-all"
                  style={{ width: `${textPct}%` }}
                />
              </div>
            </div>

            <div>
              <div className="mb-1 flex justify-between">
                <span className="text-slate-700">Голосовые заметки</span>
                <span className="font-medium text-slate-900">
                  {voiceMsgs} · {voicePct}%
                </span>
              </div>
              <div className="h-2 rounded-full bg-surface">
                <div
                  className="h-2 rounded-full bg-brand/50 transition-all"
                  style={{ width: `${voicePct}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-line bg-white p-5">
          <h3 className="mb-4 font-semibold text-slate-900">Структура сообщений</h3>
          <ul className="space-y-3 text-sm">
            <li className="flex justify-between">
              <span className="text-slate-600">Сообщений от клиентов</span>
              <span className="font-semibold text-slate-900">{metrics?.user_messages ?? 0}</span>
            </li>
            <li className="flex justify-between">
              <span className="text-slate-600">Ответов AI-ассистента</span>
              <span className="font-semibold text-slate-900">
                {metrics?.assistant_messages ?? 0}
              </span>
            </li>
            <li className="flex justify-between">
              <span className="text-slate-600">Честных отказов (honest_refusal)</span>
              <span className="font-semibold text-amber-700">{metrics?.honest_refusals ?? 0}</span>
            </li>
            <li className="flex justify-between">
              <span className="text-slate-600">Проиндексировано чанков в pgvector</span>
              <span className="font-semibold text-brand">{metrics?.kb_chunks ?? 0}</span>
            </li>
          </ul>
        </div>
      </div>
    </section>
  );
}
