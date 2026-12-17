// Keeps Tiny Magic working with no internet. The build fills in FILES and VERSION and saves this as sw.js.
// The voice parts are kept by the game itself, in the store named tiny-magic-voice, so they are left alone here.
/* global self, caches, fetch, URL, Response */
self.FILES = [];
self.VERSION = '';

const STORE = `tiny-magic-${self.VERSION}`;
const VOICE_STORE = 'tiny-magic-voice';

self.addEventListener('install', event => {
  event.waitUntil(caches.open(STORE).then(store => store.addAll(self.FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith('tiny-magic-') && name !== STORE && name !== VOICE_STORE) await caches.delete(name);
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
  event.respondWith(kept(request));
});

/** The network's answer, keeping a copy, or the kept copy when there is no network. */
async function fresh(request) {
  const store = await caches.open(STORE);
  try {
    const answer = await fetch(request);
    if (answer.ok) await store.put(request, answer.clone());
    return answer;
  } catch {
    return (await store.match(request, { ignoreSearch: true, ignoreVary: true })) ?? Response.error();
  }
}

/** The kept copy, or the network's answer for anything not kept. The start page is kept whatever its query. */
async function kept(request) {
  const store = await caches.open(STORE);
  const page = request.mode === 'navigate' ? await store.match('./') : null;
  return page ?? (await store.match(request, { ignoreSearch: true, ignoreVary: true })) ?? fetch(request);
}
