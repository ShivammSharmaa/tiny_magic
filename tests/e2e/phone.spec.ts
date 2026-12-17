import { expect, test, type Page } from '@playwright/test';
import { drawRuneByTouch, open, touch, world, type W } from './game';

const tapButton = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).tap();

async function practiseByTouch(page: Page) {
  await tapButton(page, 'Start practice');
  await expect.poll(async () => { const w = await world(page); return w.phase === 'practice' && !w.paused; }).toBe(true);
}

test('a phone starts practice by tapping, with no mouse capture', async ({ page }) => {
  const problems = await open(page, { realMouse: true });
  await practiseByTouch(page);
  expect(await page.evaluate(() => (window as W).__tiny.controls.touch)).toBe(true);
  for (const name of ['Release', 'Both', 'Dodge', 'Chant', 'Draw', 'Pause']) await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
  expect(problems).toEqual([]);
});

test('the left thumb moves the wizard', async ({ page }) => {
  await open(page, { realMouse: true });
  await practiseByTouch(page);
  const before = (await world(page)).player;
  const lift = await touch(page, [[{ id: 1, x: 120, y: 300 }], [{ id: 1, x: 120, y: 240 }]], { hold: true });
  await page.waitForTimeout(1000);
  await lift();
  const after = (await world(page)).player;
  expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeGreaterThan(1);
});

test('dragging on the right turns the view', async ({ page }) => {
  await open(page, { realMouse: true });
  await practiseByTouch(page);
  const aim = await page.evaluate(() => (window as W).__tiny.controls.aim);
  await touch(page, [[{ id: 2, x: 500, y: 200 }], [{ id: 2, x: 560, y: 200 }], [{ id: 2, x: 620, y: 200 }]]);
  expect(await page.evaluate(() => (window as W).__tiny.controls.aim)).toBeGreaterThan(aim + 0.3);
});

test('move and aim at once with two fingers', async ({ page }) => {
  await open(page, { realMouse: true });
  await practiseByTouch(page);
  const before = (await world(page)).player, aim = await page.evaluate(() => (window as W).__tiny.controls.aim);
  const frames = [[{ id: 1, x: 120, y: 300 }], [{ id: 1, x: 120, y: 240 }, { id: 2, x: 500, y: 200 }]];
  for (let i = 1; i <= 30; i++) frames.push([{ id: 1, x: 120, y: 240 }, { id: 2, x: 500 + i * 4, y: 200 }]);
  await touch(page, frames, { gap: 30 });
  const after = (await world(page)).player;
  expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeGreaterThan(0.5);
  expect(await page.evaluate(() => (window as W).__tiny.controls.aim)).toBeGreaterThan(aim + 0.3);
});

test('a rune traced after tapping Draw is cast, and Release lets it go', async ({ page }) => {
  await open(page, { realMouse: true });
  await page.evaluate(() => { (window as W).__tiny.random = () => 0; });
  await practiseByTouch(page);
  await tapButton(page, 'Draw');
  await drawRuneByTouch(page, 'triangle');
  await expect.poll(async () => (await world(page)).staff.length).toBe(1);
  await page.waitForTimeout(2600); // the staff recharges after a cast
  await tapButton(page, 'Release');
  await expect.poll(async () => (await world(page)).staff.length).toBe(0);
});

test('a finger that starts on a button never aims', async ({ page }) => {
  await open(page, { realMouse: true });
  await practiseByTouch(page);
  const box = (await page.getByRole('button', { name: 'Dodge', exact: true }).boundingBox())!;
  const aim = await page.evaluate(() => (window as W).__tiny.controls.aim);
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await touch(page, [[{ id: 4, x, y }], [{ id: 4, x: x - 150, y }], [{ id: 4, x: x - 300, y }]]);
  expect(await page.evaluate(() => (window as W).__tiny.controls.aim)).toBeCloseTo(aim, 5);
});

test('Pause opens the pause menu, and Resume plays on', async ({ page }) => {
  await open(page, { realMouse: true });
  await practiseByTouch(page);
  await tapButton(page, 'Pause');
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
  expect((await world(page)).paused).toBe(true);
  await expect(page.getByRole('button', { name: 'Draw', exact: true })).toBeHidden();
  await tapButton(page, 'Resume');
  await expect.poll(async () => (await world(page)).paused).toBe(false);
});

test('turning to portrait pauses and asks to turn the phone', async ({ page }) => {
  await open(page, { realMouse: true });
  await practiseByTouch(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByText('Turn your phone sideways')).toBeVisible();
  await expect.poll(async () => (await world(page)).paused).toBe(true);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.getByText('Turn your phone sideways')).toBeHidden();
});

async function allInside(page: Page) {
  const outside = await page.evaluate(() => [...document.querySelectorAll('button, .hud, h1, .panel')].filter(e => {
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height || getComputedStyle(e).visibility === 'hidden') return false;
    return r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1;
  }).map(e => `${e.className || e.tagName}: ${e.textContent?.slice(0, 30)}`));
  expect(outside).toEqual([]);
}

test('everything fits a sideways phone screen', async ({ page }) => {
  await open(page, { realMouse: true });
  await allInside(page);
  await practiseByTouch(page);
  await allInside(page);
  await tapButton(page, 'Pause');
  await allInside(page);
});

