export type CustomerProfileMode =
  | 'cust_101'
  | 'cust_102'
  | 'cust_103'
  | 'cust_104'
  | 'cust_105'
  | 'invalid';

interface CustomerSwitcherProps {
  mode: CustomerProfileMode;
  onSelect: (mode: CustomerProfileMode) => void;
}

const PROFILES: Array<{ id: CustomerProfileMode; label: string; sub: string }> = [
  { id: 'cust_101', label: 'Alice Mercer (cust_101)', sub: 'Active in-transit order' },
  { id: 'cust_102', label: 'Bob Vance (cust_102)', sub: 'Delivered order' },
  { id: 'invalid', label: 'Invalid Token', sub: 'Tests 401 refresh' },
];

export function CustomerSwitcher({ mode, onSelect }: CustomerSwitcherProps) {
  return (
    <div className="flex flex-wrap gap-2">
      {PROFILES.map((p) => {
        const active = mode === p.id;
        return (
          <button
            key={p.id}
            type="button"
            onClick={() => onSelect(p.id)}
            className={`rounded-xl border px-3.5 py-2 text-left transition ${
              active
                ? p.id === 'invalid'
                  ? 'border-red-500 bg-red-50 text-red-900'
                  : 'border-blue-600 bg-blue-50 text-blue-950'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <div className="text-xs font-semibold">{p.label}</div>
            <div className="text-[11px] opacity-75">{p.sub}</div>
          </button>
        );
      })}
    </div>
  );
}
