// PWA lifecycle: service worker updates, offline state, install prompt helpers
let reloadRequested = false;

function isWebOrigin() {
  return typeof location !== 'undefined' && (location.protocol === 'https:' || location.protocol === 'http:');
}

export function initPWA({ onUpdateReady, onOfflineChange } = {}) {
  const notifyOnline = () => onOfflineChange?.(navigator.onLine === false);
  window.addEventListener('online', notifyOnline);
  window.addEventListener('offline', notifyOnline);
  notifyOnline();

  if (!('serviceWorker' in navigator) || !isWebOrigin()) return;

  const hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || !reloadRequested) return;
    reloadRequested = false;
    location.reload();
  });

  const watchWorker = (worker) => {
    if (!worker) return;
    if (worker.state === 'installed' && navigator.serviceWorker.controller) {
      onUpdateReady?.(worker);
      return;
    }
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed' && navigator.serviceWorker.controller) {
        onUpdateReady?.(worker);
      }
    });
  };

  navigator.serviceWorker.register('./sw.js', { scope: './' }).then((registration) => {
    if (registration.waiting && navigator.serviceWorker.controller) {
      onUpdateReady?.(registration.waiting);
    }
    registration.addEventListener('updatefound', () => watchWorker(registration.installing));
    let lastCheck = 0;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastCheck < 60_000) return;
      lastCheck = now;
      registration.update().catch(() => {});
    });
  }).catch(() => {});
}

export function applyUpdate(worker) {
  reloadRequested = true;
  if (!worker) {
    location.reload();
    return;
  }
  try { worker.postMessage({ type: 'SKIP_WAITING' }); } catch {}
  // Safety net if controllerchange never fires (e.g. worker already activating)
  setTimeout(() => {
    if (reloadRequested) {
      reloadRequested = false;
      location.reload();
    }
  }, 900);
}
