import { useCallback, useEffect, useRef, useState } from 'react';
import { CustomerInfo } from '../types/chat';

interface HostAuthState {
  token: string | null;
  customer: CustomerInfo | null;
  authResolved: boolean;
  authError: string | null;
  requestRefresh: () => Promise<string | null>;
}

export function useHostAuth(): HostAuthState {
  const [token, setToken] = useState<string | null>(null);
  const [customer, setCustomer] = useState<CustomerInfo | null>(null);
  const [authResolved, setAuthResolved] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const pendingResolversRef = useRef<Array<(tok: string | null) => void>>([]);

  useEffect(() => {
    const expectedOrigin = window.location.origin;

    function handleMessage(event: MessageEvent) {
      if (event.origin !== expectedOrigin) return;
      if (!event.data || typeof event.data !== 'object') return;

      if (event.data.type === 'HOST_AUTH_TOKEN') {
        const nextToken = typeof event.data.token === 'string' && event.data.token ? event.data.token : null;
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

  return { token, customer, authResolved, authError, requestRefresh };
}
