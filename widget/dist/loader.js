(function () {
  if (window.SupportWidget) return;

  var expectedOrigin = window.location.origin;
  var isOpen = false;

  function detectTenantSlug() {
    var scriptEl = document.querySelector('script[src*="/widget/loader.js"]');
    var attrTenant = scriptEl && scriptEl.getAttribute('data-tenant');
    if (attrTenant) return attrTenant.toLowerCase();
    if (window.__HOST_TENANT_SLUG__) return String(window.__HOST_TENANT_SLUG__).toLowerCase();
    var p = (window.location.pathname || '/').toLowerCase();
    if (p === '/bank' || p.indexOf('/bank/') === 0) return 'bank';
    if (p === '/clinic' || p.indexOf('/clinic/') === 0) return 'clinic';
    return 'shop';
  }

  var currentTenant = detectTenantSlug();
  var currentBrandColor =
    currentTenant === 'bank' ? '#0F766E' : currentTenant === 'clinic' ? '#2563EB' : '#6347F5';

  var container = document.createElement('div');
  container.id = 'support-widget-root';
  container.style.position = 'fixed';
  container.style.bottom = '20px';
  container.style.right = '20px';
  container.style.zIndex = '9999';
  container.style.fontFamily =
    'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

  var panel = document.createElement('div');
  panel.style.display = 'none';
  panel.style.width = '416px';
  panel.style.maxWidth = 'calc(100vw - 24px)';
  panel.style.height = '660px';
  panel.style.maxHeight = 'calc(100vh - 104px)';
  panel.style.marginBottom = '12px';
  panel.style.borderRadius = '20px';
  panel.style.overflow = 'hidden';
  panel.style.boxShadow = '0 12px 36px rgba(17, 24, 39, 0.12), 0 2px 8px rgba(17, 24, 39, 0.04)';
  panel.style.border = '1px solid #EAEAEA';
  panel.style.background = '#FFFFFF';

  var iframe = document.createElement('iframe');
  iframe.src =
    '/widget/index.html?tenant=' + encodeURIComponent(currentTenant) + '&v=' + Date.now();
  iframe.title = 'Chatix Support';
  iframe.allow = 'microphone';
  iframe.style.width = '100%';
  iframe.style.height = '100%';
  iframe.style.border = 'none';
  iframe.style.display = 'block';
  panel.appendChild(iframe);

  var button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('aria-label', 'Open Support Chat');
  button.style.width = '56px';
  button.style.height = '56px';
  button.style.borderRadius = '9999px';
  button.style.border = 'none';
  button.style.background = currentBrandColor;
  button.style.color = '#FFFFFF';
  button.style.cursor = 'pointer';
  button.style.boxShadow = '0 8px 22px rgba(17, 24, 39, 0.28)';
  button.style.display = 'flex';
  button.style.alignItems = 'center';
  button.style.justifyContent = 'center';
  button.style.marginLeft = 'auto';
  button.style.transition =
    'transform 160ms ease, background-color 160ms ease, box-shadow 160ms ease';
  button.innerHTML =
    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>';

  button.addEventListener('mouseenter', function () {
    button.style.transform = 'scale(1.05)';
  });
  button.addEventListener('mouseleave', function () {
    button.style.transform = 'scale(1)';
  });

  container.appendChild(panel);
  container.appendChild(button);
  document.body.appendChild(container);

  function applyLauncherTheme(slug) {
    var fallback =
      slug === 'bank' ? '#0F766E' : slug === 'clinic' ? '#2563EB' : '#6347F5';
    currentBrandColor = fallback;
    button.style.background = currentBrandColor;

    fetch('/api/client/tenant-config?tenant=' + encodeURIComponent(slug))
      .then(function (r) {
        return r.ok ? r.json() : null;
      })
      .then(function (cfg) {
        if (cfg && cfg.brand_color && slug === currentTenant) {
          currentBrandColor = cfg.brand_color;
          button.style.background = currentBrandColor;
        }
      })
      .catch(function () {});
  }

  applyLauncherTheme(currentTenant);

  function setOpen(nextOpen) {
    isOpen = nextOpen;
    panel.style.display = isOpen ? 'block' : 'none';
  }

  button.addEventListener('click', function () {
    setOpen(!isOpen);
  });

  async function sendHostToken() {
    if (!iframe.contentWindow) return;
    if (typeof window.__HOST_GET_SUPPORT_TOKEN__ !== 'function') {
      iframe.contentWindow.postMessage(
        { type: 'HOST_AUTH_TOKEN', token: null, customer: null, tenantSlug: currentTenant },
        expectedOrigin
      );
      return;
    }
    try {
      var auth = await window.__HOST_GET_SUPPORT_TOKEN__();
      var nextTenant =
        (auth && auth.tenantSlug) || window.__HOST_TENANT_SLUG__ || detectTenantSlug();
      if (nextTenant && nextTenant !== currentTenant) {
        currentTenant = nextTenant;
        applyLauncherTheme(currentTenant);
      }
      iframe.contentWindow.postMessage(
        {
          type: 'HOST_AUTH_TOKEN',
          token: auth && auth.token ? auth.token : null,
          customer: auth && auth.customer ? auth.customer : null,
          tenantSlug: currentTenant,
        },
        expectedOrigin
      );
    } catch (err) {
      console.error('SupportWidget failed to fetch host token:', err);
      iframe.contentWindow.postMessage(
        { type: 'HOST_AUTH_TOKEN', token: null, customer: null, tenantSlug: currentTenant },
        expectedOrigin
      );
    }
  }

  window.addEventListener('message', function (event) {
    if (event.origin !== expectedOrigin) return;
    if (!event.data || typeof event.data !== 'object') return;
    if (event.data.type === 'WIDGET_READY' || event.data.type === 'WIDGET_REQUEST_TOKEN') {
      sendHostToken();
    } else if (event.data.type === 'WIDGET_CLOSE') {
      setOpen(false);
    } else if (event.data.type === 'WIDGET_OPEN_LOGIN') {
      window.dispatchEvent(new CustomEvent('support-widget:open-login'));
    }
  });

  window.SupportWidget = {
    open: function () {
      setOpen(true);
    },
    close: function () {
      setOpen(false);
    },
    reloadAuth: function () {
      return sendHostToken();
    },
    setTenant: function (slug) {
      if (!slug) return;
      var normalized = String(slug).toLowerCase();
      currentTenant = normalized;
      applyLauncherTheme(currentTenant);
      if (iframe.contentWindow) {
        iframe.contentWindow.postMessage(
          { type: 'HOST_TENANT_CHANGE', tenantSlug: currentTenant },
          expectedOrigin
        );
      }
    },
  };
})();
