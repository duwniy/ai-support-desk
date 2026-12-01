import { DragEvent, FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Lock, Trash2, Upload } from 'lucide-react';
import { adminFetch, KBDocumentItem, UnauthorizedError } from '../lib/api';

interface KnowledgeBaseTabProps {
  role: 'admin' | 'operator';
  onUnauthorized: () => void;
}

const CATEGORIES = ['general', 'returns', 'shipping', 'warranty', 'billing', 'troubleshooting'];

export function KnowledgeBaseTab({ role, onUnauthorized }: KnowledgeBaseTabProps) {
  const isAdmin = role === 'admin';
  const [docs, setDocs] = useState<KBDocumentItem[]>([]);
  const [loadingList, setLoadingList] = useState(false);

  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('general');
  const [productLine, setProductLine] = useState('general');
  const [isDragging, setIsDragging] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadDocuments = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await adminFetch('/api/admin/kb/documents', {}, onUnauthorized);
      if (res.status === 403) {
        setBanner({
          type: 'error',
          text: 'Доступ ограничен (403): войдите под аккаунтом Admin (например, admin@shop.uz).',
        });
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: KBDocumentItem[] = await res.json();
      setDocs(data);
    } catch (err) {
      if (!(err instanceof UnauthorizedError)) {
        setBanner({ type: 'error', text: 'Не удалось загрузить список документов.' });
      }
    } finally {
      setLoadingList(false);
    }
  }, [onUnauthorized]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const pickFile = (picked: File | null | undefined) => {
    if (!picked) return;
    if (!/\.(md|txt)$/i.test(picked.name)) {
      setBanner({ type: 'error', text: 'Допустимы только файлы .md и .txt' });
      return;
    }
    setBanner(null);
    setFile(picked);
  };

  const handleDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDragging(false);
    pickFile(e.dataTransfer.files?.[0]);
  };

  const handleUpload = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    if (!file) {
      setBanner({ type: 'error', text: 'Сначала выберите файл .md или .txt' });
      return;
    }

    setUploading(true);
    setBanner(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      if (title.trim()) formData.append('title', title.trim());
      formData.append('category', category);
      formData.append('product_line', productLine.trim() || 'general');

      const res = await adminFetch(
        '/api/admin/kb/upload',
        { method: 'POST', body: formData },
        onUnauthorized
      );
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.detail || `Ошибка загрузки (${res.status})`);
      }
      const created = await res.json();
      setBanner({
        type: 'success',
        text: `Документ «${created.title}» проиндексирован (${created.chunk_count} чанков).`,
      });
      setFile(null);
      setTitle('');
      setProductLine('general');
      if (fileInputRef.current) fileInputRef.current.value = '';
      await loadDocuments();
    } catch (err) {
      if (!(err instanceof UnauthorizedError)) {
        setBanner({
          type: 'error',
          text: err instanceof Error ? err.message : 'Ошибка при загрузке файла.',
        });
      }
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (doc: KBDocumentItem) => {
    if (!isAdmin) return;
    const confirmed = window.confirm(
      `Удалить документ «${doc.title}» и все его чанки (${doc.chunk_count})?`
    );
    if (!confirmed) return;

    setDeletingId(doc.id);
    setBanner(null);
    try {
      const res = await adminFetch(
        `/api/admin/kb/documents/${doc.id}`,
        { method: 'DELETE' },
        onUnauthorized
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setBanner({ type: 'success', text: `Документ «${doc.title}» удалён.` });
      await loadDocuments();
    } catch (err) {
      if (!(err instanceof UnauthorizedError)) {
        setBanner({ type: 'error', text: 'Не удалось удалить документ.' });
      }
    } finally {
      setDeletingId(null);
    }
  };

  const formatDate = (iso: string | null) => {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString('ru-RU', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <section>
      <h2 className="mb-1 text-2xl font-bold text-slate-900">База знаний</h2>
      <p className="mb-5 text-sm text-slate-500">
        Документы текущего тенанта с автоматическим разбиением на чанки и индексацией в pgvector
      </p>

      {!isAdmin && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <Lock className="h-4 w-4 shrink-0" />
          <span>
            Роль <strong>Operator</strong>: доступ только на чтение. Загрузка и удаление документов
            доступны только администраторам тенанта (<strong>Admin</strong>).
          </span>
        </div>
      )}

      {banner && (
        <div
          className={`mb-4 rounded-xl border px-4 py-3 text-sm ${
            banner.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {banner.text}
        </div>
      )}

      {isAdmin && (
        <form onSubmit={handleUpload} className="mb-4 rounded-xl border border-line bg-white p-5">
          <div className="grid gap-5 lg:grid-cols-2">
            <label
              htmlFor="kb-file"
              onDragEnter={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`flex min-h-[210px] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
                isDragging
                  ? 'border-brand bg-brand-soft'
                  : 'border-line bg-surface hover:border-brand/50'
              }`}
            >
              <Upload className="h-8 w-8 text-brand" />
              <span className="font-medium text-slate-800">
                {file ? `Выбран файл: ${file.name}` : 'Перетащите файл сюда или нажмите для выбора'}
              </span>
              <span className="text-xs text-slate-500">Форматы .md и .txt, UTF-8, до 2 МБ</span>
              <input
                ref={fileInputRef}
                id="kb-file"
                type="file"
                accept=".md,.txt"
                onChange={(e) => pickFile(e.target.files?.[0])}
                className="sr-only"
              />
            </label>

            <div className="space-y-3">
              <div>
                <label htmlFor="kb-title" className="mb-1 block text-sm font-medium text-slate-800">
                  Название <span className="font-normal text-slate-400">(необязательно)</span>
                </label>
                <input
                  id="kb-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Например, Политика возврата"
                  className="h-10 w-full rounded-lg border border-line px-3 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="kb-cat" className="mb-1 block text-sm font-medium text-slate-800">
                    Категория
                  </label>
                  <select
                    id="kb-cat"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="h-10 w-full rounded-lg border border-line bg-white px-3 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="kb-line" className="mb-1 block text-sm font-medium text-slate-800">
                    Линейка / Раздел
                  </label>
                  <input
                    id="kb-line"
                    type="text"
                    value={productLine}
                    onChange={(e) => setProductLine(e.target.value)}
                    placeholder="general"
                    className="h-10 w-full rounded-lg border border-line px-3 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={uploading || !file}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-60"
              >
                {uploading && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{uploading ? 'Генерация эмбеддингов…' : 'Загрузить и проиндексировать'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="overflow-hidden rounded-xl border border-line bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-surface text-left text-slate-500">
              <tr>
                <th className="px-5 py-3 font-medium">Документ (Title / Slug)</th>
                <th className="px-5 py-3 font-medium">Категория</th>
                <th className="px-5 py-3 font-medium">Чанков</th>
                <th className="px-5 py-3 font-medium">Обновлён</th>
                {isAdmin && <th className="px-5 py-3 text-right font-medium">Действия</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {docs.map((d) => (
                <tr key={d.id} className="hover:bg-surface/60">
                  <td className="px-5 py-3">
                    <div className="font-medium text-slate-900">{d.title}</div>
                    <div className="text-xs text-slate-500">
                      {d.slug} · {d.product_line}
                    </div>
                  </td>
                  <td className="px-5 py-3">
                    <span className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-medium text-brand">
                      {d.category}
                    </span>
                  </td>
                  <td className="px-5 py-3 font-medium text-slate-800">{d.chunk_count}</td>
                  <td className="px-5 py-3 text-slate-500">{formatDate(d.updated_at)}</td>
                  {isAdmin && (
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        disabled={deletingId === d.id}
                        onClick={() => handleDelete(d)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-300 px-3 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                      >
                        {deletingId === d.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                        <span>Удалить</span>
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!loadingList && docs.length === 0 && (
          <p className="px-5 py-8 text-center text-sm text-slate-500">
            Документов пока нет.
          </p>
        )}
      </div>
    </section>
  );
}
