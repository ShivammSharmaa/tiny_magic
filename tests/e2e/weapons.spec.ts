import { expect, test, type Browser, type Page } from '@playwright/test';
import { bossesMade, countLinks, links, drawRune, open, world, type W } from './game';
import { friendsOf, host, join, me, walkTo } from './team';
import { CHARACTERS } from '../../src/game/characters';
import { PRACTICE_MENDS } from '../../src/game/places';
import { WEAPONS } from '../../src/game/weapons';
import { CHARACTER_IDS, castOf, type CastId, type CharacterId } from '../../src/spells';

const row = (page: Page) => page.getByTestId('weapon-steps');
const bossHealth = async (page: Page) => (await world(page)).golem.hp as number;
const steps = async (page: Page) => (await me(page)).weapon.count as number;
/** Puts the wizard this many steps in front of the practice target, looking at it. */
const stand = (page: Page, steps: number) => page.evaluate(s => { const t = (window as W).__tiny, { player: p, golem: g } = t.world; Object.assign(p, { x: g.x, z: g.z + s }); t.controls.aim = 0; }, steps);
/** A button of the mouse, without moving the mouse first, which would turn the wizard. */
const button = (page: Page, type: 'mousedown' | 'mouseup') => page.evaluate(t => { (window as W).__tiny.view.canvas.dispatchEvent(new MouseEvent(t, { bubbles: true, button: 0 })); }, type);
const click = async (page: Page) => { await button(page, 'mousedown'); await button(page, 'mouseup'); };
/** Until the weapon can attack again. A click much sooner than that is ignored. */
const rested = (page: Page) => expect.poll(async () => { const w = await world(page); return w.time >= w.player.weapon.next; }, { intervals: [30] }).toBe(true);
/** Clicks as a player would, until something has come of it. A shot gets the time to land, since one click more could already use up what it brought. */
const clickUntil = (page: Page, done: () => Promise<boolean>) => expect(async () => { if (await done()) return; await rested(page); await click(page); await expect.poll(done, { timeout: 2700 }).toBe(true); }).toPass({ timeout: 20_000 });

async function practiceAs(page: Page, id: CharacterId, far: number, more: W = {}) {
  await page.addInitScript(d => { if (!localStorage.getItem('tiny-magic')) localStorage.setItem('tiny-magic', d); }, JSON.stringify({ build: { character: id, elements: CHARACTERS[id].start }, ...more }));
  const problems = await open(page, { characters: true });
  await page.getByRole('button', { name: 'Start practice' }).click();
  await expect.poll(async () => { const w = await world(page); return w.phase === 'practice' && !w.paused; }).toBe(true);
  await page.mouse.move(500, 360);
  await page.evaluate(() => { (window as W).__tiny.random = () => 0.1; });
  await stand(page, far);
  await expect(row(page)).toContainText(WEAPONS[id].word, { ignoreCase: true });
  return problems;
}
async function hold(page: Page, id: CastId) {
  await page.evaluate(() => { const p = (window as W).__tiny.world.player; Object.assign(p, { castPause: 0, mana: 100, ready: {} }); });
  await drawRune(page, castOf(id).rune);
  await expect.poll(async () => (await world(page)).staff.map((s: W) => s.kind)).toContain(id);
  await page.evaluate(() => { (window as W).__tiny.controls.aim = 0; });
}

test('Arlo fills three circles, and a spell flies through them', async ({ page }) => {
  const problems = await practiceAs(page, 'arlo', 6), mana = (await me(page)).mana, full = await bossHealth(page);
  for (const n of [1, 2, 3]) await clickUntil(page, async () => await steps(page) >= n);
  expect(await bossHealth(page)).toBeLessThan(full);
  expect((await me(page)).mana).toBeGreaterThanOrEqual(mana); // attacks are free
  await expect(row(page)).toContainText('Cast through your circles');
  await hold(page, 'fire');
  await page.evaluate(() => { Object.assign((window as W).__tiny.world.player.weapon, { count: 3, until: 1e9 }); (window as W).seen = new Set(); });
  await page.evaluate(() => { const look = () => { for (const s of (window as W).__tiny.world.strikes) if (s.kind === 'echo') (window as W).seen.add(s.id); requestAnimationFrame(look); }; look(); });
  await click(page);
  await expect.poll(() => page.evaluate(() => (window as W).seen.size)).toBe(3);
  expect(await steps(page)).toBe(0);
  expect(problems).toEqual([]);
});

test('Arlo’s first attack after a dodge is a beam', async ({ page }) => {
  await practiceAs(page, 'arlo', 9);
  await page.keyboard.press('ShiftLeft');
  await expect(row(page)).toContainText('Attack now for a beam');
  await page.evaluate(() => { (window as W).__tiny.controls.aim = 0; });
  await click(page);
  await expect.poll(async () => (await world(page)).strikes.some((s: W) => s.kind === 'beam')).toBe(true);
});

