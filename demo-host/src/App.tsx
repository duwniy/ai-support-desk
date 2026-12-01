import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BankAccountData, BankStorefront } from './components/BankStorefront';
import { ClinicPatientData, ClinicStorefront } from './components/ClinicStorefront';
import { FloatingActions } from './components/FloatingActions';
import { HeroCarousel } from './components/HeroCarousel';
import { DemoAccount, LoginModal } from './components/LoginModal';
import { AuthenticatedUser, HostOrderRecord, Navbar } from './components/Navbar';
import { ProductGrid } from './components/ProductGrid';
import { TenantSwitcherBar } from './components/TenantSwitcherBar';
import { PRODUCTS } from './data/products';
import { resolveTenantFromPathname, TENANT_PORTALS, TenantSlug } from './data/tenants';

interface HostAuthPayload {
  token: string;
  customer: { id: string; name: string };
  tenantSlug?: TenantSlug;
}

interface TenantAuthSession {
  token: string;
  user: AuthenticatedUser;
}

declare global {
  interface Window {
    __HOST_TENANT_SLUG__?: TenantSlug;
    __HOST_GET_SUPPORT_TOKEN__?: () => Promise<HostAuthPayload | null>;
    SupportWidget?: {
      open: () => void;
      close: () => void;
      reloadAuth: () => Promise<void>;
      setTenant?: (slug: TenantSlug) => void;
    };
  }
}

const DEMO_HOST_SERVICE_KEY =
  import.meta.env.VITE_HOST_SERVICE_KEY || 'dev-host-service-key-change-in-prod';

