import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { RUNE_SHAPES } from '../../src/casting/rune';
import type { RuneId } from '../../src/spells';

export type W = Record<string, any>;

/** Opens the game. Headless Chrome can't capture the mouse, so this stands in for that one browser feature. */
export async function open(page: Page, o: { voice?: boolean; path?: string; realMouse?: boolean } = {}) {
  const problems: string[] = [];
  page.on('pageerror', e => problems.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) problems.push(m.text()); });
  if (!o.voice) await page.route(/:\d+\/voice\//, r => r.abort());
  if (!o.realMouse) await page.addInitScript(() => {
    let locked: Element | null = null;
    const change = (to: Element | null) => { locked = to; document.dispatchEvent(new Event('pointerlockchange')); };
    Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => locked });
    Element.prototype.requestPointerLock = function () { change(this); return Promise.resolve(); };
    Document.prototype.exitPointerLock = () => change(null);
  });
  await page.goto(o.path ?? '/');
  await page.waitForFunction(() => (window as W).__tiny);
  return problems;
}
export const world = (page: Page) => page.evaluate(() => (window as W).__tiny.world) as Promise<W>;

/** Goes from the title to the practice area. */
export async function practise(page: Page) {
  await page.getByRole('button', { name: 'Start practice' }).click();
  await expect.poll(async () => { const w = await world(page); return w.phase === 'practice' && !w.paused; }).toBe(true);
  await page.mouse.move(640, 360);
  await page.evaluate(() => { (window as W).__tiny.controls.aim = 0; }); // undo the turn from that mouse move
}

/** Draws a rune with the right mouse button held, the way a player would. */
export async function drawRune(page: Page, rune: RuneId, size = 100, o: { part?: number; hold?: boolean } = {}) {
  const corners = RUNE_SHAPES[rune].map(([x, y]) => [x * size, y * size]);
  const path: number[][] = [];
  for (let i = 1; i < corners.length; i++) for (let k = 0; k < Math.ceil(40 / corners.length) + 1; k++) {
    const t = k / (Math.ceil(40 / corners.length) + 1);
    path.push([corners[i - 1][0] + (corners[i][0] - corners[i - 1][0]) * t, corners[i - 1][1] + (corners[i][1] - corners[i - 1][1]) * t]);
  }
  path.push(corners.at(-1)!);
  const steps = path.slice(0, Math.ceil(path.length * (o.part ?? 1)));
  await page.mouse.move(500 + steps[0][0], 360 + steps[0][1]);
  await page.mouse.down({ button: 'right' });
  for (const [x, y] of steps) await page.mouse.move(500 + x, 360 + y);
  if (!o.hold) await page.mouse.up({ button: 'right' });
}

/** Puts recordings where the microphone would be. */
export async function fakeMicrophone(page: Page) {
  await page.route('**/recording/*', r => r.fulfill({ body: readFileSync(`tests/fixtures/voice/${r.request().url().split('/').pop()}`) }));
  await page.addInitScript(() => {
    const w = window as W;
    navigator.mediaDevices.getUserMedia = async () => {
      w.sound = new AudioContext();
      w.out = w.sound.createMediaStreamDestination();
      return w.out.stream;
    };
    w.unplug = () => w.out.stream.getTracks()[0].dispatchEvent(new Event('ended'));
    const clips: W = {};
    w.recording = async (file: string) => clips[file] ??= await w.sound.decodeAudioData(await (await fetch(`/recording/${file}.wav`)).arrayBuffer());
    /** With `cut`, the silence before the first word is skipped. */
    w.speak = async (file: string, cut = false) => {
      const clip = await w.recording(file), s = w.sound.createBufferSource();
      s.buffer = clip;
      s.connect(w.out);
      const from = cut ? clip.getChannelData(0).findIndex(v => Math.abs(v) > 0.02) / clip.sampleRate : 0;
      s.start(0, Math.max(0, from - 0.03));
      await new Promise(done => { s.onended = done; });
    };
  });
}

/** Goes through the screen that asks for the microphone before the first chant. */
export async function allowMicrophone(page: Page) {
  await page.keyboard.press('KeyE');
  await page.getByRole('button', { name: 'Allow microphone' }).click();
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect.poll(async () => (await world(page)).paused).toBe(false);
}

/** Holds E while a recording plays into the pretend microphone. */
export async function say(page: Page, file: string) {
  await page.keyboard.down('KeyE');
  await page.waitForTimeout(150);
  await page.evaluate(f => (window as W).speak(f), file);
  await page.keyboard.up('KeyE');
}

export type Touch = { id: number; x: number; y: number };

/**
 * Puts fingers on a touch screen, frame by frame: each frame lists every finger down then. All fingers lift at the end,
 * or with `hold`, when the function this returns is called.
 */
export async function touch(page: Page, frames: Touch[][], o: { gap?: number; hold?: boolean } = {}): Promise<(how?: 'end' | 'cancel') => Promise<void>> {
  const cdp = await page.context().newCDPSession(page);
  let ids = new Set<number>();
  for (const points of frames) {
    const added = points.some(p => !ids.has(p.id));
    await cdp.send('Input.dispatchTouchEvent', { type: added ? 'touchStart' : 'touchMove', touchPoints: points.map(({ id, x, y }) => ({ id, x, y })) });
    ids = new Set(points.map(p => p.id));
    await page.waitForTimeout(o.gap ?? 16);
  }
  /** Lifts every finger, or with 'cancel', has the system take the touch away, as a call or the notification shade does. */
  const lift = async (how: 'end' | 'cancel' = 'end') => {
    await cdp.send('Input.dispatchTouchEvent', { type: how === 'end' ? 'touchEnd' : 'touchCancel', touchPoints: [] });
    await cdp.detach();
  };
  if (!o.hold) await lift();
  return lift;
}

/** Points along a rune, `size` pixels across, starting at (x, y). */
export function runePath(rune: RuneId, x: number, y: number, size = 100): [number, number][] {
  const corners = RUNE_SHAPES[rune].map(([cx, cy]) => [cx * size, cy * size]);
  const path: [number, number][] = [];
  const each = Math.ceil(40 / corners.length) + 1;
  for (let i = 1; i < corners.length; i++) for (let k = 0; k < each; k++) {
    const t = k / each;
    path.push([corners[i - 1][0] + (corners[i][0] - corners[i - 1][0]) * t, corners[i - 1][1] + (corners[i][1] - corners[i - 1][1]) * t]);
  }
  path.push(corners.at(-1) as [number, number]);
  return path.map(([px, py]) => [x + px - path[0][0], y + py - path[0][1]]);
}

/** Traces a rune with one finger. */
export async function drawRuneByTouch(page: Page, rune: RuneId, x = 420, y = 150, size = 100) {
  await touch(page, runePath(rune, x, y, size).map(([px, py]) => [{ id: 7, x: px, y: py }]), { gap: 8 });
}
