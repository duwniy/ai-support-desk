import { useCallback, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import { ConversationsTab } from './components/ConversationsTab';
import { KnowledgeBaseTab } from './components/KnowledgeBaseTab';
import { LoginScreen } from './components/LoginScreen';
import { OverviewTab } from './components/OverviewTab';
import { ADMIN_EMAIL_KEY, ADMIN_JWT_KEY } from './lib/api';

type AdminTab = 'metrics' | 'kb' | 'chats';

export function App() {
  const [token, setToken] = useState<string | null>(() => sessionStorage.getItem(ADMIN_JWT_KEY));
  const [adminEmail, setAdminEmail] = useState<string>(
    () => sessionStorage.getItem(ADMIN_EMAIL_KEY) || 'admin@demo.local'
  );
  const [activeTab, setActiveTab] = useState<AdminTab>('metrics');

  const handleLoginSuccess = (nextToken: string, email: string) => {
    sessionStorage.setItem(ADMIN_JWT_KEY, nextToken);
    sessionStorage.setItem(ADMIN_EMAIL_KEY, email);
    setToken(nextToken);
    setAdminEmail(email);
    setActiveTab('metrics');
  };

  const handleLogout = useCallback(() => {
    sessionStorage.removeItem(ADMIN_JWT_KEY);
    sessionStorage.removeItem(ADMIN_EMAIL_KEY);
    setToken(null);
  }, []);

  if (!token) {
    return <LoginScreen onLoginSuccess={handleLoginSuccess} />;
  }

  const tabs: Array<{ id: AdminTab; label: string }> = [
    { id: 'metrics', label: 'Обзор' },
    { id: 'kb', label: 'База знаний' },
    { id: 'chats', label: 'Чаты клиентов' },
  ];

  return (
    <div className="min-h-screen bg-surface">
      <header className="sticky top-0 z-20 border-b border-line bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:gap-8 sm:px-6">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-white">
              <MessageSquare className="h-4 w-4" />
            </span>
            <span className="hidden sm:inline">Chatix Admin</span>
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
                  className={`h-full whitespace-nowrap border-b-2 px-3 text-sm font-medium transition-colors sm:px-4 ${
                    active
                      ? 'border-brand text-brand'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-3">
            <span className="hidden rounded-full border border-line bg-surface px-3 py-1 text-sm text-slate-600 md:inline">
              {adminEmail}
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
        {activeTab === 'kb' && <KnowledgeBaseTab onUnauthorized={handleLogout} />}
        {activeTab === 'chats' && <ConversationsTab onUnauthorized={handleLogout} />}
      </main>
    </div>
  );
}

export default App;
