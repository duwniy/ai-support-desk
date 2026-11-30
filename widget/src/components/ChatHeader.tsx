import { X } from 'lucide-react';
import { CustomerInfo } from '../types/chat';

interface ChatHeaderProps {
  customer: CustomerInfo | null;
  sseStatus: 'connecting' | 'connected' | 'reconnecting' | 'disconnected';
}

export function ChatHeader({ customer, sseStatus }: ChatHeaderProps) {
  const statusColor =
    sseStatus === 'connected'
      ? 'bg-emerald-400'
      : sseStatus === 'reconnecting' || sseStatus === 'connecting'
      ? 'bg-amber-400'
      : 'bg-slate-400';

  return (
    <header className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-4 py-3 text-white">
      <div>
        <div className="flex items-center gap-2">
          <span className={`h-2 w-2 rounded-full ${statusColor}`} title={`Stream: ${sseStatus}`} />
          <h1 className="text-sm font-semibold">Demo Shop Support</h1>
        </div>
        <p className="text-xs text-slate-300">
          {customer ? `Signed in as ${customer.name || customer.id}` : 'Waiting for host authentication...'}
        </p>
      </div>
      <button
        type="button"
        onClick={() => window.parent.postMessage({ type: 'WIDGET_CLOSE' }, window.location.origin)}
        className="rounded-lg p-1 text-slate-300 hover:bg-slate-800 hover:text-white"
        aria-label="Close support chat"
      >
        <X className="h-4 w-4" />
      </button>
    </header>
  );
}
