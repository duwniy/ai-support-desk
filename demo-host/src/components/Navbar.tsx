import { useEffect, useRef, useState } from 'react';
import {
  Heart,
  LogIn,
  LogOut,
  Menu,
  Package,
  RefreshCw,
  Search,
  ShoppingBag,
  ShoppingCart,
  User,
  X,
} from 'lucide-react';
import { PRODUCTS, ProductItem } from '../data/products';

export interface HostOrderItem {
  sku: string;
  name: string;
  qty: number;
  price: number;
}

export interface HostOrderRecord {
  order_id: string;
  status: string;
  items: HostOrderItem[];
  total: number;
  order_date: string;
  delivered_date: string | null;
}

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
}

interface NavbarProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  selectedCategory: string | null;
  onSelectCategory: (category: string | null) => void;
  currentUser: AuthenticatedUser | null;
  orders: HostOrderRecord[];
  loadingOrders: boolean;
  onOpenLogin: () => void;
  onLogout: () => void;
  favoriteIds: string[];
  onToggleFavorite: (id: string) => void;
  cartCount: number;
}

const CATEGORIES = Array.from(new Set(PRODUCTS.map((p) => p.category)));

export function Navbar({
  searchQuery,
  onSearchChange,
  selectedCategory,
  onSelectCategory,
  currentUser,
  orders,
  loadingOrders,
  onOpenLogin,
  onLogout,
  favoriteIds,
  onToggleFavorite,
  cartCount,
}: NavbarProps) {
  const [openMenu, setOpenMenu] = useState<'catalog' | 'profile' | 'favorites' | null>(null);
  const navRef = useRef<HTMLElement | null>(null);

  const favoriteProducts: ProductItem[] = PRODUCTS.filter((p) => favoriteIds.includes(p.id));

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  return (
    <header
      ref={navRef}
      className="sticky top-0 z-40 border-b border-[#EFEFEF] bg-white/95 backdrop-blur"
    >
      <div className="mx-auto flex max-w-[1280px] items-center gap-3 px-4 py-3.5 sm:gap-5 sm:px-6">
        {/* Brand + Catalog */}
        <div className="flex shrink-0 items-center gap-3">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              onSelectCategory(null);
              onSearchChange('');
            }}
            className="flex items-center gap-2.5"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#6347F5] text-white shadow-sm">
              <ShoppingBag className="h-5 w-5" />
            </span>
            <span className="text-lg font-bold tracking-tight text-slate-900">Ozon</span>
          </a>

          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu(openMenu === 'catalog' ? null : 'catalog')}
              className="hidden items-center gap-2 rounded-xl bg-[#F3F4F6] px-3.5 py-2 text-sm font-medium text-slate-800 transition hover:bg-slate-200/80 sm:inline-flex"
            >
              <Menu className="h-4 w-4 text-slate-700" />
              <span>Каталог</span>
            </button>

            {openMenu === 'catalog' && (
              <div className="absolute left-0 top-12 w-56 rounded-2xl border border-[#EFEFEF] bg-white p-2 shadow-xl">
                <button
                  type="button"
                  onClick={() => {
                    onSelectCategory(null);
                    setOpenMenu(null);
                  }}
                  className={`flex w-full items-center rounded-xl px-3 py-2 text-left text-sm transition ${
                    selectedCategory === null
                      ? 'bg-[#F3F0FF] font-semibold text-[#6347F5]'
                      : 'text-slate-700 hover:bg-[#F3F4F6]'
                  }`}
                >
                  Все категории
                </button>
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      onSelectCategory(cat);
                      setOpenMenu(null);
                    }}
                    className={`flex w-full items-center rounded-xl px-3 py-2 text-left text-sm transition ${
                      selectedCategory === cat
                        ? 'bg-[#F3F0FF] font-semibold text-[#6347F5]'
                        : 'text-slate-700 hover:bg-[#F3F4F6]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Center Search Pill */}
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Поиск товаров..."
            className="w-full rounded-full bg-[#F3F4F6] py-2.5 pl-11 pr-9 text-sm text-slate-900 placeholder:text-slate-400 outline-none ring-2 ring-transparent transition focus:bg-white focus:ring-[#6347F5]/30"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Очистить поиск"
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Right actions */}
        <div className="relative flex shrink-0 items-center gap-2.5">
          {!currentUser && (
            <button
              type="button"
              onClick={onOpenLogin}
              className="hidden items-center gap-1.5 rounded-full bg-[#6347F5] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#5236E0] sm:inline-flex"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Войти</span>
            </button>
          )}

          {/* 1. Favorites */}
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'favorites' ? null : 'favorites')}
            aria-label="Избранное"
            className="relative flex h-10 w-10 items-center justify-center rounded-full bg-[#F3F4F6] text-slate-700 transition hover:bg-slate-200/80"
          >
            <Heart
              className={`h-5 w-5 ${favoriteIds.length > 0 ? 'fill-rose-500 text-rose-500' : ''}`}
            />
            {favoriteIds.length > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#6347F5] px-1 text-[10px] font-bold text-white">
                {favoriteIds.length}
              </span>
            )}
          </button>

          {/* 2. Profile */}
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'profile' ? null : 'profile')}
            aria-label="Профиль и заказы"
            className="relative flex h-10 w-10 items-center justify-center rounded-full bg-[#F3F4F6] text-slate-700 transition hover:bg-slate-200/80"
          >
            <User className="h-5 w-5" />
            <span
              className={`absolute bottom-0.5 right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white ${
                currentUser ? 'bg-emerald-500' : 'bg-slate-400'
              }`}
              title={currentUser ? `Вошли как ${currentUser.name}` : 'Гость'}
            />
          </button>

          {/* 3. Cart */}
          <button
            type="button"
            aria-label="Корзина"
            className="relative flex h-10 w-10 items-center justify-center rounded-full bg-[#F3F4F6] text-slate-700 transition hover:bg-slate-200/80"
          >
            <ShoppingCart className="h-5 w-5" />
            <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-500 px-1 text-[11px] font-bold text-white">
              {cartCount}
            </span>
          </button>

          {/* Favorites Popover */}
          {openMenu === 'favorites' && (
            <div className="absolute right-0 top-12 z-50 w-80 rounded-2xl border border-[#EFEFEF] bg-white p-4 shadow-xl">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  Избранное ({favoriteProducts.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setOpenMenu(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-[#F3F4F6] hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {favoriteProducts.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-500">
                  Нажмите на сердечко у товара, чтобы сохранить его здесь.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {favoriteProducts.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-3 rounded-xl bg-[#F3F4F6]/60 p-2"
                    >
                      <img
                        src={item.image}
                        alt={item.title}
                        className="h-10 w-10 rounded-lg bg-white object-contain p-1"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium text-slate-900">{item.title}</p>
                        <p className="text-xs font-bold text-[#6347F5]">{item.price}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(item.id)}
                        className="rounded-lg p-1 text-slate-400 hover:text-rose-500"
                        aria-label="Удалить из избранного"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Profile Popover */}
          {openMenu === 'profile' && (
            <div className="absolute right-0 top-12 z-50 w-[350px] max-w-[calc(100vw-2rem)] rounded-2xl border border-[#EFEFEF] bg-white p-4 shadow-2xl">
              {!currentUser ? (
                <div className="space-y-3 text-center">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#F3F4F6] text-slate-500">
                    <User className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Вы вошли как гость</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Войдите в аккаунт, чтобы просматривать заказы и пользоваться поддержкой.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onOpenLogin();
                    }}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#6347F5] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#5236E0]"
                  >
                    <LogIn className="h-4 w-4" />
                    <span>Войти в аккаунт</span>
                  </button>
                </div>
              ) : (
                <div>
                  <div className="flex items-start justify-between gap-2 border-b border-[#EFEFEF] pb-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-emerald-500" />
                        <h3 className="truncate text-sm font-bold text-slate-900">
                          {currentUser.name}
                        </h3>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {currentUser.email} • {currentUser.id}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setOpenMenu(null)}
                      className="rounded-lg p-1 text-slate-400 hover:bg-[#F3F4F6] hover:text-slate-700"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Live orders */}
                  <div className="mt-3">
                    <div className="mb-2 flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                        <Package className="h-3.5 w-3.5 text-[#6347F5]" />
                        <span>Мои заказы</span>
                      </div>
                      {loadingOrders && (
                        <span className="text-[11px] text-slate-400">Загрузка...</span>
                      )}
                    </div>

                    {orders.length === 0 ? (
                      <p className="py-2 text-xs text-slate-500">Заказов пока нет.</p>
                    ) : (
                      <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                        {orders.map((order) => (
                          <div
                            key={order.order_id}
                            className="rounded-xl border border-[#EFEFEF] bg-[#F3F4F6]/60 p-2.5"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-mono text-xs font-bold text-slate-900">
                                {order.order_id}
                              </span>
                              <span className="rounded-full bg-[#E0E7FF] px-2 py-0.5 text-[10px] font-semibold text-[#4F46E5]">
                                {order.status}
                              </span>
                            </div>
                            <ul className="mt-1 space-y-0.5 text-[11px] text-slate-600">
                              {order.items.map((item) => (
                                <li key={item.sku} className="truncate">
                                  {item.qty}× {item.name}
                                </li>
                              ))}
                            </ul>
                            <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                              <span>{order.order_date}</span>
                              <span className="font-semibold text-slate-900">
                                ${order.total.toFixed(2)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Switch account & Logout */}
                  <div className="mt-3 flex gap-2 border-t border-[#EFEFEF] pt-3">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        onOpenLogin();
                      }}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#E6E0FF] bg-[#F3F0FF] px-3 py-2 text-xs font-semibold text-[#5536D9] transition hover:bg-[#EAE4FF]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>Сменить аккаунт</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        onLogout();
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#EAEAEA] bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-red-50 hover:text-red-600"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Выйти</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