export function App() {
  const [tenantSlug, setTenantSlug] = useState<TenantSlug>(() =>
    resolveTenantFromPathname(window.location.pathname)
  );

  // Strictly in-memory per-tenant auth state (never localStorage or sessionStorage)
  const [sessions, setSessions] = useState<Partial<Record<TenantSlug, TenantAuthSession>>>({});
  const [chosenTenants, setChosenTenants] = useState<Partial<Record<TenantSlug, boolean>>>({});

  const [orders, setOrders] = useState<HostOrderRecord[]>([]);
  const [bankData, setBankData] = useState<BankAccountData | null>(null);
  const [clinicData, setClinicData] = useState<ClinicPatientData | null>(null);
  const [loadingDomainData, setLoadingDomainData] = useState(false);

  const [isLoginModalOpen, setIsLoginModalOpen] = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [cartCount, setCartCount] = useState<number>(2);

  const currentSession = sessions[tenantSlug] ?? null;
  const currentUser = currentSession?.user ?? null;

  const authPayloadRef = useRef<HostAuthPayload | null>(null);
  authPayloadRef.current = currentSession
    ? {
        token: currentSession.token,
        customer: { id: currentSession.user.id, name: currentSession.user.name },
        tenantSlug,
      }
    : null;

  const fetchDomainData = useCallback(async (slug: TenantSlug, customerId: string) => {
    setLoadingDomainData(true);
    try {
      if (slug === 'shop') {
        const res = await fetch(`/api/host/orders?customer_id=${encodeURIComponent(customerId)}`, {
          headers: { 'X-Host-Service-Key': DEMO_HOST_SERVICE_KEY },
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        setOrders(data.orders || []);
      } else if (slug === 'bank') {
        const res = await fetch(
          `/api/host/bank/accounts?customer_id=${encodeURIComponent(customerId)}`,
          { headers: { 'X-Host-Service-Key': DEMO_HOST_SERVICE_KEY } }
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data: BankAccountData = await res.json();
        setBankData(data);
      } else if (slug === 'clinic') {
        const res = await fetch(
          `/api/host/clinic/appointments?customer_id=${encodeURIComponent(customerId)}`,
          { headers: { 'X-Host-Service-Key': DEMO_HOST_SERVICE_KEY } }
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data: ClinicPatientData = await res.json();
        setClinicData(data);
      }
    } catch {
      if (slug === 'shop') setOrders([]);
      if (slug === 'bank') setBankData(null);
      if (slug === 'clinic') setClinicData(null);
    } finally {
      setLoadingDomainData(false);
    }
  }, []);

  // Sync window.__HOST_TENANT_SLUG__, document.title, and widget tenant on route changes
  useEffect(() => {
    window.__HOST_TENANT_SLUG__ = tenantSlug;
    document.title = TENANT_PORTALS[tenantSlug].brandName;
    window.SupportWidget?.setTenant?.(tenantSlug);
    window.SupportWidget?.reloadAuth();

    if (!sessions[tenantSlug] && !chosenTenants[tenantSlug]) {
      setIsLoginModalOpen(true);
    } else {
      setIsLoginModalOpen(false);
    }
  }, [tenantSlug, sessions, chosenTenants]);

  // Fetch domain data whenever active tenant + user changes
  useEffect(() => {
    if (currentUser) {
      fetchDomainData(tenantSlug, currentUser.id);
    }
  }, [tenantSlug, currentUser, fetchDomainData]);

  // Browser back/forward route sync + widget token bridge
  useEffect(() => {
    window.__HOST_GET_SUPPORT_TOKEN__ = async () => {
      return authPayloadRef.current;
    };

    const handlePopState = () => {
      setTenantSlug(resolveTenantFromPathname(window.location.pathname));
    };

    const handleWidgetOpenLogin = () => {
      setIsLoginModalOpen(true);
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('support-widget:open-login', handleWidgetOpenLogin);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('support-widget:open-login', handleWidgetOpenLogin);
    };
  }, []);

  const handleNavigateTenant = (nextSlug: TenantSlug) => {
    const targetRoute = TENANT_PORTALS[nextSlug].route;
    if (window.location.pathname !== targetRoute) {
      window.history.pushState({}, '', targetRoute);
    }
    setTenantSlug(nextSlug);
  };

  const handleLoginSuccess = async (account: DemoAccount) => {
    setIsLoggingIn(true);
    try {
      const res = await fetch('/api/host/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_id: account.customerId,
          tenant_slug: tenantSlug,
          invalid: false,
        }),
      });
      if (!res.ok) {
        throw new Error(`Token endpoint returned ${res.status}`);
      }
      const data: HostAuthPayload = await res.json();
      const user: AuthenticatedUser = {
        id: data.customer.id,
        name: data.customer.name || account.displayName,
        email: account.email,
      };
      authPayloadRef.current = {
        token: data.token,
        customer: { id: user.id, name: user.name },
        tenantSlug,
      };
      setSessions((prev) => ({ ...prev, [tenantSlug]: { token: data.token, user } }));
      setChosenTenants((prev) => ({ ...prev, [tenantSlug]: true }));
      setIsLoginModalOpen(false);

      await Promise.all([
        fetchDomainData(tenantSlug, user.id),
        window.SupportWidget?.reloadAuth() ?? Promise.resolve(),
      ]);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleContinueAsGuest = () => {
    authPayloadRef.current = null;
    setSessions((prev) => {
      const next = { ...prev };
      delete next[tenantSlug];
      return next;
    });
    setChosenTenants((prev) => ({ ...prev, [tenantSlug]: true }));
    setIsLoginModalOpen(false);
    window.SupportWidget?.reloadAuth();
  };

  const handleLogout = () => {
    authPayloadRef.current = null;
    setSessions((prev) => {
      const next = { ...prev };
      delete next[tenantSlug];
      return next;
    });
    if (tenantSlug === 'shop') setOrders([]);
    if (tenantSlug === 'bank') setBankData(null);
    if (tenantSlug === 'clinic') setClinicData(null);
    window.SupportWidget?.reloadAuth();
  };

  const handleToggleFavorite = (id: string) => {
    setFavoriteIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleAddToCart = () => {
    setCartCount((prev) => prev + 1);
  };

  const handleScrollToProducts = () => {
    document.getElementById('popular-products')?.scrollIntoView({ behavior: 'smooth' });
  };

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return PRODUCTS.filter((p) => {
      const matchesCategory = !selectedCategory || p.category === selectedCategory;
      const matchesSearch =
        !q || p.title.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
      return matchesCategory && matchesSearch;
    });
  }, [searchQuery, selectedCategory]);

  const hasActiveFilters = Boolean(searchQuery.trim() || selectedCategory);

  return (
    <div id="top" className="min-h-screen bg-white">
      <TenantSwitcherBar activeTenant={tenantSlug} onNavigateTenant={handleNavigateTenant} />

      {tenantSlug === 'shop' && (
        <div className="pb-24">
          <Navbar
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
            currentUser={currentUser}
            orders={orders}
            loadingOrders={loadingDomainData}
            onOpenLogin={() => setIsLoginModalOpen(true)}
            onLogout={handleLogout}
            favoriteIds={favoriteIds}
            onToggleFavorite={handleToggleFavorite}
            cartCount={cartCount}
          />

          <main className="mx-auto max-w-[1280px] space-y-10 px-4 py-6 sm:px-6">
            <HeroCarousel onShopClick={handleScrollToProducts} />
            <ProductGrid
              products={filteredProducts}
              favoriteIds={favoriteIds}
              onToggleFavorite={handleToggleFavorite}
              onAddToCart={handleAddToCart}
              onResetFilters={() => {
                setSearchQuery('');
                setSelectedCategory(null);
              }}
              hasActiveFilters={hasActiveFilters}
            />
          </main>

          <FloatingActions favoriteIds={favoriteIds} onToggleFavorite={handleToggleFavorite} />
        </div>
      )}

      {tenantSlug === 'bank' && (
        <BankStorefront
          currentUser={currentUser}
          accountData={bankData}
          loadingData={loadingDomainData}
          onRefresh={() => currentUser && fetchDomainData('bank', currentUser.id)}
          onOpenLogin={() => setIsLoginModalOpen(true)}
          onLogout={handleLogout}
          onOpenChat={() => window.SupportWidget?.open()}
        />
      )}

      {tenantSlug === 'clinic' && (
        <ClinicStorefront
          currentUser={currentUser}
          patientData={clinicData}
          loadingData={loadingDomainData}
          onRefresh={() => currentUser && fetchDomainData('clinic', currentUser.id)}
          onOpenLogin={() => setIsLoginModalOpen(true)}
          onLogout={handleLogout}
          onOpenChat={() => window.SupportWidget?.open()}
        />
      )}

      <LoginModal
        tenantSlug={tenantSlug}
        isOpen={isLoginModalOpen}
        canDismiss={Boolean(chosenTenants[tenantSlug] || currentUser)}
        isSubmitting={isLoggingIn}
        onLoginSuccess={handleLoginSuccess}
        onContinueAsGuest={handleContinueAsGuest}
        onClose={() => setIsLoginModalOpen(false)}
      />
    </div>
  );
}

export default App;
