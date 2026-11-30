import { useEffect, useState } from 'react';
import { Package } from 'lucide-react';

interface OrderItem {
  sku: string;
  name: string;
  qty: number;
  price: number;
}

interface OrderRecord {
  order_id: string;
  status: string;
  items: OrderItem[];
  total: number;
  order_date: string;
  delivered_date: string | null;
}

interface OrdersPanelProps {
  customerId: string;
}

const DEMO_HOST_SERVICE_KEY =
  import.meta.env.VITE_HOST_SERVICE_KEY || 'dev-host-service-key-change-in-prod';

export function OrdersPanel({ customerId }: OrdersPanelProps) {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const res = await fetch(`/api/host/orders?customer_id=${encodeURIComponent(customerId)}`, {
          headers: { 'X-Host-Service-Key': DEMO_HOST_SERVICE_KEY },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (!cancelled) setOrders(data.orders || []);
      } catch {
        if (!cancelled) setOrders([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [customerId]);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Package className="h-5 w-5 text-blue-600" />
          <h2 className="text-base font-semibold">Orders for {customerId}</h2>
        </div>
        {loading && <span className="text-xs text-slate-500">Loading...</span>}
      </div>

      {orders.length === 0 ? (
        <p className="text-sm text-slate-500">No orders found.</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {orders.map((order) => (
            <div key={order.order_id} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between">
                <span className="font-mono text-sm font-semibold">{order.order_id}</span>
                <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800">
                  {order.status}
                </span>
              </div>
              <ul className="mt-2 space-y-1 text-xs text-slate-600">
                {order.items.map((item) => (
                  <li key={item.sku}>
                    {item.qty}x {item.name} (${item.price.toFixed(2)})
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-2 text-xs text-slate-500">
                <span>Ordered: {order.order_date}</span>
                <span className="font-semibold text-slate-900">Total: ${order.total.toFixed(2)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
