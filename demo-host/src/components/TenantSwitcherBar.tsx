import { Building2, ExternalLink, HeartPulse, ShoppingBag } from 'lucide-react';
import { TENANT_PORTALS, TenantSlug } from '../data/tenants';

interface TenantSwitcherBarProps {
  activeTenant: TenantSlug;
  onNavigateTenant: (slug: TenantSlug) => void;
}

const TENANT_ICONS: Record<TenantSlug, typeof ShoppingBag> = {
  shop: ShoppingBag,
  bank: Building2,
  clinic: HeartPulse,
};

export function TenantSwitcherBar({ activeTenant, onNavigateTenant }: TenantSwitcherBarProps) {
  const ordered: TenantSlug[] = ['shop', 'bank', 'clinic'];

  return (
    <div className="border-b border-slate-800 bg-slate-950 text-white">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs sm:px-6">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1.5 hidden font-semibold uppercase tracking-wider text-slate-400 md:inline">
            Демо-платформы:
          </span>
          {ordered.map((slug) => {
            const cfg = TENANT_PORTALS[slug];
            const Icon = TENANT_ICONS[slug];
            const isActive = activeTenant === slug;
            return (
              <a
                key={slug}
                href={cfg.route}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigateTenant(slug);
                }}
                style={isActive ? { backgroundColor: cfg.brandColor } : undefined}
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-semibold transition ${
                  isActive
                    ? 'text-white shadow-sm'
                    : 'bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{cfg.shortLabel}</span>
              </a>
            );
          })}
        </div>

        <a
          href="/admin/"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 font-medium text-slate-200 transition hover:border-slate-500 hover:text-white"
        >
          <span>Chatix Admin (/admin/)</span>
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </div>
  );
}
