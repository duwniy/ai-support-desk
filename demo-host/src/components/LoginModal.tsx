import { FormEvent, useState } from 'react';
import { Lock, ShoppingBag, X } from 'lucide-react';

export interface DemoAccount {
  email: string;
  password: string;
  customerId: 'cust_101' | 'cust_102';
  displayName: string;
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    email: 'alice@demo.uz',
    password: 'demo123',
    customerId: 'cust_101',
    displayName: 'Алиса',
  },
  {
    email: 'bob@demo.uz',
    password: 'demo123',
    customerId: 'cust_102',
    displayName: 'Боб',
  },
];

interface LoginModalProps {
  isOpen: boolean;
  canDismiss: boolean;
  isSubmitting: boolean;
  onLoginSuccess: (account: DemoAccount) => Promise<void>;
  onContinueAsGuest: () => void;
  onClose: () => void;
}

export function LoginModal({
  isOpen,
  canDismiss,
  isSubmitting,
  onLoginSuccess,
  onContinueAsGuest,
  onClose,
}: LoginModalProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const normalizedEmail = email.trim().toLowerCase();
    const matched = DEMO_ACCOUNTS.find(
      (acc) => acc.email === normalizedEmail && acc.password === password
    );

    if (!matched) {
      setError('Неверный email или пароль');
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

  const handleQuickFill = (account: DemoAccount) => {
    setEmail(account.email);
    setPassword(account.password);
    setError(null);
  };

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]">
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
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F3F0FF] text-[#6347F5]">
            <ShoppingBag className="h-6 w-6" />
          </div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">Вход в аккаунт</h2>
          <p className="mt-1 text-sm text-slate-500">
            Войдите, чтобы видеть заказы и писать в поддержку
          </p>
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
              placeholder="alice@demo.uz"
              className="w-full rounded-xl border border-[#EAEAEA] bg-[#FAFAFB] px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#6347F5] focus:bg-white"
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
              className="w-full rounded-xl border border-[#EAEAEA] bg-[#FAFAFB] px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#6347F5] focus:bg-white"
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
            className="w-full rounded-xl bg-[#6347F5] py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#5236E0] disabled:opacity-60"
          >
            {isSubmitting ? 'Вход...' : 'Войти'}
          </button>
        </form>

        {/* Quick-fill demo account pills */}
        <div className="mt-4">
          <p className="mb-2 text-center text-[11px] font-medium text-slate-400">
            Быстрое заполнение для демо:
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.customerId}
                type="button"
                onClick={() => handleQuickFill(acc)}
                className="rounded-full border border-[#E6E0FF] bg-[#F3F0FF] px-3 py-1 text-xs font-semibold text-[#5536D9] transition hover:bg-[#EAE4FF]"
              >
                {acc.displayName} ({acc.customerId})
              </button>
            ))}
          </div>
        </div>

        {/* Divider */}
        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-[#EFEFEF]" />
          <span className="text-xs text-slate-400">или</span>
          <div className="h-px flex-1 bg-[#EFEFEF]" />
        </div>

        {/* Guest button */}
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