test('Sable has three orbs out at once, and three hits slow the boss', async ({ page }) => {
  const problems = await practiceAs(page, 'sable', 9);
  await page.keyboard.down('KeyF');
  await expect.poll(async () => new Set((await world(page)).strikes.filter((s: W) => s.kind === 'moon').map((s: W) => s.element)).size, { intervals: [30] }).toBeGreaterThan(1);
  await expect.poll(async () => (await world(page)).golem.slowLeft, { intervals: [100] }).toBeGreaterThan(0);
  await page.keyboard.up('KeyF');
  await page.waitForTimeout(3500); // they come home and rest
  expect((await world(page)).strikes).toEqual([]);
  await hold(page, 'water');
  await click(page);
  await expect.poll(async () => (await world(page)).strikes.filter((s: W) => s.kind === 'moon').length, { intervals: [30] }).toBe(3);
  expect(problems).toEqual([]);
});

test('Linden’s third swing is a ground slam that heals, and so is the one after a spell', async ({ page }) => {
  const problems = await practiceAs(page, 'linden', 3), full = await bossHealth(page);
  await page.evaluate(() => { (window as W).__tiny.world.player.hp = 50; });
  for (const n of [1, 2]) await clickUntil(page, async () => await steps(page) >= n);
  await expect(row(page)).toContainText('Next, a ground slam');
  await rested(page);
  const before = await world(page);
  await click(page);
  await expect.poll(async () => (await world(page)).strikes.some((s: W) => s.kind === 'pound' && s.stage), { intervals: [30] }).toBe(true);
  const now = await world(page);
  expect(now.player.hp - before.player.hp - (now.time - before.time) * PRACTICE_MENDS).toBeGreaterThan(1); // more than practice gives by itself
  expect(now.golem.hp).toBeLessThan(full);
  await expect(row(page)).not.toContainText('ground slam');
  await hold(page, 'nature');
  await click(page);
  await expect(row(page)).toContainText('Next, a ground slam');
  expect(problems).toEqual([]);
});

test('Mora’s third ring is a toll, and the ancestor beside the boss strikes with it', async ({ page }) => {
  const problems = await practiceAs(page, 'mora', 5);
  await hold(page, 'ancestor');
  await click(page);
  await expect.poll(async () => (await world(page)).effects.some((e: W) => e.kind === 'ancestor' && e.stage > 0), { timeout: 15_000 }).toBe(true); // it has walked there and struck
  await page.evaluate(() => { const w = window as W; w.knells = 0; const t = w.__tiny, react = t.view.react.bind(t.view); t.view.react = (events: W[], ...more: unknown[]) => { w.knells += events.filter(e => e.type === 'knell').length; react(events, ...more); }; });
  for (const n of [1, 2]) await clickUntil(page, async () => await steps(page) >= n);
  await expect(row(page)).toContainText('Next, a deep toll');
  await rested(page);
  await click(page);
  await expect.poll(async () => (await world(page)).strikes.some((s: W) => s.kind === 'toll'), { intervals: [20] }).toBe(true);
  await expect.poll(() => page.evaluate(() => (window as W).knells)).toBeGreaterThan(0);
  expect(problems).toEqual([]);
});

test('Wick’s lanterns fill with souls, which are let loose all together', async ({ page }) => {
  const problems = await practiceAs(page, 'wick', 8);
  for (const n of [1, 2, 3]) await clickUntil(page, async () => await steps(page) >= n);
  await expect(row(page)).toContainText('Attack to free the souls');
  await page.evaluate(() => { (window as W).__tiny.world.player.mana = 20; });
  await click(page);
  await expect.poll(async () => (await world(page)).strikes.filter((s: W) => s.kind === 'spirit').length, { intervals: [30] }).toBe(3);
  const p = await me(page);
  expect(p.weapon.count).toBe(0);
  expect(p.mana).toBeGreaterThanOrEqual(26);
  await hold(page, 'fire');
  await click(page);
  await expect.poll(() => steps(page)).toBe(1); // a spell catches a soul too
  expect(problems).toEqual([]);
});

test('a click lets go a held spell and does not attack, and holding the button keeps attacking', async ({ page }) => {
  await practiceAs(page, 'wick', 8);
  await page.evaluate(() => { const w = window as W; w.kinds = []; const look = () => { for (const s of w.__tiny.world.strikes) if (!w.kinds.includes(s.id)) w.kinds.push(s.id); requestAnimationFrame(look); }; look(); });
  const sent = () => page.evaluate(() => (window as W).kinds.length) as Promise<number>;
  await hold(page, 'flare');
  await click(page);
  await expect.poll(async () => (await world(page)).staff.length).toBe(0);
  await page.waitForTimeout(500);
  expect(await sent()).toBe(0);
  await button(page, 'mousedown');
  await expect.poll(sent).toBeGreaterThan(2);
  await button(page, 'mouseup');
  await page.waitForTimeout(300);
  const then = await sent();
  await page.waitForTimeout(1200);
  expect(await sent()).toBe(then);
});

