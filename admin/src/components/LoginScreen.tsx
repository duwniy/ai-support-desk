import { FormEvent, useState } from 'react';
import { ExternalLink, Loader2, MessageSquare } from 'lucide-react';
import { StaffSessionInfo } from '../lib/api';

interface LoginScreenProps {
  onLoginSuccess: (session: StaffSessionInfo) => void;
}

const DEMO_STAFF = [
  {
    tenant: 'Demo Shop',
    color: '#6347F5',
    adminEmail: 'admin@shop.uz',
    operatorEmail: 'operator@shop.uz',
  },
  {
    tenant: 'Demo Bank',
    color: '#0F766E',
    adminEmail: 'admin@bank.uz',
    operatorEmail: 'operator@bank.uz',
  },
  {
    tenant: 'Demo Clinic',
    color: '#2563EB',
    adminEmail: 'admin@clinic.uz',
    operatorEmail: 'operator@clinic.uz',
  },
];

export function LoginScreen({ onLoginSuccess }: LoginScreenProps) {
  const [email, setEmail] = useState('admin@clinic.uz');
  const [password, setPassword] = useState('password123');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const performLogin = async (loginEmail: string, loginPassword: string) => {
    setError(null);
    setIsSubmitting(true);

    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail.trim(), password: loginPassword }),
      });

      if (res.status === 401) {
        setError('Неверный email или пароль. Попробуйте ещё раз.');
        return;
      }
      if (!res.ok) {
        setError(`Ошибка сервера (${res.status}). Попробуйте позже.`);
        return;
      }

      const data = await res.json();
      onLoginSuccess({
        token: data.access_token,
        email: data.email,
        role: data.role || 'admin',
        tenant_slug: data.tenant_slug || 'shop',
        tenant_name: data.tenant_name || 'Demo Shop',
      });
    } catch {
      setError('Не удалось подключиться к серверу.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await performLogin(email, password);
  };

  return (
    <section className="flex min-h-screen items-center justify-center bg-surface p-4">
      <div className="w-full max-w-md rounded-2xl border border-line bg-white p-7 shadow-sm">
        <div className="mb-2 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand text-white">
            <MessageSquare className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Chatix Staff Portal</h1>
            <p className="text-xs text-slate-500">Мульти-тенантная панель (Shop · Bank · Clinic)</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="admin-email" className="mb-1 block text-sm font-medium text-slate-800">
              Email сотрудника
            </label>
            <input
              id="admin-email"
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError(null);
              }}
              className="h-11 w-full rounded-lg border border-line bg-white px-3 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30"
            />
          </div>

          <div>
            <label htmlFor="admin-pass" className="mb-1 block text-sm font-medium text-slate-800">
              Пароль
            </label>
            <input
              id="admin-pass"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError(null);
              }}
              placeholder="••••••••"
              className="h-11 w-full rounded-lg border border-line bg-white px-3 text-sm focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand font-semibold text-white transition-colors hover:bg-brand-hover disabled:opacity-60"
          >
            {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Войти</span>
          </button>
        </form>

        {/* Quick-login matrix */}
        <div className="mt-5 border-t border-line pt-4">
          <p className="mb-2.5 text-xs font-semibold text-slate-500">
            Быстрый вход в 1 клик (пароль: password123):
          </p>
          <div className="space-y-2">
            {DEMO_STAFF.map((row) => (
              <div
                key={row.tenant}
                className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-xs"
              >
                <span style={{ color: row.color }} className="font-bold">
                  {row.tenant}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => {
                      setEmail(row.adminEmail);
                      setPassword('password123');
                      performLogin(row.adminEmail, 'password123');
                    }}
                    style={{ backgroundColor: row.color }}
                    className="rounded-lg px-2.5 py-1 font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
                  >
                    Admin
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => {
                      setEmail(row.operatorEmail);
                      setPassword('password123');
                      performLogin(row.operatorEmail, 'password123');
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
                  >
                    Operator
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Storefront links */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-500">
          <a href="/shop" className="inline-flex items-center gap-1 hover:text-slate-900">
            <span>Витрина /shop</span>
            <ExternalLink className="h-3 w-3" />
          </a>
          <span>·</span>
          <a href="/bank" className="inline-flex items-center gap-1 hover:text-slate-900">
            <span>Витрина /bank</span>
            <ExternalLink className="h-3 w-3" />
          </a>
          <span>·</span>
          <a href="/clinic" className="inline-flex items-center gap-1 hover:text-slate-900">
            <span>Витрина /clinic</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    </section>
  );
}
