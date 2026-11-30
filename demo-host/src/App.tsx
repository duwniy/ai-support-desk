import { useEffect, useRef, useState } from 'react';
import { ShoppingBag } from 'lucide-react';
import { CustomerProfileMode, CustomerSwitcher } from './components/CustomerSwitcher';
import { OrdersPanel } from './components/OrdersPanel';
import { ScenarioCards } from './components/ScenarioCards';

declare global {
  interface Window {
    __HOST_GET_SUPPORT_TOKEN__?: () => Promise<{
      token: string;
      customer: { id: string; name: string };
    }>;
    SupportWidget?: {
      open: () => void;
      close: () => void;
      reloadAuth: () => Promise<void>;
    };
  }
}

export function App() {
  const [mode, setMode] = useState<CustomerProfileMode>('cust_101');
  const modeRef = useRef<CustomerProfileMode>(mode);
  modeRef.current = mode;

  useEffect(() => {
    window.__HOST_GET_SUPPORT_TOKEN__ = async () => {
      const current = modeRef.current;
      const customerId = current === 'invalid' ? 'cust_101' : current;
      const res = await fetch('/api/host/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_id: customerId,
          invalid: current === 'invalid',
        }),
      });
      if (!res.ok) {
        throw new Error(`Token endpoint returned ${res.status}`);
      }
      return res.json();
    };
  }, []);

  const handleSelectMode = (nextMode: CustomerProfileMode) => {
    modeRef.current = nextMode;
    setMode(nextMode);
    window.SupportWidget?.reloadAuth();
  };

  const activeCustomerId = mode === 'invalid' ? 'cust_101' : mode;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-col gap-4 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-6 w-6 text-blue-600" />
            <div>
              <h1 className="text-lg font-bold text-slate-900">Demo Shop</h1>
              <p className="text-xs text-slate-500">AI Customer Support Desk Host</p>
            </div>
          </div>
          <CustomerSwitcher mode={mode} onSelect={handleSelectMode} />
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-6 py-8">
        <OrdersPanel customerId={activeCustomerId} />
        <ScenarioCards />
      </main>
    </div>
  );
}

export default App;
