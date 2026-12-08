/* Recebe os avisos de mudança de escala (não guarda nada em cache). */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data.json(); } catch (_) { }
  e.waitUntil(self.registration.showNotification(d.titulo || 'Sua escala mudou', {
    body: d.texto || 'Abra para conferir.', icon: 'icone.png', badge: 'icone.png', data: { url: d.url || 'ver.html' }
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data.url, self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => {
    const c = l.find(x => x.url === url);
    return c ? c.focus().then(() => c.navigate(url)) : self.clients.openWindow(url);
  }));
});
