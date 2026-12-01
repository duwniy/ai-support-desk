import {
  ArrowUpRight,
  Building2,
  CreditCard,
  Landmark,
  LogIn,
  LogOut,
  MessageSquare,
  Percent,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { AuthenticatedUser } from './Navbar';

export interface BankCardItem {
  card_id: string;
  type: string;
  masked_pan: string;
  currency: string;
  balance: number;
  status: string;
  daily_limit_uzs?: number;
  cashback_categories?: string[];
}

export interface BankDepositItem {
  deposit_id: string;
  name: string;
  rate_percent: number;
  balance_uzs: number;
  maturity_date: string;
}

export interface BankTransactionItem {
  tx_id: string;
  date: string;
  merchant: string;
  amount: number;
  currency: string;
  status: string;
}

export interface BankAccountData {
  customer_id: string;
  customer_name?: string;
  cards: BankCardItem[];
  deposits: BankDepositItem[];
  recent_transactions: BankTransactionItem[];
}

interface BankStorefrontProps {
  currentUser: AuthenticatedUser | null;
  accountData: BankAccountData | null;
  loadingData: boolean;
  onRefresh: () => void;
  onOpenLogin: () => void;
  onLogout: () => void;
  onOpenChat: () => void;
}

const BANK_PRODUCTS = [
  {
    title: 'Карты Humo, Uzcard и Visa Platinum',
    badge: '0 сум выпуск',
    desc: 'Мгновенный выпуск виртуальных и пластиковых карт. Кэшбэк до 5% в супермаркетах, кафе и на АЗС.',
    icon: CreditCard,
  },
  {
    title: 'Вклад «Максимум Онлайн»',
    badge: '22% годовых',
    desc: 'Ежемесячная выплата процентов на карту, пополнение онлайн от 500 000 сум без визита в офис.',
    icon: Percent,
  },
  {
    title: 'Переводы P2P без скрытых комиссий',
    badge: 'До 50 млн сум/день',
    desc: 'Моментальные переводы между картами Humo и Uzcard, а также международные переводы Visa Direct.',
    icon: ArrowUpRight,
  },
  {
    title: 'Антифрод и защита 3-D Secure',
    badge: '24/7 мониторинг',
    desc: 'Круглосуточная защита операций, гибкие дневные лимиты и экстренная блокировка при утере карты.',
    icon: ShieldCheck,
  },
];

function formatMoney(amount: number, currency: string) {
  const formatted = new Intl.NumberFormat('ru-RU', {
    maximumFractionDigits: currency === 'USD' ? 2 : 0,
  }).format(amount);
  return currency === 'USD' ? `$${formatted}` : `${formatted} сум`;
}

export function BankStorefront({
  currentUser,
  accountData,
  loadingData,
  onRefresh,
  onOpenLogin,
  onLogout,
  onOpenChat,
}: BankStorefrontProps) {
  return (
    <div className="min-h-screen bg-slate-50 pb-24">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-emerald-900/10 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F766E] text-white shadow-sm">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-extrabold tracking-tight text-slate-900">
                  Kapital Demo Bank
                </span>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-[#0F766E]">
                  Онлайн-банк
                </span>
              </div>
              <p className="hidden text-xs text-slate-500 sm:block">
                Карты, вклады, лимиты и AI-поддержка Chatix
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenChat}
              className="hidden items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-[#0F766E] transition hover:bg-emerald-100 sm:inline-flex"
            >
              <MessageSquare className="h-4 w-4" />
              <span>Чат поддержки</span>
            </button>

            {currentUser ? (
              <div className="flex items-center gap-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-right">
                  <div className="text-xs font-bold text-slate-900">{currentUser.name}</div>
                  <div className="font-mono text-[10px] text-slate-500">{currentUser.id}</div>
                </div>
                <button
                  type="button"
                  onClick={onLogout}
                  title="Выйти"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Выйти</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenLogin}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0F766E] px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0D5F59]"
              >
                <LogIn className="h-4 w-4" />
                <span>Войти в банк</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1280px] space-y-8 px-4 py-8 sm:px-6">
        {/* Hero Banner */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0F766E] via-[#115E59] to-slate-900 p-7 text-white shadow-lg sm:p-10">
          <div className="max-w-2xl space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-emerald-100">
              <Landmark className="h-3.5 w-3.5" />
              Персональный цифровой банкинг • Ташкент
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-4xl">
              Управляйте картами, переводами и вкладами под 22% годовых
            </h1>
            <p className="text-sm leading-relaxed text-emerald-100/90 sm:text-base">
              Проверяйте баланс карт Humo, Uzcard и Visa, статус захолдированных транзакций и тарифы
              в один клик — или спросите голосом у AI-консультанта Chatix в правом нижнем углу.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              {!currentUser && (
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-[#0F766E] shadow-sm transition hover:bg-emerald-50"
                >
                  Войти под демо-клиентом
                </button>
              )}
              <button
                type="button"
                onClick={onOpenChat}
                className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20"
              >
                <MessageSquare className="h-4 w-4" />
                <span>Спросить AI-ассистента банка</span>
              </button>
            </div>
          </div>
        </section>

        {/* Authenticated Client Dashboard */}
        {currentUser ? (
          <section className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  Личный кабинет • {currentUser.name}
                </h2>
                <p className="text-xs text-slate-500">
                  Актуальные данные из банковского API (/api/host/bank/accounts)
                </p>
              </div>
              <button
                type="button"
                onClick={onRefresh}
                disabled={loadingData}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingData ? 'animate-spin' : ''}`} />
                <span>Обновить</span>
              </button>
            </div>

            {/* Cards + Deposits */}
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {accountData?.cards.map((card) => (
                <div
                  key={card.card_id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                        {card.type}
                      </span>
                      <div className="mt-1 font-mono text-sm font-semibold text-slate-700">
                        {card.masked_pan}
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        card.status === 'active'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {card.status === 'active' ? 'Активна' : 'Заморожена'}
                    </span>
                  </div>

                  <div className="mt-5">
                    <div className="text-xs text-slate-400">Доступный баланс</div>
                    <div className="mt-0.5 text-2xl font-extrabold text-slate-900">
                      {formatMoney(card.balance, card.currency)}
                    </div>
                    {card.daily_limit_uzs && (
                      <div className="mt-2 text-[11px] text-slate-500">
                        Дневной лимит: {formatMoney(card.daily_limit_uzs, 'UZS')}
                      </div>
                    )}
                    {card.cashback_categories && card.cashback_categories.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {card.cashback_categories.map((cat) => (
                          <span
                            key={cat}
                            className="rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-[#0F766E]"
                          >
                            Кэшбэк: {cat}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {accountData?.deposits.map((dep) => (
                <div
                  key={dep.deposit_id}
                  className="flex flex-col justify-between rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5 shadow-sm"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-xs font-semibold uppercase tracking-wider text-[#0F766E]">
                        Вклад • {dep.rate_percent}% годовых
                      </span>
                      <div className="mt-1 text-base font-bold text-slate-900">{dep.name}</div>
                    </div>
                    <Wallet className="h-5 w-5 text-[#0F766E]" />
                  </div>
                  <div className="mt-5">
                    <div className="text-xs text-slate-500">Сумма на вкладе</div>
                    <div className="mt-0.5 text-2xl font-extrabold text-slate-900">
                      {formatMoney(dep.balance_uzs, 'UZS')}
                    </div>
                    <div className="mt-2 text-[11px] text-slate-600">
                      Срок действия до: <strong>{dep.maturity_date}</strong>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Recent transactions */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="mb-3 text-base font-bold text-slate-900">Последние операции</h3>
              <div className="divide-y divide-slate-100">
                {(accountData?.recent_transactions || []).map((tx) => (
                  <div key={tx.tx_id} className="flex items-center justify-between py-3 text-sm">
                    <div>
                      <div className="font-semibold text-slate-900">{tx.merchant}</div>
                      <div className="text-xs text-slate-500">
                        {tx.date} • <span className="font-mono">{tx.tx_id}</span> •{' '}
                        {tx.status === 'pending_hold' ? 'Холд (в обработке)' : 'Исполнено'}
                      </div>
                    </div>
                    <div
                      className={`font-bold ${
                        tx.amount > 0 ? 'text-emerald-600' : 'text-slate-900'
                      }`}
                    >
                      {tx.amount > 0 ? '+' : ''}
                      {formatMoney(tx.amount, tx.currency)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        ) : (
          <section className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 text-center">
            <h2 className="text-base font-bold text-slate-900">
              Вы просматриваете витрину банка в гостевом режиме
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Войдите под демо-аккаунтом Азиза Рахимова или Нигоры Усмановой, чтобы увидеть карты,
              вклады и протестировать AI-помощника банка.
            </p>
            <button
              type="button"
              onClick={onOpenLogin}
              className="mt-4 rounded-xl bg-[#0F766E] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0D5F59]"
            >
              Войти в интернет-банк
            </button>
          </section>
        )}

        {/* Banking Products & Tariffs */}
        <section>
          <h2 className="mb-4 text-xl font-bold text-slate-900">Тарифы и продукты банка</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {BANK_PRODUCTS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:shadow-md"
                >
                  <div className="mb-3 flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-[#0F766E]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#0F766E]">
                      {item.badge}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
