/* Push notifikace pro online partie. Načítá se do service workeru přes workbox importScripts. */
/* global self, clients */

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'Šachmat', body: event.data ? event.data.text() : '' };
  }
  const url = data.url || '/#/online';
  event.waitUntil(
    (async () => {
      if (typeof data.badge === 'number' && 'setAppBadge' in self.navigator) {
        try {
          if (data.badge > 0) await self.navigator.setAppBadge(data.badge);
          else await self.navigator.clearAppBadge();
        } catch {
          /* odznak není podstatný */
        }
      }
      // Upozornění jen když je hráč mimo aplikaci. Má-li ji otevřenou a vidí ji (partie, trénink, cokoli),
      // nic nevyskakuje – tah soupeře se v partii objeví sám a čekající partie ukazuje odznak a přehled Online.
      const list = await clients.matchAll({ type: 'window', includeUncontrolled: true });
      const inApp = list.some((c) => c.visibilityState === 'visible' && new URL(c.url).origin === self.location.origin);
      if (inApp) return;
      await self.registration.showNotification(data.title || 'Šachmat', {
        body: data.body || '',
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
        tag: data.gameId || 'sachmat',
        renotify: true,
        data: { url },
      });
    })(),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/#/online';
  event.waitUntil(
    (async () => {
      const list = await clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const c of list) {
        if (new URL(c.url).origin !== self.location.origin) continue;
        await c.focus();
        if ('navigate' in c) {
          try {
            await c.navigate(new URL(url, self.location.origin).href);
          } catch {
            c.postMessage({ type: 'navigate', url });
          }
        }
        return;
      }
      await clients.openWindow(url);
    })(),
  );
});

// Prohlížeč odběr obnovil (např. vypršel) – nový odběr předáme aplikaci, ta ho pošle na server.
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      const list = await clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const c of list) c.postMessage({ type: 'push-resubscribe' });
    })(),
  );
});
