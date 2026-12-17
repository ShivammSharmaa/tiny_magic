import { expect, test } from '@playwright/test';
import { open, runePath, touch, world, type W } from '../game';

// Screenshots of a sideways phone for a person to look at: npx playwright test --project=phone-look
test('phone', async ({ page }) => {
  await open(page, { realMouse: true });
  const shot = (n: string) => page.screenshot({ path: `test-results/look/phone-${n}.png` });
  await shot('title');
  await page.evaluate(() => { (window as W).__tiny.saved.found.splice(0, 9, 'steam', 'rocks'); });
  await page.getByRole('button', { name: 'Spellbook' }).tap(); await shot('book');
  await page.getByRole('button', { name: 'Close' }).tap(); await page.getByRole('button', { name: 'Settings' }).tap(); await shot('settings');
  await page.getByRole('button', { name: 'Close' }).tap();
  await page.getByRole('button', { name: 'Start practice' }).tap();
  await expect.poll(async () => (await world(page)).paused).toBe(false);
  await shot('practice');
  await page.getByRole('button', { name: 'Draw', exact: true }).tap();
  const path = runePath('star', 420, 110, 120);
  const lift = await touch(page, [...path.map(([x, y]) => [{ id: 7, x, y }]), [{ id: 7, x: path.at(-1)![0], y: path.at(-1)![1] }, { id: 1, x: 120, y: 300 }], [{ id: 7, x: path.at(-1)![0], y: path.at(-1)![1] }, { id: 1, x: 150, y: 260 }]], { hold: true, gap: 8 });
  await shot('drawing');
  await lift();
  await page.waitForTimeout(400); await shot('cast');
  await page.getByRole('button', { name: 'Pause', exact: true }).tap(); await shot('pause');
  await page.getByRole('button', { name: 'Restart the fight' }).tap(); await page.waitForTimeout(1500); await shot('fight');
});
