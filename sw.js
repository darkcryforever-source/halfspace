/* App shell and crests only. Match data is cached by the app itself in IndexedDB. */
const SHELL = 'shell-v5', IMG = 'img-v2', IMG_MAX = 600;
/* Save everything the first page needs, so one visit is enough to work offline. File names carry a hash, so they are read from the page itself. */
async function precache() {
  const c = await caches.open(SHELL), text = async (u) => (await c.match(u)).text();
  await c.addAll(['./', './icon.svg', './manifest.webmanifest']);
  const files = [...(await text('./')).matchAll(/"(\.\/assets\/[^"]+)"/g)].map((m) => m[1]);
  await c.addAll(files);
  for (const css of files.filter((f) => f.endsWith('.css'))) {
    const base = new URL(css, self.registration.scope);
    await c.addAll([...(await text(css)).matchAll(/url\(["']?([^"')]*-latin-(?:standard|wght)-normal[^"')]*)/g)].map((m) => new URL(m[1], base).href));
  }
}
self.addEventListener('install', (e) => { e.waitUntil(precache()); self.skipWaiting(); });
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== SHELL && k !== IMG) await caches.delete(k);
  await self.clients.claim();
})()));
async function shell(req) {
  const c = await caches.open(SHELL);
  if (req.mode === 'navigate') {
    try { const r = await fetch(req); if (r.ok) await c.put('./', r.clone()); return r; } catch { return (await c.match('./')) ?? Response.error(); }
  }
  const hit = await c.match(req, { ignoreVary: true }); // File names are hashed, so any saved copy is the right one.
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok) await c.put(req, r.clone());
  return r;
}
async function image(req) {
  const c = await caches.open(IMG), hit = await c.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok || r.type === 'opaque') {
    await c.put(req, r.clone());
    const keys = await c.keys();
    if (keys.length > IMG_MAX) await Promise.all(keys.slice(0, 50).map((k) => c.delete(k)));
  }
  return r;
}
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.origin === location.origin) e.respondWith(shell(e.request));
  else if (u.hostname === 'a.espncdn.com') e.respondWith(image(e.request));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url ?? '#/', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((cs) => { const c = cs[0]; return c ? c.navigate(url).then((x) => x?.focus()) : self.clients.openWindow(url); }));
});
