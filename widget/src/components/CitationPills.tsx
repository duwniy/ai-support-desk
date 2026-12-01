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
              className="inline-flex max-w-full items-center gap-1.5 rounded-[10px] border border-[#E6E0FF] bg-[#F3F0FF] px-2.5 py-1 text-left text-[12px] font-medium leading-snug text-[#5536D9] transition hover:bg-[#EAE4FF]"
            >
              <BookOpen className="h-3 w-3 shrink-0 text-[#6240F5]" />
              <span className="break-words">
                {cit.title} — {cit.section}
              </span>
              {isExpanded ? (
                <ChevronUp className="h-3 w-3 shrink-0 opacity-75" />
              ) : (
                <ChevronDown className="h-3 w-3 shrink-0 opacity-75" />
              )}
            </button>
          );
        })}
      </div>
      {expandedIndex !== null && citations[expandedIndex] && (
        <div className="rounded-[10px] border border-[#EAEAEA] bg-[#FAFAFB] px-3 py-2 text-[12px] leading-relaxed text-[#52525B]">
          {citations[expandedIndex].snippet}
        </div>
      )}
    </div>
  );
}