test('on a phone voice waits to be asked', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', r => { if (/:\d+\/voice\//.test(r.url())) asked.push(r.url()); });
  await open(page, { realMouse: true, voice: true });
  await page.waitForTimeout(3000);
  expect(asked).toEqual([]);
  await expect(page.getByTestId('voice')).toContainText('43 MB');
  await tapButton(page, 'Turn on voice');
  await expect.poll(() => asked.some(u => u.includes('voice/manifest.json'))).toBe(true);
});

test('phone menus and hints speak of touch', async ({ page }) => {
  await open(page, { realMouse: true });
  await tapButton(page, 'Settings');
  await expect(page.getByText('Aim speed')).toBeVisible();
  await expect(page.getByText('Mouse speed')).toHaveCount(0);
  await tapButton(page, 'Close');
  await practiseByTouch(page);
  await expect(page.getByText('Hold Chant to speak, or tap Draw to trace a rune')).toBeVisible();
  await expect(page.getByText(/Press Enter/)).toHaveCount(0);
  await tapButton(page, 'Pause');
  await expect(page.getByRole('dialog')).toContainText('Left thumb to move');
  await expect(page.getByRole('dialog')).not.toContainText('mouse');
});

test('on a phone that already has the voice files, voice loads without asking', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', r => { if (/:\d+\/voice\//.test(r.url())) asked.push(r.url()); });
  await open(page, { realMouse: true, voice: true });
  await page.evaluate(async () => { await (await caches.open('tiny-magic-voice')).put('/voice/engine.bin?test', new Response('kept')); });
  await page.reload();
  await expect.poll(() => asked.some(u => u.includes('voice/manifest.json'))).toBe(true);
  await page.evaluate(() => caches.delete('tiny-magic-voice'));
});

/** A microphone that always hears a perfect Fireball chant, and a cast that always works. */
async function perfectVoice(page: Page) {
  await page.evaluate(() => {
    const t = (window as W).__tiny, l = t.listener;
    l.state = 'ready'; l.microphone = true; l.start = async () => {}; l.hurry = () => {};
    l.stop = async () => ({ heard: 'rise bright flame and burn'.split(' ').map((word: string) => ({ word, conf: 1 })), clarity: 9 });
    t.random = () => 0;
  });
}

async function holdChant(page: Page) {
  const box = (await page.getByRole('button', { name: 'Chant', exact: true }).boundingBox())!;
  return touch(page, [[{ id: 5, x: box.x + box.width / 2, y: box.y + box.height / 2 }]], { hold: true });
}

test('lifting a finger off Chant casts the chant', async ({ page }) => {
  await open(page, { realMouse: true });
  await practiseByTouch(page);
  await perfectVoice(page);
  const lift = await holdChant(page);
  await page.waitForTimeout(300);
  await lift();
  await expect.poll(async () => (await world(page)).staff.length).toBe(1);
});

test('a touch the system takes away from Chant casts nothing', async ({ page }) => {
  await open(page, { realMouse: true });
  await practiseByTouch(page);
  await perfectVoice(page);
  const lift = await holdChant(page);
  await page.waitForTimeout(300);
  await lift('cancel');
  await page.waitForTimeout(1000);
  expect((await world(page)).staff.length).toBe(0);
});

test('turning to portrait mid-chant or mid-rune casts nothing', async ({ page }) => {
  await open(page, { realMouse: true });
  await practiseByTouch(page);
  await perfectVoice(page);
  await holdChant(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(1000);
  expect((await world(page)).staff.length).toBe(0);
  await page.setViewportSize({ width: 844, height: 390 });
  await tapButton(page, 'Resume');
  await expect.poll(async () => (await world(page)).paused).toBe(false);
  await tapButton(page, 'Draw');
  await touch(page, [[{ id: 7, x: 420, y: 150 }], [{ id: 7, x: 480, y: 200 }], [{ id: 7, x: 400, y: 220 }]], { hold: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(1000);
  expect((await world(page)).staff.length).toBe(0);
});

test('Larger text makes the text larger on a phone too', async ({ page }) => {
  await open(page, { realMouse: true });
  const size = () => page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.title p')!).fontSize));
  const before = await size();
  await tapButton(page, 'Settings');
  await page.getByLabel('Larger text').check();
  await tapButton(page, 'Close');
  expect(await size()).toBeGreaterThan(before);
  await allInside(page);
});

test('when the friend plays again before this phone’s result shows, the touch controls are let go', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, baseURL: 'http://localhost:5199' });
  const host = await context.newPage(), guest = await context.newPage();
  const path = '/?link=local&delay=0';
  await open(host, { path, realMouse: true });
  await open(guest, { path, realMouse: true });
  await tapButton(host, 'Play together');
  await tapButton(host, 'Host co-op');
  const code = (await host.getByTestId('code').textContent())!.trim();
  await tapButton(guest, 'Play together');
  await tapButton(guest, 'Join a friend');
  await guest.getByLabel('The code your friend sent').fill(code);
  await tapButton(guest, 'Join');
  for (const p of [host, guest]) await tapButton(p, 'Start');
  for (const p of [host, guest]) await expect.poll(async () => (await world(p)).started).toBe(true);
  await guest.evaluate(() => { (window as W).__tiny.world.phase = 'won'; });
  await expect(guest.getByRole('button', { name: 'Play again' })).toBeVisible();
  await host.evaluate(() => { (window as W).__tiny.world.phase = 'won'; });
  await tapButton(guest, 'Play again');
  await expect(host.getByRole('button', { name: 'Start', exact: true })).toBeVisible();
  expect(await host.evaluate(() => (window as W).__tiny.controls.active)).toBe(false);
  await context.close();
});