// Getting a graphics card ready to draw a new kind of surface can hold a frame up for a quarter of a second.
for (const id of CHARACTER_IDS) test(`${CHARACTERS[id].name}’s attacks never make the graphics card prepare anything`, async ({ page }) => {
  await countLinks(page);
  await practiceAs(page, id, 3, { settings: { quality: 2 } }); // on its own it may turn shadows off halfway
  await bossesMade(page);
  await page.waitForTimeout(500);
  const before = await links(page);
  await page.keyboard.down('KeyF');
  await page.waitForTimeout(6000);
  await page.keyboard.up('KeyF');
  await page.evaluate(() => { (window as W).__tiny.world.player.weapon.charged = 1e9; }); // Arlo's beam, Linden's slam
  await click(page);
  await page.waitForTimeout(1500);
  expect(before).toBeGreaterThan(5);
  expect(await links(page) - before).toBe(0);
});

test('each weapon is explained where a character is chosen, and in the spellbook', async ({ page }) => {
  await open(page, { characters: true });
  await page.getByRole('button', { name: 'Choose your wizard' }).click();
  const texts = (id: CharacterId) => { const { story, attack, three, spell } = WEAPONS[id]; return [story, attack, three, spell]; };
  for (const id of CHARACTER_IDS) {
    await page.getByRole('group', { name: 'Wizards' }).getByRole('button', { name: new RegExp(CHARACTERS[id].name) }).click();
    await expect(page.getByRole('heading', { name: WEAPONS[id].name })).toBeVisible();
    for (const text of texts(id)) await expect(page.getByTestId('weapon')).toContainText(text);
  }
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Spellbook' }).click();
  const book = page.getByRole('dialog', { name: 'Spellbook' });
  await book.getByRole('tab', { name: 'Characters' }).click();
  for (const id of CHARACTER_IDS) for (const text of [WEAPONS[id].name, ...texts(id)]) await expect(book).toContainText(text);
});

test('on a phone, the Cast button attacks, and goes on while it is held', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }), page = await context.newPage();
  await practiceAs(page, 'wick', 8);
  const cast = page.getByRole('button', { name: 'Cast', exact: true }), full = await bossHealth(page);
  await expect(row(page)).toBeInViewport();
  await cast.tap();
  await expect.poll(async () => (await world(page)).strikes.length, { intervals: [30] }).toBe(1);
  await expect.poll(() => bossHealth(page)).toBeLessThan(full);
  const { x, y, width, height } = (await cast.boundingBox())!, finger = await context.newCDPSession(page);
  await finger.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x + width / 2, y: y + height / 2 }] });
  await expect.poll(async () => (await world(page)).strikes.some((s: W) => s.kind === 'spirit'), { intervals: [30], timeout: 20_000 }).toBe(true); // after three flames
  await finger.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(3000); // everything that was on its way is back
  expect((await world(page)).strikes).toEqual([]);
  await context.close();
});

test('friends see each other’s weapons, and both hurt the target', async ({ browser }) => {
  const a = await friend(browser, 'arlo'), b = await friend(browser, 'sable');
  const code = await host(a.page, 'Ada');
  await join(b.page, 'Grace', code);
  await expect(a.page.getByTestId('members')).toContainText('Grace');
  for (const { page } of [a, b]) await page.getByRole('button', { name: 'Practise first' }).click();
  await walkTo(a.page, 0.5, 5);
  await walkTo(b.page, -1.5, 5);
  for (const { page } of [a, b]) await page.evaluate(() => { const t = (window as W).__tiny, { player: p, golem: g } = t.world; t.controls.aim = Math.atan2(g.x - p.x, p.z - g.z); });
  const full = await bossHealth(a.page);
  await a.page.keyboard.down('KeyF');
  await expect.poll(async () => (await world(b.page)).strikes.some((s: W) => s.kind === 'bolt'), { intervals: [30] }).toBe(true);
  await expect.poll(async () => (await friendsOf(b.page))[0].weapon.count).toBe(3);
  await a.page.keyboard.up('KeyF');
  await expect.poll(() => bossHealth(b.page)).toBeLessThan(full);
  await a.page.waitForTimeout(800);
  const then = await bossHealth(a.page);
  await b.page.keyboard.down('KeyF');
  await expect.poll(async () => (await world(a.page)).strikes.filter((s: W) => s.kind === 'moon').length, { intervals: [30] }).toBeGreaterThan(0);
  await expect.poll(() => bossHealth(a.page)).toBeLessThan(then);
  await b.page.keyboard.up('KeyF');
  expect([...a.problems, ...b.problems]).toEqual([]);
});

async function friend(browser: Browser, id: CharacterId) {
  const context = await browser.newContext({ viewport: { width: 800, height: 450 } }), page = await context.newPage();
  await page.addInitScript(d => localStorage.setItem('tiny-magic', d), JSON.stringify({ settings: { quality: 0 }, build: { character: id, elements: CHARACTERS[id].start } }));
  const problems = await open(page, { characters: true });
  return { page, problems };
}
