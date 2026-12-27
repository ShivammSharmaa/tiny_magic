import { expect, test, type Page } from '@playwright/test';
import type { CastScore } from '../../src/casting/chant';
import { SPELLS } from '../../src/spells';

const CHANTS: Record<string, string> = { ...Object.fromEntries(SPELLS.map(s => [s.id, s.id])), great: 'fire' };
const FULL = ['0', '1'].flatMap(voice => Object.entries(CHANTS).map(([clip, spell]) => ({ file: `${voice}-${clip}`, spell, great: clip === 'great' })));
type Heard = { ms: number; clarity: number; text: string; score: CastScore };
type W = Record<string, any>;

let page: Page;
const outside: string[] = [];
test.describe.configure({ mode: 'serial' });
test.beforeAll(async ({ browser }) => {
  page = await browser.newPage();
  page.on('request', r => { if (!/^(blob|data):/.test(r.url()) && new URL(r.url()).hostname !== 'localhost') outside.push(r.url()); });
  await page.goto('http://localhost:5199/tests/e2e/voice.html');
  await page.waitForFunction(() => 'loaded' in window);
  await page.evaluate(() => (window as W).loaded);
});
test.afterAll(() => page.close());
const hear = (file: string) => page.evaluate(f => (window as W).hear(f), file) as Promise<Heard>;
const noise = (level: number) => page.evaluate(l => (window as W).setNoise(l), level);

test('loads with real progress and is ready', async () => {
  const { state, progress } = await page.evaluate(() => ({ state: (window as W).listener.state, progress: (window as W).progress }));
  expect(state).toBe('ready');
  expect(progress[0]).toBe(progress[1]);
  expect(progress[1]).toBeGreaterThan(40e6);
});

// Clips play at their real speed, so each speaker gets a test of their own.
for (const [name, level] of [['quiet', 0], ['moderate noise', 0.05]] as const) for (const voice of ['0', '1'])
  test(`${name}, speaker ${voice}: every full chant is read correctly and quickly`, async () => {
    await noise(level);
    for (const { file, spell, great } of FULL.filter(f => f.file.startsWith(voice))) {
      const h = await hear(file);
      expect(h.score, `${file} heard "${h.text}"`).toMatchObject({ kind: 'judged', spell, great });
      expect((h.score as { quality: number }).quality, `${file} heard "${h.text}"`).toBeGreaterThanOrEqual(0.9);
      expect(h.ms).toBeLessThan(1000);
    }
    expect((await hear(`${voice}-swap`)).score).toMatchObject({ kind: 'judged', mix: 'steam' });
    const half = (await hear(`${voice}-half`)).score as { quality: number };
    expect(half.quality).toBeGreaterThanOrEqual(0.3);
    expect(half.quality).toBeLessThan(0.6);
    expect((await hear(`${voice}-chat`)).score.kind).toBe('retry');
  });

// Every name is listened for here, of all characters' spells that were recorded. In the game it is only those cast a hundred times.
const NAMES = { fire: null, wind: null, orb: null, nature: null, water: null, bubble: null, runestorm: 'arlo', parry: 'arlo', lighthouse: 'wick', heartwood: 'linden', ancestor: 'mora', bonewall: 'mora', whisper: 'mora', procession: 'mora' };
for (const voice of ['0', '1']) test(`speaker ${voice}: the names of spells are enough for a rapid cast, and never cast another`, async () => {
  for (const level of [0, 0.05]) {
    await noise(level);
    let retries = 0;
    for (const [id, character] of Object.entries(NAMES)) {
      await page.evaluate(c => (window as W).playAs(c, true), character);
      const { score, text } = await hear(`${voice}-name-${id}`);
      if (score.kind === 'retry') retries++; else expect(score, `${id} heard "${text}"`).toMatchObject({ spell: id, rapid: true, great: false });
    }
    expect(retries, `noise ${level}`).toBeLessThanOrEqual(2);
  }
  await noise(0);
  await page.evaluate(() => (window as W).playAs(null));
});

test('music at its very loudest, heard by the microphone while it steps back for a chant, changes no spell', async () => {
  const places = ['dragon', 'duel', 'kraken', 'roc', 'golem', 'titan', 'tree', 'training'];
  for (const [i, { file, spell, great }] of FULL.filter(f => f.file.startsWith(String(FULL.indexOf(f) % 2))).entries()) {
    await page.evaluate(place => (window as W).setMusic(place, 1.4 * 0.06, 3 * 0.06), places[i % places.length]); // every slider at the top, and speakers right beside the microphone
    const h = await hear(file);
    expect(h.score, `${file} heard "${h.text}"`).toMatchObject({ kind: 'judged', spell, great });
    expect((h.score as { quality: number }).quality, `${file} heard "${h.text}"`).toBeGreaterThanOrEqual(0.9);
  }
  await page.evaluate(() => (window as W).setMusic(null));
});

