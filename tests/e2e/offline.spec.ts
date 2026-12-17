import { expect, test, type Page } from '@playwright/test';
import { drawRune, open, practise, world, type W } from './game';

// These run against the built game, where the offline worker is registered.
test.use({ baseURL: 'http://localhost:5198' });
test.setTimeout(180_000);

/** Waits until the offline worker has stored the game and looks after this page. */
async function stored(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
}

const storeNames = (page: Page) => page.evaluate(() => caches.keys());

test('after one visit the game opens and plays with no internet', async ({ page, context }) => {
  await open(page, { voice: true });
  await stored(page);
  await context.setOffline(true);
  await page.reload();
  await page.waitForFunction(() => (window as W).__tiny);
  await expect(page.getByRole('button', { name: 'Start practice' })).toBeVisible();
  await page.evaluate(() => { (window as W).__tiny.random = () => 0; });
  await practise(page);
  await drawRune(page, 'triangle');
  await expect.poll(async () => (await world(page)).staff.length).toBe(1);
});

test('kept voice loads with no internet', async ({ page, context }) => {
  await open(page, { voice: true });
  await expect(page.getByTestId('voice')).toContainText('Voice is ready', { timeout: 90_000 });
  await stored(page);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('voice')).toContainText('Voice is ready', { timeout: 90_000 });
});

test('the worker never stores the voice parts', async ({ page }) => {
  await open(page, { voice: true });
  await expect(page.getByTestId('voice')).toContainText('Voice is ready', { timeout: 90_000 });
  await stored(page);
  const urls = await page.evaluate(async () => {
    const found: string[] = [];
    for (const name of await caches.keys()) if (name !== 'tiny-magic-voice') for (const r of await (await caches.open(name)).keys()) found.push(r.url);
    return found;
  });
  expect(urls.length).toBeGreaterThan(3);
  expect(urls.filter(u => u.endsWith('.bin'))).toEqual([]);
});

test('a join link opens offline and says playing together needs the internet', async ({ page, context }) => {
  await open(page);
  await stored(page);
  await context.setOffline(true);
  await page.goto('/?join=ABCDE');
  await expect(page.getByText('Playing together needs an internet connection.')).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Play together' }).click();
  await expect(page.getByText('Playing together needs an internet connection.')).toBeVisible();
});

test('a new worker keeps the version before it and the voice, and removes older ones', async ({ page }) => {
  await open(page);
  await stored(page);
  await page.evaluate(async () => {
    await (await caches.open('tiny-magic-000000000000')).put('/older.js', new Response('older'));
    await (await caches.open('tiny-magic-111111111111')).put('/old.js', new Response('old'));
    await (await caches.open('tiny-magic-voice')).put('/voice/engine.bin?kept', new Response('kept'));
    for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
  });
  await page.reload();
  await stored(page);
  await expect.poll(() => storeNames(page)).not.toContain('tiny-magic-000000000000');
  expect(await storeNames(page)).toContain('tiny-magic-voice');
  expect(await storeNames(page)).toContain('tiny-magic-111111111111');
});
