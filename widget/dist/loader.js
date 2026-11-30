(function () {
  if (window.SupportWidget) return;

  var expectedOrigin = window.location.origin;
  var isOpen = false;

  var container = document.createElement('div');
  container.id = 'support-widget-root';
  container.style.position = 'fixed';
  container.style.bottom = '20px';
  container.style.right = '20px';
  container.style.zIndex = '9999';
  container.style.fontFamily = 'system-ui, -apple-system, sans-serif';

  var panel = document.createElement('div');
  panel.style.display = 'none';
  panel.style.width = '390px';
  panel.style.maxWidth = 'calc(100vw - 32px)';
  panel.style.height = '600px';
  panel.style.maxHeight = 'calc(100vh - 100px)';
  panel.style.marginBottom = '12px';
  panel.style.borderRadius = '16px';
  panel.style.overflow = 'hidden';
  panel.style.boxShadow = '0 20px 40px rgba(15, 23, 42, 0.22)';
  panel.style.border = '1px solid #e2e8f0';
  panel.style.background = '#ffffff';

  var iframe = document.createElement('iframe');
  iframe.src = '/widget/index.html';
  iframe.title = 'AI Customer Support';
  iframe.allow = 'microphone';
  iframe.style.width = '100%';
  iframe.style.height = '100%';
  iframe.style.border = 'none';
  panel.appendChild(iframe);

  var button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('aria-label', 'Open Support Chat');
  button.style.width = '56px';
  button.style.height = '56px';
  button.style.borderRadius = '9999px';
  button.style.border = 'none';
  button.style.background = '#2563eb';
  button.style.color = '#ffffff';
  button.style.cursor = 'pointer';
  button.style.boxShadow = '0 10px 25px rgba(37, 99, 235, 0.35)';
  button.style.display = 'flex';
  button.style.alignItems = 'center';
  button.style.justifyContent = 'center';
  button.style.marginLeft = 'auto';
  button.innerHTML =
    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>';

  container.appendChild(panel);
  container.appendChild(button);
  document.body.appendChild(container);

  function setOpen(nextOpen) {
    isOpen = nextOpen;
    panel.style.display = isOpen ? 'block' : 'none';
  }

  button.addEventListener('click', function () {
    setOpen(!isOpen);
  });

  async function sendHostToken() {
    if (!iframe.contentWindow) return;
    if (typeof window.__HOST_GET_SUPPORT_TOKEN__ !== 'function') return;
    try {
      var auth = await window.__HOST_GET_SUPPORT_TOKEN__();
      if (auth && auth.token) {
        iframe.contentWindow.postMessage(
          {
            type: 'HOST_AUTH_TOKEN',
            token: auth.token,
            customer: auth.customer || null,
          },
          expectedOrigin
        );
      }
    } catch (err) {
      console.error('SupportWidget failed to fetch host token:', err);
    }
  }

  window.addEventListener('message', function (event) {
    if (event.origin !== expectedOrigin) return;
    if (!event.data || typeof event.data !== 'object') return;
    if (event.data.type === 'WIDGET_READY' || event.data.type === 'WIDGET_REQUEST_TOKEN') {
      sendHostToken();
    } else if (event.data.type === 'WIDGET_CLOSE') {
      setOpen(false);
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
  };
})();