for (const voice of ['0', '1']) test(`loud noise, speaker ${voice}: a chant works or is a free retry, never a punishment`, async () => {
  await noise(0.2);
  for (const { file, spell } of FULL.filter(f => f.file.startsWith(voice))) {
    const { score, text } = await hear(file);
    if (score.kind === 'judged') {
      expect(score.spell, `${file} heard "${text}"`).toBe(spell);
      expect(score.quality, `${file} heard "${text}"`).toBeGreaterThanOrEqual(0.9);
    }
  }
  for (const file of [`${voice}-swap`, `${voice}-half`, `${voice}-chat`])
    expect((await hear(file)).score.kind, file).toBe('retry');
  await noise(0);
});

test('words show up while they are being spoken', async () => {
  await page.evaluate(() => { (window as W).partials.length = 0; });
  await hear('0-fire');
  expect(await page.evaluate(() => (window as W).partials.length)).toBeGreaterThan(1);
});

test('tapping the key without speaking is a free retry, and the next chant is unaffected', async () => {
  const score = await page.evaluate(async () => {
    const l = (window as W).listener;
    const starting = l.start();
    const a = await l.stop();
    await starting;
    const b = await l.stop();
    return [a, b];
  });
  for (const s of score) expect(s.heard).toEqual([]);
  expect((await hear('0-frost')).score).toMatchObject({ spell: 'frost', quality: 1 });
});

test('an unplugged microphone is reported, and the next chant asks for it again', async () => {
  const before = await page.evaluate(() => { (window as W).unplug(); return { state: (window as W).listener.state, asked: (window as W).asked }; });
  expect(before.state).toBe('unplugged');
  expect((await hear('0-fire')).score).toMatchObject({ spell: 'fire', quality: 1 });
  expect(await page.evaluate(() => [(window as W).listener.state, (window as W).asked])).toEqual(['ready', before.asked + 1]);
});

test('a blocked or missing microphone is explained, and can be allowed later', async () => {
  for (const [error, words] of [['NotAllowedError', /allow/i], ['NotFoundError', /no microphone/i]] as const) {
    const last = await page.evaluate(async e => {
      const w = window as W;
      w.unplug();
      w.deny = e;
      await w.listener.start();
      const { heard } = await w.listener.stop();
      w.deny = null;
      return { heard, state: w.states.at(-1) };
    }, error);
    expect(last.heard).toEqual([]);
    expect(last.state[0]).toBe('blocked');
    expect(last.state[1]).toMatch(words);
  }
  expect((await hear('1-fire')).score).toMatchObject({ spell: 'fire' });
});

test('if setting up the microphone fails, it is switched off again and the next try works', async () => {
  const result = await page.evaluate(async () => {
    const w = window as W, Real = window.AudioWorkletNode, media = navigator.mediaDevices, ask = media.getUserMedia;
    await w.listener.prepare();
    w.unplug();
    let track: MediaStreamTrack | undefined;
    media.getUserMedia = async o => { const s = await ask.call(media, o); track = s.getTracks()[0]; return s; };
    window.AudioWorkletNode = class { constructor() { throw new Error('no'); } } as never;
    const worked = await w.listener.prepare();
    window.AudioWorkletNode = Real;
    media.getUserMedia = ask;
    return { worked, track: track!.readyState };
  });
  expect(result).toEqual({ worked: false, track: 'ended' });
  expect((await hear('0-fire')).score).toMatchObject({ spell: 'fire', quality: 1 });
});

test('nothing is sent to another site or saved as a recording', async () => {
  expect(outside).toEqual([]);
  expect(await page.evaluate(async () => (await indexedDB.databases()).length)).toBe(0);
  const kept = await page.evaluate(async () => {
    const urls: string[] = [];
    for (const name of await caches.keys()) for (const r of await (await caches.open(name)).keys()) urls.push(new URL(r.url).pathname);
    return urls.sort();
  });
  expect(kept).toEqual(['/voice/engine.bin', '/voice/model-1.bin', '/voice/model-2.bin']);
});
