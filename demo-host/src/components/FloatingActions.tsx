import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Gift, Heart, Sparkles, X } from 'lucide-react';
import { PRODUCTS, TEST_SCENARIOS } from '../data/products';

interface FloatingActionsProps {
  favoriteIds: string[];
  onToggleFavorite: (id: string) => void;
}

export function FloatingActions({ favoriteIds, onToggleFavorite }: FloatingActionsProps) {
  const [openPanel, setOpenPanel] = useState<'scenarios' | 'favorites' | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const favoriteProducts = PRODUCTS.filter((p) => favoriteIds.includes(p.id));

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpenPanel(null);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleRunScenario = async (prompt: string, idx: number) => {
    window.SupportWidget?.open();
    try {
      await navigator.clipboard.writeText(prompt);
      setCopiedIdx(idx);
      window.setTimeout(() => setCopiedIdx(null), 2000);
    } catch {
      // clipboard optional
    }
  };

  return (
    <div ref={containerRef} className="fixed bottom-[88px] right-[20px] z-[9998] flex items-end gap-3">
      {/* Popover for Test Scenarios */}
      {openPanel === 'scenarios' && (
        <div className="w-80 rounded-2xl border border-[#EFEFEF] bg-white p-4 shadow-2xl">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-[#6347F5]" />
              <h3 className="text-sm font-bold text-slate-900">Demo Test Scenarios</h3>
            </div>
            <button
              type="button"
              onClick={() => setOpenPanel(null)}
              className="rounded-lg p-1 text-slate-400 hover:bg-[#F3F4F6] hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="space-y-2">
            {TEST_SCENARIOS.map((s, idx) => (
              <button
                key={s.title}
                type="button"
                onClick={() => handleRunScenario(s.prompt, idx)}
                className="flex w-full flex-col items-start rounded-xl border border-[#EFEFEF] p-2.5 text-left transition hover:border-[#6347F5]/50 hover:bg-[#F3F0FF]/50"
              >
                <div className="flex w-full items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900">{s.title}</span>
                  {copiedIdx === idx ? (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-600">
                      <Check className="h-3 w-3" /> Copied
                    </span>
                  ) : (
                    <Copy className="h-3 w-3 text-slate-400" />
                  )}
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500">{s.description}</p>
                <code className="mt-1.5 block w-full truncate rounded bg-[#F3F4F6] px-2 py-1 text-[10px] text-slate-700">
                  {s.prompt}
                </code>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Popover for Quick Favorites */}
      {openPanel === 'favorites' && (
        <div className="w-72 rounded-2xl border border-[#EFEFEF] bg-white p-4 shadow-2xl">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              Избранное ({favoriteProducts.length})
            </h3>
            <button
              type="button"
              onClick={() => setOpenPanel(null)}
              className="rounded-lg p-1 text-slate-400 hover:bg-[#F3F4F6] hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {favoriteProducts.length === 0 ? (
            <p className="py-3 text-center text-xs text-slate-500">Список избранного пуст.</p>
          ) : (
            <div className="space-y-2">
              {favoriteProducts.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-2.5 rounded-xl bg-[#F3F4F6]/60 p-2"
                >
                  <img
                    src={item.image}
                    alt={item.title}
                    className="h-9 w-9 rounded-lg bg-white object-contain p-1"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-slate-900">{item.title}</p>
                    <p className="text-xs font-bold text-[#6347F5]">{item.price}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(item.id)}
                    className="p-1 text-slate-400 hover:text-rose-500"
                    aria-label="Удалить"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Vertical white rounded pill stack directly above widget launcher */}
      <div className="flex w-[56px] flex-col items-center gap-1.5 rounded-full border border-[#EFEFEF] bg-white py-2 shadow-lg">
        <button
          type="button"
          onClick={() => setOpenPanel(openPanel === 'scenarios' ? null : 'scenarios')}
          title="Demo Test Scenarios"
          aria-label="Demo Test Scenarios"
          className={`flex h-10 w-10 items-center justify-center rounded-full transition ${
            openPanel === 'scenarios'
              ? 'bg-[#F3F0FF] text-[#6347F5]'
              : 'text-slate-600 hover:bg-[#F3F4F6] hover:text-[#6347F5]'
          }`}
        >
          <Gift className="h-5 w-5" />
        </button>

        <div className="h-px w-6 bg-[#EFEFEF]" />

        <button
          type="button"
          onClick={() => setOpenPanel(openPanel === 'favorites' ? null : 'favorites')}
          title="Избранное"
          aria-label="Избранное"
          className={`relative flex h-10 w-10 items-center justify-center rounded-full transition ${
            openPanel === 'favorites'
              ? 'bg-rose-50 text-rose-500'
              : 'text-slate-600 hover:bg-[#F3F4F6] hover:text-rose-500'
          }`}
        >
          <Heart className={`h-5 w-5 ${favoriteIds.length > 0 ? 'fill-rose-500 text-rose-500' : ''}`} />
          {favoriteIds.length > 0 && (
            <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#6347F5] px-1 text-[9px] font-bold text-white">
              {favoriteIds.length}
            </span>
          )}
        </button>
      </div>
    </div>
  );
}
