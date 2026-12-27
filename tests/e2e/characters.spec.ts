import { expect, test, type Page } from '@playwright/test';
import { allowMicrophone, drawRune, fakeMicrophone, open, say, world, type W } from './game';
import { CHARACTERS } from '../../src/game/characters';
import { kitOf, loadout, type Build } from '../../src/game/loadout';
import { SPECS } from '../../src/game/spellbook';
import { CHARACTER_IDS, SIGNATURES, castOf, elementName, nameOf, signaturesOf } from '../../src/spells';

const picker = (page: Page) => page.getByRole('dialog', { name: 'Choose your wizard' });
const wizard = (page: Page, name: string) => picker(page).getByRole('group', { name: 'Wizards' }).getByRole('button', { name: new RegExp(name) });
const element = (page: Page, id: string) => page.getByTestId(`element-${id}`);
/** Starts with a build that was chosen on an earlier visit. */
const having = (page: Page, build: Build, more: W = {}) => page.addInitScript(d => { if (!localStorage.getItem('tiny-magic')) localStorage.setItem('tiny-magic', d); }, JSON.stringify({ build, ...more }));
const playing = async (page: Page) => { const w = await world(page); return !w.paused && w.phase; };
const kitOfPlayer = async (page: Page) => (await world(page)).player.kit;

test('nobody starts without choosing a character, and the choice is remembered', async ({ page }) => {
  const problems = await open(page, { characters: true });
  await page.getByRole('button', { name: 'Start practice' }).click();
  const dialog = picker(page);
  for (const id of CHARACTER_IDS) {
    const c = CHARACTERS[id];
    await wizard(page, c.name).click();
    await expect(wizard(page, c.name)).toHaveAttribute('aria-pressed', 'true');
    for (const text of [c.title, c.role, c.story, c.style, ...c.strengths, ...c.weaknesses, c.passive.text, ...signaturesOf(id).map(s => s.name)]) await expect(dialog).toContainText(text);
    for (const e of c.start) await expect(element(page, e)).toHaveAttribute('aria-pressed', 'true');
  }
  await dialog.getByRole('button', { name: 'Practise as Mora' }).click(); // the last one that was looked at
  await expect.poll(() => playing(page)).toBe('practice');
  const kit = kitOf({ character: 'mora', elements: CHARACTERS.mora.start });
  expect(await kitOfPlayer(page)).toBe(kit);
  await page.reload();
  await page.waitForFunction(() => (window as W).__tiny);
  await expect(page.getByTestId('playing')).toContainText('Playing as Mora the Bone Listener, with Frost, Stone and Water.');
  await page.getByRole('button', { name: 'Start practice' }).click();
  await expect.poll(() => playing(page)).toBe('practice');
  expect(await kitOfPlayer(page)).toBe(kit);
  expect(problems).toEqual([]);
});

test('it takes exactly three elements, and a fourth takes the place of the first', async ({ page }) => {
  await open(page, { characters: true });
  await page.getByRole('button', { name: 'Choose your wizard' }).click();
  const dialog = picker(page), chosen = () => dialog.getByRole('group', { name: 'Elements' }).getByRole('button', { pressed: true }).allInnerTexts();
  await element(page, 'wind').click(); // Arlo starts with fire, wind and storm
  await expect(dialog.getByRole('button', { name: 'Choose one more element' })).toBeDisabled();
  await expect(dialog.getByRole('status')).toHaveText('2 of 3 chosen');
  await expect(page.getByTestId('together')).toBeHidden();
  await element(page, 'stone').click();
  await expect(dialog.getByRole('button', { name: 'Choose Arlo' })).toBeEnabled();
  await expect(page.getByTestId('together')).toContainText('Stone and Lightning clash');
  await element(page, 'nature').click();
  expect((await chosen()).map(t => t.split('\n')[0])).toEqual(['Stone', 'Lightning', 'Nature']);
  await expect(page.getByTestId('together')).toContainText('The Standing Stones');
  await expect(dialog).toContainText('With Nature: Turning a blow aside also heals you for 10.');
  await dialog.getByRole('button', { name: 'Choose Arlo' }).click();
  await expect(page.getByTestId('playing')).toContainText('Playing as Arlo the Rune Runner, with Lightning, Stone and Nature.');
});

