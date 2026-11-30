import { useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp } from 'lucide-react';
import { CitationItem } from '../types/chat';

interface CitationPillsProps {
  citations: CitationItem[];
}

export function CitationPills({ citations }: CitationPillsProps) {
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);

  if (!citations.length) return null;

  return (
    <div className="mt-2 space-y-1.5">
      <div className="flex flex-wrap gap-1.5">
        {citations.map((cit, idx) => {
          const isExpanded = expandedIndex === idx;
          return (
            <button
              key={`${cit.doc_slug}-${idx}`}
              type="button"
              onClick={() => setExpandedIndex(isExpanded ? null : idx)}
              className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-medium text-blue-700 hover:bg-blue-100"
            >
              <BookOpen className="h-3 w-3" />
              <span>
                {cit.title} — {cit.section}
              </span>
              {isExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
            </button>
          );
        })}
      </div>
      {expandedIndex !== null && citations[expandedIndex] && (
        <div className="rounded-lg border border-blue-100 bg-slate-50 p-2 text-[11px] leading-relaxed text-slate-600">
          {citations[expandedIndex].snippet}
        </div>
      )}
    </div>
  );
}
