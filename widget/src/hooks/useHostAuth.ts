import { useCallback, useEffect, useRef, useState } from 'react';
import { CustomerInfo } from '../types/chat';

export interface TenantThemeConfig {
  slug: string;
  name: string;
  brand_color: string;
}

const DEFAULT_TENANTS: Record<string, TenantThemeConfig> = {
  shop: { slug: 'shop', name: 'Demo Shop', brand_color: '#6347F5' },
  bank: { slug: 'bank', name: 'Demo Bank', brand_color: '#0F766E' },
  clinic: { slug: 'clinic', name: 'Demo Clinic', brand_color: '#2563EB' },
};

function getInitialTenantSlug(): string {
  const params = new URLSearchParams(window.location.search);
  const raw = (params.get('tenant') || 'shop').trim().toLowerCase();
  return raw || 'shop';
}

interface HostAuthState {
  token: string | null;
  customer: CustomerInfo | null;
  tenantConfig: TenantThemeConfig;
  authResolved: boolean;
  authError: string | null;
  requestRefresh: () => Promise<string | null>;
}

export function useHostAuth(): HostAuthState {
  const [tenantSlug, setTenantSlug] = useState<string>(getInitialTenantSlug);
  const [tenantConfig, setTenantConfig] = useState<TenantThemeConfig>(
    () => DEFAULT_TENANTS[getInitialTenantSlug()] || DEFAULT_TENANTS.shop
  );
  const [token, setToken] = useState<string | null>(null);
  const [customer, setCustomer] = useState<CustomerInfo | null>(null);
  const [authResolved, setAuthResolved] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const pendingResolversRef = useRef<Array<(tok: string | null) => void>>([]);

  useEffect(() => {
    let active = true;
    const fallback = DEFAULT_TENANTS[tenantSlug] || DEFAULT_TENANTS.shop;
    setTenantConfig(fallback);

    fetch(`/api/client/tenant-config?tenant=${encodeURIComponent(tenantSlug)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data && typeof data.brand_color === 'string') {
          setTenantConfig({
            slug: data.slug || tenantSlug,
            name: data.name || fallback.name,
            brand_color: data.brand_color,
          });
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [tenantSlug]);

  useEffect(() => {
    const expectedOrigin = window.location.origin;

    function handleMessage(event: MessageEvent) {
      if (event.origin !== expectedOrigin) return;
      if (!event.data || typeof event.data !== 'object') return;

      if (event.data.type === 'HOST_TENANT_CHANGE') {
        if (typeof event.data.tenantSlug === 'string' && event.data.tenantSlug) {
          setTenantSlug(event.data.tenantSlug.toLowerCase());
        }
        return;
      }

      if (event.data.type === 'HOST_AUTH_TOKEN') {
        if (typeof event.data.tenantSlug === 'string' && event.data.tenantSlug) {
          setTenantSlug(event.data.tenantSlug.toLowerCase());
        }
        const nextToken =
          typeof event.data.token === 'string' && event.data.token ? event.data.token : null;
        const nextCustomer = event.data.customer ?? null;
        setToken(nextToken);
        setCustomer(nextCustomer);
        setAuthResolved(true);
        setAuthError(null);

        const resolvers = pendingResolversRef.current.splice(0);
        resolvers.forEach((resolve) => resolve(nextToken));
      }
    }

    window.addEventListener('message', handleMessage);
    window.parent.postMessage({ type: 'WIDGET_READY' }, expectedOrigin);

    return () => {
      window.removeEventListener('message', handleMessage);
    };
  }, []);

  const requestRefresh = useCallback((): Promise<string | null> => {
    return new Promise((resolve) => {
      const timeoutId = window.setTimeout(() => {
        const idx = pendingResolversRef.current.indexOf(resolve);
        if (idx !== -1) pendingResolversRef.current.splice(idx, 1);
        resolve(null);
      }, 4000);

      pendingResolversRef.current.push((tok) => {
        window.clearTimeout(timeoutId);
        resolve(tok);
      });

      window.parent.postMessage({ type: 'WIDGET_REQUEST_TOKEN' }, window.location.origin);
    });
  }, []);

  return { token, customer, tenantConfig, authResolved, authError, requestRefresh };
}
