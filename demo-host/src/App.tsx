import { useEffect, useMemo, useRef, useState } from 'react';
import { FloatingActions } from './components/FloatingActions';
import { HeroCarousel } from './components/HeroCarousel';
import { DemoAccount, LoginModal } from './components/LoginModal';
import { AuthenticatedUser, HostOrderRecord, Navbar } from './components/Navbar';
import { ProductGrid } from './components/ProductGrid';
import { PRODUCTS } from './data/products';

interface HostAuthPayload {
  token: string;
  customer: { id: string; name: string };
}

declare global {
  interface Window {
    __HOST_GET_SUPPORT_TOKEN__?: () => Promise<HostAuthPayload | null>;
    SupportWidget?: {
      open: () => void;
      close: () => void;
      reloadAuth: () => Promise<void>;
    };
  }
}

const DEMO_HOST_SERVICE_KEY =
  import.meta.env.VITE_HOST_SERVICE_KEY || 'dev-host-service-key-change-in-prod';

export function App() {
  // Strictly in-memory auth state (never localStorage or sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthenticatedUser | null>(null);
  const [orders, setOrders] = useState<HostOrderRecord[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  const [isLoginModalOpen, setIsLoginModalOpen] = useState(true);
  const [hasChosenInitialMode, setHasChosenInitialMode] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [cartCount, setCartCount] = useState<number>(2);

  const authPayloadRef = useRef<HostAuthPayload | null>(null);
  authPayloadRef.current =
    authToken && currentUser
      ? { token: authToken, customer: { id: currentUser.id, name: currentUser.name } }
      : null;

  useEffect(() => {
    window.__HOST_GET_SUPPORT_TOKEN__ = async () => {
      return authPayloadRef.current;
    };

    const handleWidgetOpenLogin = () => {
      setIsLoginModalOpen(true);
    };
    window.addEventListener('support-widget:open-login', handleWidgetOpenLogin);
    return () => {
      window.removeEventListener('support-widget:open-login', handleWidgetOpenLogin);
    };
  }, []);

  const fetchOrdersForCustomer = async (customerId: string) => {
    setLoadingOrders(true);
    try {
      const res = await fetch(`/api/host/orders?customer_id=${encodeURIComponent(customerId)}`, {
        headers: { 'X-Host-Service-Key': DEMO_HOST_SERVICE_KEY },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setOrders(data.orders || []);
    } catch {
      setOrders([]);
    } finally {
      setLoadingOrders(false);
    }
  };

  const handleLoginSuccess = async (account: DemoAccount) => {
    setIsLoggingIn(true);
    try {
      const res = await fetch('/api/host/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customer_id: account.customerId, invalid: false }),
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
      };
      setAuthToken(data.token);
      setCurrentUser(user);
      setHasChosenInitialMode(true);
      setIsLoginModalOpen(false);

      await Promise.all([
        fetchOrdersForCustomer(user.id),
        window.SupportWidget?.reloadAuth() ?? Promise.resolve(),
      ]);
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleContinueAsGuest = () => {
    authPayloadRef.current = null;
    setAuthToken(null);
    setCurrentUser(null);
    setOrders([]);
    setHasChosenInitialMode(true);
    setIsLoginModalOpen(false);
    window.SupportWidget?.reloadAuth();
  };

  const handleLogout = () => {
    authPayloadRef.current = null;
    setAuthToken(null);
    setCurrentUser(null);
    setOrders([]);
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
    <div id="top" className="min-h-screen bg-white pb-24">
      <Navbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedCategory={selectedCategory}
        onSelectCategory={setSelectedCategory}
        currentUser={currentUser}
        orders={orders}
        loadingOrders={loadingOrders}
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

      <LoginModal
        isOpen={isLoginModalOpen}
        canDismiss={hasChosenInitialMode}
        isSubmitting={isLoggingIn}
        onLoginSuccess={handleLoginSuccess}
        onContinueAsGuest={handleContinueAsGuest}
        onClose={() => setIsLoginModalOpen(false)}
      />
    </div>
  );
}

export default App;