test('the choice can be made with the keyboard, and Esc leaves it as it was', async ({ page }) => {
  await having(page, { character: 'sable', elements: ['frost', 'water', 'wind'] });
  await open(page, { characters: true });
  await page.getByRole('button', { name: 'Change character' }).focus();
  await page.keyboard.press('Enter');
  await wizard(page, 'Linden').focus();
  await page.keyboard.press('Enter');
  await element(page, 'fire').focus();
  await expect(page.getByTestId('element-detail')).toContainText('Hard for Linden: 10% weaker and 20% more mana');
  await page.keyboard.press('Space');
  await expect(element(page, 'fire')).toBeFocused();
  await expect(element(page, 'fire')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(picker(page)).toBeHidden();
  await expect(page.getByTestId('playing')).toContainText('Sable');
  expect(await page.evaluate(() => (window as W).__tiny.saved.build.character)).toBe('sable');
});

for (const id of CHARACTER_IDS)
  test(`${CHARACTERS[id].name} can draw and let go all four of their own spells`, async ({ page }) => {
    const build: Build = { character: id, elements: CHARACTERS[id].start }, l = loadout(kitOf(build))!;
    await having(page, build);
    const problems = await open(page, { characters: true });
    await page.getByRole('button', { name: 'Start practice' }).click();
    await expect.poll(() => playing(page)).toBe('practice');
    await page.mouse.move(500, 360);
    await page.evaluate(() => { const t = (window as W).__tiny; t.random = () => 0.1; t.controls.aim = 0; });
    await expect(page.getByTestId('lesson')).toHaveCount(7);
    for (const s of signaturesOf(id)) {
      const before = await page.evaluate(() => { const t = (window as W).__tiny, p = t.world.player; p.mana = 75; p.castPause = 0; p.staff = []; t.world.effects = []; return t.world.time; }) as number; // a lantern of Wick’s that runs out would give mana back
      await drawRune(page, s.rune);
      await expect.poll(async () => (await world(page)).staff[0]?.kind).toBe(s.id);
      const now = await world(page);
      expect(now.player.mana).toBeCloseTo(75 + (now.time - before) * l.regen - l.cost[s.id]!, 1); // exactly its price was paid
      await expect(page.locator(`[data-spell=${s.id}]`)).toHaveClass(/waiting/);
      await page.mouse.down();
      await page.mouse.up();
      await expect.poll(async () => { const w = await world(page); return w.staff.length; }).toBe(0);
    }
    expect(problems).toEqual([]);
  });

test('a spell that is cooling down or costs too much says so, and costs nothing', async ({ page }) => {
  await having(page, { character: 'sable', elements: ['frost', 'water', 'storm'] });
  await open(page, { characters: true });
  await page.getByRole('button', { name: 'Start practice' }).click();
  await expect.poll(() => playing(page)).toBe('practice');
  await page.evaluate(() => { (window as W).__tiny.random = () => 0.1; });
  const said = page.getByTestId('cast');
  await drawRune(page, castOf('stillness').rune);
  await expect(said).toContainText('Still hour is ready');
  await drawRune(page, castOf('stillness').rune);
  await expect(said).toContainText(/Still hour isn’t ready for \d+ seconds/);
  await page.evaluate(() => Object.defineProperty((window as W).__tiny.world.player, 'mana', { get: () => 3, set: () => {}, enumerable: true })); // however long drawing takes
  await drawRune(page, castOf('water').rune);
  await expect(said).toContainText('Not enough mana for Surf');
  const w = await world(page);
  expect([w.staff.length, w.stats.casts]).toEqual([1, 1]);
});

test('only the spells of the build are known, and a fight starts with the ultimate far away', async ({ page }) => {
  const build: Build = { character: 'linden', elements: ['nature', 'stone', 'water'] }, full = loadout(kitOf(build))!.maxHp;
  await having(page, build);
  await open(page, { characters: true });
  await page.getByRole('button', { name: 'Skip to the fight' }).click();
  await expect.poll(() => playing(page)).toBe('fight');
  await page.evaluate(() => { (window as W).__tiny.world.golem.timer = 1e9; });
  await expect(page.getByTestId('player-hp')).toHaveText(`${full} / ${full}`);
  await expect(page.locator('[data-spell=heartwood] .when')).toHaveText(/1[0-5] s/);
  await drawRune(page, 'triangle'); // Fireball, which Linden did not bring
  await page.waitForTimeout(200);
  expect((await world(page)).staff.map((s: W) => s.kind)).not.toContain('fire');
  await page.evaluate(() => { const w = (window as W).__tiny.world; w.time += 15; });
  await expect(page.locator('[data-spell=heartwood] .when')).toHaveText(String(loadout(kitOf(build))!.cost.heartwood));
});

test('letting go all three elements in a row attunes the wizard', async ({ page }) => {
  await having(page, { character: 'arlo', elements: ['fire', 'wind', 'storm'] });
  await open(page, { characters: true });
  await page.getByRole('button', { name: 'Start practice' }).click();
  await expect.poll(() => playing(page)).toBe('practice');
  await page.evaluate(() => { (window as W).__tiny.random = () => 0.1; });
  for (const id of ['fire', 'wind', 'storm'] as const) {
    await page.evaluate(() => { (window as W).__tiny.world.player.castPause = 0; });
    await drawRune(page, castOf(id).rune);
    await expect.poll(async () => (await world(page)).staff[0]?.kind).toBe(id);
    await page.mouse.down();
    await page.mouse.up();
    await expect.poll(async () => (await world(page)).staff.length).toBe(0);
  }
  await expect(page.getByTestId('chain')).toContainText('Attuned');
  await expect(page.getByTestId('cast')).toContainText('The Tempest');
});

test('the spellbook tells of every character, element and price', async ({ page }) => {
  await having(page, { character: 'wick', elements: ['fire', 'water', 'storm'] });
  await open(page, { characters: true });
  await page.getByRole('button', { name: 'Spellbook' }).click();
  const book = page.getByRole('dialog', { name: 'Spellbook' });
  const l = loadout(kitOf({ character: 'wick', elements: ['fire', 'water', 'storm'] }))!;
  await expect(book).toContainText(`${l.cost.fire} mana`);
  await book.getByRole('tab', { name: 'Characters' }).click();
  for (const s of SIGNATURES) for (const text of [nameOf(s.id), s.chant.join(' '), SPECS[s.id].text, `With ${elementName(SPECS[s.id].twist!.element)}: ${SPECS[s.id].twist!.text}`]) await expect(book).toContainText(text);
  await book.getByRole('tab', { name: 'Elements' }).click();
  await expect(book).toContainText('Pairs that clash');
  await expect(book).toContainText('The Four Seasons');
});

test('the character can be changed from the pause menu, during practice and a fight', async ({ page }) => {
  await having(page, { character: 'arlo', elements: ['fire', 'wind', 'storm'] });
  await open(page, { characters: true });
  await page.getByRole('button', { name: 'Start practice' }).click();
  await expect.poll(() => playing(page)).toBe('practice');
  const change = async (name: string, go: string) => {
    await page.evaluate(() => document.exitPointerLock());
    await page.getByRole('button', { name: 'Change character' }).click();
    await wizard(page, name).click();
    await picker(page).getByRole('button', { name: go }).click();
  };
  await change('Linden', 'Practise as Linden');
  await expect.poll(() => playing(page)).toBe('practice');
  expect(await kitOfPlayer(page)).toBe(kitOf({ character: 'linden', elements: CHARACTERS.linden.start }));
  await expect(page.locator('[data-spell=stag]')).toBeVisible();
  await expect(page.getByTestId('damage')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect.poll(() => playing(page)).toBe('fight');
  await change('Sable', 'Fight as Sable');
  await expect.poll(() => playing(page)).toBe('fight');
  const w = await world(page);
  expect([w.player.kit, w.player.hp, w.golem.hp]).toEqual([kitOf({ character: 'sable', elements: CHARACTERS.sable.start }), loadout(kitOf({ character: 'sable', elements: CHARACTERS.sable.start }))!.maxHp, w.golem.maxHp]);
});

for (const [width, height] of [[1280, 720], [1024, 600], [844, 390], [390, 844]] as const)
  test(`choosing fits a ${width} by ${height} screen`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, { characters: true });
    await page.getByRole('button', { name: 'Start practice' }).click();
    const inside = (e: Element) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && r.width > 0 && r.height > 0; };
    for (const b of await picker(page).locator('.pick-names button, .pick-go button').all()) expect(await b.evaluate(inside)).toBe(true);
    for (const id of ['fire', 'nature']) { await element(page, id).scrollIntoViewIfNeeded(); expect(await element(page, id).evaluate(inside)).toBe(true); }
    const wide = await picker(page).evaluate(d => [...d.querySelectorAll<HTMLElement>('section, button, li, p')].filter(e => e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== 'inline').map(e => e.className || e.textContent!.slice(0, 30)));
    expect(wide).toEqual([]);
  });

