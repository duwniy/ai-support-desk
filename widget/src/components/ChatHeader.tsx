import { X } from 'lucide-react';
import { CustomerInfo } from '../types/chat';

interface ChatHeaderProps {
  customer: CustomerInfo | null;
  sseStatus: 'connecting' | 'connected' | 'reconnecting' | 'disconnected';
  isAuthLocked?: boolean;
}

export function ChatHeader({ customer, sseStatus, isAuthLocked }: ChatHeaderProps) {
  const statusColor = isAuthLocked
    ? 'bg-[#D4D4D8]'
    : sseStatus === 'connected'
    ? 'bg-[#22C55E]'
    : sseStatus === 'reconnecting' || sseStatus === 'connecting'
    ? 'bg-amber-400'
    : 'bg-[#D4D4D8]';

  return (
    <header className="flex h-[66px] shrink-0 items-center justify-between border-b border-[#EEEEEE] bg-white px-5">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span
            className={`h-2 w-2 shrink-0 rounded-full ${statusColor}`}
            title={isAuthLocked ? 'Sign in required' : `Stream: ${sseStatus}`}
          />
          <h1 className="truncate text-[15px] font-semibold tracking-tight text-[#171717]">
            Chatix
          </h1>
          <span className="rounded-full bg-[#F3F0FF] px-2 py-0.5 text-[10px] font-semibold text-[#5536D9]">
            Ozon Support
          </span>
        </div>
        <p className="mt-0.5 truncate text-[12px] text-[#737373]">
          {isAuthLocked
            ? 'Гостевой режим • требуется вход'
            : customer
            ? `Signed in as ${customer.name || customer.id}`
            : 'Connecting to Ozon...'}
        </p>
      </div>
      <button
        type="button"
        onClick={() => window.parent.postMessage({ type: 'WIDGET_CLOSE' }, window.location.origin)}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#737373] transition hover:bg-[#F5F5F7] hover:text-[#171717]"
        aria-label="Close support chat"
      >
        <X className="h-4 w-4" />
      </button>
    </header>
  );
}
