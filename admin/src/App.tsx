import { useCallback, useState } from 'react';
import { ExternalLink, MessageSquare } from 'lucide-react';
import { ConversationsTab } from './components/ConversationsTab';
import { KnowledgeBaseTab } from './components/KnowledgeBaseTab';
import { LoginScreen } from './components/LoginScreen';
import { OverviewTab } from './components/OverviewTab';
import {
  ADMIN_EMAIL_KEY,
  ADMIN_JWT_KEY,
  ADMIN_SESSION_KEY,
  StaffSessionInfo,
} from './lib/api';

type AdminTab = 'metrics' | 'kb' | 'chats';

const TENANT_COLORS: Record<string, string> = {
  shop: '#6347F5',
  bank: '#0F766E',
  clinic: '#2563EB',
};

function decodeJwtClaims(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    return JSON.parse(atob(padded)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function loadInitialSession(): StaffSessionInfo | null {
  const token = sessionStorage.getItem(ADMIN_JWT_KEY);
  if (!token) return null;

  const claims = decodeJwtClaims(token);
  if (claims) {
    const role = claims.role === 'operator' ? 'operator' : 'admin';
    const tenantSlug = typeof claims.tenant_slug === 'string' ? claims.tenant_slug : 'shop';
    const tenantName =
      typeof claims.tenant_name === 'string'
        ? claims.tenant_name
        : tenantSlug === 'bank'
        ? 'Demo Bank'
        : tenantSlug === 'clinic'
        ? 'Demo Clinic'
        : 'Demo Shop';
    const email =
      typeof claims.email === 'string'
        ? claims.email
        : sessionStorage.getItem(ADMIN_EMAIL_KEY) || 'admin@shop.uz';
    return { token, email, role, tenant_slug: tenantSlug, tenant_name: tenantName };
  }

  try {
    const raw = sessionStorage.getItem(ADMIN_SESSION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StaffSessionInfo;
      return { ...parsed, token };
    }
  } catch {
    // ignore JSON parse issues
  }
  return null;
}

export function App() {
  const [session, setSession] = useState<StaffSessionInfo | null>(loadInitialSession);
  const [activeTab, setActiveTab] = useState<AdminTab>('metrics');

  const handleLoginSuccess = (next: StaffSessionInfo) => {
    sessionStorage.setItem(ADMIN_JWT_KEY, next.token);
    sessionStorage.setItem(ADMIN_EMAIL_KEY, next.email);
    sessionStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(next));
    setSession(next);
    setActiveTab('metrics');
  };

  const handleLogout = useCallback(() => {
    sessionStorage.removeItem(ADMIN_JWT_KEY);
    sessionStorage.removeItem(ADMIN_EMAIL_KEY);
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
    setSession(null);
  }, []);

  if (!session) {
    return <LoginScreen onLoginSuccess={handleLoginSuccess} />;
  }

  const brandColor = TENANT_COLORS[session.tenant_slug] || '#6347F5';
  const storefrontHref = `/${session.tenant_slug}`;

  const tabs: Array<{ id: AdminTab; label: string }> = [
    { id: 'metrics', label: 'Обзор' },
    { id: 'kb', label: 'База знаний' },
    { id: 'chats', label: 'Чаты клиентов' },
  ];

  return (
    <div className="min-h-screen bg-surface">
      <header className="sticky top-0 z-20 border-b border-line bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:gap-6 sm:px-6">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <span
              style={{ backgroundColor: brandColor }}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-white"
            >
              <MessageSquare className="h-4 w-4" />
            </span>
            <span className="hidden sm:inline">Chatix</span>
            <span
              style={{ backgroundColor: `${brandColor}15`, color: brandColor }}
              className="rounded-full px-2.5 py-0.5 text-xs font-bold"
            >
              {session.tenant_name}
            </span>
          </div>

          <nav className="flex h-full overflow-x-auto" role="tablist" aria-label="Разделы">
            {tabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  style={active ? { borderColor: brandColor, color: brandColor } : undefined}
                  className={`h-full whitespace-nowrap border-b-2 px-3 text-sm font-medium transition-colors sm:px-4 ${
                    active
                      ? 'font-semibold'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-2.5">
            <a
              href={storefrontHref}
              className="hidden items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-surface lg:inline-flex"
            >
              <span>Витрина {storefrontHref}</span>
              <ExternalLink className="h-3 w-3" />
            </a>
            <span className="hidden rounded-full border border-line bg-surface px-3 py-1 text-xs text-slate-700 md:inline">
              {session.email} ·{' '}
              <strong className="uppercase">{session.role}</strong>
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="h-9 rounded-lg border border-line px-3 text-sm font-medium text-slate-700 hover:bg-surface"
            >
              Выйти
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {activeTab === 'metrics' && <OverviewTab onUnauthorized={handleLogout} />}
        {activeTab === 'kb' && (
          <KnowledgeBaseTab role={session.role} onUnauthorized={handleLogout} />
        )}
        {activeTab === 'chats' && <ConversationsTab onUnauthorized={handleLogout} />}
      </main>
    </div>
  );
}

export default App;
