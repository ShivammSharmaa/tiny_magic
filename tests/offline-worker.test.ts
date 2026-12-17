import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

// Runs scripts/offline-worker.js against small stand-ins for the browser's stores and network.
const SCOPE = 'https://wizard.github.io/tiny_magic/';
type Req = { url: string; method: string; mode: string; cache?: string };
const req = (path: string, mode = 'cors'): Req => ({ url: new URL(path, SCOPE).href, method: 'GET', mode });
const strip = (url: string) => url.split('?')[0];

class Store {
  readonly items = new Map<string, string>();
  constructor(private readonly net: Net) {}
  async addAll(requests: (Req | string)[]) {
    for (const r of requests.map(r => typeof r === 'string' ? req(r) : r)) this.items.set(strip(r.url), await (await this.net.fetch(r)).text());
  }
  async put(r: Req, answer: Response) { this.items.set(strip(r.url), await answer.text()); }
  async match(r: Req | string, o: { ignoreSearch?: boolean } = {}) {
    const url = typeof r === 'string' ? new URL(r, SCOPE).href : r.url;
    const body = this.items.get(o.ignoreSearch ? strip(url) : url);
    return body === undefined ? undefined : new Response(body);
  }
}

class Net {
  online = true;
  files = new Map<string, string>();
  asked: Req[] = [];
  async fetch(r: Req) {
    this.asked.push(r);
    if (!this.online) throw new TypeError('offline');
    const body = this.files.get(strip(r.url));
    return body === undefined ? new Response('missing', { status: 404 }) : new Response(body);
  }
}

class Caches {
  readonly stores = new Map<string, Store>();
  constructor(private readonly net: Net) {}
  async open(name: string) {
    if (!this.stores.has(name)) this.stores.set(name, new Store(this.net));
    return this.stores.get(name)!;
  }
  async keys() { return [...this.stores.keys()]; }
  async delete(name: string) { return this.stores.delete(name); }
  async match(r: Req, o: { ignoreSearch?: boolean } = {}) {
    for (const store of this.stores.values()) { const found = await store.match(r, o); if (found) return found; }
    return undefined;
  }
}

function worker(version: string, files: string[], net: Net, caches: Caches) {
  const listeners = new Map<string, (e: unknown) => void>();
  const self = {
    FILES: [] as string[], VERSION: '',
    location: new URL('sw.js', SCOPE), registration: { scope: SCOPE },
    addEventListener: (type: string, fn: (e: unknown) => void) => listeners.set(type, fn),
    skipWaiting: async () => {}, clients: { claim: async () => {} },
  };
  class FakeRequest implements Req {
    url: string; method = 'GET'; mode = 'cors'; cache?: string;
    constructor(url: string, init: { cache?: string } = {}) { this.url = new URL(url, SCOPE).href; this.cache = init.cache; }
  }
  const source = readFileSync('scripts/offline-worker.js', 'utf8')
    .replace('self.FILES = [];', `self.FILES = ${JSON.stringify(files)};`).replace("self.VERSION = '';", `self.VERSION = '${version}';`);
  new Function('self', 'caches', 'fetch', 'Request', 'Response', 'URL', source)(self, caches, (r: Req) => net.fetch(r), FakeRequest, Response, URL);
  const wait = async (type: string) => {
    const promises: Promise<unknown>[] = [];
    listeners.get(type)!({ waitUntil: (p: Promise<unknown>) => promises.push(p) });
    await Promise.all(promises);
  };
  return {
    install: () => wait('install'),
    activate: () => wait('activate'),
    /** The worker's answer, or null when it leaves the request to the browser. */
    async fetch(r: Req): Promise<string | null> {
      let answer: Promise<Response> | null = null;
      listeners.get('fetch')!({ request: r, respondWith: (p: Promise<Response>) => { answer = p; } });
      return answer ? (await answer as Response).text() : null;
    },
  };
}

function site() {
  const net = new Net();
  net.files.set(SCOPE, 'start page');
  net.files.set(`${SCOPE}index.html`, 'start page');
  net.files.set(`${SCOPE}credits.txt`, 'licences');
  net.files.set(`${SCOPE}assets/a-1.js`, 'game 1');
  net.files.set(`${SCOPE}voice/manifest.json`, 'manifest 1');
  return { net, caches: new Caches(net) };
}
const FILES = ['./', 'assets/a-1.js', 'credits.txt', 'index.html', 'voice/manifest.json'];

test('install fetches every file fresh, past the browser’s own cache', async () => {
  const { net, caches } = site();
  await worker('v1', FILES, net, caches).install();
  expect(net.asked.map(r => r.cache)).toEqual(FILES.map(() => 'reload'));
});

test('a page opened with a join code, or as index.html, gets the start page', async () => {
  const { net, caches } = site();
  const w = worker('v1', FILES, net, caches);
  await w.install();
  net.online = false;
  expect(await w.fetch(req('./?join=ABCDE', 'navigate'))).toBe('start page');
  expect(await w.fetch(req('index.html', 'navigate'))).toBe('start page');
});

test('opening credits.txt in a new tab gets the licences, not the game', async () => {
  const { net, caches } = site();
  const w = worker('v1', FILES, net, caches);
  await w.install();
  expect(await w.fetch(req('credits.txt', 'navigate'))).toBe('licences');
  net.online = false;
  expect(await w.fetch(req('credits.txt', 'navigate'))).toBe('licences');
});

test('voice parts are left to the game', async () => {
  const { net, caches } = site();
  const w = worker('v1', FILES, net, caches);
  await w.install();
  expect(await w.fetch(req('voice/model-1.bin?abc'))).toBeNull();
});

test('the voice manifest comes from the network when it can, and from the store when not', async () => {
  const { net, caches } = site();
  const w = worker('v1', FILES, net, caches);
  await w.install();
  net.files.set(`${SCOPE}voice/manifest.json`, 'manifest 2');
  expect(await w.fetch(req('voice/manifest.json'))).toBe('manifest 2');
  net.online = false;
  expect(await w.fetch(req('voice/manifest.json'))).toBe('manifest 2');
});

test('a new version keeps the one before it and the voice, and removes older ones', async () => {
  const { net, caches } = site();
  await (await caches.open('tiny-magic-v0')).put(req('old.js'), new Response('very old'));
  const v1 = worker('v1', FILES, net, caches);
  await v1.install();
  await v1.activate();
  await (await caches.open('tiny-magic-voice')).put(req('voice/engine.bin?1'), new Response('engine'));
  net.files.set(`${SCOPE}assets/a-2.js`, 'game 2');
  const v2 = worker('v2', ['./', 'assets/a-2.js', 'credits.txt', 'index.html', 'voice/manifest.json'], net, caches);
  await v2.install();
  await v2.activate();
  expect(await caches.keys()).toEqual(['tiny-magic-v1', 'tiny-magic-voice', 'tiny-magic-v2']);
});

test('a page still open from the version before gets its files after an update', async () => {
  const { net, caches } = site();
  const v1 = worker('v1', FILES, net, caches);
  await v1.install();
  await v1.activate();
  net.files.delete(`${SCOPE}assets/a-1.js`); // the new deploy no longer has it
  net.files.set(`${SCOPE}assets/a-2.js`, 'game 2');
  const v2 = worker('v2', ['./', 'assets/a-2.js', 'credits.txt', 'index.html', 'voice/manifest.json'], net, caches);
  await v2.install();
  await v2.activate();
  expect(await v2.fetch(req('assets/a-1.js'))).toBe('game 1');
});
