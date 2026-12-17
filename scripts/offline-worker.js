// Keeps Tiny Magic working with no internet. The build fills in FILES and VERSION and saves this as sw.js.
// The voice parts are kept by the game itself, in the store named tiny-magic-voice, so they are left alone here.
/* global self, caches, fetch, URL, Request, Response */
self.FILES = [];
self.VERSION = '';

const STORE = `tiny-magic-${self.VERSION}`;
const VOICE_STORE = 'tiny-magic-voice';
const LOOSE = { ignoreSearch: true, ignoreVary: true };

// Every file comes fresh from the site: the browser's own cache may still hold the start page of the last version.
self.addEventListener('install', event => {
  event.waitUntil(caches.open(STORE)
    .then(store => store.addAll(self.FILES.map(file => new Request(file, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

// The version before this one is kept, for a page that is still open from it. Older ones are removed.
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter(name => name.startsWith('tiny-magic-') && name !== STORE && name !== VOICE_STORE);
    for (const name of old.slice(0, -1)) await caches.delete(name);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  const path = url.pathname.slice(new URL(self.registration.scope).pathname.length);
  if (/^voice\/.*\.bin$/.test(path)) return;
  if (path === 'voice/manifest.json') return event.respondWith(fresh(request));
  event.respondWith(kept(request, request.mode === 'navigate' && (path === '' || path === 'index.html')));
});

/** The network's answer, keeping a copy, or the kept copy when there is no network. */
async function fresh(request) {
  const store = await caches.open(STORE);
  try {
    const answer = await fetch(request);
    if (answer.ok) await store.put(request, answer.clone());
    return answer;
  } catch {
    return (await store.match(request, LOOSE)) ?? Response.error();
  }
}

/** The kept copy, from this version or the one before, or the network's answer for anything not kept. */
async function kept(request, startPage) {
  const store = await caches.open(STORE);
  if (startPage) return (await store.match('./')) ?? fetch(request);
  return (await store.match(request, LOOSE)) ?? (await caches.match(request, LOOSE)) ?? fetch(request);
}