for (const [width, height, large] of [[1024, 600, false], [1024, 600, true], [1280, 720, false]] as const)
  test(`with a character nothing overlaps at ${width} by ${height}${large ? ' with larger text' : ''}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await having(page, { character: 'linden', elements: ['nature', 'stone', 'water'] }, { settings: { largeText: large } });
    await open(page, { characters: true });
    await page.getByRole('button', { name: 'Start practice' }).click();
    await expect.poll(() => playing(page)).toBe('practice');
    await page.evaluate(() => { const t = (window as W).__tiny; t.random = () => 0.1; t.world.player.ward = 20; });
    await drawRune(page, castOf('stag').rune);
    await expect(page.getByTestId('cast')).toContainText('Stag spirit');
    const boxes = await page.locator('[data-hud]:visible').evaluateAll(all => all.map(e => { const r = e.getBoundingClientRect(); return { name: (e as HTMLElement).dataset.hud!, left: r.left, top: r.top, right: r.right, bottom: r.bottom }; }));
    for (const a of boxes) {
      expect(a.left >= 0 && a.top >= 0 && a.right <= width && a.bottom <= height, `${a.name} is on screen ${JSON.stringify(a)}`).toBe(true);
      for (const b of boxes) if (a.name < b.name) expect(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top, `${a.name} and ${b.name} overlap ${JSON.stringify([a, b])}`).toBe(true);
    }
  });

test('a character’s own chant works by voice, and a chant of an element they don’t have never casts it', async ({ page }) => {
  await fakeMicrophone(page);
  await having(page, { character: 'sable', elements: ['frost', 'water', 'storm'] });
  const problems = await open(page, { characters: true, voice: true });
  await page.getByRole('button', { name: 'Start practice' }).click();
  await expect.poll(() => playing(page)).toBe('practice');
  await expect(page.getByTestId('voice')).toContainText('Voice is ready', { timeout: 90_000 });
  await allowMicrophone(page);
  await say(page, '0-stillness');
  await expect.poll(async () => (await world(page)).staff[0]?.kind, { timeout: 15_000 }).toBe('stillness');
  await say(page, '1-bloom');
  await expect(page.getByTestId('cast')).not.toContainText('Still hour', { timeout: 15_000 });
  expect((await world(page)).staff.map((s: W) => s.kind)).not.toContain('bloom');
  expect(problems).toEqual([]);
});
