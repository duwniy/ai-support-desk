import { FormEvent, useEffect, useState } from 'react';
import { Building2, HeartPulse, Lock, ShoppingBag, X } from 'lucide-react';
import { TENANT_PORTALS, TenantDemoAccount, TenantSlug } from '../data/tenants';

export type DemoAccount = TenantDemoAccount;

interface LoginModalProps {
  tenantSlug: TenantSlug;
  isOpen: boolean;
  canDismiss: boolean;
  isSubmitting: boolean;
  onLoginSuccess: (account: TenantDemoAccount) => Promise<void>;
  onContinueAsGuest: () => void;
  onClose: () => void;
}

const ICONS: Record<TenantSlug, typeof ShoppingBag> = {
  shop: ShoppingBag,
  bank: Building2,
  clinic: HeartPulse,
};

export function LoginModal({
  tenantSlug,
  isOpen,
  canDismiss,
  isSubmitting,
  onLoginSuccess,
  onContinueAsGuest,
  onClose,
}: LoginModalProps) {
  const portal = TENANT_PORTALS[tenantSlug];
  const Icon = ICONS[tenantSlug];

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setEmail('');
    setPassword('');
    setError(null);
  }, [tenantSlug]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const normalizedEmail = email.trim().toLowerCase();
    const matched = portal.accounts.find(
      (acc) => acc.email.toLowerCase() === normalizedEmail && acc.password === password
    );

    if (!matched) {
      setError('Неверный email или пароль для выбранной платформы');
      return;
    }

    try {
      await onLoginSuccess(matched);
      setEmail('');
      setPassword('');
    } catch {
      setError('Не удалось выполнить вход. Попробуйте ещё раз.');
    }
  };

  const handleQuickLogin = async (account: TenantDemoAccount) => {
    setEmail(account.email);
    setPassword(account.password);
    setError(null);
    try {
      await onLoginSuccess(account);
      setEmail('');
      setPassword('');
    } catch {
      setError('Не удалось выполнить вход. Попробуйте ещё раз.');
    }
  };

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]">
      <div className="relative w-full max-w-md rounded-3xl border border-[#EFEFEF] bg-white p-6 shadow-2xl sm:p-7">
        {canDismiss && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть"
            className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition hover:bg-[#F3F4F6] hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        )}

        <div className="mb-6 flex flex-col items-center text-center">
          <div
            style={{ backgroundColor: portal.brandSoftBg, color: portal.brandColor }}
            className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl"
          >
            <Icon className="h-6 w-6" />
          </div>
          <span
            style={{ backgroundColor: portal.brandSoftBg, color: portal.brandColor }}
            className="mb-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
          >
            {portal.brandName}
          </span>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">Вход в аккаунт</h2>
          <p className="mt-1 text-sm text-slate-500">{portal.loginPrompt}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label htmlFor="login-email" className="mb-1 block text-xs font-semibold text-slate-700">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError(null);
              }}
              placeholder={portal.accounts[0]?.email || 'user@demo.uz'}
              className="w-full rounded-xl border border-[#EAEAEA] bg-[#FAFAFB] px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-slate-400 focus:bg-white"
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              Пароль
            </label>
            <input
              id="login-password"
              type="password"
              required
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError(null);
              }}
              placeholder="••••••••"
              className="w-full rounded-xl border border-[#EAEAEA] bg-[#FAFAFB] px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-slate-400 focus:bg-white"
            />
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              <Lock className="h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            style={{ backgroundColor: portal.brandColor }}
            className="w-full rounded-xl py-2.5 text-sm font-semibold text-white shadow-sm transition hover:opacity-95 disabled:opacity-60"
          >
            {isSubmitting ? 'Вход...' : 'Войти'}
          </button>
        </form>

        {/* Quick one-click demo accounts */}
        <div className="mt-4">
          <p className="mb-2 text-center text-[11px] font-medium text-slate-400">
            Быстрый вход в 1 клик (пароль: demo123):
          </p>
          <div className="space-y-2">
            {portal.accounts.map((acc) => (
              <button
                key={acc.customerId}
                type="button"
                disabled={isSubmitting}
                onClick={() => handleQuickLogin(acc)}
                style={{ backgroundColor: portal.brandSoftBg }}
                className="flex w-full items-center justify-between rounded-xl border border-slate-200/80 px-3.5 py-2 text-left transition hover:opacity-90 disabled:opacity-60"
              >
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    {acc.displayName}{' '}
                    <span className="font-mono text-[11px] font-normal text-slate-500">
                      ({acc.customerId})
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600">{acc.subtitle}</div>
                </div>
                <span
                  style={{ color: portal.brandColor }}
                  className="ml-2 shrink-0 text-xs font-semibold"
                >
                  Войти →
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="my-4 flex items-center gap-3">
          <div className="h-px flex-1 bg-[#EFEFEF]" />
          <span className="text-xs text-slate-400">или</span>
          <div className="h-px flex-1 bg-[#EFEFEF]" />
        </div>

        <button
          type="button"
          onClick={onContinueAsGuest}
          disabled={isSubmitting}
          className="w-full rounded-xl border border-[#EAEAEA] bg-white py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-[#F3F4F6] disabled:opacity-60"
        >
          Продолжить как гость
        </button>
      </div>
    </div>
  );
}
